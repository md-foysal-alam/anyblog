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
import CommentService from "./comment.service.ts";

const firstString = (value: unknown) =>
    typeof value === "string" ? value : undefined;

class CommentReadController {
    public getComments = asyncHandler(async (req: Request, res: Response) => {
        const postId = String(req.params.postId);
        const currentUserId = (req as any).account?.id as string | undefined;

        const limitValue = firstString(req.query.limit);
        const limit = limitValue !== undefined ? Number(limitValue) : undefined;

        const comments = await CommentService.getCommentsForPost(
            postId,
            currentUserId,
            {
                limit,
                cursor: firstString(req.query.cursor),
                sort: firstString(req.query.sort),
                parentId: firstString(req.query.parentId),
            },
        );

        return res.status(200).json({
            success: true,
            message: "Comments loaded",
            data: comments,
        });
    });
}

export default new CommentReadController();
