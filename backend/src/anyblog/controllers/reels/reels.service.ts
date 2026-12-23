// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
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
    isNull,
    or,
    sql,
    type SQL,
} from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { isBlockedBetween, notBlockedWith } from "../../utils/blocking.ts";
import { deleteCloudinaryAsset } from "../../utils/cloudinary.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    communityGroupPosts,
    posts,
    reelCommentReactions,
    reelComments,
    reelReactions,
    reels,
    reelSaves,
    videos,
} from "../../models/schema.ts";
import { notificationService } from "../notification/notification.service.ts";

const MAX_CAPTION_LENGTH = 2200;
const MAX_COMMENT_LENGTH = 2000;
const DEFAULT_PAGE_SIZE = 6;
const MAX_PAGE_SIZE = 30;

export type ReelVisibility = "public" | "followers" | "private";

type ReelListOptions = {
    limit?: number;
    cursor?: string;
    sort?: string;
    username?: string;
    saved?: string;
};

type CreateReelInput = {
    caption?: string;
    videoUrl: string;
    thumbnailUrl?: string | null;
    audioName?: string | null;
    reuseVideo?: boolean;
    visibility?: ReelVisibility;
};

type UpdateReelInput = {
    caption?: string;
    thumbnailUrl?: string | null;
    audioName?: string | null;
    visibility?: ReelVisibility;
};

const toCount = (value: unknown) => {
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
};

const encodeCursor = (offset: number) =>
    Buffer.from(JSON.stringify({ offset }), "utf8").toString("base64url");

const decodeCursor = (value?: string) => {
    if (!value) return 0;
    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64url").toString("utf8"),
        ) as { offset?: unknown };
        const offset = Number(parsed.offset);
        if (
            !Number.isSafeInteger(offset) ||
            offset < 0 ||
            offset > 1_000_000
        ) {
            throw new Error("bad offset");
        }
        return offset;
    } catch {
        throw new AppError("Invalid reels cursor.", 400);
    }
};

const normalizeCaption = (value: unknown) => {
    const caption = String(value ?? "").trim();
    if (caption.length > MAX_CAPTION_LENGTH) {
        throw new AppError(
            `Caption can be at most ${MAX_CAPTION_LENGTH} characters.`,
            400,
        );
    }
    return caption;
};

const normalizeVisibility = (value: unknown): ReelVisibility => {
    if (value === "public" || value === "followers" || value === "private") {
        return value;
    }
    if (value === undefined || value === null || value === "") {
        return "public";
    }
    throw new AppError("Choose a valid reel visibility.", 400);
};

const normalizeOptionalText = (
    value: unknown,
    field: string,
    maxLength: number,
): string | null => {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    if (text.length > maxLength) {
        throw new AppError(
            `${field} can be at most ${maxLength} characters.`,
            400,
        );
    }
    return text || null;
};

const visibilityCondition = (viewerId?: string): SQL<boolean> => {
    if (!viewerId) {
        return sql<boolean>`${reels.visibility} = 'public'`;
    }
    return or(
        eq(reels.authorId, viewerId),
        and(
            eq(reels.visibility, "public"),
            notBlockedWith(viewerId, reels.authorId),
        ),
        and(
            eq(reels.visibility, "followers"),
            notBlockedWith(viewerId, reels.authorId),
            sql<boolean>`exists (
                select 1 from "follows"
                where "follows"."follower_id" = ${viewerId}
                  and "follows"."following_id" = ${reels.authorId}
            )`,
        ),
    ) as SQL<boolean>;
};

