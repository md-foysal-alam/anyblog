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
import { eq } from "drizzle-orm";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { accounts, credentials } from "../../../models/schema.ts";
import AuthOtp from "../otp/auth.otp.ts";
import { enqueueOutbox } from "../../../jobs/store.ts";
import { logger } from "../../../utils/logger.ts";

const GENERIC_RESPONSE = {
    success: true,
    message: "If that email exists, a reset code has been sent.",
};

// Keep reset requests from responding immediately while reset processing runs
// independently of the response.
const MIN_RESPONSE_MS = 300;
const floorDelay = async (startedAt: number) => {
    const elapsed = Date.now() - startedAt;
    if (elapsed < MIN_RESPONSE_MS)
        await new Promise((r) => setTimeout(r, MIN_RESPONSE_MS - elapsed));
};

class AuthForgotPassword {
    private async sendPasswordResetCode(email: string) {
        const [account] = await db
            .select({
                id: accounts.id,
                email: accounts.email,
                username: accounts.username,
                displayName: accounts.displayName,
            })
            .from(accounts)
            .where(eq(accounts.email, email))
            .limit(1);

        if (!account) return;

        const [cred] = await db
            .select({ id: credentials.id })
            .from(credentials)
            .where(eq(credentials.accountId, account.id))
            .limit(1);

        if (!cred) return;

        await db.transaction(async (tx) => {
            const issued = await AuthOtp.issue(
                account.id,
                "password_reset",
                tx,
            );
            if (!issued) return;
            await enqueueOutbox(tx, "mail.passwordReset", {
                to: account.email,
                name: account.displayName || account.username,
                otp: issued.otp,
                expiresAt: issued.expiresAt.toISOString(),
            });
        });
    }

    public ForgotPassword = asyncHandler(
        async (req: Request, res: Response) => {
            const startedAt = Date.now();
            const email = String(req.body?.email ?? "")
                .trim()
                .toLowerCase();

            if (!email || email.length > 254)
                throw new AppError("email is required.", 400);

            await Promise.all([
                this.sendPasswordResetCode(email).catch((err) => {
                    logger.error(
                        { err },
                        "Failed to send password reset OTP",
                    );
                }),
                floorDelay(startedAt),
            ]);
            return res.status(200).json(GENERIC_RESPONSE);
        },
    );
}

export default new AuthForgotPassword();
