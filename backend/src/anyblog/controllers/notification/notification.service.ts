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

import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { db } from "../../db/db.ts";
import { notifications } from "../../models/schema.ts";

export type Executor =
    typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type NotificationType =
    | "reaction"
    | "comment"
    | "reply"
    | "follow"
    | "tag"
    | "reel_reaction"
    | "reel_comment"
    | "group_invite"
    | "group_join_request"
    | "group_request_approved"
    | "group_post_pending"
    | "group_post_approved";

type CreateNotificationInput = {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string | null;
    commentId?: string | null;
    groupId?: string | null;
    reelId?: string | null;
    reelCommentId?: string | null;
};

type ListOptions = {
    limit?: number;
    before?: string;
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
        throw new AppError("Invalid notification cursor.", 400);
    }
}

/* ============================================================
   NOTIFICATION SERVICE — no cache invalidation needed
   (notifications endpoint is not cached)
   ============================================================ */

export class NotificationService {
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
                groupId: input.groupId ?? null,
                reelId: input.reelId ?? null,
                reelCommentId: input.reelCommentId ?? null,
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

    public async removeReelReaction(
        reelId: string,
        actorId: string,
        reelCommentId: string | null = null,
        executor: Executor = db,
    ) {
        const conditions = [
            eq(notifications.type, "reel_reaction"),
            eq(notifications.reelId, reelId),
            eq(notifications.actorId, actorId),
        ];
        if (reelCommentId) {
            conditions.push(eq(notifications.reelCommentId, reelCommentId));
        } else {
            conditions.push(isNull(notifications.reelCommentId));
        }
        await executor
            .delete(notifications)
            .where(and(...conditions));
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
        const conditions = [
            eq(notifications.recipientId, recipientId),
            notBlockedWith(recipientId, notifications.actorId),
        ];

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
                group: {
                    columns: {
                        id: true,
                        name: true,
                        slug: true,
                        coverUrl: true,
                    },
                },
                reel: {
                    columns: {
                        id: true,
                        caption: true,
                        thumbnailUrl: true,
                        videoUrl: true,
                    },
                },
                reelComment: {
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
            group: row.group
                ? {
                      id: row.group.id,
                      name: row.group.name,
                      slug: row.group.slug,
                      coverUrl: row.group.coverUrl,
                  }
                : null,
            reel: row.reel
                ? {
                      id: row.reel.id,
                      caption: row.reel.caption,
                      thumbnailUrl: row.reel.thumbnailUrl,
                      videoUrl: row.reel.videoUrl,
                  }
                : null,
            reelComment: row.reelComment
                ? {
                      id: row.reelComment.id,
                      preview: row.reelComment.content.slice(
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
                    notBlockedWith(recipientId, notifications.actorId),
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
                    notBlockedWith(recipientId, notifications.actorId),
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
                    notBlockedWith(recipientId, notifications.actorId),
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
                    notBlockedWith(recipientId, notifications.actorId),
                ),
            )
            .returning({ id: notifications.id });

        if (!deleted) throw new AppError("Notification not found.", 404);
        return { id: deleted.id };
    }
}

export const notificationService = new NotificationService();

export default notificationService;
