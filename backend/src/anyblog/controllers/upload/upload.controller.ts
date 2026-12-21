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

import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import { createUploadSignature } from "../../utils/cloudinary.ts";
import AppError from "../../utils/appError.ts";

class UploadController {
    public signUpload = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized", 401);

        const resourceType = req.body?.resourceType ?? "image";
        if (
            resourceType !== "image" &&
            resourceType !== "video" &&
            resourceType !== "audio"
        ) {
            throw new AppError("Choose an image, video or audio upload.", 400);
        }
        let signature: ReturnType<typeof createUploadSignature>;

        try {
            signature = createUploadSignature(
                `anyblog/${String(accountId)}`,
                resourceType,
            );
        } catch {
            throw new AppError("Uploads are not configured.", 500);
        }

        return res.status(200).json({
            success: true,
            message: "Upload signature created",
            data: signature,
        });
    });
}

export default new UploadController();
