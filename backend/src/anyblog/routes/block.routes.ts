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
import VerifySession from "../controllers/auth/verifySession/verifySession.ts";
import BlockController from "../controllers/block/block.controller.ts";
import { contentLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import { UserIdParam } from "../schemas/api.schemas.ts";

const router = Router();

router.get("/blocked", VerifySession, BlockController.listBlocked);
router.post(
    "/:userId/block",
    VerifySession,
    contentLimiter,
    validate({ params: UserIdParam }),
    BlockController.block,
);
router.delete(
    "/:userId/block",
    VerifySession,
    contentLimiter,
    validate({ params: UserIdParam }),
    BlockController.unblock,
);

export default router;
