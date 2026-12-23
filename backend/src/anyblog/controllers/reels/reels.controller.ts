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
import { reelsService } from "./reels.service.ts";

const getAccountId = (req: Request): string => {
    const accountId = (req as any).account?.id;
    if (!accountId) throw new AppError("Unauthorized", 401);
    return String(accountId);
};

const getOptionalAccountId = (req: Request): string | undefined => {
    const accountId = (req as any).account?.id;
    return accountId ? String(accountId) : undefined;
};

class ReelsController {
    public list = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.listReels(
            getOptionalAccountId(req),
            {
                limit: req.query.limit ? Number(req.query.limit) : undefined,
                cursor:
                    typeof req.query.cursor === "string"
                        ? req.query.cursor
                        : undefined,
                sort:
                    typeof req.query.sort === "string"
                        ? req.query.sort
                        : undefined,
                username:
                    typeof req.query.username === "string"
                        ? req.query.username
                        : undefined,
                saved:
                    typeof req.query.saved === "string"
                        ? req.query.saved
                        : undefined,
            },
        );

        return res.status(200).json({
            success: true,
            message: "Reels loaded",
            data: result,
        });
    });

    public get = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.getReel(
            String(req.params.id),
            getOptionalAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "Reel loaded",
            data: result,
        });
    });

    public videoLibrary = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.listVideoLibrary(getAccountId(req));
        return res.status(200).json({
            success: true,
            message: "Video library loaded",
            data: result,
        });
    });

    public create = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.createReel(
            getAccountId(req),
            req.body ?? {},
        );
        return res.status(201).json({
            success: true,
            message: "Reel created",
            data: result,
        });
    });

    public update = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.updateReel(
            String(req.params.id),
            getAccountId(req),
            req.body ?? {},
        );
        return res.status(200).json({
            success: true,
            message: "Reel updated",
            data: result,
        });
    });

    public remove = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.deleteReel(
            String(req.params.id),
            getAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "Reel deleted",
            data: result,
        });
    });

    public removeAll = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.deleteAllReels(getAccountId(req));
        return res.status(200).json({
            success: true,
            message:
                result.deleted > 0 ? "All reels removed" : "No reels to remove",
            data: result,
        });
    });

    public react = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.toggleReaction(
            String(req.params.id),
            getAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: result.liked ? "Reel liked" : "Reel unliked",
            data: result,
        });
    });

    public save = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.toggleSave(
            String(req.params.id),
            getAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: result.saved ? "Reel saved" : "Reel removed from saved",
            data: result,
        });
    });

    public view = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.recordView(
            String(req.params.id),
            getOptionalAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "View recorded",
            data: result,
        });
    });

    public share = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.recordShare(
            String(req.params.id),
            getOptionalAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "Share recorded",
            data: result,
        });
    });

    public comments = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.listComments(
            String(req.params.id),
            getOptionalAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "Comments loaded",
            data: result,
        });
    });

    public createComment = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.createComment(
            String(req.params.id),
            getAccountId(req),
            req.body ?? {},
        );
        return res.status(201).json({
            success: true,
            message: "Comment created",
            data: result,
        });
    });

    public updateComment = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.updateComment(
            String(req.params.id),
            String(req.params.commentId),
            getAccountId(req),
            req.body?.content,
        );
        return res.status(200).json({
            success: true,
            message: "Comment updated",
            data: result,
        });
    });

    public deleteComment = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.deleteComment(
            String(req.params.id),
            String(req.params.commentId),
            getAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: "Comment deleted",
            data: result,
        });
    });

    public reactComment = asyncHandler(async (req: Request, res: Response) => {
        const result = await reelsService.toggleCommentReaction(
            String(req.params.id),
            String(req.params.commentId),
            getAccountId(req),
        );
        return res.status(200).json({
            success: true,
            message: result.liked ? "Comment liked" : "Comment unliked",
            data: result,
        });
    });
}

export const reelsController = new ReelsController();
export default reelsController;
