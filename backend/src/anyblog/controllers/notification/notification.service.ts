// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import {
    and,
    desc,
    eq,
    inArray,
    isNull,
    lt,
    or,
    sql,
} from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    blocks,
    comments,
    commentReactions,
    follows,
    notifications,
    postReactions,
    posts,
} from "../../models/schema.ts";
// ⚠️ REDIS: cache invalidation
import { invalidatePostServiceCaches } from "../post/post.service.ts";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type NotificationType =
    | "reaction"
    | "comment"
    | "reply"
    | "follow"
    | "tag";

type CreateNotificationInput = {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
};

type ListOptions = {
    limit?: number;
    before?: string;
};

type CreateCommentInput = {
    postId: string;
    accountId: string;
    content: string;
    parentId?: string | null;
};

type NotificationCursor = {
    createdAt: string;
    id?: string;
};

const COMMENT_PREVIEW_LENGTH = 120;
const MAX_COMMENT_LENGTH = 5_000;

function encodeCursor(row: { createdAt: Date; id: string }): string {
    const cursor: NotificationCursor = {
        createdAt: row.createdAt.toISOString(),
        id: row.id,
    };
    return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCursor(value: string): NotificationCursor {
    const legacyDate = new Date(value);
    if (!Number.isNaN(legacyDate.getTime())) {
        return { createdAt: legacyDate.toISOString() };
    }

    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64url").toString("utf8"),
        ) as NotificationCursor;
        const date = new Date(parsed.createdAt);

        if (
            Number.isNaN(date.getTime()) ||
            typeof parsed.createdAt !== "string" ||
            (parsed.id !== undefined && typeof parsed.id !== "string")
        ) {
            throw new Error("Invalid cursor");
        }

        return { createdAt: date.toISOString(), id: parsed.id };
    } catch {
        throw new AppError("Invalid notification cursor.", 400);
    }
}

/* ============================================================
   NOTIFICATION SERVICE — no cache invalidation needed
   (notifications endpoint is not cached)
   ============================================================ */

class NotificationService {
    public async create(
        input: CreateNotificationInput,
        executor: Executor = db,
    ) {
        // Never notify yourself (liking/commenting on your own content).
        if (input.recipientId === input.actorId) return null;

        const [created] = await executor
            .insert(notifications)
            .values({
                recipientId: input.recipientId,
                actorId: input.actorId,
                type: input.type,
                postId: input.postId ?? null,
                commentId: input.commentId ?? null,
            })
            .onConflictDoNothing()
            .returning();

        return created ?? null;
    }

    public async removeReaction(
        postId: string,
        actorId: string,
        executor: Executor = db,
    ) {
        await executor
            .delete(notifications)
            .where(
                and(
                    eq(notifications.type, "reaction"),
                    isNull(notifications.commentId),
                    eq(notifications.postId, postId),
                    eq(notifications.actorId, actorId),
                ),
            );
    }

    public async removeCommentReaction(
        commentId: string,
        actorId: string,
        executor: Executor = db,
    ) {
        await executor
            .delete(notifications)
            .where(
                and(
                    eq(notifications.type, "reaction"),
                    eq(notifications.commentId, commentId),
                    eq(notifications.actorId, actorId),
                ),
            );
    }

    public async removeFollow(
        recipientId: string,
        actorId: string,
        executor: Executor = db,
    ) {
        await executor
            .delete(notifications)
            .where(
                and(
                    eq(notifications.type, "follow"),
                    eq(notifications.recipientId, recipientId),
                    eq(notifications.actorId, actorId),
                ),
            );
    }

    public async removeTags(
        recipientIds: string[],
        actorId: string,
        postId: string,
        executor: Executor = db,
    ) {
        if (recipientIds.length === 0) return;

        await executor
            .delete(notifications)
            .where(
                and(
                    eq(notifications.type, "tag"),
                    eq(notifications.actorId, actorId),
                    eq(notifications.postId, postId),
                    inArray(notifications.recipientId, recipientIds),
                ),
            );
    }

    public async removeAllTags(
        postId: string,
        actorId: string,
        executor: Executor = db,
    ) {
        await executor
            .delete(notifications)
            .where(
                and(
                    eq(notifications.type, "tag"),
                    eq(notifications.actorId, actorId),
                    eq(notifications.postId, postId),
                ),
            );
    }

