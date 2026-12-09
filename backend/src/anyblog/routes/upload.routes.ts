// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { Router } from "express";
import { upload, uploadVideo } from "../utils/upload.ts";
import UploadController from "../controllers/upload/upload.controller.ts";
import VerifySession from "../controllers/auth/verifySession/verifySession.ts";

const router = Router();

router.post(
    "/",
    VerifySession,
    upload.single("image"),
    UploadController.uploadImage,
);

router.post(
    "/video",
    VerifySession,
    uploadVideo.single("video"),
    UploadController.uploadVideo,
);

export default router;