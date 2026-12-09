// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { and, eq, or, sql } from "drizzle-orm";
import appError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts, follows } from "../../models/schema.ts";
// ⚠️ REDIS: cache invalidation
import { clearCacheByPattern } from "../../middlewares/cacheResponse.ts";

class UserFollowService {
    private async findTarget(username: string) {
        const handle = String(username ?? "")
            .trim()
            .toLowerCase();
        if (!handle) throw new appError("Username is required.", 400);

        const [target] = await db
            .select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.username, handle))
            .limit(1);

        if (!target) throw new appError("User not found.", 404);
        return target;
    }

    private async state(targetId: string, viewerId: string) {
        const [row] = await db
            .select({
                followersCount: sql<number>`count(*) filter (where ${follows.followingId} = ${targetId})::int`,
                isFollowing: sql<boolean>`coalesce(bool_or(${follows.followerId} = ${viewerId} and ${follows.followingId} = ${targetId}), false)`,
                followsYou: sql<boolean>`coalesce(bool_or(${follows.followerId} = ${targetId} and ${follows.followingId} = ${viewerId}), false)`,
            })
            .from(follows)
            .where(
                or(
                    eq(follows.followingId, targetId),
                    and(
                        eq(follows.followerId, targetId),
                        eq(follows.followingId, viewerId),
                    ),
                ),
            );

        return {
            followersCount: row?.followersCount ?? 0,
            isFollowing: Boolean(row?.isFollowing),
            followsYou: Boolean(row?.followsYou),
        };
    }

    public async follow(username: string, viewerId: string) {
        const target = await this.findTarget(username);
        if (target.id === viewerId)
            throw new appError("You can't follow yourself.", 400);

        await db
            .insert(follows)
            .values({ followerId: viewerId, followingId: target.id })
            .onConflictDoNothing();

        // ⚠️ REDIS: isFollowing changed in feeds + on target's profile page.
        await clearCacheByPattern("feed:*");
        await clearCacheByPattern(`user:*:/${username}`);

        return this.state(target.id, viewerId);
    }

    public async unfollow(username: string, viewerId: string) {
        const target = await this.findTarget(username);
        if (target.id === viewerId)
            throw new appError("You can't unfollow yourself.", 400);

        await db
            .delete(follows)
            .where(
                and(
                    eq(follows.followerId, viewerId),
                    eq(follows.followingId, target.id),
                ),
            );

        // ⚠️ REDIS: same as follow.
        await clearCacheByPattern("feed:*");
        await clearCacheByPattern(`user:*:/${username}`);

        return this.state(target.id, viewerId);
    }
}

export default new UserFollowService();