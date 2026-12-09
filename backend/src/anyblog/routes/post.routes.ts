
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
// PUBLIC READS
// ============================================================

// Feed — 60s cache
router.get(
    "/",
    optionalSession,
    cacheResponse(60, { namespace: "feed" }),
    PostController.getFeed,
);

// Public post by SEO-friendly slug — 120s cache
router.get(
    "/slug/:slug",
    optionalSession,
    cacheResponse(120, { namespace: "post" }),
    PostController.getPostBySlug,
);

// Comments
router.get(
    "/:id/comments",
    optionalSession,
    CommentController.getComments,
);

// ============================================================
// PROTECTED WRITES
// ============================================================

// Create post
router.post("/", VerifySession, PostController.createPost);

// Update post
router.patch("/:id", VerifySession, PostController.updatePost);

// Delete post
router.delete("/:id", VerifySession, PostController.deletePost);

// Add comment
router.post(
    "/:id/comments",
    VerifySession,
    accountLimiter,
    CommentController.createComment,
);

// Vote
router.post(
    "/:id/vote",
    VerifySession,
    accountLimiter,
    PostController.vote,
);

// Like / unlike
router.post(
    "/:id/react",
    VerifySession,
    accountLimiter,
    PostController.toggleReaction,
);

export default router;
