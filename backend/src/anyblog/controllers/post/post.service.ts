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

import { and, desc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { resolveCloudinaryAsset } from "../../utils/cloudinary.ts";
import { createPostSlug } from "../../utils/postSlug.ts";
import {
    decodeFeedCursor,
    encodeKeysetCursor,
    encodeOffsetCursor,
} from "../../utils/feedCursor.ts";
import { enqueueOutbox } from "../../jobs/store.ts";
import { logger } from "../../utils/logger.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    follows,
    media,
    postVotes,
    posts,
    videos,
} from "../../models/schema.ts";
import type { CreatePostInput, UpdatePostInput } from "../../types/types.ts";
import { POST_THEME_IDS } from "../../schemas/api.schemas.ts";
import { notificationService } from "../notification/notification.service.ts";
import {
    cacheViewer,
    getOrSetPostCache,
    invalidatePostServiceCaches,
    POST_CACHE_PREFIX,
    POST_CACHE_TTL_SECONDS,
} from "./post.cache.ts";

type VoteDirection = "upvote" | "downvote";
const MAX_POST_TAGS = 10;
const MAX_POST_TAGGED_USERS = 10;
const MAX_TAG_LENGTH = 30;
const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 100_000;
const MAX_POST_IMAGES = 20;
const MAX_POST_VIDEOS = 10;
const MAX_ASSET_URL_LENGTH = 2048;
const POST_THEME_SET = new Set<string>(POST_THEME_IDS);
const DEFAULT_POST_THEME = "default";

const resolvePostTheme = (value: unknown): string =>
    typeof value === "string" && POST_THEME_SET.has(value)
        ? value
        : DEFAULT_POST_THEME;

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

const isAllowedAssetUrl = (value: unknown): value is string => {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > MAX_ASSET_URL_LENGTH) return false;
    try {
        const url = new URL(trimmed);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
};

const validatePostText = (title: string, content: string) => {
    if (!title) {
        throw new AppError("Title is required.", 400);
    }
    if (title.length > MAX_TITLE_LENGTH) {
        throw new AppError(
            `Title can be at most ${MAX_TITLE_LENGTH} characters.`,
            400,
        );
    }
    if (content.length > MAX_CONTENT_LENGTH) {
        throw new AppError(
            `Content can be at most ${MAX_CONTENT_LENGTH} characters.`,
            400,
        );
    }
};

const resolveCoverUrl = (value: unknown): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== "string") {
        throw new AppError("coverUrl must be a string or null.", 400);
    }
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!isAllowedAssetUrl(trimmed)) {
        throw new AppError("coverUrl must be a valid http(s) URL.", 400);
    }
    return trimmed;
};

const resolveImageUrls = (
    imageUrls: unknown,
    legacyImageUrl?: unknown,
): string[] => {
    let value: unknown;
    if (imageUrls !== undefined) {
        value = imageUrls;
    } else if (
        legacyImageUrl === undefined ||
        legacyImageUrl === null ||
        (typeof legacyImageUrl === "string" &&
            legacyImageUrl.trim() === "")
    ) {
        value = [];
    } else if (typeof legacyImageUrl !== "string") {
        throw new AppError("imageUrl must be a string.", 400);
    } else {
        value = [legacyImageUrl];
    }

    if (
        !Array.isArray(value) ||
        value.length > MAX_POST_IMAGES ||
        !value.every(isAllowedAssetUrl)
    ) {
        throw new AppError(
            `Image URLs must be a list of up to ${MAX_POST_IMAGES} valid http(s) URLs.`,
            400,
        );
    }

    return [...new Set(value.map((url) => url.trim()))];
};

const resolveVideoUrls = (videoUrls: unknown): string[] => {
    const value = videoUrls === undefined ? [] : videoUrls;

    if (
        !Array.isArray(value) ||
        value.length > MAX_POST_VIDEOS ||
        !value.every(isAllowedAssetUrl)
    ) {
        throw new AppError(
            `Video URLs must be a list of up to ${MAX_POST_VIDEOS} valid http(s) URLs.`,
            400,
        );
    }

    return [...new Set(value.map((url) => url.trim()))];
};

