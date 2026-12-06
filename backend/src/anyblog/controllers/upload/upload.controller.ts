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
import { uploadToCloudinary } from "../../utils/cloudinary.ts";
import appError from "../../utils/appError.ts";

class UploadController {
    public uploadImage = asyncHandler(
        async (req: Request & { file?: any }, res: Response) => {
            if (!req.file) {
                throw new appError("No image provided.", 400);
            }

            if (!req.file.buffer) {
                throw new appError("File buffer is missing.", 400);
            }

            const imageUrl = await uploadToCloudinary(req.file.buffer);

            return res.status(200).json({
                success: true,
                message: "Image uploaded successfully",
                data: { url: imageUrl },
            });
        },
    );

    public uploadVideo = asyncHandler(
        async (req: Request & { file?: any }, res: Response) => {
            if (!req.file) {
                throw new appError("No video provided.", 400);
            }

            if (!req.file.buffer) {
                throw new appError("File buffer is missing.", 400);
            }

            const videoUrl = await uploadToCloudinary(
                req.file.buffer,
                "video",
            );

            return res.status(200).json({
                success: true,
                message: "Video uploaded successfully",
                data: { url: videoUrl },
            });
        },
    );
}

export default new UploadController();
