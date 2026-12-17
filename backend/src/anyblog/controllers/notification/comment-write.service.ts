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

import { and, eq, sql } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { db } from "../../db/db.ts";
import { comments, commentReactions, posts } from "../../models/schema.ts";
import {
    notificationService,
    type Executor,
    type NotificationType,
} from "./notification.service.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

const MAX_COMMENT_LENGTH = 5_000;

type CreateCommentInput = {
    postId: string;
    accountId: string;
    content: string;
    parentId?: string | null;
};

const countCommentLikes = async (executor: Executor, commentId: string) => {
    const [{ count }] = await executor
        .select({ count: sql<number>`count(*)::int` })
        .from(commentReactions)
        .where(eq(commentReactions.commentId, commentId));
    return count;
};

/* ============================================================
   COMMENT WRITE SERVICE — comment/reply notifications
   ============================================================ */

export class CommentWriteService {
    public async create(input: CreateCommentInput) {
        const postId = input.postId;
        const accountId = input.accountId;
        const content = input.content.trim();
        const parentId = input.parentId ?? null;

        if (!content) throw new AppError("Comment cannot be empty.", 400);
        if (content.length > MAX_COMMENT_LENGTH) {
            throw new AppError(
                `Comment can be at most ${MAX_COMMENT_LENGTH} characters.`,
                400,
            );
        }

        const comment = await db.transaction(async (trx) => {
            const post = await trx.query.posts.findFirst({
                where: and(
                    eq(posts.id, postId),
                    notBlockedWith(accountId, posts.authorId),
                ),
                columns: {
                    id: true,
                    authorId: true,
                    taggedUserIds: true,
                    status: true,
                },
            });

            if (
                !post ||
                (post.status !== "published" && post.authorId !== accountId)
            ) {
                throw new AppError("Post not found.", 404);
            }

            let parentAuthorId: string | null = null;

            if (parentId) {
                const parent = await trx.query.comments.findFirst({
                    where: and(
                        eq(comments.id, parentId),
                        eq(comments.postId, postId),
                        notBlockedWith(accountId, comments.authorId),
                    ),
                    columns: { id: true, postId: true, authorId: true },
                });

                if (!parent || parent.postId !== postId) {
                    throw new AppError("Parent comment not found.", 404);
                }

                parentAuthorId = parent.authorId;
            }

            const [row] = await trx
                .insert(comments)
                .values({
                    postId,
                    authorId: accountId,
                    parentId,
                    content,
                })
                .returning();

            if (!row) throw new AppError("Could not create comment.", 500);

            // Comment → notify post author. Reply → notify parent comment author
            // and the post author. Tagged friends get notified too.
            const notified = new Set<string>();
            const notify = async (
                recipientId: string | null,
                type: NotificationType,
            ) => {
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
                        type,
                        postId,
                        commentId: row.id,
                    },
                    trx,
                );
            };

            if (parentId) {
                await notify(parentAuthorId, "reply");
                await notify(post.authorId, "comment");
            } else {
                await notify(post.authorId, "comment");
            }

            for (const taggedId of post.taggedUserIds ?? []) {
                await notify(taggedId, "comment");
            }

            return row;
        });

        await invalidatePostServiceCaches();

        return comment;
    }

    public async toggleReaction(
        postId: string,
        commentId: string,
        accountId: string,
    ) {
        const result = await db.transaction(async (trx) => {
            const comment = await trx.query.comments.findFirst({
                where: and(
                    eq(comments.id, commentId),
                    eq(comments.postId, postId),
                    notBlockedWith(accountId, comments.authorId),
                ),
                columns: { id: true, authorId: true },
            });

            if (!comment) throw new AppError("Comment not found.", 404);

            const post = await trx.query.posts.findFirst({
                where: and(
                    eq(posts.id, postId),
                    notBlockedWith(accountId, posts.authorId),
                ),
                columns: { id: true, status: true, authorId: true },
            });
            if (
                !post ||
                (post.status !== "published" && post.authorId !== accountId)
            ) {
                throw new AppError("Comment not found.", 404);
            }

            const existing = await trx.query.commentReactions.findFirst({
                where: and(
                    eq(commentReactions.commentId, commentId),
                    eq(commentReactions.accountId, accountId),
                ),
                columns: { id: true },
            });

            // Unlike: delete the reaction AND its notification. No new notification.
            if (existing) {
                await trx
                    .delete(commentReactions)
                    .where(eq(commentReactions.id, existing.id));

                await notificationService.removeCommentReaction(
                    commentId,
                    accountId,
                    trx,
                );

                return {
                    liked: false,
                    likeCount: await countCommentLikes(trx, commentId),
                };
            }

            // Like: insert the reaction and notify the comment author.
            const [reaction] = await trx
                .insert(commentReactions)
                .values({ commentId, accountId })
                .onConflictDoNothing()
                .returning({ id: commentReactions.id });

            if (reaction) {
                await notificationService.create(
                    {
                        recipientId: comment.authorId,
                        actorId: accountId,
                        type: "reaction",
                        postId,
                        commentId,
                    },
                    trx,
                );
            }

            return {
                liked: true,
                likeCount: await countCommentLikes(trx, commentId),
            };
        });

        await invalidatePostServiceCaches();

        return result;
    }

    public async update(
        postId: string,
        commentId: string,
        accountId: string,
        rawContent: string,
    ) {
        const content = rawContent.trim();

        if (!content) throw new AppError("Comment cannot be empty.", 400);
        if (content.length > MAX_COMMENT_LENGTH) {
            throw new AppError(
                `Comment can be at most ${MAX_COMMENT_LENGTH} characters.`,
                400,
            );
        }

        const [comment] = await db
            .select({
                id: comments.id,
                authorId: comments.authorId,
            })
            .from(comments)
            .where(and(eq(comments.id, commentId), eq(comments.postId, postId)))
            .limit(1);

        if (!comment) throw new AppError("Comment not found.", 404);
        if (comment.authorId !== accountId) {
            throw new AppError("Not authorized to edit this comment.", 403);
        }

        const [updated] = await db
            .update(comments)
            .set({ content, updatedAt: new Date() })
            .where(
                and(
                    eq(comments.id, commentId),
                    eq(comments.postId, postId),
                    eq(comments.authorId, accountId),
                ),
            )
            .returning({
                id: comments.id,
                parentId: comments.parentId,
                content: comments.content,
                createdAt: comments.createdAt,
                updatedAt: comments.updatedAt,
            });

        if (!updated) throw new AppError("Comment not found.", 404);

        await invalidatePostServiceCaches();

        return updated;
    }

    public async delete(postId: string, commentId: string, accountId: string) {
        const [comment] = await db
            .select({
                id: comments.id,
                authorId: comments.authorId,
            })
            .from(comments)
            .where(and(eq(comments.id, commentId), eq(comments.postId, postId)))
            .limit(1);

        if (!comment) throw new AppError("Comment not found.", 404);
        if (comment.authorId !== accountId) {
            throw new AppError("Not authorized to delete this comment.", 403);
        }

        const deletedResult = await db.transaction(async (tx) => {
            const subtreeRows = await tx.execute(sql`
                with recursive subtree as (
                    select id
                    from "comments"
                    where id = ${commentId} and post_id = ${postId}
                    union all
                    select c.id
                    from "comments" c
                    join subtree s on c.parent_id = s.id
                )
                select count(*)::int as count from subtree
            `);
            const deletedCount =
                Number(
                    (
                        subtreeRows as unknown as Array<{
                            count?: number | string;
                        }>
                    )[0]?.count,
                ) || 1;

            const [deleted] = await tx
                .delete(comments)
                .where(
                    and(
                        eq(comments.id, commentId),
                        eq(comments.postId, postId),
                        eq(comments.authorId, accountId),
                    ),
                )
                .returning({ id: comments.id });

            if (!deleted) throw new AppError("Comment not found.", 404);
            return { id: deleted.id, deletedCount };
        });

        await invalidatePostServiceCaches();

        return deletedResult;
    }
}

export const commentService = new CommentWriteService();
