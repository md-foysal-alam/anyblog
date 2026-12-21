import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import SearchService from "./search.service.ts";

const parseInteger = (value: unknown): number | undefined => {
    if (typeof value !== "string") return undefined;
    const parsed = Number(value);
    return Number.isInteger(parsed) ? parsed : undefined;
};

class SearchController {
    public search = asyncHandler(async (req: Request, res: Response) => {
        const rawQuery =
            typeof req.query.q === "string"
                ? req.query.q.trim().replace(/\s+/g, " ").slice(0, 100)
                : "";
        const rawTag =
            typeof req.query.tag === "string"
                ? req.query.tag
                      .trim()
                      .replace(/^#+/, "")
                      .trim()
                      .toLowerCase()
                      .slice(0, 30)
                : "";

        if (!rawQuery && !rawTag) {
            throw new AppError("Search needs at least 2 characters.", 400);
        }
        if (rawQuery && rawQuery.length < 2) {
            throw new AppError("Search needs at least 2 characters.", 400);
        }

        const limit = parseInteger(req.query.limit);
        const offset = parseInteger(req.query.offset);

        const currentUserId = (req as any).account?.id as string | undefined;
        const results = await SearchService.search(
            rawQuery || undefined,
            currentUserId,
            {
                tag: rawTag || undefined,
                limit:
                    limit !== undefined
                        ? Math.min(Math.max(limit, 1), 50)
                        : undefined,
                offset:
                    offset !== undefined ? Math.max(offset, 0) : undefined,
            },
        );

        return res.status(200).json({
            success: true,
            message: "Search results loaded",
            data: results,
        });
    });
}

export default new SearchController();