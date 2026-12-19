import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import SearchService, { normalizeTag } from "./search.service.ts";

const clean = (value: unknown) =>
    typeof value === "string"
        ? value.trim().replace(/\s+/g, " ").slice(0, 100)
        : "";

class SearchController {
    public search = asyncHandler(async (req: Request, res: Response) => {
        const currentUserId = (req as any).account?.id as string | undefined;

        // GET /search?tag=react -> every published post with that tag
        if (req.query.tag !== undefined) {
            const tag = normalizeTag(clean(req.query.tag));
            if (!tag) {
                throw new AppError("Tag is required.", 400);
            }

            const data = await SearchService.searchByTag(tag, currentUserId);
            return res.status(200).json({
                success: true,
                message: "Tag results loaded",
                data,
            });
        }

        // GET /search?q=react -> people, tags and posts
        const query = clean(req.query.q);
        if (query.length < 2) {
            throw new AppError("Search needs at least 2 characters.", 400);
        }

        const data = await SearchService.search(query, currentUserId);
        return res.status(200).json({
            success: true,
            message: "Search results loaded",
            data,
        });
    });
}

export default new SearchController();