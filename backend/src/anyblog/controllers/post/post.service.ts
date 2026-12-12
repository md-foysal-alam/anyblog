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

import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import appError from "../../utils/appError.ts";
import { createPostSlug } from "../../utils/postSlug.ts";
import { db } from "../../db/db.ts";
import { redisClient, isRedisReady } from "../../db/redis.ts";
import {
    accounts,
    follows,
    media,
    postVotes,
    posts,
    videos,
} from "../../models/schema.ts";
import type { CreatePostInput, UpdatePostInput } from "../../types/types.ts";

type UpdatePostWithImage = UpdatePostInput & {
    removeImage?: boolean;
};

type VoteDirection = "upvote" | "downvote";
const MAX_POST_IMAGES = 10;
const MAX_POST_VIDEOS = 5;

const mergePostVideos = <
    T extends {
        media: (typeof media.$inferSelect)[];
        videos: (typeof videos.$inferSelect)[];
    },
>(
    post: T,
) => ({
    ...post,
    media: [
        ...post.media,
        ...post.videos.map((video) => ({ ...video, type: "video" as const })),
    ],
});

const isNonEmptyUrl = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;

const resolveImageUrls = (
    imageUrls: unknown,
    legacyImageUrl?: unknown,
): string[] => {
    const value =
        imageUrls !== undefined
            ? imageUrls
            : legacyImageUrl == null || legacyImageUrl === ""
              ? []
              : [legacyImageUrl];

    if (!Array.isArray(value) || !value.every(isNonEmptyUrl)) {
        throw new appError("Image URLs must be a list of non-empty strings.", 400);
    }

    if (value.length > MAX_POST_IMAGES) {
        throw new appError(
            `A post can have at most ${MAX_POST_IMAGES} images.`,
            400,
        );
    }

    return value.map((url) => url.trim());
};

const resolveVideoUrls = (videoUrls: unknown): string[] => {
    const value = videoUrls === undefined ? [] : videoUrls;

    if (!Array.isArray(value) || !value.every(isNonEmptyUrl)) {
        throw new appError("Video URLs must be a list of non-empty strings.", 400);
    }

    if (value.length > MAX_POST_VIDEOS) {
        throw new appError(
            `A post can have at most ${MAX_POST_VIDEOS} videos.`,
            400,
        );
    }

    return value.map((url) => url.trim());
};

const voteExtras = (accountId?: string) => ({
    voteCount: sql<number>`(
      select coalesce(sum(
        case when "post_votes"."direction" = 'upvote' then 1 else -1 end
      ), 0)::int
      from "post_votes"
      where "post_votes"."post_id" = "posts"."id"
    )`.as("vote_count"),
    myVote: accountId
        ? sql<VoteDirection | null>`(
          select "post_votes"."direction"
          from "post_votes"
          where "post_votes"."post_id" = "posts"."id"
            and "post_votes"."account_id" = ${accountId}
          limit 1
        )`.as("my_vote")
        : sql<VoteDirection | null>`null`.as("my_vote"),
});

// Counts and per-viewer flags shared by every post query.
const postExtras = (currentUserId?: string) => ({
    commentCount: sql<number>`(
      select count(*)::int
      from "comments"
      where "comments"."post_id" = "posts"."id"
    )`.as("comment_count"),

    likeCount: sql<number>`(
      select count(*)::int
      from "post_reactions"
      where "post_reactions"."post_id" = "posts"."id"
    )`.as("like_count"),

    likedByMe: currentUserId
        ? sql<boolean>`exists(
          select 1
          from "post_reactions"
          where "post_reactions"."post_id" = "posts"."id"
            and "post_reactions"."account_id" = ${currentUserId}
        )`.as("liked_by_me")
        : sql<boolean>`false`.as("liked_by_me"),

    ...voteExtras(currentUserId),
});

const publicAuthorColumns = {
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
} as const;

// Redis cache configuration. Viewer IDs are part of cache keys because
// post responses contain viewer-specific fields such as likedByMe, myVote,
// and author.isFollowing. This also prevents drafts from leaking to other users.
const POST_CACHE_PREFIX = "post-service";
const FEED_CACHE_TTL_SECONDS = 20;
const POST_CACHE_TTL_SECONDS = 60;

