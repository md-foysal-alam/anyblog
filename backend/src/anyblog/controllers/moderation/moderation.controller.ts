import type { Request, Response } from "express";

import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import moderationService from "./moderation.service.ts";

const getAccount = (req: Request) => {
    const account = (req as any).account;
    if (!account?.id) throw new AppError("Unauthorized.", 401);
    return {
        id: String(account.id),
        role: (account.role ?? "user") as "user" | "moderator" | "admin",
    };
};

class ModerationController {
    public createReport = asyncHandler(async (req: Request, res: Response) => {
        const { id } = getAccount(req);
        const report = await moderationService.createReport(id, req.body ?? {});
        return res.status(201).json({
            success: true,
            message: "Report submitted",
            data: { report },
        });
    });

    public listReports = asyncHandler(async (req: Request, res: Response) => {
        const data = await moderationService.listReports({
            status:
                typeof req.query.status === "string"
                    ? req.query.status
                    : undefined,
            limit:
                typeof req.query.limit === "number"
                    ? req.query.limit
                    : Number(req.query.limit) || undefined,
            offset:
                typeof req.query.offset === "number"
                    ? req.query.offset
                    : Number(req.query.offset) || undefined,
        });
        return res.status(200).json({
            success: true,
            message: "Reports loaded",
            data,
        });
    });

    public updateReport = asyncHandler(async (req: Request, res: Response) => {
        const { id } = getAccount(req);
        const report = await moderationService.updateReport(
            String(req.params.id),
            id,
            req.body ?? {},
        );
        return res.status(200).json({
            success: true,
            message: "Report updated",
            data: { report },
        });
    });

    public applyAction = asyncHandler(async (req: Request, res: Response) => {
        const { id, role } = getAccount(req);
        const action = await moderationService.applyAction(
            id,
            role,
            req.body ?? {},
        );
        return res.status(201).json({
            success: true,
            message: "Moderation action applied",
            data: { action },
        });
    });

    public listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
        const data = await moderationService.listAuditLogs({
            limit:
                typeof req.query.limit === "number"
                    ? req.query.limit
                    : Number(req.query.limit) || undefined,
            offset:
                typeof req.query.offset === "number"
                    ? req.query.offset
                    : Number(req.query.offset) || undefined,
        });
        return res.status(200).json({
            success: true,
            message: "Audit logs loaded",
            data,
        });
    });
}

export const moderationController = new ModerationController();
export default moderationController;
