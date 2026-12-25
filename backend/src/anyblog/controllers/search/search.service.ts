import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../db/db.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { accounts, communityGroups, posts } from "../../models/schema.ts";

const RESULT_LIMIT = 20;
const TAG_LIMIT = 8;
const GROUP_LIMIT = 12;
const MAX_LIMIT = 50;

const escapeLikePattern = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export const normalizeTag = (value: string) =>
    value.replace(/^#+/, "").trim().toLowerCase();

const groupSelect = {
    id: communityGroups.id,
    name: communityGroups.name,
    slug: communityGroups.slug,
    description: communityGroups.description,
    coverUrl: communityGroups.coverUrl,
    privacy: communityGroups.privacy,
    memberCount: sql<number>`(
        select count(*)::int from "community_group_members" cgm
        where cgm."group_id" = ${communityGroups.id}
          and cgm."status" = 'active'
    )`,
    postCount: sql<number>`(
        select count(*)::int from "community_group_posts" cgp
        where cgp."group_id" = ${communityGroups.id}
          and cgp."status" = 'published'
    )`,
    createdAt: communityGroups.createdAt,
};

const postSelect = {
    id: posts.id,
    title: posts.title,
    theme: posts.theme,
    tags: posts.tags,
    slug: posts.slug,
    createdAt: posts.createdAt,
    snippet: sql<string>`left(coalesce(${posts.content}, ''), 180)`,
    author: {
        username: accounts.username,
        displayName: accounts.displayName,
        avatarUrl: accounts.avatarUrl,
    },
};

const clampLimit = (value?: number) =>
    Math.min(Math.max(value ?? RESULT_LIMIT, 1), MAX_LIMIT);
const clampOffset = (value?: number) => Math.max(value ?? 0, 0);

class SearchService {
    /**
     * Global search: people, matching tags (with post counts) and posts.
     * Supports offset/limit pagination for posts.
     *
     * If `options.tag` is provided, routes to searchByTag() instead.
     */
    public async search(
        query: string | undefined,
        currentUserId?: string,
        options: { tag?: string; limit?: number; offset?: number } = {},
    ) {
        if (options.tag) {
            return this.searchByTag(options.tag, currentUserId, options);
        }

        const term = (query ?? "").trim();
        const limit = clampLimit(options.limit);
        const offset = clampOffset(options.offset);
        const includeMeta = offset === 0;

        if (!term) {
            return {
                users: [],
                tags: [],
                groups: [],
                posts: [],
                pagination: { hasMore: false, nextOffset: 0, limit },
            };
        }

        const pattern = `%${escapeLikePattern(term)}%`;
        const normalizedTag = normalizeTag(term);
        const tagPattern = `%${escapeLikePattern(normalizedTag)}%`;

        const userConditions = [
            or(
                ilike(accounts.username, pattern),
                ilike(accounts.displayName, pattern),
            )!,
        ];

        const postConditions = [
            eq(posts.status, "published"),
            or(
                ilike(posts.title, pattern),
                ilike(posts.content, pattern),
                sql<boolean>`exists(
                    select 1
                    from unnest(${posts.tags}) as "tag"("name")
                    where "tag"."name" ilike ${pattern}
                )`,
                ilike(accounts.username, pattern),
                ilike(accounts.displayName, pattern),
            )!,
        ];

        if (currentUserId) {
            userConditions.push(notBlockedWith(currentUserId, accounts.id));
            postConditions.push(notBlockedWith(currentUserId, posts.authorId));
        }

        const blockedFilter = currentUserId
            ? sql`and ${notBlockedWith(currentUserId, posts.authorId)}`
            : sql``;

        const usersQuery: Promise<any[]> = includeMeta
            ? db
                  .select({
                      id: accounts.id,
                      username: accounts.username,
                      displayName: accounts.displayName,
                      avatarUrl: accounts.avatarUrl,
                  })
                  .from(accounts)
                  .where(and(...userConditions))
                  .orderBy(
                      desc(
                          sql`greatest(
                              similarity(${accounts.username}, ${term}),
                              similarity(coalesce(${accounts.displayName}, ''), ${term})
                          )`,
                      ),
                      accounts.username,
                  )
                  .limit(RESULT_LIMIT)
            : Promise.resolve([]);

        const tagsQuery: Promise<any> =
            includeMeta && normalizedTag
                ? db.execute(sql`
                      select "t"."name" as "name", count(*)::int as "count"
                      from ${posts}, unnest(${posts.tags}) as "t"("name")
                      where ${posts.status} = 'published'
                        and "t"."name" ilike ${tagPattern}
                        ${blockedFilter}
                      group by "t"."name"
                      order by count(*) desc, "t"."name"
                      limit ${TAG_LIMIT}
                  `)
                : Promise.resolve([]);

        const groupsQuery: Promise<any[]> = includeMeta
            ? db
                  .select(groupSelect)
                  .from(communityGroups)
                  .where(
                      and(
                          eq(communityGroups.privacy, "public"),
                          or(
                              ilike(communityGroups.name, pattern),
                              ilike(communityGroups.slug, pattern),
                              ilike(communityGroups.description, pattern),
                          )!,
                      ),
                  )
                  .orderBy(
                      desc(
                          sql`greatest(
                              similarity(${communityGroups.name}, ${term}),
                              similarity(${communityGroups.slug}, ${term}),
                              similarity(coalesce(${communityGroups.description}, ''), ${term})
                          )`,
                      ),
                      desc(communityGroups.createdAt),
                  )
                  .limit(GROUP_LIMIT)
            : Promise.resolve([]);

        const postsQuery = db
            .select(postSelect)
            .from(posts)
            .innerJoin(accounts, eq(posts.authorId, accounts.id))
            .where(and(...postConditions))
            .orderBy(
                desc(
                    sql`greatest(
                        similarity(${posts.title}, ${term}),
                        similarity(coalesce(${accounts.username}, ''), ${term}),
                        similarity(coalesce(${accounts.displayName}, ''), ${term})
                    )`,
                ),
                desc(posts.createdAt),
            )
            .limit(limit + 1) // probe for hasMore
            .offset(offset);

        const [users, tagRows, groups, postRows] = await Promise.all([
            usersQuery,
            tagsQuery,
            groupsQuery,
            postsQuery,
        ]);

        const tags = (
            Array.isArray(tagRows) ? tagRows : (tagRows as any).rows
        ) as { name: string; count: number }[];

        const hasMore = postRows.length > limit;
        const postResults = hasMore ? postRows.slice(0, limit) : postRows;

        return {
            users,
            tags,
            groups,
            posts: postResults,
            pagination: {
                hasMore,
                nextOffset: offset + postResults.length,
                limit,
            },
        };
    }

    /**
     * All published posts that use an exact tag. Paginated.
     */
    public async searchByTag(
        rawTag: string,
        currentUserId?: string,
        options: { limit?: number; offset?: number } = {},
    ) {
        const tag = normalizeTag(rawTag);
        const limit = clampLimit(options.limit);
        const offset = clampOffset(options.offset);

        if (!tag) {
            return {
                users: [],
                tags: [],
                groups: [],
                posts: [],
                pagination: { hasMore: false, nextOffset: 0, limit },
            };
        }

        const conditions = [
            eq(posts.status, "published"),
            sql<boolean>`exists(
                select 1
                from unnest(${posts.tags}) as "t"("name")
                where lower("t"."name") = ${tag}
            )`,
        ];

        if (currentUserId) {
            conditions.push(notBlockedWith(currentUserId, posts.authorId));
        }

        const postRows = await db
            .select(postSelect)
            .from(posts)
            .innerJoin(accounts, eq(posts.authorId, accounts.id))
            .where(and(...conditions))
            .orderBy(desc(posts.createdAt))
            .limit(limit + 1)
            .offset(offset);

        const hasMore = postRows.length > limit;
        const postResults = hasMore ? postRows.slice(0, limit) : postRows;

        return {
            users: [],
            tags: [],
            groups: [],
            posts: postResults,
            pagination: {
                hasMore,
                nextOffset: offset + postResults.length,
                limit,
            },
        };
    }
}

export default new SearchService();