const cacheViewer = (currentUserId?: string) =>
    encodeURIComponent(currentUserId ?? "anon");

async function getPostCache<T>(key: string): Promise<T | null> {
    if (!redisClient || !isRedisReady()) return null;

    try {
        const cached = await redisClient.get(key);
        return cached ? (JSON.parse(cached) as T) : null;
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Read Error:",
            (error as Error).message,
        );
        return null;
    }
}

async function setPostCache<T>(
    key: string,
    value: T,
    ttlSeconds: number,
): Promise<void> {
    if (!redisClient || !isRedisReady()) return;

    try {
        await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Write Error:",
            (error as Error).message,
        );
    }
}

async function getOrSetPostCache<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
): Promise<T> {
    const cached = await getPostCache<T>(key);
    if (cached !== null) return cached;

    const value = await loader();
    await setPostCache(key, value, ttlSeconds);
    return value;
}

async function clearPostCachePattern(pattern: string): Promise<void> {
    if (!redisClient || !isRedisReady()) return;

    let cursor = "0";
    try {
        do {
            const reply = await redisClient.scan(cursor, {
                MATCH: `${POST_CACHE_PREFIX}:${pattern}`,
                COUNT: 500,
            });
            cursor = reply.cursor;

            if (reply.keys.length > 0) {
                await redisClient.del(reply.keys);
            }
        } while (cursor !== "0");
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Invalidation Error:",
            (error as Error).message,
        );
    }
}

/**
 * Clear cached feed and post responses.
 * Exported so comment, reaction, and follow services can invalidate
 * post responses when their changes affect displayed post extras.
 */
export async function invalidatePostServiceCaches(): Promise<void> {
    await clearPostCachePattern("*");
}

class PostService {
    public async createPost(authorId: string, input: CreatePostInput) {
        const title = String(input.title ?? "").trim();
        const content = String(input.content ?? "").trim();
        const status = input.status === "published" ? "published" : "draft";
        const imageUrls = resolveImageUrls(input.imageUrls, input.imageUrl);
        const videoUrls = resolveVideoUrls(input.videoUrls);

        const now = new Date();
        const publishedAt = status === "published" ? now : null;
        const slug = createPostSlug(title);

        const post = await db.transaction(async (tx) => {
            const [post] = await tx
                .insert(posts)
                .values({
                    authorId,
                    title,
                    content,
                    slug,
                    status,
                    publishedAt,
                    createdAt: now,
                    updatedAt: now,
                })
                .returning();

            if (imageUrls.length > 0) {
                await tx.insert(media).values(
                    imageUrls.map((url) => ({
                        postId: post.id,
                        type: "photo" as const,
                        url,
                    })),
                );
            }

            if (videoUrls.length > 0) {
                await tx.insert(videos).values(
                    videoUrls.map((url) => ({
                        postId: post.id,
                        url,
                    })),
                );
            }

            return post;
        });

        await invalidatePostServiceCaches();
        return post;
    }

