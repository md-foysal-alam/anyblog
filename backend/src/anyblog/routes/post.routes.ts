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
import PostController from "../controllers/post/post.controller.ts";
import CommentController from "../controllers/comment/comment.controller.ts";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";
import { contentLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    CommentListQuery,
    CreatePostInput,
    FeedQuery,
    IdParam,
    PostByUsernameParam,
    PostIdParam,
    RelatedQuery,
    UpdatePostInput,
    VoteInput,
} from "../schemas/api.schemas.ts";

const router = Router();

router.get(
    "/",
    optionalSession,
    validate({ query: FeedQuery }),
    PostController.getFeed,
);

router.get(
    "/:username/post/:slug",
    optionalSession,
    validate({ params: PostByUsernameParam }),
    PostController.getPostByUsernameAndSlug,
);

router.get(
    "/:id/related",
    optionalSession,
    validate({ params: IdParam, query: RelatedQuery }),
    PostController.getRelatedPosts,
);

router.get(
    "/:postId/comments",
    optionalSession,
    validate({ params: PostIdParam, query: CommentListQuery }),
    CommentController.getComments,
);
router.get(
    "/:id",
    optionalSession,
    validate({ params: IdParam }),
    PostController.getPost,
);

// Protected routes.
router.post(
    "/",
    VerifySession,
    contentLimiter,
    validate({ body: CreatePostInput }),
    PostController.createPost,
);
router.patch(
    "/:id",
    VerifySession,
    contentLimiter,
    validate({ params: IdParam, body: UpdatePostInput }),
    PostController.updatePost,
);
router.delete(
    "/:id",
    VerifySession,
    contentLimiter,
    validate({ params: IdParam }),
    PostController.deletePost,
);
router.post(
    "/:id/vote",
    VerifySession,
    contentLimiter,
    validate({ params: IdParam, body: VoteInput }),
    PostController.vote,
);

export default router;