    public async getNotifications(recipientId: string, options: ListOptions) {
        const limit = Math.min(Math.max(Number(options.limit) || 20, 1), 50);
        const conditions = [eq(notifications.recipientId, recipientId)];

        if (options.before) {
            const cursor = decodeCursor(options.before);
            const cursorDate = new Date(cursor.createdAt);

            if (cursor.id) {
                const olderThanCursor = or(
                    lt(notifications.createdAt, cursorDate),
                    and(
                        eq(notifications.createdAt, cursorDate),
                        lt(notifications.id, cursor.id),
                    ),
                );
                if (olderThanCursor) conditions.push(olderThanCursor);
            } else {
                conditions.push(lt(notifications.createdAt, cursorDate));
            }
        }

        const rows = await db.query.notifications.findMany({
            where: and(...conditions),
            orderBy: [desc(notifications.createdAt), desc(notifications.id)],
            limit: limit + 1,
            with: {
                actor: {
                    columns: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
                post: {
                    columns: { id: true, title: true, slug: true },
                    with: {
                        author: { columns: { username: true } },
                    },
                },
                comment: {
                    columns: { id: true, content: true },
                },
            },
        });

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;

        const items = page.map((row) => ({
            id: row.id,
            type: row.type,
            read: row.readAt !== null,
            readAt: row.readAt,
            createdAt: row.createdAt,
            actor: row.actor,
            post: row.post,
            comment: row.comment
                ? {
                      id: row.comment.id,
                      preview: row.comment.content.slice(
                          0,
                          COMMENT_PREVIEW_LENGTH,
                      ),
                  }
                : null,
        }));

        return {
            items,
            nextCursor:
                hasMore && page.length > 0
                    ? encodeCursor(page[page.length - 1])
                    : null,
        };
    }

    public async getUnreadCount(recipientId: string) {
        const [{ count }] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(notifications)
            .where(
                and(
                    eq(notifications.recipientId, recipientId),
                    isNull(notifications.readAt),
                ),
            );

        return { unreadCount: count };
    }

    public async markAsRead(notificationId: string, recipientId: string) {
        const [updated] = await db
            .update(notifications)
            .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
            .where(
                and(
                    eq(notifications.id, notificationId),
                    eq(notifications.recipientId, recipientId),
                ),
            )
            .returning({ id: notifications.id });

        if (!updated) throw new AppError("Notification not found.", 404);
        return { id: updated.id };
    }

    public async markAllAsRead(recipientId: string) {
        const updated = await db
            .update(notifications)
            .set({ readAt: new Date() })
            .where(
                and(
                    eq(notifications.recipientId, recipientId),
                    isNull(notifications.readAt),
                ),
            )
            .returning({ id: notifications.id });

        return { updated: updated.length };
    }

    public async deleteNotification(
        notificationId: string,
        recipientId: string,
    ) {
        const [deleted] = await db
            .delete(notifications)
            .where(
                and(
                    eq(notifications.id, notificationId),
                    eq(notifications.recipientId, recipientId),
                ),
            )
            .returning({ id: notifications.id });

        if (!deleted) throw new AppError("Notification not found.", 404);
        return { id: deleted.id };
    }
}

/* ============================================================
   REACTION SERVICE — creates/removes the reaction notification
   and returns { liked, likeCount } (ReactButton reads both).
   ============================================================ */

const countLikes = async (executor: Executor, postId: string) => {
    const [{ count }] = await executor
        .select({ count: sql<number>`count(*)::int` })
        .from(postReactions)
        .where(eq(postReactions.postId, postId));
    return count;
};

const countCommentLikes = async (
    executor: Executor,
    commentId: string,
) => {
    const [{ count }] = await executor
        .select({ count: sql<number>`count(*)::int` })
        .from(commentReactions)
        .where(eq(commentReactions.commentId, commentId));
    return count;
};

class ReactionService {
    public async toggle(postId: string, accountId: string) {
        const result = await db.transaction(async (trx) => {
            const post = await trx.query.posts.findFirst({
                where: eq(posts.id, postId),
                columns: { id: true, authorId: true, taggedUserIds: true },
            });

            if (!post) throw new AppError("Post not found.", 404);

            const existing = await trx.query.postReactions.findFirst({
                where: and(
                    eq(postReactions.postId, postId),
                    eq(postReactions.accountId, accountId),
                ),
                columns: { id: true },
            });

            // Unlike: delete the reaction AND its notification. No new notification.
            if (existing) {
                await trx
                    .delete(postReactions)
                    .where(eq(postReactions.id, existing.id));

                await notificationService.removeReaction(
                    postId,
                    accountId,
                    trx,
                );

                return {
                    liked: false,
                    likeCount: await countLikes(trx, postId),
                };
            }

            // Like: insert the reaction and notify the author and tagged friends.
            const [reaction] = await trx
                .insert(postReactions)
                .values({ postId, accountId })
                .onConflictDoNothing()
                .returning({ id: postReactions.id });

            if (reaction) {
                const recipients = new Set<string>([
                    post.authorId,
                    ...(post.taggedUserIds ?? []),
                ]);
                recipients.delete(accountId);

                for (const recipientId of recipients) {
                    await notificationService.create(
                        {
                            recipientId,
                            actorId: accountId,
                            type: "reaction",
                            postId,
                        },
                        trx,
                    );
                }
            }

            return {
                liked: true,
                likeCount: await countLikes(trx, postId),
            };
        });

        // Invalidate the PostService Redis namespace (feed/post caches).
        await invalidatePostServiceCaches();

        return result;
    }
}

/* ============================================================
   COMMENT SERVICE — comment/reply notifications
   ============================================================ */

class CommentService {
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
                where: eq(posts.id, postId),
                columns: { id: true, authorId: true, taggedUserIds: true },
            });

            if (!post) throw new AppError("Post not found.", 404);

            let parentAuthorId: string | null = null;

            if (parentId) {
                const parent = await trx.query.comments.findFirst({
                    where: eq(comments.id, parentId),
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

            // Comment → notify post author. Reply → notify parent comment author.
            // Tagged friends get notified about new comments on the post too.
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
            } else {
                await notify(post.authorId, "comment");
            }

            for (const taggedId of post.taggedUserIds ?? []) {
                if (taggedId === post.authorId) continue;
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
                ),
                columns: { id: true, authorId: true },
            });

            if (!comment) throw new AppError("Comment not found.", 404);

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
            .where(
                and(
                    eq(comments.id, commentId),
                    eq(comments.postId, postId),
                ),
            )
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
            .where(
                and(
                    eq(comments.id, commentId),
                    eq(comments.postId, postId),
                ),
            )
            .limit(1);

        if (!comment) throw new AppError("Comment not found.", 404);
        if (comment.authorId !== accountId) {
            throw new AppError("Not authorized to delete this comment.", 403);
        }

        const subtreeRows = await db.execute(sql`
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

        const [deleted] = await db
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

        await invalidatePostServiceCaches();

        return { id: deleted.id, deletedCount };
    }
}

/* ============================================================
   FOLLOW SERVICE — follow notifies; unfollow removes it, sends none
   ============================================================ */

class FollowService {
    public async follow(followerId: string, followingId: string) {
        if (followerId === followingId) {
            throw new AppError("You cannot follow yourself.", 400);
        }

        const result = await db.transaction(async (trx) => {
            const target = await trx.query.accounts.findFirst({
                where: eq(accounts.id, followingId),
                columns: { id: true },
            });

            if (!target) throw new AppError("User not found.", 404);

            const [blockedRow] = await trx
                .select({ id: blocks.id })
                .from(blocks)
                .where(
                    or(
                        and(
                            eq(blocks.blockerId, followerId),
                            eq(blocks.blockedId, followingId),
                        ),
                        and(
                            eq(blocks.blockerId, followingId),
                            eq(blocks.blockedId, followerId),
                        ),
                    ),
                )
                .limit(1);

            if (blockedRow) {
                throw new AppError("You can't follow this user.", 403);
            }

            const [row] = await trx
                .insert(follows)
                .values({ followerId, followingId })
                .onConflictDoNothing()
                .returning({ id: follows.id });

            if (row) {
                await notificationService.create(
                    {
                        recipientId: followingId,
                        actorId: followerId,
                        type: "follow",
                    },
                    trx,
                );
            }

            return { following: true };
        });

        await invalidatePostServiceCaches();

        return { following: result.following };
    }

    public async unfollow(followerId: string, followingId: string) {
        const result = await db.transaction(async (trx) => {
            const [deleted] = await trx
                .delete(follows)
                .where(
                    and(
                        eq(follows.followerId, followerId),
                        eq(follows.followingId, followingId),
                    ),
                )
                .returning({ id: follows.id });

            if (deleted) {
                await notificationService.removeFollow(
                    followingId,
                    followerId,
                    trx,
                );
            }

            return { following: false };
        });

        await invalidatePostServiceCaches();

        return result;
    }
}

export const notificationService = new NotificationService();
export const reactionService = new ReactionService();
export const commentService = new CommentService();
export const followService = new FollowService();

export default notificationService;