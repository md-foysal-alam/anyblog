import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../db/db.ts";
import { accounts, postMarkdown, posts } from "../../models/schema.ts";

const RESULT_LIMIT = 6;

const escapeLikePattern = (value: string) =>
    value.replace(/[\\%_]/g, "\\$&");

class SearchService {
    public async search(query: string) {
        const pattern = `%${escapeLikePattern(query)}%`;

        const [users, postResults] = await Promise.all([
            db
                .select({
                    id: accounts.id,
                    username: accounts.username,
                    displayName: accounts.displayName,
                    avatarUrl: accounts.avatarUrl,
                })
                .from(accounts)
                .where(
                    or(
                        ilike(accounts.username, pattern),
                        ilike(accounts.displayName, pattern),
                    ),
                )
                .orderBy(accounts.username)
                .limit(RESULT_LIMIT),
            db
                .select({
                    id: posts.id,
                    title: posts.title,
                    slug: posts.slug,
                    createdAt: posts.createdAt,
                    snippet: sql<string>`left(coalesce(${postMarkdown.content}, ''), 180)`,
                    author: {
                        username: accounts.username,
                        displayName: accounts.displayName,
                        avatarUrl: accounts.avatarUrl,
                    },
                })
                .from(posts)
                .innerJoin(accounts, eq(posts.authorId, accounts.id))
                .leftJoin(postMarkdown, eq(postMarkdown.postId, posts.id))
                .where(
                    and(
                        eq(posts.status, "published"),
                        or(
                            ilike(posts.title, pattern),
                            ilike(postMarkdown.content, pattern),
                            ilike(accounts.username, pattern),
                            ilike(accounts.displayName, pattern),
                        ),
                    ),
                )
                .orderBy(desc(posts.createdAt))
                .limit(RESULT_LIMIT),
        ]);

        return { users, posts: postResults };
    }
}

export default new SearchService();
