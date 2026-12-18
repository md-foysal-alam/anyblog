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
import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { accounts, credentials, sessions } from "../../../models/schema.ts";
import AuthOtp from "../otp/auth.otp.ts";

const MIN_PASSWORD_LEN = 8;
const MAX_PASSWORD_LEN = 128;

class ResetPassword {
    public ResetPassword = asyncHandler(async (req: Request, res: Response) => {
        const email = String(req.body?.email ?? "")
            .trim()
            .toLowerCase();
        const otp = String(req.body?.otp ?? "").trim();
        const newPassword = String(req.body?.newPassword ?? "");

        if (!email || !otp || !newPassword)
            throw new AppError(
                "email, otp, and newPassword are required.",
                400,
            );
        if (newPassword.length < MIN_PASSWORD_LEN)
            throw new AppError("Password must be at least 8 characters.", 400);
        if (newPassword.length > MAX_PASSWORD_LEN)
            throw new AppError("Password must be at most 128 characters.", 400);

        const [account] = await db
            .select({ id: accounts.id })
            .from(accounts)
            .where(eq(accounts.email, email))
            .limit(1);

        // CHANGED: same generic error for "no account" and "no credentials".
        // Returning "This account does not use a password" would let an attacker
        // probe account existence without ever knowing the OTP.
        // (With the fix in forgot-pass, OAuth-only accounts never receive an OTP
        //  in the first place, so this branch is purely defence-in-depth.)
        const [cred] = account
            ? await db
                  .select({ id: credentials.id })
                  .from(credentials)
                  .where(eq(credentials.accountId, account.id))
                  .limit(1)
            : [];

        if (!account || !cred)
            throw new AppError("Invalid or expired code.", 401);

        const passwordHash = await bcrypt.hash(newPassword, 12);
        const now = new Date();

        await db.transaction(async (tx) => {
            // Consume the OTP in the same transaction as the password update so
            // a failed update does not burn a valid reset code.
            await AuthOtp.verifyAndConsume(
                account.id,
                "password_reset",
                otp,
                tx,
            );

            const updated = await tx
                .update(credentials)
                .set({ passwordHash, updatedAt: now })
                .where(eq(credentials.accountId, account.id))
                .returning({ id: credentials.id });

            // Should be impossible given the check above, but keep the invariant.
            if (updated.length === 0)
                throw new AppError("Invalid or expired code.", 401);

            await tx.delete(sessions).where(eq(sessions.accountId, account.id));

            // Treat "received reset OTP" as proof of email ownership.
            await tx
                .update(accounts)
                .set({ emailVerified: true, updatedAt: now })
                .where(eq(accounts.id, account.id));
        });

        return res.status(200).json({
            success: true,
            message: "Password reset. Please sign in again.",
        });
    });
}

export default new ResetPassword();
