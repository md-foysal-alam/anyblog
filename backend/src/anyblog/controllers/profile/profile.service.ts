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

import { eq, sql } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { accounts } from "../../models/schema.ts";
import type { UpdateProfileInput } from "../../types/types.ts";
import {
    BLOOD_GROUP_VALUES,
    isValidPhoneNumber,
} from "../../schemas/api.schemas.ts";
import {
    isReservedUsername,
    normalizeUsername,
    RESERVED_USERNAME_MESSAGE,
    USERNAME_ERROR_MESSAGE,
    USERNAME_RE,
} from "../../utils/username.ts";
import { deleteUnusedCloudinaryAssets } from "../post/post.service.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";

const MAX_DISPLAY_NAME = 80;
const MAX_BIO = 1000;
const MAX_PROFILE_URL = 500;
const MAX_PHONE_NUMBER = 24;
const BLOOD_GROUP_SET = new Set<string>(BLOOD_GROUP_VALUES);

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

// undefined = leave unchanged, null/empty = clear, valid group = set (normalized)
const resolveBloodGroup = (value: unknown): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== "string") {
        throw new AppError("bloodGroup must be a string or null.", 400);
    }
    const normalized = value.trim().toUpperCase();
    if (!normalized) return null;
    if (!BLOOD_GROUP_SET.has(normalized)) {
        throw new AppError(
            `bloodGroup must be one of: ${BLOOD_GROUP_VALUES.join(", ")}.`,
            400,
        );
    }
    return normalized;
};

// undefined = leave unchanged, null/empty = clear, valid phone = set (trimmed)
const resolvePhoneNumber = (value: unknown): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== "string") {
        throw new AppError("phoneNumber must be a string or null.", 400);
    }
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.length > MAX_PHONE_NUMBER || !isValidPhoneNumber(trimmed)) {
        throw new AppError(
            "Enter a valid mobile number (6–15 digits).",
            400,
        );
    }
    return trimmed;
};

class ProfileService {
    public async updateProfile(accountId: string, input: UpdateProfileInput) {
        const now = new Date();
        const [existing] = await db
            .select({
                username: accounts.username,
                avatarUrl: accounts.avatarUrl,
                coverUrl: accounts.coverUrl,
            })
            .from(accounts)
            .where(eq(accounts.id, accountId))
            .limit(1);

        if (!existing) throw new AppError("Profile not found.", 404);

        let nextUsername: string | undefined;
        if (input.username !== undefined) {
            if (typeof input.username !== "string") {
                throw new AppError("username must be a string.", 400);
            }
            const normalized = normalizeUsername(input.username);
            if (!USERNAME_RE.test(normalized)) {
                throw new AppError(USERNAME_ERROR_MESSAGE, 400);
            }
            if (isReservedUsername(normalized)) {
                throw new AppError(RESERVED_USERNAME_MESSAGE, 400);
            }
            if (normalized !== existing.username) {
                const [conflict] = await db
                    .select({ id: accounts.id })
                    .from(accounts)
                    .where(
                        sql`lower(${accounts.username}) = ${normalized.toLowerCase()}`,
                    )
                    .limit(1);

                if (conflict) {
                    throw new AppError("Username already taken.", 409);
                }
            }
            nextUsername = normalized;
        }

        const nextAvatarUrl = clearableUrl(input.avatarUrl, "avatarUrl");
        const nextCoverUrl = input.removeCover
            ? null
            : clearableUrl(input.coverUrl, "coverUrl");
        const nextPhoneNumber = resolvePhoneNumber(input.phoneNumber);
        let updated: typeof accounts.$inferSelect | undefined;
        try {
            [updated] = await db
                .update(accounts)
                .set({
                    username: nextUsername,
                    displayName: clearable(
                        input.displayName,
                        "displayName",
                        MAX_DISPLAY_NAME,
                    ),
                    bio: clearable(input.bio, "bio", MAX_BIO),
                    currentCity: clearable(input.currentCity, "currentCity", 120),
                    hometown: clearable(input.hometown, "hometown", 120),
                    workplace: clearable(input.workplace, "workplace", 160),
                    education: clearable(input.education, "education", 200),
                    relationshipStatus: clearable(input.relationshipStatus, "relationshipStatus", 80),
                    birthday: clearable(input.birthday, "birthday", 10),
                    gender: clearable(input.gender, "gender", 80),
                    languages: clearable(input.languages, "languages", 300),
                    interests: clearable(input.interests, "interests", 500),
                    showPersonalDetailsOnProfile: input.showPersonalDetailsOnProfile,
                    avatarUrl: nextAvatarUrl,
                    coverUrl: nextCoverUrl,
                    phoneNumber: nextPhoneNumber,
                    showPhoneOnProfile: input.showPhoneOnProfile,
                    websiteUrl: clearableUrl(input.websiteUrl, "websiteUrl"),
                    twitterUrl: clearableUrl(input.twitterUrl, "twitterUrl"),
                    facebookUrl: clearableUrl(input.facebookUrl, "facebookUrl"),
                    githubUrl: clearableUrl(input.githubUrl, "githubUrl"),
                    linkedinUrl: clearableUrl(input.linkedinUrl, "linkedinUrl"),
                    bloodGroup: resolveBloodGroup(input.bloodGroup),
                    showGroupsOnProfile: input.showGroupsOnProfile,
                    updatedAt: now,
                })
                .where(eq(accounts.id, accountId))
                .returning();
        } catch (error: any) {
            if (error?.code === "23505") {
                throw new AppError("Username already taken.", 409);
            }
            throw error;
        }

        if (!updated) throw new AppError("Profile not found.", 404);

        // Author name/avatar are embedded in cached feeds and post views.
        await invalidatePostServiceCaches();

        const removedAssets: string[] = [];
        if (existing.avatarUrl && existing.avatarUrl !== updated.avatarUrl) {
            removedAssets.push(existing.avatarUrl);
        }
        if (existing.coverUrl && existing.coverUrl !== updated.coverUrl) {
            removedAssets.push(existing.coverUrl);
        }
        if (removedAssets.length > 0) {
            await deleteUnusedCloudinaryAssets(removedAssets, accountId);
        }

        return updated;
    }
}

export default new ProfileService();
