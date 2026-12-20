// Copyright 2026 Foysal Alam Rohan
//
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
import { optionalSession } from "../controllers/auth/verifySession/verifySession.ts";
import validate from "../middlewares/validate.ts";
import { UsernameParam } from "../schemas/api.schemas.ts";

const router = Router();

router.get(
    "/:username/followers",
    optionalSession,
    validate({ params: UsernameParam }),
    UserPublicController.getFollowers,
);
router.get(
    "/:username/following",
    optionalSession,
    validate({ params: UsernameParam }),
    UserPublicController.getFollowing,
);
router.get(
    "/:username",
    optionalSession,
    validate({ params: UsernameParam }),
    UserPublicController.getByUsername,
);

export default router;