    public async updatePost(
        postId: string,
        authorId: string,
        input: UpdatePostWithImage,
    ) {
        const existing = await db.query.posts.findFirst({
            where: eq(posts.id, postId),
        });

        if (!existing) {
            throw new appError("Post not found.", 404);
        }

        if (existing.authorId !== authorId) {
            throw new appError("Not authorized to edit this post.", 403);
        }

        if (
            input.imageUrls !== undefined &&
            (input.imageUrl !== undefined || input.removeImage)
        ) {
            throw new appError(
                "Use either imageUrls or the legacy image fields, not both.",
                400,
            );
        }
        if (input.imageUrl !== undefined && input.removeImage) {
            throw new appError(
                "A post image cannot be replaced and removed at the same time.",
                400,
            );
        }

        const imageUrls = resolveImageUrls(input.imageUrls, input.imageUrl);
        const videoUrls = resolveVideoUrls(input.videoUrls);
        const now = new Date();
        const patch: Record<string, unknown> = { updatedAt: now };
        if (input.title !== undefined) {
            const title = String(input.title).trim();
            if (!title) {
                throw new appError("Title cannot be empty.", 400);
            }
            patch.title = title;
        }

        if (input.content !== undefined) {
            patch.content = String(input.content).trim();
        }

        if (input.status === "draft" || input.status === "published") {
            patch.status = input.status;
            if (input.status === "published" && !existing.publishedAt) {
                patch.publishedAt = now;
            }
        }

        const updated = await db.transaction(async (tx) => {
            const [updated] = await tx
                .update(posts)
                .set(patch)
                .where(eq(posts.id, postId))
                .returning();

            if (
                input.imageUrls !== undefined ||
                input.removeImage ||
                input.imageUrl
            ) {
                await tx
                    .delete(media)
                    .where(
                        and(
                            eq(media.postId, postId),
                            eq(media.type, "photo"),
                        ),
                    );

                if (imageUrls.length > 0) {
                    await tx.insert(media).values(
                        imageUrls.map((url) => ({
                            postId,
                            type: "photo" as const,
                            url,
                        })),
                    );
                }
            }

            if (input.videoUrls !== undefined) {
                await tx.delete(videos).where(eq(videos.postId, postId));

                if (videoUrls.length > 0) {
                    await tx.insert(videos).values(
                        videoUrls.map((url) => ({
                            postId,
                            url,
                        })),
                    );
                }
            }

            return updated;
        });

        await invalidatePostServiceCaches();
        return updated;
    }

    public async deletePost(postId: string, authorId: string) {
        const [existing] = await db
            .select({ id: posts.id, authorId: posts.authorId })
            .from(posts)
            .where(eq(posts.id, postId))
            .limit(1);

        if (!existing) {
            throw new appError("Post not found.", 404);
        }

        if (existing.authorId !== authorId) {
            throw new appError("Not authorized to delete this post.", 403);
        }

        // Related media, comments, and reactions are removed by ON DELETE CASCADE.
        await db.delete(posts).where(eq(posts.id, postId));
        await invalidatePostServiceCaches();
        return { id: postId };
    }

    public async getFeed(currentUserId?: string) {
        const cacheKey = `${POST_CACHE_PREFIX}:feed:${cacheViewer(currentUserId)}`;

        return getOrSetPostCache(
            cacheKey,
            FEED_CACHE_TTL_SECONDS,
            async () => {
                const feed = await db.query.posts.findMany({
                    where: eq(posts.status, "published"),
                    orderBy: [desc(posts.createdAt)],
                    with: {
                        author: { columns: publicAuthorColumns },
                        media: true,
                        videos: true,
                    },
                    extras: postExtras(currentUserId),
                });

                if (!currentUserId) {
                    return feed.map(mergePostVideos);
                }

                const authorIds = [
                    ...new Set(feed.map((post) => post.author.id)),
                ];
                if (authorIds.length === 0) {
                    return feed.map(mergePostVideos);
                }

                const following = await db
                    .select({ followingId: follows.followingId })
                    .from(follows)
                    .where(
                        and(
                            eq(follows.followerId, currentUserId),
                            inArray(follows.followingId, authorIds),
                        ),
                    );
                const followingIds = new Set(
                    following.map((row) => row.followingId),
                );

                return feed.map((post) => ({
                    ...mergePostVideos(post),
                    author: {
                        ...post.author,
                        isFollowing: followingIds.has(post.author.id),
                    },
                }));
            },
        );
    }

    /** Loads a post by internal UUID (used by the editor). */
    public async getPostById(postId: string, currentUserId?: string) {
        const cacheKey = `${POST_CACHE_PREFIX}:post:id:${cacheViewer(currentUserId)}:${encodeURIComponent(postId)}`;

        return getOrSetPostCache(
            cacheKey,
            POST_CACHE_TTL_SECONDS,
            async () => {
                const post = await db.query.posts.findFirst({
                    where: and(
                        eq(posts.id, postId),
                        currentUserId
                            ? or(
                                  eq(posts.status, "published"),
                                  eq(posts.authorId, currentUserId),
                              )
                            : eq(posts.status, "published"),
                    ),
                    with: {
                        author: { columns: publicAuthorColumns },
                        media: true,
                        videos: true,
                    },
                    extras: postExtras(currentUserId),
                });

                if (!post) {
                    throw new appError("Post not found.", 404);
                }

                return mergePostVideos(post);
            },
        );
    }

