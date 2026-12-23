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

import { Router } from "express";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";
import { contentLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    CreateReelInput,
    ReelCommentInput,
    ReelCommentParams,
    ReelCommentUpdateInput,
    ReelIdParam,
    ReelListQuery,
    UpdateReelInput,
} from "../schemas/api.schemas.ts";
import reelsController from "../controllers/reels/reels.controller.ts";

const router = Router();

router.get(
    "/",
    optionalSession,
    validate({ query: ReelListQuery }),
    reelsController.list,
);

router.get("/video-library", VerifySession, reelsController.videoLibrary);

router.get(
    "/:id",
    optionalSession,
    validate({ params: ReelIdParam }),
    reelsController.get,
);

router.post(
    "/",
    VerifySession,
    contentLimiter,
    validate({ body: CreateReelInput }),
    reelsController.create,
);

// Bulk cleanup from the dashboard. Must be declared before the "/:id" routes.
router.delete(
    "/",
    VerifySession,
    contentLimiter,
    reelsController.removeAll,
);

router.patch(
    "/:id",
    VerifySession,
    contentLimiter,
    validate({ params: ReelIdParam, body: UpdateReelInput }),
    reelsController.update,
);

router.delete(
    "/:id",
    VerifySession,
    contentLimiter,
    validate({ params: ReelIdParam }),
    reelsController.remove,
);

router.post(
    "/:id/react",
    VerifySession,
    contentLimiter,
    validate({ params: ReelIdParam }),
    reelsController.react,
);

router.post(
    "/:id/save",
    VerifySession,
    contentLimiter,
    validate({ params: ReelIdParam }),
    reelsController.save,
);

// View/share counters are public and mutate stored counts, so rate limit them
// against abuse even for signed-out visitors.
router.post(
    "/:id/view",
    contentLimiter,
    optionalSession,
    validate({ params: ReelIdParam }),
    reelsController.view,
);

router.post(
    "/:id/share",
    contentLimiter,
    optionalSession,
    validate({ params: ReelIdParam }),
    reelsController.share,
);

router.get(
    "/:id/comments",
    optionalSession,
    validate({ params: ReelIdParam }),
    reelsController.comments,
);

router.post(
    "/:id/comments",
    VerifySession,
    contentLimiter,
    validate({ params: ReelIdParam, body: ReelCommentInput }),
    reelsController.createComment,
);

router.patch(
    "/:id/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({
        params: ReelCommentParams,
        body: ReelCommentUpdateInput,
    }),
    reelsController.updateComment,
);

router.delete(
    "/:id/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({ params: ReelCommentParams }),
    reelsController.deleteComment,
);

router.post(
    "/:id/comments/:commentId/react",
    VerifySession,
    contentLimiter,
    validate({ params: ReelCommentParams }),
    reelsController.reactComment,
);

export default router;
