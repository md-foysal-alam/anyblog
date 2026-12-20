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

import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import { notificationService } from "./notification.service.ts";
import { reactionService } from "./reaction.service.ts";
import { commentService } from "./comment-write.service.ts";
import { followService } from "./follow.service.ts";

const getAccountId = (req: Request): string => {
    const accountId = (req as any).account?.id;
    if (!accountId) throw new AppError("Unauthorized", 401);
    return String(accountId);
};

class NotificationController {
    public getNotifications = asyncHandler(
        async (req: Request, res: Response) => {
            const accountId = getAccountId(req);
            const result = await notificationService.getNotifications(
                accountId,
                {
                    limit: Number(req.query.limit),
                    before:
                        typeof req.query.before === "string"
                            ? req.query.before
                            : undefined,
                },
            );

            return res.status(200).json({
                success: true,
                message: "Notifications loaded",
                data: result,
            });
        },
    );

    public getUnreadCount = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await notificationService.getUnreadCount(
                getAccountId(req),
            );

            return res.status(200).json({
                success: true,
                message: "Unread count loaded",
                data: result,
            });
        },
    );

    public markAsRead = asyncHandler(async (req: Request, res: Response) => {
        const result = await notificationService.markAsRead(
            String(req.params.id),
            getAccountId(req),
        );

        return res.status(200).json({
            success: true,
            message: "Notification marked as read",
            data: result,
        });
    });

    public markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
        const result = await notificationService.markAllAsRead(
            getAccountId(req),
        );

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            data: result,
        });
    });

    public deleteNotification = asyncHandler(
        async (req: Request, res: Response) => {
            await notificationService.deleteNotification(
                String(req.params.id),
                getAccountId(req),
            );

            return res.status(200).json({
                success: true,
                message: "Notification deleted",
            });
        },
    );
}

class ReactionController {
    public toggle = asyncHandler(async (req: Request, res: Response) => {
        const result = await reactionService.toggle(
            String(req.params.postId),
            getAccountId(req),
        );

        return res.status(200).json({
            success: true,
            message: result.liked ? "Post liked" : "Post unliked",
            data: result,
        });
    });
}

class NotificationCommentController {
    public create = asyncHandler(async (req: Request, res: Response) => {
        const accountId = getAccountId(req);
        const postId = String(req.params.postId);
        const { content, parentId } = req.body ?? {};

        if (typeof content !== "string" || !content.trim()) {
            throw new AppError("Comment cannot be empty.", 400);
        }

        const comment = await commentService.create({
            postId,
            accountId,
            content: content.trim(),
            parentId: parentId ? String(parentId) : null,
        });

        return res.status(201).json({
            success: true,
            message: "Comment created",
            data: comment,
        });
    });

    public update = asyncHandler(async (req: Request, res: Response) => {
        const { content } = req.body ?? {};

        if (typeof content !== "string" || !content.trim()) {
            throw new AppError("Comment cannot be empty.", 400);
        }

        const comment = await commentService.update(
            String(req.params.postId),
            String(req.params.commentId),
            getAccountId(req),
            content.trim(),
        );

        return res.status(200).json({
            success: true,
            message: "Comment updated",
            data: comment,
        });
    });

    public delete = asyncHandler(async (req: Request, res: Response) => {
        const result = await commentService.delete(
            String(req.params.postId),
            String(req.params.commentId),
            getAccountId(req),
        );

        return res.status(200).json({
            success: true,
            message: "Comment deleted",
            data: result,
        });
    });

    public toggleReaction = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await commentService.toggleReaction(
                String(req.params.postId),
                String(req.params.commentId),
                getAccountId(req),
            );

            return res.status(200).json({
                success: true,
                message: result.liked ? "Comment liked" : "Comment unliked",
                data: result,
            });
        },
    );
}

class FollowController {
    public follow = asyncHandler(async (req: Request, res: Response) => {
        const result = await followService.follow(
            getAccountId(req),
            String(req.params.userId),
        );

        return res.status(200).json({
            success: true,
            message: "Followed",
            data: result,
        });
    });

    public unfollow = asyncHandler(async (req: Request, res: Response) => {
        const result = await followService.unfollow(
            getAccountId(req),
            String(req.params.userId),
        );

        return res.status(200).json({
            success: true,
            message: "Unfollowed",
            data: result,
        });
    });
}

export const notificationController = new NotificationController();
export const reactionController = new ReactionController();
export const commentController = new NotificationCommentController();
export const followController = new FollowController();

export default notificationController;
