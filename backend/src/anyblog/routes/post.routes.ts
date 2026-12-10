import { Router } from "express";
import PostController from "../controllers/post/post.controller.ts";
import CommentController from "../controllers/comment/comment.controller.ts";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";

const router = Router();

// Public routes (work with or without authentication).
router.get("/", optionalSession, PostController.getFeed);
router.get("/slug/:slug", optionalSession, PostController.getPostBySlug);
router.get("/:id/comments", optionalSession, CommentController.getComments);
router.get("/:id", optionalSession, PostController.getPost);

// Protected routes.
router.post("/", VerifySession, PostController.createPost);
router.patch("/:id", VerifySession, PostController.updatePost);
router.delete("/:id", VerifySession, PostController.deletePost);
router.post("/:id/comments", VerifySession, CommentController.createComment);
router.post("/:id/vote", VerifySession, PostController.vote);
router.post("/:id/react", VerifySession, PostController.toggleReaction);

export default router;