const reelSelectFields = (viewerId?: string) => ({
    id: reels.id,
    authorId: reels.authorId,
    caption: reels.caption,
    videoUrl: reels.videoUrl,
    thumbnailUrl: reels.thumbnailUrl,
    audioName: reels.audioName,
    visibility: reels.visibility,
    viewCount: reels.viewCount,
    shareCount: reels.shareCount,
    createdAt: reels.createdAt,
    updatedAt: reels.updatedAt,
    authorUsername: accounts.username,
    authorDisplayName: accounts.displayName,
    authorAvatarUrl: accounts.avatarUrl,
    reactionCount: sql<number>`(
        select count(*)::int from "reel_reactions"
        where "reel_reactions"."reel_id" = ${reels.id}
    )`,
    commentCount: sql<number>`(
        select count(*)::int from "reel_comments"
        where "reel_comments"."reel_id" = ${reels.id}
    )`,
    likedByMe: viewerId
        ? sql<boolean>`exists (
              select 1 from "reel_reactions"
              where "reel_reactions"."reel_id" = ${reels.id}
                and "reel_reactions"."account_id" = ${viewerId}
          )`
        : sql<boolean>`false`,
    savedByMe: viewerId
        ? sql<boolean>`exists (
              select 1 from "reel_saves"
              where "reel_saves"."reel_id" = ${reels.id}
                and "reel_saves"."account_id" = ${viewerId}
          )`
        : sql<boolean>`false`,
    isFollowing: viewerId
        ? sql<boolean>`exists (
              select 1 from "follows"
              where "follows"."follower_id" = ${viewerId}
                and "follows"."following_id" = ${reels.authorId}
          )`
        : sql<boolean>`false`,
});

type ReelRow = {
    id: string;
    authorId: string;
    caption: string;
    videoUrl: string;
    thumbnailUrl: string | null;
    audioName: string | null;
    visibility: string;
    viewCount: number;
    shareCount: number;
    createdAt: Date;
    updatedAt: Date;
    authorUsername: string | null;
    authorDisplayName: string | null;
    authorAvatarUrl: string | null;
    reactionCount: number;
    commentCount: number;
    likedByMe: boolean;
    savedByMe: boolean;
    isFollowing: boolean;
};

