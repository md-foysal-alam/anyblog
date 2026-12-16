// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0.

import { and, desc, eq, or } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import { comments, accounts, posts } from "../../models/schema.ts";

class CommentService {
    public async getCommentsForPost(
        postId: string,
        currentUserId?: string,
    ) {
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
            .where(
                and(
                    eq(posts.id, postId),
                    visibilityCondition,
                ),
            )

            .orderBy(desc(comments.createdAt));

        if (rows.length === 0) {
            throw new AppError("Post not found.", 404);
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
            const parent = node.parentId
                ? nodes.get(node.parentId)
                : undefined;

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