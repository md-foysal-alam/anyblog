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

import { and, desc, eq, or, sql } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    blocks,
    follows,
    notifications,
    posts,
} from "../../models/schema.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const assertUserId = (value: string): string => {
    if (!UUID_PATTERN.test(value)) {
        throw new AppError("User not found.", 404);
    }
    return value;
};

class BlockService {
    public async listBlocked(blockerId: string) {
        const users = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                blockedAt: blocks.createdAt,
            })
            .from(blocks)
            .innerJoin(accounts, eq(accounts.id, blocks.blockedId))
            .where(eq(blocks.blockerId, blockerId))
            .orderBy(desc(blocks.createdAt));

        return { users };
    }

    public async block(blockerId: string, blockedId: string) {
        if (blockerId === blockedId) {
            throw new AppError("You cannot block yourself.", 400);
        }

        assertUserId(blockedId);

        const target = await db.query.accounts.findFirst({
            where: eq(accounts.id, blockedId),
            columns: { id: true },
        });

        if (!target) throw new AppError("User not found.", 404);

        await db.transaction(async (trx) => {
            await trx
                .insert(blocks)
                .values({ blockerId, blockedId })
                .onConflictDoNothing();

            await trx
                .delete(follows)
                .where(
                    or(
                        and(
                            eq(follows.followerId, blockerId),
                            eq(follows.followingId, blockedId),
                        ),
                        and(
                            eq(follows.followerId, blockedId),
                            eq(follows.followingId, blockerId),
                        ),
                    ),
                );

            await trx
                .delete(notifications)
                .where(
                    or(
                        and(
                            eq(notifications.recipientId, blockerId),
                            eq(notifications.actorId, blockedId),
                        ),
                        and(
                            eq(notifications.recipientId, blockedId),
                            eq(notifications.actorId, blockerId),
                        ),
                    ),
                );

            // Remove the block relationship from tagged-user arrays so neither
            // side keeps exposing the other through existing posts.
            await trx
                .update(posts)
                .set({
                    taggedUserIds: sql`array_remove(${posts.taggedUserIds}, ${blockedId}::uuid)`,
                })
                .where(eq(posts.authorId, blockerId));
            await trx
                .update(posts)
                .set({
                    taggedUserIds: sql`array_remove(${posts.taggedUserIds}, ${blockerId}::uuid)`,
                })
                .where(eq(posts.authorId, blockedId));
        });

        await invalidatePostServiceCaches();

        return { blocked: true, userId: blockedId };
    }

    public async unblock(blockerId: string, blockedId: string) {
        assertUserId(blockedId);

        await db
            .delete(blocks)
            .where(
                and(
                    eq(blocks.blockerId, blockerId),
                    eq(blocks.blockedId, blockedId),
                ),
            );

        await invalidatePostServiceCaches();

        return { blocked: false, userId: blockedId };
    }
}

export default new BlockService();
