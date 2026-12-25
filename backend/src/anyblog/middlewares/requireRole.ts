import type { NextFunction, Request, Response } from "express";

import AppError from "../utils/appError.ts";

export type AccountRole = "user" | "moderator" | "admin";

export const requireRole =
    (...roles: AccountRole[]) =>
    (req: Request, _res: Response, next: NextFunction) => {
        const role = (req as any).account?.role as AccountRole | undefined;
        if (!role || !roles.includes(role)) {
            next(new AppError("Forbidden.", 403));
            return;
        }
        next();
    };
