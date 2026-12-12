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

import { and, asc, desc, eq, or } from "drizzle-orm";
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

        const [post] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.id, postId))
            .limit(1);
        if (!post) throw new appError("Post not found.", 404);

        if (input.parentId) {
            const [parent] = await db
                .select({ id: comments.id, postId: comments.postId })
                .from(comments)
                .where(eq(comments.id, input.parentId))
                .limit(1);

            if (!parent) throw new appError("Parent comment not found.", 404);
            if (parent.postId !== postId) {
                throw new appError(
                    "Parent comment belongs to a different post.",
                    400,
                );
            }
        }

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

        const [author] = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
            })
            .from(accounts)
            .where(eq(accounts.id, authorId))
            .limit(1);

        return { ...comment, author, replies: [] };
    }

    public async getCommentsForPost(postId: string, currentUserId?: string) {
        const visibilityCondition = currentUserId
            ? or(
                  eq(posts.status, "published"),
                  eq(posts.authorId, currentUserId),
              )
            : eq(posts.status, "published");

        const rows = await db
            .select({
                commentId: comments.id,
                parentId: comments.parentId,
                commentContent: comments.content,
                commentCreatedAt: comments.createdAt,
                commentAuthorId: accounts.id,
                commentAuthorUsername: accounts.username,
                commentAuthorDisplayName: accounts.displayName,
                commentAuthorAvatarUrl: accounts.avatarUrl,
            })
            .from(posts)
            .leftJoin(comments, eq(comments.postId, posts.id))
            .leftJoin(accounts, eq(comments.authorId, accounts.id))
            .where(and(eq(posts.id, postId), visibilityCondition))
            .orderBy(desc(comments.createdAt));

        if (rows.length === 0) {
            throw new appError("Post not found.", 404);
        }

        const nodes = new Map<string, any>();
        const orderedNodes: any[] = [];

        for (const row of rows) {
            if (!row.commentId) continue;

            const node = {
                id: row.commentId,
                parentId: row.parentId,
                content: row.commentContent ?? "",
                createdAt: row.commentCreatedAt,
                author: {
                    id: row.commentAuthorId,
                    username: row.commentAuthorUsername,
                    displayName: row.commentAuthorDisplayName,
                    avatarUrl: row.commentAuthorAvatarUrl,
                },
                replies: [] as any[],
            };

            nodes.set(node.id, node);
            orderedNodes.push(node);
        }

        const roots: any[] = [];

        for (const node of orderedNodes) {
            const parent = node.parentId ? nodes.get(node.parentId) : undefined;
            if (parent) {
                parent.replies.push(node);
            } else {
                roots.push(node);
            }
        }

        return roots;
    }
}

export default new CommentService();
