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
import FindBloodService from "./findblood.service.ts";

class FindBloodController {
    public getConnections = asyncHandler(async (req: Request, res: Response) => {
        const viewerId = (req as any).account?.id as string | undefined;
        if (!viewerId) throw new AppError("Unauthorized.", 401);

        const query = (req.query ?? {}) as {
            scope?: "all" | "following" | "followers";
            group?: string;
            q?: string;
        };

        const data = await FindBloodService.getConnections(viewerId, query);

        return res.status(200).json({
            success: true,
            message: "Blood group connections loaded",
            data,
        });
    });
}

export default new FindBloodController();
