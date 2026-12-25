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

import crypto from "crypto";
import type { Request, Response } from "express";
import { eq, sql } from "drizzle-orm";

import asyncHandler from "../../../utils/asyncHandler.ts";
import AppError from "../../../utils/appError.ts";
import { normalizeUsername } from "../../../utils/username.ts";
import { db } from "../../../db/db.ts";
import { accounts, sessions } from "../../../models/schema.ts";
import AuthOtp from "../otp/auth.otp.ts";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

class VerifySigninOtp {
    public VerifySigninOtp = asyncHandler(
        async (req: Request, res: Response) => {
            const rawIdentifier = String(req.body?.identifier ?? "").trim();
            const identifier = rawIdentifier.includes("@")
                ? rawIdentifier.toLowerCase()
                : normalizeUsername(rawIdentifier);
            const otp = String(req.body?.otp ?? "").trim();

            if (!identifier || !otp)
                throw new AppError("identifier and otp are required.", 400);
            if (identifier.length > 254)
                throw new AppError("Invalid or expired code.", 401);

            const [account] = await db
                .select({
                    id: accounts.id,
                    email: accounts.email,
                    username: accounts.username,
                    displayName: accounts.displayName,
                    avatarUrl: accounts.avatarUrl,
                    emailVerified: accounts.emailVerified,
                    suspendedAt: accounts.suspendedAt,
                })
                .from(accounts)
                .where(
                    identifier.includes("@")
                        ? eq(accounts.email, identifier)
                        : sql`lower(${accounts.username}) = ${identifier.toLowerCase()}`,
                )
                .limit(1);

            if (!account) throw new AppError("Invalid or expired code.", 401);
            if (account.suspendedAt)
                throw new AppError("Account suspended.", 403);

            await AuthOtp.verifyAndConsume(account.id, "signin", otp);

            const rawToken = crypto.randomBytes(32).toString("hex");
            const tokenHash = crypto
                .createHash("sha256")
                .update(rawToken)
                .digest("hex");
            const now = new Date();
            const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

            await db.transaction(async (tx) => {
                await tx.insert(sessions).values({
                    accountId: account.id,
                    tokenHash,
                    userAgent:
                        (req.headers["user-agent"] || "")
                            .toString()
                            .slice(0, 255) || null,
                    ipAddress: req.ip || null,
                    expiresAt,
                    createdAt: now,
                });

                if (!account.emailVerified) {
                    await tx
                        .update(accounts)
                        .set({ emailVerified: true, updatedAt: now })
                        .where(eq(accounts.id, account.id));
                }
            });

            return res.status(200).json({
                success: true,
                message: "Signed in.",
                data: {
                    token: rawToken,
                    expiresAt,
                    account: {
                        id: account.id,
                        email: account.email,
                        username: account.username,
                        displayName: account.displayName,
                        avatarUrl: account.avatarUrl,
                        emailVerified: true,
                    },
                },
            });
        },
    );
}

export default new VerifySigninOtp();
