// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import {
    and,
    desc,
    eq,
    isNull,
    lt,
    or,
    sql,
} from "drizzle-orm";
import appError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    comments,
    follows,
    notifications,
    postReactions,
    posts,
} from "../../models/schema.ts";
// ⚠️ REDIS: cache invalidation
import { clearCacheByPattern } from "../../middlewares/cacheResponse.ts";
import { invalidatePostServiceCaches } from "../post/post.service.ts";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type NotificationType = "reaction" | "comment" | "reply" | "follow";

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
        throw new appError("Invalid notification cursor.", 400);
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
                    eq(notifications.postId, postId),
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

        if (!updated) throw new appError("Notification not found.", 404);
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

        if (!deleted) throw new appError("Notification not found.", 404);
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

class ReactionService {
    public async toggle(postId: string, accountId: string) {
        const result = await db.transaction(async (trx) => {
            const post = await trx.query.posts.findFirst({
                where: eq(posts.id, postId),
                columns: { id: true, authorId: true },
            });

            if (!post) throw new appError("Post not found.", 404);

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

            // Like: insert the reaction and notify the post author.
            const [reaction] = await trx
                .insert(postReactions)
                .values({ postId, accountId })
                .onConflictDoNothing()
                .returning({ id: postReactions.id });

            if (reaction) {
                await notificationService.create(
                    {
                        recipientId: post.authorId,
                        actorId: accountId,
                        type: "reaction",
                        postId,
                    },
                    trx,
                );
            }

            return {
                liked: true,
                likeCount: await countLikes(trx, postId),
            };
        });

        // Invalidate the actual PostService Redis namespace as well as any
        // responses cached by the generic cacheResponse middleware.
        await invalidatePostServiceCaches();
        await clearCacheByPattern("post:*");
        await clearCacheByPattern("feed:*");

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

        if (!content) throw new appError("Comment cannot be empty.", 400);

        const comment = await db.transaction(async (trx) => {
            const post = await trx.query.posts.findFirst({
                where: eq(posts.id, postId),
                columns: { id: true, authorId: true },
            });

            if (!post) throw new appError("Post not found.", 404);

            let parentAuthorId: string | null = null;

            if (parentId) {
                const parent = await trx.query.comments.findFirst({
                    where: eq(comments.id, parentId),
                    columns: { id: true, postId: true, authorId: true },
                });

                if (!parent || parent.postId !== postId) {
                    throw new appError("Parent comment not found.", 404);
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

            if (!row) throw new appError("Could not create comment.", 500);

            // Comment → notify post author. Reply → notify parent comment author.
            const recipientId = parentId ? parentAuthorId : post.authorId;
            if (recipientId) {
                await notificationService.create(
                    {
                        recipientId,
                        actorId: accountId,
                        type: parentId ? "reply" : "comment",
                        postId,
                        commentId: row.id,
                    },
                    trx,
                );
            }

            return row;
        });

        await invalidatePostServiceCaches();
        await clearCacheByPattern("post:*");

        return comment;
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

        if (!comment) throw new appError("Comment not found.", 404);
        if (comment.authorId !== accountId) {
            throw new appError("Not authorized to delete this comment.", 403);
        }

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

        if (!deleted) throw new appError("Comment not found.", 404);

        await invalidatePostServiceCaches();
        await clearCacheByPattern("post:*");

        return { id: deleted.id };
    }
}

/* ============================================================
   FOLLOW SERVICE — follow notifies; unfollow removes it, sends none
   ============================================================ */

class FollowService {
    public async follow(followerId: string, followingId: string) {
        if (followerId === followingId) {
            throw new appError("You cannot follow yourself.", 400);
        }

        const result = await db.transaction(async (trx) => {
            const target = await trx.query.accounts.findFirst({
                where: eq(accounts.id, followingId),
                columns: { id: true, username: true },
            });

            if (!target) throw new appError("User not found.", 404);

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

            return { following: true, targetUsername: target.username };
        });

        await invalidatePostServiceCaches();
        await clearCacheByPattern("feed:*");
        await clearCacheByPattern(`user:*:/${result.targetUsername}`);

        return { following: result.following };
    }

    public async unfollow(followerId: string, followingId: string) {
        const [target] = await db
            .select({ username: accounts.username })
            .from(accounts)
            .where(eq(accounts.id, followingId))
            .limit(1);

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
        await clearCacheByPattern("feed:*");
        if (target?.username) {
            await clearCacheByPattern(`user:*:/${target.username}`);
        }

        return result;
    }
}

export const notificationService = new NotificationService();
export const reactionService = new ReactionService();
export const commentService = new CommentService();
export const followService = new FollowService();

export default notificationService;