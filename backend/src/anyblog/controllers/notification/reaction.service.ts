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
import { postReactions, posts } from "../../models/schema.ts";
import { notificationService, type Executor } from "./notification.service.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

const countLikes = async (executor: Executor, postId: string) => {
    const [{ count }] = await executor
        .select({ count: sql<number>`count(*)::int` })
        .from(postReactions)
        .where(eq(postReactions.postId, postId));
    return count;
};

/* ============================================================
   REACTION SERVICE — creates/removes the reaction notification
   and returns { liked, likeCount } (ReactButton reads both).
   ============================================================ */

export class ReactionService {
    public async toggle(postId: string, accountId: string) {
        const result = await db.transaction(async (trx) => {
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

export const reactionService = new ReactionService();
