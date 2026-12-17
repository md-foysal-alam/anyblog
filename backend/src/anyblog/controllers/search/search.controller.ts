import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import SearchService from "./search.service.ts";

class SearchController {
    public search = asyncHandler(async (req: Request, res: Response) => {
        const query =
            typeof req.query.q === "string"
                ? req.query.q.trim().replace(/\s+/g, " ").slice(0, 100)
                : "";

        if (query.length < 2) {
            throw new AppError("Search needs at least 2 characters.", 400);
        }

        const currentUserId = (req as any).account?.id as string | undefined;
        const results = await SearchService.search(query, currentUserId);
        return res.status(200).json({
            success: true,
            message: "Search results loaded",
            data: results,
        });
    });
}

export default new SearchController();
