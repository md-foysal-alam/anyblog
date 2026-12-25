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

import { eq, sql, desc } from "drizzle-orm";
import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { accounts, posts } from "../../../models/schema.ts";

const MAX_ACCOUNT_POSTS = 200;

class AuthMe {
    public async AuthMe(accountId: string) {
        if (!accountId) throw new AppError("Unauthorized.", 401);

        const [account] = await db
            .select({
                id: accounts.id,
                email: accounts.email,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                coverUrl: accounts.coverUrl,
                bio: accounts.bio,
                currentCity: accounts.currentCity,
                hometown: accounts.hometown,
                workplace: accounts.workplace,
                education: accounts.education,
                relationshipStatus: accounts.relationshipStatus,
                birthday: accounts.birthday,
                gender: accounts.gender,
                languages: accounts.languages,
                interests: accounts.interests,
                showPersonalDetailsOnProfile: accounts.showPersonalDetailsOnProfile,
                phoneNumber: accounts.phoneNumber,
                showPhoneOnProfile: accounts.showPhoneOnProfile,
                websiteUrl: accounts.websiteUrl,
                twitterUrl: accounts.twitterUrl,
                facebookUrl: accounts.facebookUrl,
                githubUrl: accounts.githubUrl,
                linkedinUrl: accounts.linkedinUrl,
                bloodGroup: accounts.bloodGroup,
                showGroupsOnProfile: accounts.showGroupsOnProfile,

                emailVerified: accounts.emailVerified,
                role: accounts.role,
                createdAt: accounts.createdAt,
            })
            .from(accounts)
            .where(eq(accounts.id, accountId))
            .limit(1);

        if (!account) throw new AppError("Account not found.", 404);

        const [stats] = await db
            .select({
                totalPosts: sql<number>`count(*)::int`,
                publishedPosts: sql<number>`count(*) filter (where ${posts.status} = 'published')::int`,
                draftPosts: sql<number>`count(*) filter (where ${posts.status} = 'draft')::int`,
            })
            .from(posts)
            .where(eq(posts.authorId, account.id));

        const userPosts = await db
            .select({
                id: posts.id,
                title: posts.title,
                theme: posts.theme,
                tags: posts.tags,
                status: posts.status,
                publishedAt: posts.publishedAt,
                createdAt: posts.createdAt,
            })
            .from(posts)
            .where(eq(posts.authorId, account.id))
            .orderBy(desc(posts.createdAt))
            .limit(MAX_ACCOUNT_POSTS);

        return {
            account,
            stats,
            posts: userPosts,
        };
    }
}
export default new AuthMe();
