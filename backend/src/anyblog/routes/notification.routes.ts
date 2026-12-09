// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { Router } from "express";
import VerifySession from "../controllers/auth/verifySession/verifySession.ts";
import {
    notificationController,
    reactionController,
    commentController,
    followController,
} from "../controllers/notification/notification.controller.ts";
import { accountLimiter } from "../middlewares/rateLimit.ts";

/* ============================================================
   NOTIFICATION ROUTER — mount at /notifications
   ============================================================ */

const notificationRouter = Router();
notificationRouter.use(VerifySession);

notificationRouter.get("/", notificationController.getNotifications);
notificationRouter.get("/unread-count", notificationController.getUnreadCount);
notificationRouter.patch("/read-all", notificationController.markAllAsRead);
notificationRouter.patch("/:id/read", notificationController.markAsRead);
notificationRouter.delete("/:id", notificationController.deleteNotification);

/* ============================================================
   REACTION ROUTER — mount at /posts
   POST /posts/:postId/reactions
   ============================================================ */

export const reactionRouter = Router();
reactionRouter.post(
    "/:postId/reactions",
    VerifySession,
    accountLimiter,     // ⚠️ rate limit per account
    reactionController.toggle,
);

/* ============================================================
   COMMENT ROUTER — mount at /posts
   POST   /posts/:postId/comments
   DELETE /posts/:postId/comments/:commentId
   ============================================================ */

export const commentRouter = Router();
commentRouter.post(
    "/:postId/comments",
    VerifySession,
    accountLimiter,     // ⚠️ rate limit per account
    commentController.create,
);
commentRouter.delete(
    "/:postId/comments/:commentId",
    VerifySession,
    accountLimiter,     // ⚠️ rate limit per account
    commentController.delete,
);

/* ============================================================
   FOLLOW ROUTER — mount at /users
   POST   /users/:userId/follow
   DELETE /users/:userId/follow
   ============================================================ */

export const followRouter = Router();
followRouter.post(
    "/:userId/follow",
    VerifySession,
    accountLimiter,     // ⚠️ rate limit per account
    followController.follow,
);
followRouter.delete(
    "/:userId/follow",
    VerifySession,
    accountLimiter,     // ⚠️ rate limit per account
    followController.unfollow,
);

export default notificationRouter;