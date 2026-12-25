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
import ProfileService from "./profile.service.ts";
import AppError from "../../utils/appError.ts";
import { deleteCloudinaryAsset, uploadToCloudinary } from "../../utils/cloudinary.ts";

class ProfileController {
    public updateProfile = asyncHandler(
        async (req: Request & { file?: any; files?: any }, res: Response) => {
            const accountId = (req as any).account?.id;
            if (!accountId) throw new AppError("Unauthorized", 401);

            const body =
                req.body &&
                typeof req.body === "object" &&
                !Array.isArray(req.body)
                    ? req.body
                    : {};
            const files =
                req.files && typeof req.files === "object"
                    ? (req.files as Record<string, any[]>)
                    : {};
            const avatarFile = files.avatar?.[0] ?? req.file ?? null;
            const coverFile = files.cover?.[0] ?? null;
            const folder = `anyblog/${String(accountId)}`;

            let avatarUrl = body.avatarUrl;
            let coverUrl = body.coverUrl;
            const uploadedAssets: string[] = [];

            try {
                if (avatarFile) {
                    const uploadedAvatarUrl = await uploadToCloudinary(
                        avatarFile.buffer,
                        "image",
                        folder,
                    );
                    uploadedAssets.push(uploadedAvatarUrl);
                    avatarUrl = uploadedAvatarUrl;
                }

                if (coverFile) {
                    const uploadedCoverUrl = await uploadToCloudinary(
                        coverFile.buffer,
                        "image",
                        folder,
                    );
                    uploadedAssets.push(uploadedCoverUrl);
                    coverUrl = uploadedCoverUrl;
                }

                const updatedAccount = await ProfileService.updateProfile(
                    accountId,
                    {
                        ...body,
                        avatarUrl,
                        coverUrl,
                    },
                );

                return res.status(200).json({
                    success: true,
                    message: "Profile updated successfully",
                    data: updatedAccount,
                });
            } catch (error) {
                // Do not leave orphaned uploads behind if the update is rejected.
                await Promise.all(
                    uploadedAssets.map((url) =>
                        deleteCloudinaryAsset(url, accountId),
                    ),
                );
                throw error;
            }
        },
    );
}

export default new ProfileController();
