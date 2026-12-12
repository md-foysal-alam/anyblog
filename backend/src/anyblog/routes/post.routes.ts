import { Router } from "express";
import PostController from "../controllers/post/post.controller.ts";
import CommentController from "../controllers/comment/comment.controller.ts";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";

const router = Router();

// Public routes (work with or without authentication).
router.get("/", optionalSession, PostController.getFeed);

// GET /anyblog/posts/:username/post/:slug  (mirrors the browser URL)
router.get(
    "/:username/post/:slug",
    optionalSession,
    PostController.getPostByUsernameAndSlug,
);

router.get("/:id/comments", optionalSession, CommentController.getComments);
router.get("/:id", optionalSession, PostController.getPost);

// Protected routes.
router.post("/", VerifySession, PostController.createPost);
router.patch("/:id", VerifySession, PostController.updatePost);
router.delete("/:id", VerifySession, PostController.deletePost);
router.post("/:id/vote", VerifySession, PostController.vote);

// NOTE: reactions (/:postId/react) and comment create/delete are handled by
// reactionRouter and commentRouter in notification.routes.ts, which are
// mounted BEFORE this router so notifications are always created.

export default router;