    /**
     * Loads a post by its public URL: /:username/post/:slug.
     * The username must own the post, otherwise 404.
     */
    public async getPostByUsernameAndSlug(
        username: string,
        slug: string,
        currentUserId?: string,
    ) {
        const cleanUsername = username.trim().toLowerCase();
        const cleanSlug = slug.trim();
        if (!cleanUsername || !cleanSlug) {
            throw new appError("Post not found.", 404);
        }

        const cacheKey = `${POST_CACHE_PREFIX}:post:slug:${cacheViewer(currentUserId)}:${encodeURIComponent(cleanUsername)}:${encodeURIComponent(cleanSlug)}`;

        return getOrSetPostCache(
            cacheKey,
            POST_CACHE_TTL_SECONDS,
            async () => {
                const [owner] = await db
                    .select({ id: accounts.id })
                    .from(accounts)
                    .where(eq(accounts.username, cleanUsername))
                    .limit(1);
                if (!owner) throw new appError("Post not found.", 404);

                const post = await db.query.posts.findFirst({
                    where: and(
                        eq(posts.authorId, owner.id),
                        eq(posts.slug, cleanSlug),
                        currentUserId
                            ? or(
                                  eq(posts.status, "published"),
                                  eq(posts.authorId, currentUserId),
                              )
                            : eq(posts.status, "published"),
                    ),
                    with: {
                        author: {
                            columns: { ...publicAuthorColumns, bio: true },
                        },
                        media: true,
                        videos: true,
                    },
                    extras: postExtras(currentUserId),
                });

                if (!post) throw new appError("Post not found.", 404);

                // Author card fields PostDetail reads: bio, followersCount, isFollowing.
                const [{ count: followersCount }] = await db
                    .select({ count: sql<number>`count(*)::int` })
                    .from(follows)
                    .where(eq(follows.followingId, post.author.id));

                let isFollowing = false;
                if (currentUserId && currentUserId !== post.author.id) {
                    const [row] = await db
                        .select({ id: follows.id })
                        .from(follows)
                        .where(
                            and(
                                eq(follows.followerId, currentUserId),
                                eq(follows.followingId, post.author.id),
                            ),
                        )
                        .limit(1);
                    isFollowing = Boolean(row);
                }

                const merged = mergePostVideos(post);
                return {
                    ...merged,
                    author: {
                        ...merged.author,
                        isFollowing,
                        followersCount,
                        relationship: { isFollowing },
                        stats: { followersCount },
                    },
                };
            },
        );
    }

    public async votePost(
        postId: string,
        accountId: string,
        direction: VoteDirection,
    ) {
        const result = await db.transaction(async (tx) => {
            const post = await tx.query.posts.findFirst({
                where: eq(posts.id, postId),
                columns: { id: true },
            });

            if (!post) throw new appError("Post not found.", 404);

            const existing = await tx.query.postVotes.findFirst({
                where: and(
                    eq(postVotes.postId, postId),
                    eq(postVotes.accountId, accountId),
                ),
                columns: { direction: true },
            });

            let myVote: VoteDirection | null;
            if (existing?.direction === direction) {
                await tx
                    .delete(postVotes)
                    .where(
                        and(
                            eq(postVotes.postId, postId),
                            eq(postVotes.accountId, accountId),
                            eq(postVotes.direction, direction),
                        ),
                    );
                myVote = null;
            } else {
                await tx
                    .insert(postVotes)
                    .values({ postId, accountId, direction })
                    .onConflictDoUpdate({
                        target: [postVotes.postId, postVotes.accountId],
                        set: { direction, updatedAt: new Date() },
                    });
                myVote = direction;
            }

            const [totals] = await tx
                .select({
                    voteCount: sql<number>`coalesce(sum(
                      case
                        when ${postVotes.direction} = 'upvote' then 1
                        else -1
                      end
                    ), 0)::int`,
                })
                .from(postVotes)
                .where(eq(postVotes.postId, postId));

            return { myVote, voteCount: totals.voteCount };
        });

        await invalidatePostServiceCaches();
        return result;
    }
}

export default new PostService();