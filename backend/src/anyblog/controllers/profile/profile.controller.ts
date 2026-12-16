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
import { uploadToCloudinary } from "../../utils/cloudinary.ts";

class ProfileController {
    public updateProfile = asyncHandler(
        async (req: Request & { file?: any }, res: Response) => {
            const accountId = (req as any).account?.id;
            if (!accountId) throw new AppError("Unauthorized", 401);

            let avatarUrl = req.body.avatarUrl;
            if (req.file) {
                avatarUrl = await uploadToCloudinary(req.file.buffer);
            }

            const updatedAccount = await ProfileService.updateProfile(
                accountId,
                {
                    ...req.body,
                    avatarUrl: avatarUrl,
                },
            );

            return res.status(200).json({
                success: true,
                message: "Profile updated successfully",
                data: updatedAccount,
            });
        },
    );
}

export default new ProfileController();
