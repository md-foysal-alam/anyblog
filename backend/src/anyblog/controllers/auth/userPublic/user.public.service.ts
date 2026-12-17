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

import { eq, and, or, sql, desc, inArray } from "drizzle-orm";
import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import {
    accounts,
    posts,
    follows,
    media,
    videos,
} from "../../../models/schema.ts";

class UserPublicService {
    public async getByUsername(username: string, currentUserId?: string) {
        const handle = String(username ?? "").trim();
        if (!handle) throw new AppError("Username is required.", 400);

        // Query 1: account. Signup stores usernames lowercase, so an exact match
        // on the lowercased handle uses the existing unique index on username.
        const [account] = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                websiteUrl: accounts.websiteUrl,
                twitterUrl: accounts.twitterUrl,
                githubUrl: accounts.githubUrl,
                linkedinUrl: accounts.linkedinUrl,
                createdAt: accounts.createdAt,
            })
            .from(accounts)
            .where(eq(accounts.username, handle.toLowerCase()))
            .limit(1);

        if (!account) throw new AppError("User not found.", 404);

        const isOwner = Boolean(currentUserId) && currentUserId === account.id;

        const visibleWhere = isOwner
            ? eq(posts.authorId, account.id)
            : and(
                  eq(posts.authorId, account.id),
                  eq(posts.status, "published"),
              );

        // Only a signed-in viewer looking at someone else has a relationship.
        const viewerId = currentUserId && !isOwner ? currentUserId : null;

        // Queries 2 and 3 run in parallel.
        const postsQuery = db
            .select({
                id: posts.id,
                title: posts.title,
                tags: posts.tags,
                slug: posts.slug,
                status: posts.status,
                publishedAt: posts.publishedAt,
                createdAt: posts.createdAt,
            })
            .from(posts)
            .where(visibleWhere)
            .orderBy(desc(posts.createdAt));

        // ONE query for follower count, following count and the viewer's relationship.
        const followsQuery = db
            .select({
                followersCount: sql<number>`count(*) filter (where ${follows.followingId} = ${account.id})::int`,
                followingCount: sql<number>`count(*) filter (where ${follows.followerId} = ${account.id})::int`,
                isFollowing: viewerId
                    ? sql<boolean>`coalesce(bool_or(${follows.followerId} = ${viewerId} and ${follows.followingId} = ${account.id}), false)`
                    : sql<boolean>`false`,
                followsYou: viewerId
                    ? sql<boolean>`coalesce(bool_or(${follows.followerId} = ${account.id} and ${follows.followingId} = ${viewerId}), false)`
                    : sql<boolean>`false`,
            })
            .from(follows)
            .where(
                or(
                    eq(follows.followingId, account.id),
                    eq(follows.followerId, account.id),
                ),
            );

        const [userPosts, [followRow]] = await Promise.all([
            postsQuery,
            followsQuery,
        ]);

        // Profile list thumbnails need the first media item of each post.
        const postIds = userPosts.map((post) => post.id);
        const [postMedia, postVideos] = postIds.length
            ? await Promise.all([
                  db
                      .select({
                          id: media.id,
                          postId: media.postId,
                          type: media.type,
                          url: media.url,
                          altText: media.altText,
                      })
                      .from(media)
                      .where(inArray(media.postId, postIds))
                      .orderBy(media.createdAt),
                  db
                      .select({
                          id: videos.id,
                          postId: videos.postId,
                          url: videos.url,
                          altText: videos.altText,
                      })
                      .from(videos)
                      .where(inArray(videos.postId, postIds))
                      .orderBy(videos.createdAt),
              ])
            : [[], []];

        const postsWithMedia = userPosts.map((post) => ({
            ...post,
            media: [
                ...postMedia.filter((item) => item.postId === post.id),
                ...postVideos
                    .filter((item) => item.postId === post.id)
                    .map((item) => ({ ...item, type: "video" as const })),
            ],
        }));

        const publishedPosts = userPosts.filter(
            (p) => p.status === "published",
        ).length;

        return {
            account,
            stats: {
                totalPosts: userPosts.length,
                publishedPosts,
                draftPosts: isOwner ? userPosts.length - publishedPosts : 0,
                followersCount: followRow?.followersCount ?? 0,
                followingCount: followRow?.followingCount ?? 0,
            },
            // How the signed-in viewer relates to this profile
            relationship: {
                isFollowing: Boolean(followRow?.isFollowing),
                followsYou: Boolean(followRow?.followsYou),
            },
            posts: postsWithMedia,
            isOwner,
        };
    }

    private async findAccount(username: string) {
        const handle = String(username ?? "").trim();
        if (!handle) throw new AppError("Username is required.", 400);

        const [account] = await db
            .select({ id: accounts.id, username: accounts.username })
            .from(accounts)
            .where(eq(accounts.username, handle.toLowerCase()))
            .limit(1);

        if (!account) throw new AppError("User not found.", 404);
        return account;
    }

    private async addViewerRelationship<T extends { id: string }>(
        rows: T[],
        viewerId?: string,
    ) {
        if (!viewerId || rows.length === 0) {
            return rows.map((row) => ({
                ...row,
                isFollowing: false,
                followsYou: false,
            }));
        }

        const ids = rows.map((row) => row.id);
        const [viewerFollowing, viewerFollowers] = await Promise.all([
            db
                .select({ followingId: follows.followingId })
                .from(follows)
                .where(
                    and(
                        eq(follows.followerId, viewerId),
                        inArray(follows.followingId, ids),
                    ),
                ),
            db
                .select({ followerId: follows.followerId })
                .from(follows)
                .where(
                    and(
                        eq(follows.followingId, viewerId),
                        inArray(follows.followerId, ids),
                    ),
                ),
        ]);

        const followingSet = new Set(
            viewerFollowing.map((row) => row.followingId),
        );
        const followsYouSet = new Set(
            viewerFollowers.map((row) => row.followerId),
        );

        return rows.map((row) => ({
            ...row,
            isFollowing: followingSet.has(row.id),
            followsYou: followsYouSet.has(row.id),
        }));
    }

    public async getFollowers(username: string, currentUserId?: string) {
        const account = await this.findAccount(username);

        const rows = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                since: follows.createdAt,
            })
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followerId))
            .where(eq(follows.followingId, account.id))
            .orderBy(desc(follows.createdAt))
            .limit(200);

        return {
            username: account.username,
            users: await this.addViewerRelationship(rows, currentUserId),
        };
    }

    public async getFollowing(username: string, currentUserId?: string) {
        const account = await this.findAccount(username);

        const rows = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                since: follows.createdAt,
            })
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followingId))
            .where(eq(follows.followerId, account.id))
            .orderBy(desc(follows.createdAt))
            .limit(200);

        return {
            username: account.username,
            users: await this.addViewerRelationship(rows, currentUserId),
        };
    }
}

export default new UserPublicService();
