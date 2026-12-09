// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { Router } from "express";
import UserPublicController from "../controllers/auth/userPublic/user.public.controller.ts";
import UserFollowController from "../controllers/follow/user.follow.controller.ts";
import verify, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";
import { cacheResponse } from "../middlewares/cacheResponse.ts";
import { accountLimiter } from "../middlewares/rateLimit.ts";

const router = Router();

// Public profile — 60s cache, viewer-aware (so isFollowing is correct)
router.get(
    "/:username",
    optionalSession,
    cacheResponse(60, { namespace: "user" }),
    UserPublicController.getByUsername,
);

// Follow / unfollow — rate limited per account
router.post(
    "/:username/follow",
    verify,
    accountLimiter,
    UserFollowController.follow,
);
router.delete(
    "/:username/follow",
    verify,
    accountLimiter,
    UserFollowController.unfollow,
);

export default router;