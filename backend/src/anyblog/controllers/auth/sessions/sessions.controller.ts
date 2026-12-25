import type { Request, Response } from "express";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import SessionsService from "./sessions.service.ts";
import { disconnectAccount } from "../../discuss/discuss.ws.ts";

class SessionsController {
    public listSessions = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        const sessionId = (req as any).sessionId;
        if (!accountId) throw new AppError("Unauthorized.", 401);
        const list = await SessionsService.listSessions(
            String(accountId),
            String(sessionId ?? ""),
        );
        return res.status(200).json({
            success: true,
            message: "Sessions loaded",
            data: { sessions: list },
        });
    });

    public revokeSession = asyncHandler(async (req: Request, res: Response) => {
        const accountId = (req as any).account?.id;
        if (!accountId) throw new AppError("Unauthorized.", 401);
        const result = await SessionsService.revokeSession(
            String(accountId),
            String(req.params.id),
        );
        return res.status(200).json({
            success: true,
            message: "Session revoked",
            data: result,
        });
    });

    public revokeAllSessions = asyncHandler(
        async (req: Request, res: Response) => {
            const accountId = (req as any).account?.id;
            const sessionId = (req as any).sessionId;
            if (!accountId) throw new AppError("Unauthorized.", 401);
            const keepCurrent = String(req.query.keepCurrent ?? "true") !== "false";
            const result = await SessionsService.revokeAllSessions(
                String(accountId),
                keepCurrent && sessionId ? String(sessionId) : undefined,
            );
            if (!keepCurrent) disconnectAccount(String(accountId));
            return res.status(200).json({
                success: true,
                message: "Sessions revoked",
                data: result,
            });
        },
    );
}

export default new SessionsController();
