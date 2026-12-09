// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { eq } from "drizzle-orm";
import appError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts } from "../../models/schema.ts";
import type { UpdateProfileInput } from "../../types/types.ts";
// ⚠️ REDIS: cache invalidation
import { clearCacheByPattern } from "../../middlewares/cacheResponse.ts";

class ProfileService {
    public async updateProfile(accountId: string, input: UpdateProfileInput) {
        const now = new Date();

        const [updated] = await db
            .update(accounts)
            .set({
                displayName: input.displayName?.trim(),
                bio: input.bio?.trim(),
                avatarUrl: input.avatarUrl,
                websiteUrl: input.websiteUrl?.trim(),
                twitterUrl: input.twitterUrl?.trim(),
                githubUrl: input.githubUrl?.trim(),
                linkedinUrl: input.linkedinUrl?.trim(),
                updatedAt: now,
            })
            .where(eq(accounts.id, accountId))
            .returning();

        if (!updated) throw new appError("Profile not found.", 404);

        // ⚠️ REDIS: displayName/avatar appear in feeds and user profile pages.
        // Use username now that we have the updated row.
        await clearCacheByPattern(`user:*:/${updated.username}`);
        await clearCacheByPattern("feed:*");

        return updated;
    }
}

export default new ProfileService();