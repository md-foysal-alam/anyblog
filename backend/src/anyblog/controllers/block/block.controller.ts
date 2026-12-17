// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import BlockService from "./block.service.ts";

class BlockController {
    public listBlocked = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized", 401);

        const result = await BlockService.listBlocked(String(accountId));

        return res.status(200).json({
            success: true,
            message: "Blocked users loaded",
            data: result,
        });
    });

    public block = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized", 401);

        const result = await BlockService.block(
            String(accountId),
            String(req.params.userId),
        );

        return res.status(200).json({
            success: true,
            message: "User blocked",
            data: result,
        });
    });

    public unblock = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized", 401);

        const result = await BlockService.unblock(
            String(accountId),
            String(req.params.userId),
        );

        return res.status(200).json({
            success: true,
            message: "User unblocked",
            data: result,
        });
    });
}

export default new BlockController();
