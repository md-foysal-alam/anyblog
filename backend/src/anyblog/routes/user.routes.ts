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
import UserPublicController from "../controllers/auth/userPublic/user.public.controller.ts";
import UserFollowController from "../controllers/follow/user.follow.controller.ts";
import verify, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";

const router = Router();

// Public, optional auth:
// - Guest:           isOwner = false, only published posts
// - Signed-in owner: isOwner = true,  drafts included
// - Signed-in other: isOwner = false, only published posts + follow state
router.get("/:username", optionalSession, UserPublicController.getByUsername);

// Signed-in only
router.post("/:username/follow", verify, UserFollowController.follow);
router.delete("/:username/follow", verify, UserFollowController.unfollow);

export default router;
