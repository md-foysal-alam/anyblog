import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../db/db.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { accounts, posts } from "../../models/schema.ts";

const RESULT_LIMIT = 6;

const escapeLikePattern = (value: string) =>
    value.replace(/[\\%_]/g, "\\$&");

class SearchService {
    public async search(query: string, currentUserId?: string) {
        const pattern = `%${escapeLikePattern(query)}%`;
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
            userConditions.push(
                notBlockedWith(currentUserId, accounts.id),
            );
            postConditions.push(
                notBlockedWith(currentUserId, posts.authorId),
            );
        }

        const [users, postResults] = await Promise.all([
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
                .select({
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
                })
                .from(posts)
                .innerJoin(accounts, eq(posts.authorId, accounts.id))
                .where(and(...postConditions))
                .orderBy(desc(posts.createdAt))
                .limit(RESULT_LIMIT),
        ]);

        return { users, posts: postResults };
    }
}

export default new SearchService();
