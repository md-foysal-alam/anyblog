import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../db/db.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { accounts, posts } from "../../models/schema.ts";

const RESULT_LIMIT = 20;
const TAG_LIMIT = 8;
const TAG_POST_LIMIT = 50;

const escapeLikePattern = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export const normalizeTag = (value: string) =>
    value.replace(/^#+/, "").trim().toLowerCase();

const postSelect = {
    id: posts.id,
    title: posts.title,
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

class SearchService {
    /**
     * Global search: people, matching tags (with post counts) and posts.
     */
    public async search(query: string, currentUserId?: string) {
        const pattern = `%${escapeLikePattern(query)}%`;
        const normalizedTag = normalizeTag(query);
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

        // Matching tags, with how many published posts use each one.
        const blockedFilter = currentUserId
            ? sql`and ${notBlockedWith(currentUserId, posts.authorId)}`
            : sql``;

        const tagsQuery = normalizedTag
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

        const [users, postResults, tagRows] = await Promise.all([
            db
                .select({
                    id: accounts.id,
                    username: accounts.username,
                    displayName: accounts.displayName,
                    avatarUrl: accounts.avatarUrl,
                })
                .from(accounts)
                .where(and(...userConditions))
                .orderBy(accounts.username)
                .limit(RESULT_LIMIT),
            db
                .select(postSelect)
                .from(posts)
                .innerJoin(accounts, eq(posts.authorId, accounts.id))
                .where(and(...postConditions))
                .orderBy(desc(posts.createdAt))
                .limit(RESULT_LIMIT),
            tagsQuery,
        ]);

        // node-postgres returns { rows }, postgres-js returns an array.
        const tags = (
            Array.isArray(tagRows) ? tagRows : (tagRows as any).rows
        ) as { name: string; count: number }[];

        return { users, posts: postResults, tags };
    }

    /**
     * All published posts that use an exact tag.
     */
    public async searchByTag(rawTag: string, currentUserId?: string) {
        const tag = normalizeTag(rawTag);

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

        const postResults = await db
            .select(postSelect)
            .from(posts)
            .innerJoin(accounts, eq(posts.authorId, accounts.id))
            .where(and(...conditions))
            .orderBy(desc(posts.createdAt))
            .limit(TAG_POST_LIMIT);

        return { users: [], tags: [], posts: postResults, tag };
    }
}

export default new SearchService();