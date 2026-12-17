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
import asyncHandler from "../../../utils/asyncHandler.ts";
import UserPublicService from "./user.public.service.ts";

class UserPublicController {
    public getByUsername = asyncHandler(async (req: Request, res: Response) => {
        const currentUserId = (req as any).account?.id as string | undefined;
        const username = String(req.params.username || "");

        const profile = await UserPublicService.getByUsername(
            username,
            currentUserId,
        );

        return res.status(200).json({
            success: true,
            message: "Profile loaded",
            data: profile,
        });
    });

    public getFollowers = asyncHandler(async (req: Request, res: Response) => {
        const currentUserId = (req as any).account?.id as string | undefined;
        const username = String(req.params.username || "");

        const result = await UserPublicService.getFollowers(
            username,
            currentUserId,
        );

        return res.status(200).json({
            success: true,
            message: "Followers loaded",
            data: result,
        });
    });

    public getFollowing = asyncHandler(async (req: Request, res: Response) => {
        const currentUserId = (req as any).account?.id as string | undefined;
        const username = String(req.params.username || "");

        const result = await UserPublicService.getFollowing(
            username,
            currentUserId,
        );

        return res.status(200).json({
            success: true,
            message: "Following loaded",
            data: result,
        });
    });
}

export default new UserPublicController();
