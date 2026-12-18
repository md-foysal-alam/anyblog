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

import { and, eq, or } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts, blocks, follows } from "../../models/schema.ts";
import { notificationService } from "./notification.service.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

/* ============================================================
   FOLLOW SERVICE — follow notifies; unfollow removes it, sends none
   ============================================================ */

export class FollowService {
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

export const followService = new FollowService();
