import { Router } from "express";
import SearchController from "../controllers/search/search.controller.ts";

const router = Router();

router.get("/", SearchController.search);

export default router;
