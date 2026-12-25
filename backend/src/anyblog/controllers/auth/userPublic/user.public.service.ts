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
import {
    isBlockedBetween,
    notBlockedWith,
} from "../../../utils/blocking.ts";
import { db } from "../../../db/db.ts";
import {
    accounts,
    posts,
    follows,
    media,
    videos,
    communityGroups,
    communityGroupMembers,
} from "../../../models/schema.ts";

const MAX_PROFILE_POSTS = 200;

class UserPublicService {
    public async getByUsername(username: string, currentUserId?: string) {
        const handle = String(username ?? "").trim();
        if (!handle) throw new AppError("Username is required.", 400);

        const [account] = await db
            .select({
                id: accounts.id,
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
                createdAt: accounts.createdAt,
            })
            .from(accounts)
            .where(sql`lower(${accounts.username}) = ${handle.toLowerCase()}`)
            .limit(1);

        if (!account) throw new AppError("User not found.", 404);

        if (
            currentUserId &&
            currentUserId !== account.id &&
            (await isBlockedBetween(currentUserId, account.id))
        ) {
            throw new AppError("User not found.", 404);
        }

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
                coverUrl: posts.coverUrl,
                theme: posts.theme,
                tags: posts.tags,
                slug: posts.slug,
                status: posts.status,
                publishedAt: posts.publishedAt,
                createdAt: posts.createdAt,
            })
            .from(posts)
            .where(visibleWhere)
            .orderBy(desc(posts.createdAt))
            .limit(MAX_PROFILE_POSTS);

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

        const postCountQuery = db
            .select({
                totalPosts: sql<number>`count(*)::int`,
                publishedPosts: sql<number>`count(*) filter (where ${posts.status} = 'published')::int`,
                draftPosts: sql<number>`count(*) filter (where ${posts.status} = 'draft')::int`,
            })
            .from(posts)
            .where(eq(posts.authorId, account.id));

        const groupsQuery = db
            .select({
                id: communityGroups.id,
                name: communityGroups.name,
                slug: communityGroups.slug,
                coverUrl: communityGroups.coverUrl,
                privacy: communityGroups.privacy,
                category: communityGroups.category,
                role: communityGroupMembers.role,
                joinedAt: communityGroupMembers.joinedAt,
            })
            .from(communityGroupMembers)
            .innerJoin(
                communityGroups,
                eq(communityGroups.id, communityGroupMembers.groupId),
            )
            .where(
                and(
                    eq(communityGroupMembers.accountId, account.id),
                    eq(communityGroupMembers.status, "active"),
                ),
            )
            .orderBy(desc(communityGroupMembers.joinedAt))
            .limit(30);

        const [userPosts, [followRow], [countRow], memberGroups] =
            await Promise.all([
                postsQuery,
                followsQuery,
                postCountQuery,
                groupsQuery,
            ]);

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

        const publishedCount = Number(countRow?.publishedPosts) || 0;
        const canViewPhone =
            isOwner || account.showPhoneOnProfile === true;
        const canViewPersonalDetails =
            isOwner || account.showPersonalDetailsOnProfile === true;

        return {
            account: {
                ...account,
                phoneNumber: canViewPhone ? account.phoneNumber : null,
                ...(canViewPersonalDetails
                    ? {}
                    : {
                          currentCity: null,
                          hometown: null,
                          workplace: null,
                          education: null,
                          relationshipStatus: null,
                          birthday: null,
                          gender: null,
                          languages: null,
                          interests: null,
                      }),
            },
            stats: {
                totalPosts: isOwner
                    ? Number(countRow?.totalPosts) || 0
                    : publishedCount,
                publishedPosts: publishedCount,
                draftPosts: isOwner
                    ? Number(countRow?.draftPosts) || 0
                    : 0,
                followersCount: followRow?.followersCount ?? 0,
                followingCount: followRow?.followingCount ?? 0,
            },
            relationship: {
                isFollowing: Boolean(followRow?.isFollowing),
                followsYou: Boolean(followRow?.followsYou),
            },
            posts: postsWithMedia,
            groups:
                isOwner || account.showGroupsOnProfile !== false
                    ? memberGroups
                    : [],
            showGroupsOnProfile: account.showGroupsOnProfile !== false,
            isOwner,
        };
    }

    private async findAccount(username: string) {
        const handle = String(username ?? "").trim();
        if (!handle) throw new AppError("Username is required.", 400);

        const [account] = await db
            .select({ id: accounts.id, username: accounts.username })
            .from(accounts)
            .where(sql`lower(${accounts.username}) = ${handle.toLowerCase()}`)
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
        if (
            currentUserId &&
            currentUserId !== account.id &&
            (await isBlockedBetween(currentUserId, account.id))
        ) {
            throw new AppError("User not found.", 404);
        }

        const conditions = [eq(follows.followingId, account.id)];
        if (currentUserId) {
            conditions.push(notBlockedWith(currentUserId, accounts.id));
        }
        const rows = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                bloodGroup: accounts.bloodGroup,
                since: follows.createdAt,
            })
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followerId))
            .where(and(...conditions))
            .orderBy(desc(follows.createdAt))
            .limit(200);

        return {
            username: account.username,
            users: await this.addViewerRelationship(rows, currentUserId),
        };
    }

    public async getFollowing(username: string, currentUserId?: string) {
        const account = await this.findAccount(username);
        if (
            currentUserId &&
            currentUserId !== account.id &&
            (await isBlockedBetween(currentUserId, account.id))
        ) {
            throw new AppError("User not found.", 404);
        }

        const conditions = [eq(follows.followerId, account.id)];
        if (currentUserId) {
            conditions.push(notBlockedWith(currentUserId, accounts.id));
        }
        const rows = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                bloodGroup: accounts.bloodGroup,
                since: follows.createdAt,
            })
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followingId))
            .where(and(...conditions))
            .orderBy(desc(follows.createdAt))
            .limit(200);

        return {
            username: account.username,
            users: await this.addViewerRelationship(rows, currentUserId),
        };
    }
}

export default new UserPublicService();