const formatReel = (row: ReelRow, viewerId?: string) => ({
    id: row.id,
    authorId: row.authorId,
    caption: row.caption,
    videoUrl: row.videoUrl,
    thumbnailUrl: row.thumbnailUrl,
    audioName: row.audioName,
    visibility: row.visibility,
    viewCount: toCount(row.viewCount),
    shareCount: toCount(row.shareCount),
    reactionCount: toCount(row.reactionCount),
    commentCount: toCount(row.commentCount),
    likedByMe: row.likedByMe === true,
    savedByMe: row.savedByMe === true,
    isFollowing: row.isFollowing === true,
    canEdit: Boolean(viewerId && viewerId === row.authorId),
    author: {
        id: row.authorId,
        username: row.authorUsername,
        displayName: row.authorDisplayName,
        avatarUrl: row.authorAvatarUrl,
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
});

class ReelsService {
    public async listReels(viewerId: string | undefined, options: ReelListOptions = {}) {
        const limit = Math.min(
            Math.max(Number(options.limit) || DEFAULT_PAGE_SIZE, 1),
            MAX_PAGE_SIZE,
        );
        const offset = decodeCursor(options.cursor);
        const sort = options.sort || "for you";
        const conditions: SQL[] = [visibilityCondition(viewerId)];

        if (options.username) {
            conditions.push(eq(accounts.username, options.username.toLowerCase()));
        }

        if (sort === "following") {
            if (!viewerId) {
                return { reels: [], hasMore: false, nextCursor: null };
            }
            conditions.push(
                sql<boolean>`exists (
                    select 1 from "follows"
                    where "follows"."follower_id" = ${viewerId}
                      and "follows"."following_id" = ${reels.authorId}
                )`,
            );
        }

        if (options.saved === "true") {
            if (!viewerId) {
                return { reels: [], hasMore: false, nextCursor: null };
            }
            conditions.push(
                sql<boolean>`exists (
                    select 1 from "reel_saves"
                    where "reel_saves"."reel_id" = ${reels.id}
                      and "reel_saves"."account_id" = ${viewerId}
                )`,
            );
        }

        const orderBy =
            sort === "top"
                ? [
                      sql`(
                          (select count(*) from "reel_reactions" where "reel_reactions"."reel_id" = ${reels.id}) * 3
                          + (select count(*) from "reel_comments" where "reel_comments"."reel_id" = ${reels.id}) * 2
                          + ${reels.viewCount}
                      ) desc`,
                      desc(reels.createdAt),
                      desc(reels.id),
                  ]
                : sort === "for you" || sort === "following"
                  ? [
                        sql`(
                            (select count(*) from "reel_reactions" where "reel_reactions"."reel_id" = ${reels.id}) * 3
                            + (select count(*) from "reel_comments" where "reel_comments"."reel_id" = ${reels.id}) * 2
                            + ${reels.viewCount} * 0.05
                            + 1
                        ) / power(
                            greatest(0.25, extract(epoch from (now() - ${reels.createdAt})) / 86400.0) + 1,
                            0.8
                        ) desc`,
                        desc(reels.createdAt),
                        desc(reels.id),
                    ]
                  : [desc(reels.createdAt), desc(reels.id)];

        const rows = await db
            .select(reelSelectFields(viewerId))
            .from(reels)
            .innerJoin(accounts, eq(accounts.id, reels.authorId))
            .where(and(...conditions))
            .orderBy(...orderBy)
            .limit(limit + 1)
            .offset(offset);

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;

        return {
            reels: page.map((row) => formatReel(row as ReelRow, viewerId)),
            hasMore,
            nextCursor: hasMore ? encodeCursor(offset + page.length) : null,
        };
    }

    private async findAccessibleRow(reelId: string, viewerId?: string) {
        const conditions: SQL[] = [eq(reels.id, reelId)];
        if (viewerId) {
            conditions.push(visibilityCondition(viewerId));
        } else {
            conditions.push(sql`${reels.visibility} = 'public'`);
        }
        const [row] = await db
            .select(reelSelectFields(viewerId))
            .from(reels)
            .innerJoin(accounts, eq(accounts.id, reels.authorId))
            .where(and(...conditions))
            .limit(1);
        if (!row) throw new AppError("Reel not found.", 404);
        return row as ReelRow;
    }

    public async getReel(reelId: string, viewerId?: string) {
        const row = await this.findAccessibleRow(reelId, viewerId);
        return { reel: formatReel(row, viewerId) };
    }

    public async createReel(authorId: string, input: CreateReelInput) {
        const caption = normalizeCaption(input.caption);
        const visibility = normalizeVisibility(input.visibility);
        const videoUrl = String(input.videoUrl ?? "").trim();
        if (!videoUrl) throw new AppError("A video is required.", 400);
        const thumbnailUrl = normalizeOptionalText(
            input.thumbnailUrl,
            "Thumbnail URL",
            2048,
        );
        const audioName = normalizeOptionalText(input.audioName, "Audio name", 120);

        const [created] = await db
            .insert(reels)
            .values({
                authorId,
                caption,
                videoUrl,
                thumbnailUrl,
                audioName,
                reuseVideo: Boolean(input.reuseVideo),
                visibility,
            })
            .returning();

        const row = await this.findAccessibleRow(created.id, authorId);
        return { reel: formatReel(row, authorId) };
    }

    public async updateReel(
        reelId: string,
        authorId: string,
        input: UpdateReelInput,
    ) {
        const [existing] = await db
            .select()
            .from(reels)
            .where(eq(reels.id, reelId))
            .limit(1);
        if (!existing) throw new AppError("Reel not found.", 404);
        if (existing.authorId !== authorId) {
            throw new AppError("You can edit only your own reels.", 403);
        }

        const patch: Record<string, unknown> = { updatedAt: new Date() };
        if (input.caption !== undefined) {
            patch.caption = normalizeCaption(input.caption);
        }
        if (input.visibility !== undefined) {
            patch.visibility = normalizeVisibility(input.visibility);
        }
        if (input.thumbnailUrl !== undefined) {
            patch.thumbnailUrl = normalizeOptionalText(
                input.thumbnailUrl,
                "Thumbnail URL",
                2048,
            );
        }
        if (input.audioName !== undefined) {
            patch.audioName = normalizeOptionalText(
                input.audioName,
                "Audio name",
                120,
            );
        }

        await db.update(reels).set(patch).where(eq(reels.id, reelId));
        const row = await this.findAccessibleRow(reelId, authorId);
        return { reel: formatReel(row, authorId) };
    }

    public async deleteReel(reelId: string, authorId: string) {
        const [existing] = await db
            .select()
            .from(reels)
            .where(eq(reels.id, reelId))
            .limit(1);
        if (!existing) throw new AppError("Reel not found.", 404);
        if (existing.authorId !== authorId) {
            throw new AppError("You can delete only your own reels.", 403);
        }

        await db.delete(reels).where(eq(reels.id, reelId));

        await Promise.allSettled([
            existing.reuseVideo
                ? Promise.resolve(false)
                : deleteCloudinaryAsset(existing.videoUrl, authorId),
            existing.thumbnailUrl
                ? deleteCloudinaryAsset(existing.thumbnailUrl, authorId)
                : Promise.resolve(false),
        ]);

        return { deleted: true, id: reelId };
    }

    public async deleteAllReels(authorId: string) {
        const owned = await db
            .select({
                id: reels.id,
                videoUrl: reels.videoUrl,
                thumbnailUrl: reels.thumbnailUrl,
                reuseVideo: reels.reuseVideo,
            })
            .from(reels)
            .where(eq(reels.authorId, authorId));

        if (owned.length === 0) {
            return { deleted: 0 };
        }

        // Reel comments, reactions, saves and notifications cascade with the
        // reel rows; collect asset URLs first so their media can be cleaned up.
        await db.delete(reels).where(eq(reels.authorId, authorId));

        await Promise.allSettled(
            owned.flatMap((reel) => {
                const tasks: Promise<unknown>[] = [];
                if (!reel.reuseVideo) {
                    tasks.push(
                        deleteCloudinaryAsset(reel.videoUrl, authorId),
                    );
                }
                if (reel.thumbnailUrl) {
                    tasks.push(
                        deleteCloudinaryAsset(reel.thumbnailUrl, authorId),
                    );
                }
                return tasks;
            }),
        );

        return { deleted: owned.length };
    }

    public async toggleReaction(reelId: string, accountId: string) {
        const row = await this.findAccessibleRow(reelId, accountId);
        if (await isBlockedBetween(accountId, row.authorId)) {
            throw new AppError("Reel not found.", 404);
        }

        const existing = await db.query.reelReactions.findFirst({
            where: and(
                eq(reelReactions.reelId, reelId),
                eq(reelReactions.accountId, accountId),
            ),
            columns: { id: true },
        });

        if (existing) {
            await db.transaction(async (trx) => {
                await trx
                    .delete(reelReactions)
                    .where(eq(reelReactions.id, existing.id));
                await notificationService.removeReelReaction(
                    reelId,
                    accountId,
                    null,
                    trx,
                );
            });
        } else {
            await db.transaction(async (trx) => {
                const [reaction] = await trx
                    .insert(reelReactions)
                    .values({ reelId, accountId })
                    .onConflictDoNothing()
                    .returning({ id: reelReactions.id });
                if (reaction) {
                    await notificationService.create(
                        {
                            recipientId: row.authorId,
                            actorId: accountId,
                            type: "reel_reaction",
                            reelId,
                        },
                        trx,
                    );
                }
            });
        }

        const [{ count }] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(reelReactions)
            .where(eq(reelReactions.reelId, reelId));

        return {
            liked: !existing,
            reactionCount: toCount(count),
        };
    }

    public async toggleSave(reelId: string, accountId: string) {
        await this.findAccessibleRow(reelId, accountId);
        const existing = await db.query.reelSaves.findFirst({
            where: and(
                eq(reelSaves.reelId, reelId),
                eq(reelSaves.accountId, accountId),
            ),
            columns: { id: true },
        });

        if (existing) {
            await db.delete(reelSaves).where(eq(reelSaves.id, existing.id));
            return { saved: false };
        }

        await db
            .insert(reelSaves)
            .values({ reelId, accountId })
            .onConflictDoNothing();
        return { saved: true };
    }

    public async recordView(reelId: string, viewerId?: string) {
        await this.findAccessibleRow(reelId, viewerId);
        const [updated] = await db
            .update(reels)
            .set({ viewCount: sql`${reels.viewCount} + 1` })
            .where(eq(reels.id, reelId))
            .returning({ viewCount: reels.viewCount });
        return { viewCount: toCount(updated?.viewCount) };
    }

    public async recordShare(reelId: string, viewerId?: string) {
        await this.findAccessibleRow(reelId, viewerId);
        const [updated] = await db
            .update(reels)
            .set({ shareCount: sql`${reels.shareCount} + 1` })
            .where(eq(reels.id, reelId))
            .returning({ shareCount: reels.shareCount });
        return { shareCount: toCount(updated?.shareCount) };
    }

    private commentSelectFields(reelId: string, viewerId?: string) {
        return {
            id: reelComments.id,
            reelId: reelComments.reelId,
            parentId: reelComments.parentId,
            content: reelComments.content,
            authorId: reelComments.authorId,
            createdAt: reelComments.createdAt,
            updatedAt: reelComments.updatedAt,
            authorUsername: accounts.username,
            authorDisplayName: accounts.displayName,
            authorAvatarUrl: accounts.avatarUrl,
            reactionCount: sql<number>`(
                select count(*)::int from "reel_comment_reactions"
                where "reel_comment_reactions"."comment_id" = ${reelComments.id}
            )`,
            likedByMe: viewerId
                ? sql<boolean>`exists (
                      select 1 from "reel_comment_reactions"
                      where "reel_comment_reactions"."comment_id" = ${reelComments.id}
                        and "reel_comment_reactions"."account_id" = ${viewerId}
                  )`
                : sql<boolean>`false`,
        };
    }

    private formatComment(
        row: any,
        reelAuthorId: string,
        viewerId?: string,
    ) {
        return {
            id: row.id,
            reelId: row.reelId,
            parentId: row.parentId ?? null,
            content: row.content,
            author: {
                id: row.authorId,
                username: row.authorUsername,
                displayName: row.authorDisplayName,
                avatarUrl: row.authorAvatarUrl,
            },
            canEdit: Boolean(viewerId && viewerId === row.authorId),
            canDelete: Boolean(
                viewerId &&
                    (viewerId === row.authorId || viewerId === reelAuthorId),
            ),
            reactionCount: toCount(row.reactionCount),
            likedByMe: row.likedByMe === true,
            replyCount: 0,
            replies: [],
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
        };
    }

    public async listComments(reelId: string, viewerId?: string) {
        const reel = await this.findAccessibleRow(reelId, viewerId);
        const rows = await db
            .select(this.commentSelectFields(reelId, viewerId))
            .from(reelComments)
            .innerJoin(accounts, eq(accounts.id, reelComments.authorId))
            .where(
                and(
                    eq(reelComments.reelId, reelId),
                    viewerId
                        ? notBlockedWith(viewerId, reelComments.authorId)
                        : undefined,
                ),
            )
            .orderBy(asc(reelComments.createdAt), asc(reelComments.id));

        const byId = new Map<string, any>();
        const roots: any[] = [];
        for (const raw of rows) {
            const node = this.formatComment(raw, reel.authorId, viewerId);
            byId.set(node.id, node);
            if (node.parentId && byId.has(node.parentId)) {
                const parent = byId.get(node.parentId);
                parent.replies.push(node);
                parent.replyCount += 1;
            } else if (!node.parentId) {
                roots.push(node);
            }
        }

        // Keep reply counts accurate even when replies appear before parents
        // (ordering is by createdAt so parents normally come first).
        for (const node of byId.values()) {
            if (node.parentId && !node.replies.length) {
                const parent = byId.get(node.parentId);
                if (parent && !parent.replies.includes(node)) {
                    parent.replies.push(node);
                }
            }
        }

        return { comments: roots };
    }

    public async createComment(
        reelId: string,
        accountId: string,
        input: { content: string; parentId?: string | null },
    ) {
        const content = String(input.content ?? "").trim();
        if (!content) throw new AppError("Comment cannot be empty.", 400);
        if (content.length > MAX_COMMENT_LENGTH) {
            throw new AppError(
                `Comment can be at most ${MAX_COMMENT_LENGTH} characters.`,
                400,
            );
        }
        const parentId = input.parentId || null;
        const reel = await this.findAccessibleRow(reelId, accountId);
        if (await isBlockedBetween(accountId, reel.authorId)) {
            throw new AppError("Reel not found.", 404);
        }

        let parentAuthorId: string | null = null;
        if (parentId) {
            const [parent] = await db
                .select({
                    id: reelComments.id,
                    authorId: reelComments.authorId,
                })
                .from(reelComments)
                .where(
                    and(
                        eq(reelComments.id, parentId),
                        eq(reelComments.reelId, reelId),
                    ),
                )
                .limit(1);
            if (!parent) throw new AppError("Parent comment not found.", 404);
            if (await isBlockedBetween(accountId, parent.authorId)) {
                throw new AppError("Parent comment not found.", 404);
            }
            parentAuthorId = parent.authorId;
        }

        const created = await db.transaction(async (trx) => {
            const [row] = await trx
                .insert(reelComments)
                .values({
                    reelId,
                    authorId: accountId,
                    parentId,
                    content,
                })
                .returning();

            const notified = new Set<string>();
            const notify = async (recipientId: string | null) => {
                if (
                    !recipientId ||
                    recipientId === accountId ||
                    notified.has(recipientId)
                ) {
                    return;
                }
                notified.add(recipientId);
                await notificationService.create(
                    {
                        recipientId,
                        actorId: accountId,
                        type: "reel_comment",
                        reelId,
                        reelCommentId: row.id,
                    },
                    trx,
                );
            };

            if (parentAuthorId) await notify(parentAuthorId);
            await notify(reel.authorId);
            return row;
        });

        const [raw] = await db
            .select(this.commentSelectFields(reelId, accountId))
            .from(reelComments)
            .innerJoin(accounts, eq(accounts.id, reelComments.authorId))
            .where(eq(reelComments.id, created.id))
            .limit(1);

        return {
            comment: this.formatComment(raw, reel.authorId, accountId),
        };
    }

    public async updateComment(
        reelId: string,
        commentId: string,
        accountId: string,
        contentInput: string,
    ) {
        const content = String(contentInput ?? "").trim();
        if (!content) throw new AppError("Comment cannot be empty.", 400);
        if (content.length > MAX_COMMENT_LENGTH) {
            throw new AppError(
                `Comment can be at most ${MAX_COMMENT_LENGTH} characters.`,
                400,
            );
        }
        const [comment] = await db
            .select({
                id: reelComments.id,
                authorId: reelComments.authorId,
            })
            .from(reelComments)
            .where(
                and(
                    eq(reelComments.id, commentId),
                    eq(reelComments.reelId, reelId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);
        if (comment.authorId !== accountId) {
            throw new AppError("You can edit only your own comments.", 403);
        }

        const [updated] = await db
            .update(reelComments)
            .set({ content, updatedAt: new Date() })
            .where(eq(reelComments.id, commentId))
            .returning();

        const reel = await this.findAccessibleRow(reelId, accountId);
        const [raw] = await db
            .select(this.commentSelectFields(reelId, accountId))
            .from(reelComments)
            .innerJoin(accounts, eq(accounts.id, reelComments.authorId))
            .where(eq(reelComments.id, updated.id))
            .limit(1);
        return {
            comment: this.formatComment(raw, reel.authorId, accountId),
        };
    }

    public async deleteComment(
        reelId: string,
        commentId: string,
        accountId: string,
    ) {
        const reel = await this.findAccessibleRow(reelId, accountId);
        const [comment] = await db
            .select({
                id: reelComments.id,
                authorId: reelComments.authorId,
            })
            .from(reelComments)
            .where(
                and(
                    eq(reelComments.id, commentId),
                    eq(reelComments.reelId, reelId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);
        if (
            comment.authorId !== accountId &&
            reel.authorId !== accountId
        ) {
            throw new AppError("Not authorized to delete this comment.", 403);
        }
        await db.delete(reelComments).where(eq(reelComments.id, commentId));
        return { deleted: true, id: commentId };
    }

    public async toggleCommentReaction(
        reelId: string,
        commentId: string,
        accountId: string,
    ) {
        const reel = await this.findAccessibleRow(reelId, accountId);
        const [comment] = await db
            .select({
                id: reelComments.id,
                authorId: reelComments.authorId,
            })
            .from(reelComments)
            .where(
                and(
                    eq(reelComments.id, commentId),
                    eq(reelComments.reelId, reelId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);
        if (await isBlockedBetween(accountId, comment.authorId)) {
            throw new AppError("Comment not found.", 404);
        }

        const existing = await db.query.reelCommentReactions.findFirst({
            where: and(
                eq(reelCommentReactions.commentId, commentId),
                eq(reelCommentReactions.accountId, accountId),
            ),
            columns: { id: true },
        });

        if (existing) {
            await db.transaction(async (trx) => {
                await trx
                    .delete(reelCommentReactions)
                    .where(eq(reelCommentReactions.id, existing.id));
                await notificationService.removeReelReaction(
                    reelId,
                    accountId,
                    commentId,
                    trx,
                );
            });
        } else {
            await db.transaction(async (trx) => {
                const [reaction] = await trx
                    .insert(reelCommentReactions)
                    .values({ commentId, accountId })
                    .onConflictDoNothing()
                    .returning({ id: reelCommentReactions.id });
                if (reaction) {
                    await notificationService.create(
                        {
                            recipientId: comment.authorId,
                            actorId: accountId,
                            type: "reel_reaction",
                            reelId,
                            reelCommentId: commentId,
                        },
                        trx,
                    );
                }
            });
        }

        const [{ count }] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(reelCommentReactions)
            .where(eq(reelCommentReactions.commentId, commentId));

        void reel;
        return {
            liked: !existing,
            reactionCount: toCount(count),
        };
    }

    /**
     * Existing videos the signed-in user already published on the site
     * (regular posts + group posts), so a reel can reuse a site video.
     */
    public async listVideoLibrary(accountId: string) {
        const [postVideos, groupVideos] = await Promise.all([
            db
                .select({
                    id: posts.id,
                    title: posts.title,
                    videoUrl: videos.url,
                    createdAt: posts.createdAt,
                })
                .from(videos)
                .innerJoin(posts, eq(posts.id, videos.postId))
                .where(
                    and(
                        eq(posts.authorId, accountId),
                        eq(posts.status, "published"),
                    ),
                )
                .orderBy(desc(posts.createdAt))
                .limit(30),
            db
                .select({
                    id: communityGroupPosts.id,
                    title: communityGroupPosts.title,
                    content: communityGroupPosts.content,
                    videoUrl: communityGroupPosts.videoUrl,
                    createdAt: communityGroupPosts.createdAt,
                })
                .from(communityGroupPosts)
                .where(
                    and(
                        eq(communityGroupPosts.authorId, accountId),
                        eq(communityGroupPosts.status, "published"),
                        sql`${communityGroupPosts.videoUrl} is not null`,
                        sql`${communityGroupPosts.videoUrl} <> ''`,
                    ),
                )
                .orderBy(desc(communityGroupPosts.createdAt))
                .limit(30),
        ]);

        const items = [
            ...postVideos.map((item) => ({
                id: `post:${item.id}`,
                title: item.title || "Site video",
                videoUrl: item.videoUrl,
                source: "post",
                createdAt: item.createdAt,
            })),
            ...groupVideos.map((item) => ({
                id: `group:${item.id}`,
                title:
                    item.title ||
                    String(item.content || "").trim().slice(0, 60) ||
                    "Group video",
                videoUrl: item.videoUrl,
                source: "group",
                createdAt: item.createdAt,
            })),
        ]
            .sort(
                (a, b) =>
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime(),
            )
            .slice(0, 30)
            .map(({ createdAt: _createdAt, ...item }) => item);

        return { videos: items };
    }
}

export const reelsService = new ReelsService();
export default reelsService;
