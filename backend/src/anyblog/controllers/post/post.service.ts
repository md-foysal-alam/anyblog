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
import {
    follows,
    media,
    postMarkdown,
    postReactions,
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

const mergePostMarkdown = <
    T extends {
        markdown: (typeof postMarkdown.$inferSelect) | null;
    },
>(
    post: T,
) => {
    const { markdown, ...postData } = post;
    return {
        ...postData,
        content: markdown?.content ?? "",
    };
};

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

class PostService {
    public async createPost(authorId: string, input: CreatePostInput) {
        const title = String(input.title ?? "").trim();
        const content = String(input.content ?? "").trim();
        const status = input.status === "published" ? "published" : "draft";
        const imageUrls = resolveImageUrls(input.imageUrls, input.imageUrl);
        const videoUrls = resolveVideoUrls(input.videoUrls);

        // if (!title || !content) {
        //   throw new appError("title and content are required.", 400);
        // }

        const now = new Date();
        const publishedAt = status === "published" ? now : null;
        const slug = createPostSlug(title);

        return db.transaction(async (tx) => {
            const [post] = await tx
                .insert(posts)
                .values({
                    authorId,
                    title,
                    slug,
                    status,
                    publishedAt,
                    createdAt: now,
                    updatedAt: now,
                })
                .returning();

            await tx.insert(postMarkdown).values({
                postId: post.id,
                content,
            });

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

            return { ...post, content };
        });
    }

    public async updatePost(
        postId: string,
        authorId: string,
        input: UpdatePostWithImage,
    ) {
        const existing = await db.query.posts.findFirst({
            where: eq(posts.id, postId),
            with: { markdown: true },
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
        const now = new Date();
        const patch: Record<string, unknown> = { updatedAt: now };
        let content = existing.markdown?.content ?? "";

        if (input.title !== undefined) {
            const title = String(input.title).trim();
            if (!title) {
                throw new appError("Title cannot be empty.", 400);
            }
            patch.title = title;
        }

        if (input.content !== undefined) {
            content = String(input.content).trim();
            // if (!content) {
            //     throw new appError("Content cannot be empty.", 400);
            // }
        }

        if (input.status === "draft" || input.status === "published") {
            patch.status = input.status;
            if (input.status === "published" && !existing.publishedAt) {
                patch.publishedAt = now;
            }
        }

        return db.transaction(async (tx) => {
            const [updated] = await tx
                .update(posts)
                .set(patch)
                .where(eq(posts.id, postId))
                .returning();

            if (input.content !== undefined) {
                await tx
                    .insert(postMarkdown)
                    .values({ postId, content })
                    .onConflictDoUpdate({
                        target: postMarkdown.postId,
                        set: { content, updatedAt: now },
                    });
            }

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

            return { ...updated, content };
        });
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
        return { id: postId };
    }

    public async getFeed(currentUserId?: string) {
        const feed = await db.query.posts.findMany({
            where: eq(posts.status, "published"),
            orderBy: [desc(posts.createdAt)],
            with: {
                author: {
                    columns: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
                media: true,
                videos: true,
                markdown: true,
            },
            extras: {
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
            },
        });

        if (!currentUserId) {
            return feed.map((post) =>
                mergePostVideos(mergePostMarkdown(post)),
            );
        }
        const authorIds = [...new Set(feed.map((post) => post.author.id))];
        if (authorIds.length === 0) {
            return feed.map((post) =>
                mergePostVideos(mergePostMarkdown(post)),
            );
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
        const followingIds = new Set(following.map((row) => row.followingId));

        return feed.map((post) => ({
            ...mergePostVideos(mergePostMarkdown(post)),
            author: {
                ...post.author,
                isFollowing: followingIds.has(post.author.id),
            },
        }));
    }

    public async getPostById(postId: string, currentUserId?: string) {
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
                author: {
                    columns: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
                media: true,
                videos: true,
                markdown: true,
            },
            extras: {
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
            },
        });

        if (!post) {
            throw new appError("Post not found.", 404);
        }

        return mergePostVideos(mergePostMarkdown(post));
    }

    /** Loads a post by its public, UUID-free URL slug. */
    public async getPostBySlug(slug: string, currentUserId?: string) {
        const post = await db.query.posts.findFirst({
            where: and(
                eq(posts.slug, slug),
                currentUserId
                    ? or(
                          eq(posts.status, "published"),
                          eq(posts.authorId, currentUserId),
                      )
                    : eq(posts.status, "published"),
            ),
            with: {
                author: {
                    columns: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
                media: true,
                videos: true,
                markdown: true,
            },
            extras: {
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
            },
        });

        if (!post) {
            throw new appError("Post not found.", 404);
        }

        return mergePostVideos(mergePostMarkdown(post));
    }

    public async toggleReaction(postId: string, accountId: string) {
        const [post] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.id, postId))
            .limit(1);

        if (!post) {
            throw new appError("Post not found.", 404);
        }

        return db.transaction(async (tx) => {
            const [existing] = await tx
                .select({ id: postReactions.id })
                .from(postReactions)
                .where(
                    and(
                        eq(postReactions.postId, postId),
                        eq(postReactions.accountId, accountId),
                    ),
                )
                .limit(1);

            if (existing) {
                await tx
                    .delete(postReactions)
                    .where(eq(postReactions.id, existing.id));
            } else {
                await tx.insert(postReactions).values({ postId, accountId });
            }

            const [{ count }] = await tx
                .select({ count: sql<number>`count(*)::int` })
                .from(postReactions)
                .where(eq(postReactions.postId, postId));

            return {
                liked: !existing,
                likeCount: count,
            };
        });
    }

    public async votePost(
        postId: string,
        accountId: string,
        direction: VoteDirection,
    ) {
        return db.transaction(async (tx) => {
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
    }
}

export default new PostService();
