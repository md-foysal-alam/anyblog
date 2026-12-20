// Copyright 2026 Foysal Alam Rohan

// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import {
    and,
    asc,
    desc,
    eq,
    gt,
    inArray,
    isNull,
    lt,
    lte,
    or,
    sql,
    type SQL,
} from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { db } from "../../db/db.ts";
import {
    comments,
    accounts,
    commentReactions,
    posts,
} from "../../models/schema.ts";

type CommentSort = "newest" | "oldest" | "replies";

type CommentCursor = {
    createdAt: string;
    id: string;
    replyCount?: number;
};

type GetCommentsOptions = {
    limit?: number;
    cursor?: string;
    sort?: string;
    parentId?: string;
};

type PageRow = {
    id: string;
    parentId: string | null;
    content: string;
    createdAt: Date;
    updatedAt: Date;
    authorId: string | null;
    authorUsername: string | null;
    authorDisplayName: string | null;
    authorAvatarUrl: string | null;
    replyCount: number | null;
    likeCount: number | null;
    likedByMe: boolean | null;
};

type CommentNode = {
    id: string;
    parentId: string | null;
    content: string;
    createdAt: Date;
    updatedAt: Date;
    author: {
        id: string | null;
        username: string | null;
        displayName: string | null;
        avatarUrl: string | null;
    };
    replyCount: number;
    likeCount: number;
    likedByMe: boolean;
    replies: CommentNode[];
    repliesHasMore: boolean;
    repliesNextCursor: string | null;
};

const DEFAULT_COMMENT_PAGE_SIZE = 20;
const MAX_COMMENT_PAGE_SIZE = 50;
const REPLY_PREVIEW_LIMIT = 3;

const makeReplyCountSql = (viewerId?: string) => sql<number>`(
    select count(*)::int
    from ${comments} as "reply_count_comments"
    where "reply_count_comments"."parent_id" = ${comments.id}
    ${
        viewerId
            ? sql`and not exists (
                select 1 from "blocks"
                where ("blocks"."blocker_id" = ${viewerId} and "blocks"."blocked_id" = "reply_count_comments"."author_id")
                   or ("blocks"."blocker_id" = "reply_count_comments"."author_id" and "blocks"."blocked_id" = ${viewerId})
            )`
            : sql``
    }
)`;

const likeCountSql = sql<number>`(
    select count(*)::int
    from ${commentReactions} as "like_count_comment_reactions"
    where "like_count_comment_reactions"."comment_id" = ${comments.id}
)`;

const createLikedByMeSql = (accountId?: string) =>
    accountId
        ? sql<boolean>`exists (
              select 1
              from ${commentReactions} as "liked_comment_reactions"
              where "liked_comment_reactions"."comment_id" = ${comments.id}
                and "liked_comment_reactions"."account_id" = ${accountId}
          )`
        : sql<boolean>`false`;

const toCount = (value: unknown) => {
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
};

const toIsoString = (value: Date | string) =>
    value instanceof Date ? value.toISOString() : new Date(value).toISOString();

function encodeCommentCursor(cursor: CommentCursor): string {
    return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCommentCursor(value: string): CommentCursor {
    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64url").toString("utf8"),
        ) as Partial<CommentCursor>;

        const date = new Date(String(parsed.createdAt ?? ""));

        if (
            typeof parsed.createdAt !== "string" ||
            Number.isNaN(date.getTime()) ||
            typeof parsed.id !== "string" ||
            (parsed.replyCount !== undefined &&
                (typeof parsed.replyCount !== "number" ||
                    !Number.isFinite(parsed.replyCount)))
        ) {
            throw new Error("Invalid cursor");
        }

        return {
            createdAt: date.toISOString(),
            id: parsed.id,
            replyCount: parsed.replyCount,
        };
    } catch {
        throw new AppError("Invalid comment cursor.", 400);
    }
}

const toNode = (row: PageRow): CommentNode => {
    const replyCount = toCount(row.replyCount);

    return {
        id: row.id,
        parentId: row.parentId,
        content: row.content,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        author: {
            id: row.authorId,
            username: row.authorUsername,
            displayName: row.authorDisplayName,
            avatarUrl: row.authorAvatarUrl,
        },
        replyCount,
        likeCount: toCount(row.likeCount),
        likedByMe: row.likedByMe === true,
        replies: [],
        repliesHasMore: replyCount > 0,
        repliesNextCursor: null,
    };
};

