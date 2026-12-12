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

import { eq, asc, desc } from "drizzle-orm";
import appError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { comments, accounts, posts } from "../../models/schema.ts";
import type { CreateCommentInput } from "../../types/types.ts";

class CommentService {
    public async createComment(
        postId: string,
        authorId: string,
        input: CreateCommentInput,
    ) {
        const content = String(input.content ?? "").trim();

        if (!content) throw new appError("Comment content is required.", 400);

        // Verify post exists first
        const [post] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.id, postId))
            .limit(1);
        if (!post) throw new appError("Post not found.", 404);

        const now = new Date();
        const [comment] = await db
            .insert(comments)
            .values({
                postId,
                authorId,
                content,
                parentId: input.parentId || null,
                createdAt: now,
                updatedAt: now,
            })
            .returning();

        return comment;
    }

    public async getCommentsForPost(postId: string) {
        const result = await db
            .select({
                id: comments.id,
                content: comments.content,
                createdAt: comments.createdAt,
                author: {
                    id: accounts.id,
                    username: accounts.username,
                    displayName: accounts.displayName,
                    avatarUrl: accounts.avatarUrl,
                },
            })
            .from(comments)
            .innerJoin(accounts, eq(comments.authorId, accounts.id))
            .where(eq(comments.postId, postId))
            .orderBy(desc(comments.createdAt));

        return result;
    }
}

export default new CommentService();
