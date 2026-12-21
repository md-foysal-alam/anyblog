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
        async (req: Request & { file?: any }, res: Response) => {
            const accountId = (req as any).account?.id;
            if (!accountId) throw new AppError("Unauthorized", 401);

            const body =
                req.body &&
                typeof req.body === "object" &&
                !Array.isArray(req.body)
                    ? req.body
                    : {};
            let avatarUrl = body.avatarUrl;
            let uploadedAvatarUrl: string | null = null;
            if (req.file) {
                uploadedAvatarUrl = await uploadToCloudinary(
                    req.file.buffer,
                    "image",
                    `anyblog/${String(accountId)}`,
                );
                avatarUrl = uploadedAvatarUrl;
            }

            let updatedAccount;
            try {
                updatedAccount = await ProfileService.updateProfile(accountId, {
                    ...body,
                    avatarUrl: avatarUrl,
                });
            } catch (error) {
                // Do not leave an orphaned upload behind if the update is rejected.
                if (uploadedAvatarUrl) {
                    await deleteCloudinaryAsset(uploadedAvatarUrl, accountId);
                }
                throw error;
            }

            return res.status(200).json({
                success: true,
                message: "Profile updated successfully",
                data: updatedAccount,
            });
        },
    );
}

export default new ProfileController();
