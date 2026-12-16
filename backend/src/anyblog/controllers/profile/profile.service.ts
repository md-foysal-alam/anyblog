// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { eq } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts } from "../../models/schema.ts";
import type { UpdateProfileInput } from "../../types/types.ts";
import { invalidatePostServiceCaches } from "../post/post.service.ts";

// undefined = leave unchanged, null = clear, string = set (trimmed)
const clearable = (value: string | null | undefined) =>
    value === null ? null : value?.trim();

class ProfileService {
    public async updateProfile(accountId: string, input: UpdateProfileInput) {
        const now = new Date();

        const [updated] = await db
            .update(accounts)
            .set({
                displayName: clearable(input.displayName),
                bio: clearable(input.bio),
                avatarUrl: input.avatarUrl,
                websiteUrl: clearable(input.websiteUrl),
                twitterUrl: clearable(input.twitterUrl),
                githubUrl: clearable(input.githubUrl),
                linkedinUrl: clearable(input.linkedinUrl),
                updatedAt: now,
            })
            .where(eq(accounts.id, accountId))
            .returning();

        if (!updated) throw new AppError("Profile not found.", 404);

        // Author name/avatar are embedded in cached feeds and post views.
        await invalidatePostServiceCaches();

        return updated;
    }
}

export default new ProfileService();