class CommentReadService {
    /**
     * Returns one page of comments.
     *
     * Two totals are returned on purpose:
     * - total:    top-level comments only (used for paging / sort controls)
     * - totalAll: every comment on the post, replies included
     *             (used for the comment icon and the "Discussion" count)
     */
    public async getCommentsForPost(
        postId: string,
        currentUserId?: string,
        options: GetCommentsOptions = {},
    ) {
        const visibilityCondition = currentUserId
            ? or(
                  eq(posts.status, "published"),
                  eq(posts.authorId, currentUserId),
              )
            : eq(posts.status, "published");

        const postConditions = [eq(posts.id, postId), visibilityCondition];
        if (currentUserId) {
            postConditions.push(notBlockedWith(currentUserId, posts.authorId));
        }

        const [post] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(and(...postConditions))
            .limit(1);

        if (!post) {
            throw new AppError("Post not found.", 404);
        }

        const parentId = options.parentId?.trim() || null;
        const replyCountSql = makeReplyCountSql(currentUserId);

        if (parentId) {
            const parentConditions = [
                eq(comments.id, parentId),
                eq(comments.postId, postId),
            ];
            if (currentUserId) {
                parentConditions.push(
                    notBlockedWith(currentUserId, comments.authorId),
                );
            }
            const [parent] = await db
                .select({ id: comments.id })
                .from(comments)
                .where(and(...parentConditions))
                .limit(1);

            if (!parent) {
                throw new AppError("Comment not found.", 404);
            }
        }

        const requestedLimit = Math.trunc(Number(options.limit));
        const limit =
            Number.isFinite(requestedLimit) && requestedLimit > 0
                ? Math.min(requestedLimit, MAX_COMMENT_PAGE_SIZE)
                : DEFAULT_COMMENT_PAGE_SIZE;

        const sort: CommentSort = parentId
            ? "newest"
            : options.sort === "oldest" || options.sort === "replies"
              ? options.sort
              : "newest";

        const cursor = options.cursor
            ? decodeCommentCursor(options.cursor)
            : null;

        const likedByMeSql = createLikedByMeSql(currentUserId);

        const conditions: SQL[] = [
            eq(comments.postId, postId),
            parentId
                ? eq(comments.parentId, parentId)
                : isNull(comments.parentId),
        ];
        if (currentUserId) {
            conditions.push(notBlockedWith(currentUserId, comments.authorId));
        }

        // Count of the list being paged (top-level, or replies of one parent).
        const countConditions: SQL[] = [
            eq(comments.postId, postId),
            parentId
                ? eq(comments.parentId, parentId)
                : isNull(comments.parentId),
        ];
        if (currentUserId) {
            countConditions.push(
                notBlockedWith(currentUserId, comments.authorId),
            );
        }

        // Count of every comment on the post (top-level + all replies).
        const allCountConditions: SQL[] = [eq(comments.postId, postId)];
        if (currentUserId) {
            allCountConditions.push(
                notBlockedWith(currentUserId, comments.authorId),
            );
        }

        if (cursor) {
            const cursorDate = new Date(cursor.createdAt);

            if (sort === "oldest") {
                conditions.push(
                    or(
                        gt(comments.createdAt, cursorDate),
                        and(
                            eq(comments.createdAt, cursorDate),
                            gt(comments.id, cursor.id),
                        ),
                    )!,
                );
            } else if (sort === "replies") {
                if (typeof cursor.replyCount !== "number") {
                    throw new AppError("Invalid comment cursor.", 400);
                }

                conditions.push(
                    or(
                        sql`${replyCountSql} < ${cursor.replyCount}`,
                        and(
                            sql`${replyCountSql} = ${cursor.replyCount}`,
                            lt(comments.createdAt, cursorDate),
                        ),
                        and(
                            sql`${replyCountSql} = ${cursor.replyCount}`,
                            eq(comments.createdAt, cursorDate),
                            lt(comments.id, cursor.id),
                        ),
                    )!,
                );
            } else {
                conditions.push(
                    or(
                        lt(comments.createdAt, cursorDate),
                        and(
                            eq(comments.createdAt, cursorDate),
                            lt(comments.id, cursor.id),
                        ),
                    )!,
                );
            }
        }

        const orderBy =
            sort === "oldest"
                ? [asc(comments.createdAt), asc(comments.id)]
                : sort === "replies"
                  ? [
                        desc(replyCountSql),
                        desc(comments.createdAt),
                        desc(comments.id),
                    ]
                  : [desc(comments.createdAt), desc(comments.id)];

        const [rows, totalRows, totalAllRows] = await Promise.all([
            db
                .select({
                    id: comments.id,
                    parentId: comments.parentId,
                    content: comments.content,
                    createdAt: comments.createdAt,
                    updatedAt: comments.updatedAt,
                    authorId: comments.authorId,
                    authorUsername: accounts.username,
                    authorDisplayName: accounts.displayName,
                    authorAvatarUrl: accounts.avatarUrl,
                    replyCount: replyCountSql,
                    likeCount: likeCountSql,
                    likedByMe: likedByMeSql,
                })
                .from(comments)
                .leftJoin(accounts, eq(comments.authorId, accounts.id))
                .where(and(...conditions))
                .orderBy(...orderBy)
                .limit(limit + 1),
            db
                .select({ total: sql<number>`count(*)::int` })
                .from(comments)
                .where(and(...countConditions)),
            db
                .select({ total: sql<number>`count(*)::int` })
                .from(comments)
                .where(and(...allCountConditions)),
        ]);

        const total = toCount(totalRows[0]?.total);
        const totalAll = toCount(totalAllRows[0]?.total);
        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const lastRow = pageRows[pageRows.length - 1];

        const nextCursor =
            hasMore && lastRow
                ? encodeCommentCursor({
                      createdAt: toIsoString(lastRow.createdAt),
                      id: lastRow.id,
                      ...(sort === "replies"
                          ? { replyCount: toCount(lastRow.replyCount) }
                          : {}),
                  })
                : null;

        if (parentId) {
            return {
                comments: pageRows.map((row) =>
                    toNode(row as unknown as PageRow),
                ),
                total,
                totalAll,
                hasMore,
                nextCursor,
            };
        }

        const rootNodes = new Map<string, CommentNode>();

        for (const row of pageRows) {
            rootNodes.set(row.id, toNode(row as unknown as PageRow));
        }

        const rootIds = pageRows.map((row) => row.id);

        if (rootIds.length > 0) {
            const rankedReplies = db
                .select({
                    id: comments.id,
                    parentId: comments.parentId,
                    content: comments.content,
                    createdAt: comments.createdAt,
                    updatedAt: comments.updatedAt,
                    authorId: comments.authorId,
                    authorUsername: accounts.username,
                    authorDisplayName: accounts.displayName,
                    authorAvatarUrl: accounts.avatarUrl,
                    likeCount: likeCountSql.as("like_count"),
                    likedByMe: likedByMeSql.as("liked_by_me"),
                    rank: sql<number>`row_number() over (
                        partition by ${comments.parentId}
                        order by ${comments.createdAt} desc, ${comments.id} desc
                    )`.as("rank"),
                })
                .from(comments)
                .leftJoin(accounts, eq(comments.authorId, accounts.id))
                .where(
                    currentUserId
                        ? and(
                              inArray(comments.parentId, rootIds),
                              notBlockedWith(currentUserId, comments.authorId),
                          )
                        : inArray(comments.parentId, rootIds),
                )
                .as("ranked_replies");

            const previewRows = await db
                .select({
                    id: rankedReplies.id,
                    parentId: rankedReplies.parentId,
                    content: rankedReplies.content,
                    createdAt: rankedReplies.createdAt,
                    updatedAt: rankedReplies.updatedAt,
                    authorId: rankedReplies.authorId,
                    authorUsername: rankedReplies.authorUsername,
                    authorDisplayName: rankedReplies.authorDisplayName,
                    authorAvatarUrl: rankedReplies.authorAvatarUrl,
                    likeCount: rankedReplies.likeCount,
                    likedByMe: rankedReplies.likedByMe,
                })
                .from(rankedReplies)
                .where(lte(rankedReplies.rank, REPLY_PREVIEW_LIMIT))
                .orderBy(desc(rankedReplies.createdAt), desc(rankedReplies.id));

            const previewIds = previewRows.map((row) => row.id);
            const childCountRows = previewIds.length
                ? await db
                      .select({
                          parentId: comments.parentId,
                          count: sql<number>`count(*)::int`,
                      })
                      .from(comments)
                      .where(
                          currentUserId
                              ? and(
                                    inArray(comments.parentId, previewIds),
                                    notBlockedWith(
                                        currentUserId,
                                        comments.authorId,
                                    ),
                                )
                              : inArray(comments.parentId, previewIds),
                      )
                      .groupBy(comments.parentId)
                : [];
            const childCounts = new Map(
                childCountRows.map((row) => [row.parentId, toCount(row.count)]),
            );

            for (const row of previewRows) {
                if (!row.parentId) continue;

                const parent = rootNodes.get(row.parentId);

                if (!parent) continue;

                const replyCount = childCounts.get(row.id) ?? 0;

                parent.replies.push({
                    id: row.id,
                    parentId: row.parentId,
                    content: row.content,
                    createdAt: row.createdAt,
                    updatedAt: row.updatedAt,
                    author: {
                        id: row.authorId,
                        username: row.authorUsername,
                        displayName: row.authorDisplayName,
                        avatarUrl: row.authorAvatarUrl,
                    },
                    replyCount,
                    likeCount: toCount(row.likeCount),
                    likedByMe: row.likedByMe === true,
                    replies: [],
                    repliesHasMore: replyCount > 0,
                    repliesNextCursor: null,
                });
            }
        }

        const page = pageRows.map((row) => {
            const node = rootNodes.get(row.id)!;
            const previewCount = node.replies.length;
            const hasMoreReplies = node.replyCount > previewCount;
            const lastPreview = node.replies[previewCount - 1];

            return {
                ...node,
                repliesHasMore: hasMoreReplies,
                repliesNextCursor:
                    hasMoreReplies && lastPreview
                        ? encodeCommentCursor({
                              createdAt: toIsoString(lastPreview.createdAt),
                              id: lastPreview.id,
                          })
                        : null,
            };
        });

        return { comments: page, total, totalAll, hasMore, nextCursor };
    }
}

export default new CommentReadService();