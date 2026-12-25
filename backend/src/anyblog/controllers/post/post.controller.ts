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

import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import PostService from "./post.service.ts";

class PostController {
    public getFeed = asyncHandler(async (req: Request, res: Response) => {
        const userId = (req as any).account?.id as string | undefined;
        const queryValue = (key: string) => {
            const value = req.query[key];
            if (typeof value === "string") return value;
            // Zod coerces numeric query params (for example limit) to numbers.
            if (typeof value === "number") return String(value);
            return undefined;
        };

        const limitValue = queryValue("limit");
        const idsValue = queryValue("ids");
        const tagsValue = queryValue("tags");
        const filterTagsValue = queryValue("filterTags");
        const feed = await PostService.getFeed(userId, {
            limit: limitValue !== undefined ? Number(limitValue) : undefined,
            cursor: queryValue("cursor"),
            sort: queryValue("sort"),
            range: queryValue("range"),
            q: queryValue("q"),
            tag: queryValue("tag"),
            tags:
                tagsValue !== undefined
                    ? tagsValue
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter(Boolean)
                    : undefined,
            filterTags:
                filterTagsValue !== undefined
                    ? filterTagsValue
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter(Boolean)
                    : undefined,
            ids:
                idsValue !== undefined
                    ? idsValue
                          .split(",")
                          .map((id) => id.trim())
                          .filter(Boolean)
                    : undefined,
            following: ["1", "true"].includes(
                (queryValue("following") ?? "").toLowerCase(),
            ),
        });

        return res.status(200).json({
            success: true,
            message: "Feed loaded",
            data: feed,
        });
    });

    public getRelatedPosts = asyncHandler(
        async (req: Request, res: Response) => {
            const userId = (req as any).account?.id as string | undefined;
            const limitValue = Number(req.query.limit);
            const feed = await PostService.getRelatedPosts(
                String(req.params.id),
                userId,
                {
                    limit: Number.isFinite(limitValue)
                        ? limitValue
                        : undefined,
                },
            );

            return res.status(200).json({
                success: true,
                message: "Related posts loaded",
                data: feed,
            });
        },
    );

    // UUID endpoint, used by the editor.
    public getPost = asyncHandler(async (req: Request, res: Response) => {
        const userId = (req as any).account?.id as string | undefined;
        const postId = String(req.params.id);
        const post = await PostService.getPostById(postId, userId);

        return res.status(200).json({
            success: true,
            message: "Post loaded",
            data: post,
        });
    });

    // GET /anyblog/posts/:username/post/:slug
    public getPostByUsernameAndSlug = asyncHandler(
        async (req: Request, res: Response) => {
            const userId = (req as any).account?.id as string | undefined;
            const post = await PostService.getPostByUsernameAndSlug(
                String(req.params.username),
                String(req.params.slug),
                userId,
            );

            return res.status(200).json({
                success: true,
                message: "Post loaded",
                data: post,
            });
        },
    );

    public createPost = asyncHandler(async (req: Request, res: Response) => {
        const authorId = (req as any).account?.id;
        if (!authorId) throw new AppError("Unauthorized", 401);
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            throw new AppError("Invalid request body.", 400);
        }

        const post = await PostService.createPost(authorId, req.body);

        return res.status(201).json({
            success: true,
            message: "Post created",
            data: post,
        });
    });

    public updatePost = asyncHandler(async (req: Request, res: Response) => {
        const authorId = (req as any).account?.id;
        if (!authorId) throw new AppError("Unauthorized", 401);
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            throw new AppError("Invalid request body.", 400);
        }

        const postId = String(req.params.id);
        const updated = await PostService.updatePost(
            postId,
            authorId,
            req.body,
        );

        return res.status(200).json({
            success: true,
            message: "Post updated",
            data: updated,
        });
    });

    public deletePost = asyncHandler(async (req: Request, res: Response) => {
        const authorId = (req as any).account?.id;
        if (!authorId) throw new AppError("Unauthorized", 401);

        const postId = String(req.params.id);
        await PostService.deletePost(postId, authorId);

        return res.status(200).json({
            success: true,
            message: "Post deleted",
        });
    });

    public vote = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized", 401);

        const direction = req.body?.direction;
        if (direction !== "upvote" && direction !== "downvote") {
            throw new AppError("Vote direction must be upvote or downvote.", 400);
        }

        const result = await PostService.votePost(
            String(req.params.id),
            accountId,
            direction,
        );

        return res.status(200).json({
            success: true,
            message: result.myVote ? "Vote saved" : "Vote removed",
            data: result,
        });
    });
}

export default new PostController();