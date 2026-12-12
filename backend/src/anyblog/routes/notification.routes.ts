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

/* ============================================================
   IMPORTANT: guard routes one by one in routers that share a
   mount path (/posts) with public routes.

   router.use(VerifySession) runs for EVERY request under the
   mount path, even when the router has no matching route. On
   /posts that returned 401 to guests for GET /posts (the feed)
   before postRouter could answer. Per-route guards only run
   when a route actually matches, so guests fall through.
   ============================================================ */

/* ============================================================
   NOTIFICATION ROUTER — mount at /notifications
   Safe to guard the whole router: it owns its mount path.
   ============================================================ */

const notificationRouter = Router();
notificationRouter.use(VerifySession);

// ORDER MATTERS: literal paths before /:id/read.
notificationRouter.get("/", notificationController.getNotifications);
notificationRouter.get("/unread-count", notificationController.getUnreadCount);
notificationRouter.patch("/read-all", notificationController.markAllAsRead);
notificationRouter.patch("/:id/read", notificationController.markAsRead);
notificationRouter.delete("/:id", notificationController.deleteNotification);

/* ============================================================
   REACTION ROUTER — mount at /posts (before postRouter)
   POST /posts/:postId/reactions  (toggle)
   POST /posts/:postId/react      (same handler; used by ReactButton)
   ============================================================ */

export const reactionRouter = Router();
reactionRouter.post(
    "/:postId/reactions",
    VerifySession,
    reactionController.toggle,
);
reactionRouter.post(
    "/:postId/react",
    VerifySession,
    reactionController.toggle,
);

/* ============================================================
   COMMENT ROUTER — mount at /posts (before postRouter)
   POST   /posts/:postId/comments
   DELETE /posts/:postId/comments/:commentId
   (GET comments stays public in postRouter.)
   ============================================================ */

export const commentRouter = Router();
commentRouter.post(
    "/:postId/comments",
    VerifySession,
    commentController.create,
);
commentRouter.delete(
    "/:postId/comments/:commentId",
    VerifySession,
    commentController.delete,
);

/* ============================================================
   FOLLOW ROUTER — mount at /users
   POST   /users/:userId/follow
   DELETE /users/:userId/follow
   ============================================================ */

export const followRouter = Router();
followRouter.post("/:userId/follow", VerifySession, followController.follow);
followRouter.delete(
    "/:userId/follow",
    VerifySession,
    followController.unfollow,
);

export default notificationRouter;