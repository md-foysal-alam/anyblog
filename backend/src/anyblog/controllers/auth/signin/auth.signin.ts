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
import { eq, sql } from "drizzle-orm";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import { normalizeUsername } from "../../../utils/username.ts";
import { db } from "../../../db/db.ts";
import { accounts, credentials } from "../../../models/schema.ts";
import AuthOtp from "../otp/auth.otp.ts";
import { maskEmail } from "../../../utils/mailer.ts";
import { enqueueOutbox } from "../../../jobs/store.ts";

const MAX_PASSWORD_LEN = 128;

// compare against a dummy hash when the account doesn't exist (no timing leak)
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

class Signin {
    public Signin = asyncHandler(async (req: Request, res: Response) => {
        const rawIdentifier = String(req.body?.identifier ?? "").trim();
        const identifier = rawIdentifier.includes("@")
            ? rawIdentifier.toLowerCase()
            : normalizeUsername(rawIdentifier);
        const password = String(req.body?.password ?? "");

        if (!identifier || !password)
            throw new AppError("identifier and password are required.", 400);
        if (password.length > MAX_PASSWORD_LEN || identifier.length > 254)
            throw new AppError("Invalid credentials.", 401);

        const [account] = await db
            .select({
                id: accounts.id,
                email: accounts.email,
                username: accounts.username,
                displayName: accounts.displayName,
                passwordHash: credentials.passwordHash,
                suspendedAt: accounts.suspendedAt,
            })
            .from(accounts)
            .leftJoin(credentials, eq(credentials.accountId, accounts.id))
            .where(
                identifier.includes("@")
                    ? eq(accounts.email, identifier)
                    : sql`lower(${accounts.username}) = ${identifier.toLowerCase()}`,
            )
            .limit(1);

        const ok = await bcrypt.compare(
            password,
            account?.passwordHash ?? DUMMY_HASH,
        );
        if (!account || !account.passwordHash || !ok)
            throw new AppError("Invalid credentials.", 401);
        if (account.suspendedAt)
            throw new AppError("Account suspended.", 403);

        const issued = await db.transaction(async (tx) => {
            const result = await AuthOtp.issue(account.id, "signin", tx);
            if (!result) return null;
            await enqueueOutbox(tx, "mail.signinOtp", {
                to: account.email,
                name: account.displayName || account.username,
                otp: result.otp,
                expiresAt: result.expiresAt.toISOString(),
            });
            return result;
        });
        if (!issued)
            throw new AppError(
                "Please wait a minute before requesting a new code.",
                429,
            );

        return res.status(200).json({
            success: true,
            message: "OTP sent to your email.",
            data: {
                otpRequired: true,
                identifier: account.username,
                maskedEmail: maskEmail(account.email),
            },
        });
    });
}

export default new Signin();
