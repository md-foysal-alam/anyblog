// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { eq } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts } from "../../models/schema.ts";
import type { UpdateProfileInput } from "../../types/types.ts";
import { deleteUnusedCloudinaryAssets } from "../post/post.service.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

const MAX_DISPLAY_NAME = 80;
const MAX_BIO = 1000;
const MAX_PROFILE_URL = 500;

// undefined = leave unchanged, null = clear, string = set (trimmed)
const clearable = (
    value: unknown,
    field: string,
    maxLength: number,
): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== "string") {
        throw new AppError(`${field} must be a string or null.`, 400);
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        throw new AppError(
            `${field} can be at most ${maxLength} characters.`,
            400,
        );
    }
    return trimmed;
};

const clearableUrl = (
    value: unknown,
    field: string,
): string | null | undefined => {
    const trimmed = clearable(value, field, MAX_PROFILE_URL);
    if (trimmed === undefined) return undefined;
    if (trimmed === null || trimmed === "") return null;
    try {
        const url = new URL(trimmed);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            throw new Error("bad protocol");
        }
    } catch {
        throw new AppError(`${field} must be a valid http(s) URL.`, 400);
    }
    return trimmed;
};

class ProfileService {
    public async updateProfile(accountId: string, input: UpdateProfileInput) {
        const now = new Date();
        const [existing] = await db
            .select({ avatarUrl: accounts.avatarUrl })
            .from(accounts)
            .where(eq(accounts.id, accountId))
            .limit(1);

        if (!existing) throw new AppError("Profile not found.", 404);

        const nextAvatarUrl = clearableUrl(input.avatarUrl, "avatarUrl");
        const [updated] = await db
            .update(accounts)
            .set({
                displayName: clearable(
                    input.displayName,
                    "displayName",
                    MAX_DISPLAY_NAME,
                ),
                bio: clearable(input.bio, "bio", MAX_BIO),
                avatarUrl: nextAvatarUrl,
                websiteUrl: clearableUrl(input.websiteUrl, "websiteUrl"),
                twitterUrl: clearableUrl(input.twitterUrl, "twitterUrl"),
                githubUrl: clearableUrl(input.githubUrl, "githubUrl"),
                linkedinUrl: clearableUrl(input.linkedinUrl, "linkedinUrl"),
                updatedAt: now,
            })
            .where(eq(accounts.id, accountId))
            .returning();

        if (!updated) throw new AppError("Profile not found.", 404);

        // Author name/avatar are embedded in cached feeds and post views.
        await invalidatePostServiceCaches();

        if (
            existing.avatarUrl &&
            existing.avatarUrl !== updated.avatarUrl
        ) {
            await deleteUnusedCloudinaryAssets(
                [existing.avatarUrl],
                accountId,
            );
        }

        return updated;
    }
}

export default new ProfileService();
