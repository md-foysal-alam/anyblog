import type { Request, Response } from "express";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import AccountService from "./account.service.ts";

class AccountController {
    public deleteAccount = asyncHandler(
        async (req: Request, res: Response) => {
            const accountId = (req as any).account?.id;
            if (!accountId) throw new AppError("Unauthorized.", 401);
            const result = await AccountService.deleteAccount(
                String(accountId),
                String(req.body?.password ?? ""),
            );
            return res.status(200).json({
                success: true,
                message: "Account deleted.",
                data: result,
            });
        },
    );
}

export default new AccountController();
