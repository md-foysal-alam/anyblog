// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { Router } from "express";
import PostController from "../controllers/post/post.controller.ts";
import CommentController from "../controllers/comment/comment.controller.ts";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";
import { cacheResponse } from "../middlewares/cacheResponse.ts";
import { accountLimiter } from "../middlewares/rateLimit.ts";

const router = Router();

// ============================================================
// PUBLIC READS (cached, viewer-aware)
// ============================================================

// Feed — 60s cache
router.get(
    "/",
    optionalSession,
    cacheResponse(60, { namespace: "feed" }),
    PostController.getFeed,
);

// Post by slug — 120s cache
router.get(
    "/slug/:slug",
    optionalSession,
    cacheResponse(120, { namespace: "post" }),
    PostController.getPostBySlug,
);

// Comments — NOT cached (see note in services about CommentService auth)
router.get("/:id/comments", optionalSession, CommentController.getComments);

// Post by id — 120s cache (comes after /:id/comments so order is safe)
router.get(
    "/:id",
    optionalSession,
    cacheResponse(120, { namespace: "post" }),
    PostController.getPost,
);

// ============================================================
// PROTECTED WRITES
// ============================================================

router.post("/", VerifySession, PostController.createPost);
router.patch("/:id", VerifySession, PostController.updatePost);
router.delete("/:id", VerifySession, PostController.deletePost);

// Comments — rate limited per account
router.post(
    "/:id/comments",
    VerifySession,
    accountLimiter,
    CommentController.createComment,
);

// Votes — rate limited per account
router.post(
    "/:id/vote",
    VerifySession,
    accountLimiter,
    PostController.vote,
);

// Reactions — rate limited per account
router.post(
    "/:id/react",
    VerifySession,
    accountLimiter,
    PostController.toggleReaction,
);

export default router;