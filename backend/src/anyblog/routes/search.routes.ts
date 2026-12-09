// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { Router } from "express";
import SearchController from "../controllers/search/search.controller.ts";
import { cacheResponse } from "../middlewares/cacheResponse.ts";

const router = Router();

// Search — 60s cache. Query string is part of the key.
// Not personalized → all users share the `anon` bucket.
router.get(
    "/",
    cacheResponse(60, { namespace: "search" }),
    SearchController.search,
);

export default router;