const normalizeTag = (value: string): string =>
    value
        .normalize("NFKC")
        .toLowerCase()
        .trim()
        .replace(/^#+/, "")
        .replace(/[\s#]+/g, "-")
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");

const resolveTags = (tags: unknown): string[] => {
    if (tags === undefined) return [];

    if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string")) {
        throw new AppError("Tags must be a list of strings.", 400);
    }

    const normalized: string[] = [];
    for (const raw of tags) {
        if (!raw.trim()) continue;

        const tag = normalizeTag(raw);
        if (!tag) continue;

        if (tag.length > MAX_TAG_LENGTH) {
            throw new AppError(
                `Each tag can be at most ${MAX_TAG_LENGTH} characters.`,
                400,
            );
        }

        if (!normalized.includes(tag)) normalized.push(tag);
    }

    if (normalized.length > MAX_POST_TAGS) {
        throw new AppError(
            `A post can have at most ${MAX_POST_TAGS} tags.`,
            400,
        );
    }

    return normalized;
};

type TaggedUserSummary = {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
};

const resolveTaggedUserIds = async (
    value: unknown,
    authorId: string,
): Promise<string[]> => {
    if (value === undefined) return [];

    if (
        !Array.isArray(value) ||
        !value.every((item) => typeof item === "string")
    ) {
        throw new AppError("Tagged users must be a list of user IDs.", 400);
    }

    const ids = [
        ...new Set(
            value
                .map((id) => id.trim())
                .filter((id) => UUID_PATTERN.test(id) && id !== authorId),
        ),
    ];

    if (ids.length > MAX_POST_TAGGED_USERS) {
        throw new AppError(
            `A post can tag at most ${MAX_POST_TAGGED_USERS} people.`,
            400,
        );
    }

    if (ids.length === 0) return [];

    const existing = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(
            and(
                inArray(accounts.id, ids),
                notBlockedWith(authorId, accounts.id),
            ),
        );
    const existingIds = new Set(existing.map((row) => row.id));

    return ids.filter((id) => existingIds.has(id));
};

const loadTaggedUserMap = async (
    postRows: Array<{ taggedUserIds?: string[] | null }>,
): Promise<Map<string, TaggedUserSummary>> => {
    const ids = [
        ...new Set(
            postRows.flatMap((post) =>
                Array.isArray(post.taggedUserIds) ? post.taggedUserIds : [],
            ),
        ),
    ];

    if (ids.length === 0) return new Map();

    const rows = await db
        .select({
            id: accounts.id,
            username: accounts.username,
            displayName: accounts.displayName,
            avatarUrl: accounts.avatarUrl,
        })
        .from(accounts)
        .where(inArray(accounts.id, ids));

    return new Map(rows.map((row) => [row.id, row]));
};

const withTaggedUsers = <T extends { taggedUserIds?: string[] | null }>(
    post: T,
    taggedUserMap: Map<string, TaggedUserSummary>,
) => ({
    ...post,
    taggedUsers: (post.taggedUserIds ?? [])
        .map((id) => taggedUserMap.get(id))
        .filter((user): user is TaggedUserSummary => Boolean(user)),
});

// Media rows are shared by URL, so only destroy files nothing else points to.
// Deletion is additionally scoped to the uploader's own `anyblog/<accountId>/`
// folder so a user-supplied URL cannot target another user's asset.
export async function deleteUnusedCloudinaryAssets(
    urls: string[],
    ownerId: string,
) {
    try {
        const candidates = [...new Set(urls)].filter((url) =>
            Boolean(resolveCloudinaryAsset(url, ownerId)),
        );
        if (candidates.length === 0) return;

        const [
            usedMedia,
            usedVideos,
            usedAvatars,
            usedAccountCovers,
            usedPostCovers,
        ] = await Promise.all([
            db
                .select({ url: media.url })
                .from(media)
                .where(inArray(media.url, candidates)),
            db
                .select({ url: videos.url })
                .from(videos)
                .where(inArray(videos.url, candidates)),
            db
                .select({ url: accounts.avatarUrl })
                .from(accounts)
                .where(inArray(accounts.avatarUrl, candidates)),
            db
                .select({ url: accounts.coverUrl })
                .from(accounts)
                .where(inArray(accounts.coverUrl, candidates)),
            db
                .select({ url: posts.coverUrl })
                .from(posts)
                .where(inArray(posts.coverUrl, candidates)),
        ]);
        const inUse = new Set(
            [
                ...usedMedia,
                ...usedVideos,
                ...usedAvatars,
                ...usedAccountCovers,
                ...usedPostCovers,
            ]
                .map((row) => row.url)
                .filter((url): url is string => Boolean(url)),
        );

        const unused = candidates.filter((url) => !inUse.has(url));
        if (unused.length > 0) {
            await enqueueOutbox(db, "media.deleteCloudinary", {
                urls: unused,
                ownerId,
            });
        }
    } catch (error) {
        logger.error({ err: error }, "Cloudinary cleanup enqueue error");
    }
}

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

const FEED_CACHE_TTL_SECONDS = 30;
const FEED_DEFAULT_LIMIT = 10;
const FEED_MAX_LIMIT = 50;
const FEED_MAX_IDS = 200;
const FEED_MAX_QUERY_LENGTH = 120;
const FEED_EXCERPT_LENGTH = 600;
const FEED_FOR_YOU_MAX_TAGS = 20;
const FEED_FOR_YOU_MAX_AFFINITY_AUTHORS = 12;
const FEED_FOR_YOU_MAX_AFFINITY_TAGS = 20;
const RELATED_DEFAULT_LIMIT = 4;
const RELATED_MAX_LIMIT = 12;

const FEED_SORTS = new Set([
    "hot",
    "new",
    "top",
    "rising",
    "best",
    "for you",
]);
const FEED_RANGE_MS: Record<string, number> = {
    day: 86_400_000,
    week: 7 * 86_400_000,
    month: 30 * 86_400_000,
    year: 365 * 86_400_000,
};
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type FeedOptions = {
    limit?: number;
    cursor?: string;
    sort?: string;
    range?: string;
    q?: string;
    tag?: string;
    tags?: string[];
    filterTags?: string[];
    ids?: string[];
    following?: boolean;
};

type FeedPage<TPost = Record<string, any>> = {
    posts: TPost[];
    hasMore: boolean;
    nextCursor: string | null;
};

type ViewerTaste = {
    followedAuthorIds: string[];
    affinityAuthorIds: string[];
    affinityTags: string[];
};

const feedSummaryColumns = {
    id: true,
    authorId: true,
    title: true,
    coverUrl: true,
    theme: true,
    tags: true,
    taggedUserIds: true,
    slug: true,
    status: true,
    publishedAt: true,
    createdAt: true,
    updatedAt: true,
} as const;

const feedPostTimeSql = sql`coalesce("posts"."published_at", "posts"."created_at")`;

const feedEngagementSql = sql`(
    (select count(*)::int from "post_reactions"
      where "post_reactions"."post_id" = "posts"."id") * 1.5
    + (select count(*)::int from "comments"
      where "comments"."post_id" = "posts"."id") * 2
    + (select coalesce(sum(
        case when "post_votes"."direction" = 'upvote' then 1 else -1 end
      ), 0)::int
      from "post_votes"
      where "post_votes"."post_id" = "posts"."id")
)`;

const feedHotScoreSql = sql`((${feedEngagementSql}) + 1) / power(
    greatest(0.1, extract(epoch from (now() - ${feedPostTimeSql})) / 3600.0) + 2,
    1.5
)`;

const feedRisingScoreSql = sql`((${feedEngagementSql}) + 1) / greatest(
    0.5,
    extract(epoch from (now() - ${feedPostTimeSql})) / 3600.0
)`;

const feedBestScoreSql = sql`((${feedEngagementSql}) + 1) / power(
    greatest(1, extract(epoch from (now() - ${feedPostTimeSql})) / 86400.0),
    0.6
)`;

const escapeLikePattern = (value: string) =>
    value.replace(/[\\%_]/g, "\\$&");

const feedSqlList = (values: string[]) =>
    sql.join(
        values.map((value) => sql`${value}`),
        sql`, `,
    );

const feedTagMatchCountSql = (tags: string[]) =>
    tags.length === 0
        ? sql<number>`0`
        : sql<number>`(
              select count(*)::int
              from unnest("posts"."tags") as "interest_tag"("name")
              where "interest_tag"."name" in (${feedSqlList(tags)})
          )`;

async function loadViewerTaste(viewerId: string): Promise<ViewerTaste> {
    const [followRows, interestRows] = await Promise.all([
        db.select({ id: follows.followingId })
            .from(follows)
            .where(eq(follows.followerId, viewerId))
            .limit(500),
        db.execute(sql`
            with engagement as (
                select "post_reactions"."post_id" as "post_id"
                from "post_reactions"
                where "post_reactions"."account_id" = ${viewerId}
                union all
                select "post_votes"."post_id" as "post_id"
                from "post_votes"
                where "post_votes"."account_id" = ${viewerId}
                  and "post_votes"."direction" = 'upvote'
                union all
                select "comments"."post_id" as "post_id"
                from "comments"
                where "comments"."author_id" = ${viewerId}
            )
            select ep."author_id" as "authorId",
                   ep."tags" as "tags",
                   count(*)::int as "hits"
            from engagement e
            join "posts" ep on ep."id" = e."post_id"
            join "accounts" ea on ea."id" = ep."author_id"
            where not exists (
                select 1 from "blocks"
                where ("blocks"."blocker_id" = ${viewerId}
                       and "blocks"."blocked_id" = ep."author_id")
                   or ("blocks"."blocker_id" = ep."author_id"
                       and "blocks"."blocked_id" = ${viewerId})
            )
            group by ep."author_id", ep."tags"
            order by count(*) desc
            limit 120
        `),
    ]);

    const rows = (
        Array.isArray(interestRows)
            ? interestRows
            : ((interestRows as { rows?: unknown[] }).rows ?? [])
    ) as Array<{
        authorId?: string | null;
        author_id?: string | null;
        tags?: string[] | null;
        hits?: number | string | null;
    }>;

    const authorWeights = new Map<string, number>();
    const tagWeights = new Map<string, number>();

    for (const row of rows) {
        const authorId = row.authorId ?? row.author_id ?? null;
        const hits = Math.max(1, Number(row.hits) || 1);
        if (authorId && authorId !== viewerId) {
            authorWeights.set(
                authorId,
                (authorWeights.get(authorId) ?? 0) + hits,
            );
        }
        for (const rawTag of row.tags ?? []) {
            const tag = normalizeTag(String(rawTag));
            if (tag) tagWeights.set(tag, (tagWeights.get(tag) ?? 0) + hits);
        }
    }

    const topKeys = (weights: Map<string, number>, count: number) =>
        [...weights.entries()]
            .sort((first, second) => second[1] - first[1])
            .slice(0, count)
            .map(([key]) => key);

    return {
        followedAuthorIds: followRows.map((row) => row.id),
        affinityAuthorIds: topKeys(
            authorWeights,
            FEED_FOR_YOU_MAX_AFFINITY_AUTHORS,
        ),
        affinityTags: topKeys(tagWeights, FEED_FOR_YOU_MAX_AFFINITY_TAGS),
    };
}

function buildForYouScoreSql(
    viewerId: string,
    taste: ViewerTaste,
    followedTags: string[],
) {
    const baseScore = sql`((${feedEngagementSql}) + 1.5) / power(
        greatest(0.2, extract(epoch from (now() - ${feedPostTimeSql})) / 86400.0) + 1.5,
        1.15
    )`;

    const followedAuthorMultiplier = taste.followedAuthorIds.length
        ? sql`case when "posts"."author_id" in (${feedSqlList(taste.followedAuthorIds)}) then 2.4 else 1 end`
        : sql`1`;
    const affinityAuthorMultiplier = taste.affinityAuthorIds.length
        ? sql`case when "posts"."author_id" in (${feedSqlList(taste.affinityAuthorIds)}) then 1.35 else 1 end`
        : sql`1`;

    const followedTagMatches = feedTagMatchCountSql(followedTags);
    const interestTagMatches = feedTagMatchCountSql(
        taste.affinityTags.filter((tag) => !followedTags.includes(tag)),
    );
    const tagMultiplier = sql`(1 + least(${followedTagMatches}, 3) * 0.35 + least(${interestTagMatches}, 5) * 0.15)`;

    const seenMultiplier = sql`case when (
        exists (
            select 1 from "post_reactions"
            where "post_reactions"."post_id" = "posts"."id"
              and "post_reactions"."account_id" = ${viewerId}
        )
        or exists (
            select 1 from "post_votes"
            where "post_votes"."post_id" = "posts"."id"
              and "post_votes"."account_id" = ${viewerId}
        )
        or exists (
            select 1 from "comments"
            where "comments"."post_id" = "posts"."id"
              and "comments"."author_id" = ${viewerId}
        )
    ) then 0.6 else 1 end`;

    const downvoteMultiplier = sql`case when exists (
        select 1 from "post_votes"
        where "post_votes"."post_id" = "posts"."id"
          and "post_votes"."account_id" = ${viewerId}
          and "post_votes"."direction" = 'downvote'
    ) then 0.2 else 1 end`;

    // Give brand-new stories a short boost so a fresh post is visible on the
    // first page for everyone instead of being buried under older, popular
    // stories. The boost fades over the first day.
    const ageHours = sql`(extract(epoch from (now() - ${feedPostTimeSql})) / 3600.0)`;
    const freshnessMultiplier = sql`case
        when ${ageHours} <= 1 then 8
        when ${ageHours} <= 6 then 4
        when ${ageHours} <= 24 then 2
        else 1
    end`;

    return sql`${baseScore} * ${followedAuthorMultiplier} * ${affinityAuthorMultiplier} * ${tagMultiplier} * ${seenMultiplier} * ${downvoteMultiplier} * ${freshnessMultiplier}`;
}

const feedRowExtras = () => ({
    ...postExtras(),
    excerpt: sql<string>`left(coalesce("posts"."content", ''), ${FEED_EXCERPT_LENGTH})`.as(
        "excerpt",
    ),
    readingTime: sql<number>`greatest(1, ceil(length(coalesce("posts"."content", '')) / 1200.0))::int`.as(
        "reading_time",
    ),
    isTruncated: sql<boolean>`length(coalesce("posts"."content", '')) > ${FEED_EXCERPT_LENGTH}`.as(
        "is_truncated",
    ),
});

async function prepareFeedPosts(rows: any[]) {
    const pagePosts = rows.map((row) => {
        const merged = mergePostVideos(row);
        const { videos: _videos, ...withoutVideos } = merged;
        return {
            ...withoutVideos,
            likedByMe: false,
            myVote: null,
            author: {
                ...withoutVideos.author,
                isFollowing: false,
            },
        };
    });

    const taggedUserMap = await loadTaggedUserMap(pagePosts);
    return pagePosts.map((post) => withTaggedUsers(post, taggedUserMap));
}

async function applyViewerFlags(
    page: FeedPage,
    currentUserId?: string,
): Promise<FeedPage> {
    if (!currentUserId || page.posts.length === 0) return page;

    const flags = await getFeedViewerFlags(
        page.posts.map((post) => String(post.id)),
        currentUserId,
    );

    return {
        ...page,
        posts: page.posts.map((post) => {
            const flag = flags.get(String(post.id));
            return {
                ...post,
                likedByMe: flag?.likedByMe ?? false,
                myVote: flag?.myVote ?? null,
                author: {
                    ...post.author,
                    isFollowing: flag?.isFollowing ?? false,
                },
            };
        }),
    };
}

async function getFeedViewerFlags(
    postIds: string[],
    currentUserId: string,
): Promise<
    Map<
        string,
        {
            likedByMe: boolean;
            myVote: VoteDirection | null;
            isFollowing: boolean;
        }
    >
> {
    if (postIds.length === 0) return new Map();

    const rows = await db
        .select({
            id: posts.id,
            likedByMe: sql<boolean>`exists(
                select 1
                from "post_reactions"
                where "post_reactions"."post_id" = "posts"."id"
                  and "post_reactions"."account_id" = ${currentUserId}
            )`,
            myVote: sql<VoteDirection | null>`(
                select "post_votes"."direction"
                from "post_votes"
                where "post_votes"."post_id" = "posts"."id"
                  and "post_votes"."account_id" = ${currentUserId}
                limit 1
            )`,
            isFollowing: sql<boolean>`exists(
                select 1
                from "follows"
                where "follows"."follower_id" = ${currentUserId}
                  and "follows"."following_id" = "posts"."author_id"
            )`,
        })
        .from(posts)
        .where(inArray(posts.id, postIds));

    return new Map(
        rows.map((row) => [
            row.id,
            {
                likedByMe: Boolean(row.likedByMe),
                myVote: row.myVote ?? null,
                isFollowing: Boolean(row.isFollowing),
            },
        ]),
    );
}

class PostService {
    public async createPost(authorId: string, input: CreatePostInput) {
        if (
            input.imageUrls !== undefined &&
            input.imageUrl !== undefined &&
            input.imageUrl !== null
        ) {
            throw new AppError(
                "Use either imageUrls or the legacy imageUrl field, not both.",
                400,
            );
        }
        const title = String(input.title ?? "").trim();
        const content = String(input.content ?? "").trim();
        validatePostText(title, content);
        const theme = resolvePostTheme(input.theme);
        const coverUrl = resolveCoverUrl(input.coverUrl) ?? null;
        const status = input.status === "published" ? "published" : "draft";
        const tags = resolveTags(input.tags);
        const taggedUserIds = await resolveTaggedUserIds(
            input.taggedUserIds,
            authorId,
        );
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
                    coverUrl,
                    theme,
                    tags,
                    taggedUserIds,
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

            if (status === "published") {
                for (const recipientId of taggedUserIds) {
                    await notificationService.create(
                        {
                            recipientId,
                            actorId: authorId,
                            type: "tag",
                            postId: post.id,
                        },
                        tx,
                    );
                }
            }

            return post;
        });

        await invalidatePostServiceCaches();
        return post;
    }

    public async updatePost(
        postId: string,
        authorId: string,
        input: UpdatePostInput,
    ) {
        const existing = await db.query.posts.findFirst({
            where: eq(posts.id, postId),
        });

        if (!existing) {
            throw new AppError("Post not found.", 404);
        }

        if (existing.authorId !== authorId) {
            throw new AppError("Not authorized to edit this post.", 403);
        }

        if (
            input.imageUrls !== undefined &&
            (input.imageUrl !== undefined || input.removeImage === true)
        ) {
            throw new AppError(
                "Use either imageUrls or the legacy image fields, not both.",
                400,
            );
        }
        if (input.imageUrl !== undefined && input.removeImage === true) {
            throw new AppError(
                "A post image cannot be replaced and removed at the same time.",
                400,
            );
        }
        if (
            input.removeImage !== undefined &&
            typeof input.removeImage !== "boolean"
        ) {
            throw new AppError("removeImage must be a boolean.", 400);
        }
        if (input.imageUrl !== undefined && typeof input.imageUrl !== "string") {
            throw new AppError("imageUrl must be a string.", 400);
        }

        const imageUrls = resolveImageUrls(input.imageUrls, input.imageUrl);
        const videoUrls = resolveVideoUrls(input.videoUrls);
        const now = new Date();
        const patch: Record<string, unknown> = { updatedAt: now };
        if (input.title !== undefined) {
            const title = String(input.title).trim();
            if (!title) {
                throw new AppError("Title cannot be empty.", 400);
            }
            if (title.length > MAX_TITLE_LENGTH) {
                throw new AppError(
                    `Title can be at most ${MAX_TITLE_LENGTH} characters.`,
                    400,
                );
            }
            patch.title = title;
            if (title !== existing.title) {
                patch.slug = createPostSlug(title);
            }
        }

        if (input.content !== undefined) {
            const content = String(input.content).trim();
            if (content.length > MAX_CONTENT_LENGTH) {
                throw new AppError(
                    `Content can be at most ${MAX_CONTENT_LENGTH} characters.`,
                    400,
                );
            }
            patch.content = content;
        }

        if (input.tags !== undefined) {
            patch.tags = resolveTags(input.tags);
        }

        if (input.theme !== undefined) {
            patch.theme = resolvePostTheme(input.theme);
        }

        if (input.coverUrl !== undefined) {
            patch.coverUrl = resolveCoverUrl(input.coverUrl);
        }

        if (input.taggedUserIds !== undefined) {
            patch.taggedUserIds = await resolveTaggedUserIds(
                input.taggedUserIds,
                authorId,
            );
        }

        if (input.status === "draft" || input.status === "published") {
            patch.status = input.status;
            if (input.status === "draft") {
                patch.publishedAt = null;
            } else if (!existing.publishedAt || existing.status !== "published") {
                patch.publishedAt = now;
            }
        }

        const previousTagged = existing.taggedUserIds ?? [];
        const nextTagged = Array.isArray(patch.taggedUserIds)
            ? (patch.taggedUserIds as string[])
            : previousTagged;
        const nextStatus =
            typeof patch.status === "string" ? patch.status : existing.status;
        const wasPublished = existing.status === "published";
        const willPublish = !wasPublished && nextStatus === "published";
        const addedTagged = nextTagged.filter(
            (id) => !previousTagged.includes(id),
        );
        const removedTagged = previousTagged.filter(
            (id) => !nextTagged.includes(id),
        );

        const touchesImages =
            input.imageUrls !== undefined ||
            input.removeImage === true ||
            input.imageUrl !== undefined;
        const touchesVideos = input.videoUrls !== undefined;

        // URLs present before the edit but not after are candidates for Cloudinary cleanup.
        const removedMediaUrls: string[] = [];
        if (
            input.coverUrl !== undefined &&
            existing.coverUrl &&
            existing.coverUrl !== patch.coverUrl
        ) {
            removedMediaUrls.push(existing.coverUrl);
        }
        if (touchesImages || touchesVideos) {
            const [existingMedia, existingVideos] = await Promise.all([
                touchesImages
                    ? db
                          .select({ url: media.url })
                          .from(media)
                          .where(
                              and(
                                  eq(media.postId, postId),
                                  eq(media.type, "photo"),
                              ),
                          )
                    : Promise.resolve([]),
                touchesVideos
                    ? db
                          .select({ url: videos.url })
                          .from(videos)
                          .where(eq(videos.postId, postId))
                    : Promise.resolve([]),
            ]);

            const nextImageUrls = new Set(imageUrls);
            const nextVideoUrls = new Set(videoUrls);
            removedMediaUrls.push(
                ...existingMedia
                    .filter((row) => !nextImageUrls.has(row.url))
                    .map((row) => row.url),
                ...existingVideos
                    .filter((row) => !nextVideoUrls.has(row.url))
                    .map((row) => row.url),
            );
        }

        const updated = await db.transaction(async (tx) => {
            const [updated] = await tx
                .update(posts)
                .set(patch)
                .where(eq(posts.id, postId))
                .returning();

            if (touchesImages) {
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

            if (touchesVideos) {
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

            if (wasPublished && nextStatus === "draft") {
                await notificationService.removeAllTags(postId, authorId, tx);
            } else if (willPublish) {
                for (const recipientId of nextTagged) {
                    await notificationService.create(
                        {
                            recipientId,
                            actorId: authorId,
                            type: "tag",
                            postId,
                        },
                        tx,
                    );
                }
            } else if (wasPublished && nextStatus === "published") {
                await notificationService.removeTags(
                    removedTagged,
                    authorId,
                    postId,
                    tx,
                );
                for (const recipientId of addedTagged) {
                    await notificationService.create(
                        {
                            recipientId,
                            actorId: authorId,
                            type: "tag",
                            postId,
                        },
                        tx,
                    );
                }
            }

            return updated;
        });

        await invalidatePostServiceCaches();
        if (removedMediaUrls.length > 0) {
            await deleteUnusedCloudinaryAssets(
                removedMediaUrls,
                existing.authorId,
            );
        }
        return updated;
    }

    public async deletePost(postId: string, authorId: string) {
        const [existing] = await db
            .select({
                id: posts.id,
                authorId: posts.authorId,
                coverUrl: posts.coverUrl,
            })
            .from(posts)
            .where(eq(posts.id, postId))
            .limit(1);

        if (!existing) {
            throw new AppError("Post not found.", 404);
        }

        if (existing.authorId !== authorId) {
            throw new AppError("Not authorized to delete this post.", 403);
        }

        const [postMedia, postVideos] = await Promise.all([
            db
                .select({ url: media.url })
                .from(media)
                .where(eq(media.postId, postId)),
            db
                .select({ url: videos.url })
                .from(videos)
                .where(eq(videos.postId, postId)),
        ]);

        // Related media, comments, and reactions are removed by ON DELETE CASCADE.
        await db.delete(posts).where(eq(posts.id, postId));
        await invalidatePostServiceCaches();
        await deleteUnusedCloudinaryAssets(
            [
                ...(existing.coverUrl ? [existing.coverUrl] : []),
                ...postMedia.map((row) => row.url),
                ...postVideos.map((row) => row.url),
            ],
            existing.authorId,
        );
        return { id: postId };
    }

    public async getFeed(
        currentUserId?: string,
        options: FeedOptions = {},
    ): Promise<FeedPage> {
        const rawLimit = Number(options.limit);
        const limit = Number.isFinite(rawLimit)
            ? Math.min(FEED_MAX_LIMIT, Math.max(1, Math.trunc(rawLimit)))
            : FEED_DEFAULT_LIMIT;

        const sort =
            options.sort && FEED_SORTS.has(options.sort) ? options.sort : "new";

        const rangeMs = options.range
            ? FEED_RANGE_MS[options.range] ?? null
            : null;

        const query = String(options.q ?? "")
            .trim()
            .slice(0, FEED_MAX_QUERY_LENGTH);
        const tag = normalizeTag(String(options.tag ?? ""));
        const followedTags = [
            ...new Set(
                (options.tags ?? [])
                    .map((value) => normalizeTag(String(value)))
                    .filter(Boolean),
            ),
        ].slice(0, FEED_FOR_YOU_MAX_TAGS);
        const filterTags = [
            ...new Set(
                (options.filterTags ?? [])
                    .map((value) => normalizeTag(String(value)))
                    .filter(Boolean),
            ),
        ].slice(0, FEED_FOR_YOU_MAX_TAGS);
        const filterTagsMode = Array.isArray(options.filterTags);

        if (filterTagsMode && filterTags.length === 0) {
            return { posts: [], hasMore: false, nextCursor: null };
        }

        const idsMode = Array.isArray(options.ids);
        const ids = idsMode
            ? [
                  ...new Set(
                      options
                          .ids!.map((id) => String(id).trim())
                          .filter((id) => UUID_PATTERN.test(id)),
                  ),
              ].slice(0, FEED_MAX_IDS)
            : [];

        if (idsMode && ids.length === 0) {
            return { posts: [], hasMore: false, nextCursor: null };
        }

        const following = options.following === true;
        if (following && !currentUserId) {
            return { posts: [], hasMore: false, nextCursor: null };
        }

        const pageSize = idsMode ? ids.length : limit;
        const cursor = decodeFeedCursor(options.cursor);
        const offset = idsMode
            ? 0
            : cursor.mode === "offset"
              ? cursor.offset
              : 0;
        const useKeyset =
            !idsMode && sort === "new" && cursor.mode === "keyset";

        const conditions = [eq(posts.status, "published")];

        if (useKeyset && cursor.mode === "keyset") {
            conditions.push(
                sql<boolean>`(
                    ${feedPostTimeSql} < ${cursor.time}
                    or (
                        ${feedPostTimeSql} = ${cursor.time}
                        and "posts"."id" < ${cursor.id}
                    )
                )`,
            );
        }

        if (rangeMs && (sort === "top" || sort === "best")) {
            conditions.push(
                sql<boolean>`${feedPostTimeSql} >= ${new Date(Date.now() - rangeMs)}`,
            );
        }

        if (idsMode) {
            conditions.push(inArray(posts.id, ids));
        }

        if (tag) {
            conditions.push(sql<boolean>`${tag} = any("posts"."tags")`);
        }

        if (filterTags.length > 0) {
            conditions.push(
                sql<boolean>`"posts"."tags" && array[${feedSqlList(filterTags)}]::text[]`,
            );
        }

        if (query) {
            const pattern = `%${escapeLikePattern(query)}%`;
            const useTrgm = query.length >= 3;
            conditions.push(
                or(
                    ilike(posts.title, pattern),
                    ilike(posts.content, pattern),
                    ...(useTrgm
                        ? [
                              sql<boolean>`${posts.title} % ${query}`,
                              sql<boolean>`${posts.content} % ${query}`,
                          ]
                        : []),
                    sql<boolean>`exists(
                        select 1
                        from unnest("posts"."tags") as "tag"("name")
                        where "tag"."name" ilike ${pattern}
                    )`,
                    sql<boolean>`exists(
                        select 1
                        from "accounts"
                        where "accounts"."id" = "posts"."author_id"
                          and (
                              "accounts"."username" ilike ${pattern}
                              or "accounts"."display_name" ilike ${pattern}
                              ${
                                  useTrgm
                                      ? sql`or "accounts"."username" % ${query} or "accounts"."display_name" % ${query}`
                                      : sql``
                              }
                          )
                    )`,
                )!,
            );
        }

        if (following && currentUserId) {
            conditions.push(sql<boolean>`exists(
                select 1
                from "follows"
                where "follows"."follower_id" = ${currentUserId}
                  and "follows"."following_id" = "posts"."author_id"
            )`);
        }

        if (currentUserId) {
            conditions.push(notBlockedWith(currentUserId, posts.authorId));
        }

        const scoreSql =
            sort === "top"
                ? feedEngagementSql
                : sort === "rising"
                  ? feedRisingScoreSql
                  : sort === "best"
                    ? feedBestScoreSql
                    : feedHotScoreSql;

        const loadPage = async (): Promise<FeedPage> => {
            let orderBy: SQL[];
            if (sort === "new") {
                orderBy = [desc(feedPostTimeSql), desc(posts.id)];
            } else if (sort === "for you") {
                if (currentUserId) {
                    const taste = await loadViewerTaste(currentUserId);
                    const forYouScore = buildForYouScoreSql(
                        currentUserId,
                        taste,
                        followedTags,
                    );
                    orderBy = [
                        desc(forYouScore),
                        desc(feedPostTimeSql),
                        desc(posts.id),
                    ];
                } else {
                    orderBy = [
                        desc(feedHotScoreSql),
                        desc(feedPostTimeSql),
                        desc(posts.id),
                    ];
                }
            } else {
                orderBy = [
                    desc(scoreSql),
                    desc(feedPostTimeSql),
                    desc(posts.id),
                ];
            }

            const rows = await db.query.posts.findMany({
                where: and(...conditions),
                orderBy,
                limit: idsMode ? pageSize : pageSize + 1,
                offset: useKeyset ? 0 : offset,
                columns: feedSummaryColumns,
                with: {
                    author: { columns: publicAuthorColumns },
                    media: true,
                    videos: true,
                },
                extras: feedRowExtras(),
            });

            const hasMore = !idsMode && rows.length > pageSize;
            const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
            const pagePostsWithTaggedUsers = await prepareFeedPosts(pageRows);

            return {
                posts: pagePostsWithTaggedUsers,
                hasMore,
                nextCursor:
                    hasMore && !idsMode
                        ? sort === "new" && pageRows.length > 0
                            ? encodeKeysetCursor(
                                  pageRows[pageRows.length - 1].publishedAt ??
                                      pageRows[pageRows.length - 1].createdAt,
                                  String(pageRows[pageRows.length - 1].id),
                              )
                            : encodeOffsetCursor(offset + pageSize)
                        : null,
            };
        };

        const cacheKey = [
            "feed",
            `sort=${encodeURIComponent(sort)}`,
            `range=${encodeURIComponent(rangeMs ? options.range ?? "" : "")}`,
            `q=${encodeURIComponent(query)}`,
            `tag=${encodeURIComponent(tag)}`,
            sort === "for you"
                ? `tags=${encodeURIComponent([...followedTags].sort().join(","))}`
                : "",
            filterTags.length > 0
                ? `filterTags=${encodeURIComponent([...filterTags].sort().join(","))}`
                : "",
            `viewer=${cacheViewer(currentUserId)}`,
            `following=${following ? cacheViewer(currentUserId) : "all"}`,
            `limit=${pageSize}`,
            idsMode
                ? `ids=${ids.join(",")}`
                : cursor.mode === "keyset"
                  ? `cursor=k:${cursor.time.toISOString()}:${cursor.id}`
                  : `cursor=o:${offset}`,
        ].join(":");

        const page = idsMode
            ? await loadPage()
            : await getOrSetPostCache(
                  cacheKey,
                  FEED_CACHE_TTL_SECONDS,
                  loadPage,
                  ["feed"],
              );

        return applyViewerFlags(page, currentUserId);
    }

    public async getRelatedPosts(
        postId: string,
        currentUserId?: string,
        options: { limit?: number } = {},
    ): Promise<FeedPage> {
        const rawLimit = Number(options.limit);
        const limit = Number.isFinite(rawLimit)
            ? Math.min(RELATED_MAX_LIMIT, Math.max(1, Math.trunc(rawLimit)))
            : RELATED_DEFAULT_LIMIT;

        const seed = await db.query.posts.findFirst({
            where: currentUserId
                ? and(
                      eq(posts.id, postId),
                      eq(posts.status, "published"),
                      notBlockedWith(currentUserId, posts.authorId),
                  )
                : and(eq(posts.id, postId), eq(posts.status, "published")),
            columns: { id: true, authorId: true, tags: true },
        });
        if (!seed) throw new AppError("Post not found.", 404);

        const seedTags = [
            ...new Set(
                (seed.tags ?? [])
                    .map((value) => normalizeTag(String(value)))
                    .filter(Boolean),
            ),
        ].slice(0, 10);

        const cacheKey = `${POST_CACHE_PREFIX}:post:related:${cacheViewer(currentUserId)}:${encodeURIComponent(postId)}:${limit}`;

        const page = await getOrSetPostCache<FeedPage>(
            cacheKey,
            POST_CACHE_TTL_SECONDS,
            async () => {
                const taste: ViewerTaste = currentUserId
                    ? await loadViewerTaste(currentUserId)
                    : {
                          followedAuthorIds: [],
                          affinityAuthorIds: [],
                          affinityTags: [],
                      };

                const conditions: SQL[] = [
                    eq(posts.status, "published"),
                    ne(posts.id, seed.id),
                ];
                if (currentUserId) {
                    conditions.push(
                        notBlockedWith(currentUserId, posts.authorId),
                    );
                }

                const followedAuthorSql = taste.followedAuthorIds.length
                    ? sql`case when "posts"."author_id" in (${feedSqlList(taste.followedAuthorIds)}) then 0.9 else 0 end`
                    : sql`0`;
                const affinityAuthorSql = taste.affinityAuthorIds.length
                    ? sql`case when "posts"."author_id" in (${feedSqlList(taste.affinityAuthorIds)}) then 0.5 else 0 end`
                    : sql`0`;

                const relatedScoreSql = sql`(
                    ((${feedEngagementSql}) + 1.5) / power(
                        greatest(0.25, extract(epoch from (now() - ${feedPostTimeSql})) / 86400.0) + 2.0,
                        1.1
                    )
                    + ${feedTagMatchCountSql(seedTags)} * 3.0
                    + case when "posts"."author_id" = ${seed.authorId} then 1.25 else 0 end
                    + ${followedAuthorSql}
                    + ${affinityAuthorSql}
                    + least(${feedTagMatchCountSql(taste.affinityTags)}, 4) * 0.35
                )`;

                const rows = await db.query.posts.findMany({
                    where: and(...conditions),
                    orderBy: [
                        desc(relatedScoreSql),
                        desc(feedPostTimeSql),
                        desc(posts.id),
                    ],
                    limit,
                    columns: feedSummaryColumns,
                    with: {
                        author: { columns: publicAuthorColumns },
                        media: true,
                        videos: true,
                    },
                    extras: feedRowExtras(),
                });

                return {
                    posts: await prepareFeedPosts(rows),
                    hasMore: false,
                    nextCursor: null,
                };
            },
            ["feed", `post:${postId}`],
        );

        return applyViewerFlags(page, currentUserId);
    }

    /** Loads a post by internal UUID (used by the editor). */
    public async getPostById(postId: string, currentUserId?: string) {
        const cacheKey = `${POST_CACHE_PREFIX}:post:id:${cacheViewer(currentUserId)}:${encodeURIComponent(postId)}`;

        return getOrSetPostCache(
            cacheKey,
            POST_CACHE_TTL_SECONDS,
            async () => {
                const visibilityCondition = currentUserId
                    ? or(
                          eq(posts.status, "published"),
                          eq(posts.authorId, currentUserId),
                      )
                    : eq(posts.status, "published");
                const post = await db.query.posts.findFirst({
                    where: currentUserId
                        ? and(
                              eq(posts.id, postId),
                              visibilityCondition,
                              notBlockedWith(currentUserId, posts.authorId),
                          )
                        : and(eq(posts.id, postId), visibilityCondition),
                    with: {
                        author: { columns: publicAuthorColumns },
                        media: true,
                        videos: true,
                    },
                    extras: postExtras(currentUserId),
                });

                if (!post) {
                    throw new AppError("Post not found.", 404);
                }

                const merged = mergePostVideos(post);
                const taggedUserMap = await loadTaggedUserMap([post]);

                return withTaggedUsers(merged, taggedUserMap);
            },
            ["post-detail", `post:${postId}`],
        );
    }

    public async getPostByUsernameAndSlug(
        username: string,
        slug: string,
        currentUserId?: string,
    ) {
        const cleanUsername = username.trim().toLowerCase();
        const cleanSlug = slug.trim();
        if (!cleanUsername || !cleanSlug) {
            throw new AppError("Post not found.", 404);
        }

        const cacheKey = `${POST_CACHE_PREFIX}:post:slug:${cacheViewer(currentUserId)}:${encodeURIComponent(cleanUsername)}:${encodeURIComponent(cleanSlug)}`;

        return getOrSetPostCache(
            cacheKey,
            POST_CACHE_TTL_SECONDS,
            async () => {
                const visibilityCondition = currentUserId
                    ? or(
                          eq(posts.status, "published"),
                          eq(posts.authorId, currentUserId),
                      )
                    : eq(posts.status, "published");
                const post = await db.query.posts.findFirst({
                    where: currentUserId
                        ? and(
                              eq(posts.slug, cleanSlug),
                              visibilityCondition,
                              notBlockedWith(currentUserId, posts.authorId),
                          )
                        : and(eq(posts.slug, cleanSlug), visibilityCondition),
                    with: {
                        author: {
                            columns: { ...publicAuthorColumns, bio: true },
                        },
                        media: true,
                        videos: true,
                    },
                    extras: postExtras(currentUserId),
                });

                if (
                    !post ||
                    post.author.username.toLowerCase() !== cleanUsername
                ) {
                    throw new AppError("Post not found.", 404);
                }

                // These two independent queries run together, not sequentially.
                const followingQuery =
                    currentUserId && currentUserId !== post.author.id
                        ? db
                              .select({ id: follows.id })
                              .from(follows)
                              .where(
                                  and(
                                      eq(follows.followerId, currentUserId),
                                      eq(follows.followingId, post.author.id),
                                  ),
                              )
                              .limit(1)
                        : Promise.resolve([] as { id: string }[]);

                const [followerRows, followingRows] = await Promise.all([
                    db
                        .select({ count: sql<number>`count(*)::int` })
                        .from(follows)
                        .where(eq(follows.followingId, post.author.id)),
                    followingQuery,
                ]);

                const followersCount = followerRows[0]?.count ?? 0;
                const isFollowing = followingRows.length > 0;
                const merged = mergePostVideos(post);
                const taggedUserMap = await loadTaggedUserMap([post]);

                return {
                    ...withTaggedUsers(merged, taggedUserMap),
                    author: {
                        ...merged.author,
                        isFollowing,
                        followersCount,
                        relationship: { isFollowing },
                        stats: { followersCount },
                    },
                };
            },
            ["post-detail", `post-slug:${cleanSlug}`],
        );
    }

    public async votePost(
        postId: string,
        accountId: string,
        direction: VoteDirection,
    ) {
        const result = await db.transaction(async (tx) => {
            const post = await tx.query.posts.findFirst({
                where: and(
                    eq(posts.id, postId),
                    notBlockedWith(accountId, posts.authorId),
                ),
                columns: { id: true, status: true, authorId: true },
            });

            if (
                !post ||
                (post.status !== "published" && post.authorId !== accountId)
            ) {
                throw new AppError("Post not found.", 404);
            }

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