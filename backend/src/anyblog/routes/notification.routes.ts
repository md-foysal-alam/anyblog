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

import { Router } from "express";
import VerifySession from "../controllers/auth/verifySession/verifySession.ts";
import { contentLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    CommentInput,
    CommentParams,
    CommentUpdateInput,
    IdParam,
    NotificationListQuery,
    PostIdParam,
    UserIdParam,
} from "../schemas/api.schemas.ts";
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
notificationRouter.get(
    "/",
    validate({ query: NotificationListQuery }),
    notificationController.getNotifications,
);
notificationRouter.get("/unread-count", notificationController.getUnreadCount);
notificationRouter.patch("/read-all", notificationController.markAllAsRead);
notificationRouter.patch(
    "/:id/read",
    validate({ params: IdParam }),
    notificationController.markAsRead,
);
notificationRouter.delete(
    "/:id",
    validate({ params: IdParam }),
    notificationController.deleteNotification,
);

export const reactionRouter = Router();
reactionRouter.post(
    "/:postId/react",
    VerifySession,
    contentLimiter,
    validate({ params: PostIdParam }),
    reactionController.toggle,
);

export const commentRouter = Router();
commentRouter.post(
    "/:postId/comments",
    VerifySession,
    contentLimiter,
    validate({ params: PostIdParam, body: CommentInput }),
    commentController.create,
);
commentRouter.patch(
    "/:postId/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({ params: CommentParams, body: CommentUpdateInput }),
    commentController.update,
);
commentRouter.delete(
    "/:postId/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({ params: CommentParams }),
    commentController.delete,
);
commentRouter.post(
    "/:postId/comments/:commentId/react",
    VerifySession,
    contentLimiter,
    validate({ params: CommentParams }),
    commentController.toggleReaction,
);

export const followRouter = Router();
followRouter.post(
    "/:userId/follow",
    VerifySession,
    contentLimiter,
    validate({ params: UserIdParam }),
    followController.follow,
);
followRouter.delete(
    "/:userId/follow",
    VerifySession,
    contentLimiter,
    validate({ params: UserIdParam }),
    followController.unfollow,
);

export default notificationRouter;