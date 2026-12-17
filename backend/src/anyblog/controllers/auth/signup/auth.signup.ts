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
import bcrypt from "bcrypt";
import { eq, or } from "drizzle-orm";

import AppError from "../../../utils/appError.ts";
import mailer from "../../../utils/mailer.ts";

import { db } from "../../../db/db.ts";
import { accounts, credentials, emailVerifications } from "../../../models/schema.ts";
import type { SignupInput } from "../../../types/types.ts";

const MAX_PASSWORD_LEN = 128;

class AuthSignup {

    private hashToken(rawToken: string): string {
        return crypto.createHash("sha256").update(rawToken).digest("hex");
    }

    public async AuthSignup(input: SignupInput) {
        if (!input || typeof input !== "object" || Array.isArray(input)) {
            throw new AppError("Invalid signup payload.", 400);
        }

        const email       = String(input.email ?? "").trim().toLowerCase();
        const username    = String(input.username ?? "").trim().toLowerCase();
        const password    = String(input.password ?? "");
        if (
            input.displayName !== undefined &&
            input.displayName !== null &&
            typeof input.displayName !== "string"
        ) {
            throw new AppError("displayName must be a string.", 400);
        }
        const displayName =
            typeof input.displayName === "string"
                ? input.displayName.trim() || null
                : null;

        if (displayName && displayName.length > 80)
        throw new AppError("displayName can be at most 80 characters.", 400);

        if (!email || !username || password.length < 8)
        throw new AppError("email, username, and password (min 8 chars) are required.", 400);

        if (password.length > MAX_PASSWORD_LEN)
        throw new AppError("Password must be at most 128 characters.", 400);

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new AppError("Invalid email address.", 400);

        if (!/^[a-z0-9_]{3,30}$/.test(username))
        throw new AppError("username must be 3-30 chars: letters, numbers, underscore.", 400);

        const existing = await db
            .select({ id: accounts.id })
            .from(accounts)
            .where(or(eq(accounts.email, email), eq(accounts.username, username)))
            .limit(1);

        if (existing.length > 0)
        throw new AppError("Email or username already exists.", 409);

        const passwordHash = await bcrypt.hash(password, 12);
        const rawToken     = crypto.randomBytes(32).toString("hex");
        const tokenHash    = this.hashToken(rawToken);
        const expiresAt    = new Date(Date.now() + 24 * 60 * 60 * 1000);

        try {

            const created = await db.transaction(async (tx) => {
                const [account] = await tx
                    .insert(accounts)
                    .values({ email, username, displayName })
                    .returning({
                        id            : accounts.id,
                        email         : accounts.email,
                        username      : accounts.username,
                        displayName   : accounts.displayName,
                        avatarUrl     : accounts.avatarUrl,
                        bio           : accounts.bio,
                        emailVerified : accounts.emailVerified,
                        createdAt     : accounts.createdAt,
                    });

                await tx.insert(credentials).values({ accountId: account.id, passwordHash });

                await tx.insert(emailVerifications).values({
                    accountId : account.id,
                    tokenHash,
                    expiresAt,
                });

                return account;
            });

            // the raw token goes ONLY to the mailbox, never in the API response
            try {
                await mailer.sendVerifyEmail(created.email, {
                    name  : created.displayName || created.username,
                    token : rawToken,
                });
            } catch (mailError: any) {
                console.error("Verify-email mail failed:", {
                    message: mailError?.message,
                    code: mailError?.code,
                });
                // Do not leave an account behind without its verification email;
                // the caller can safely retry signup.
                await db
                    .delete(accounts)
                    .where(eq(accounts.id, created.id))
                    .catch(() => undefined);
                throw new AppError(
                    "Could not send verification email. Please try again.",
                    500,
                );
            }

            return { account: created };

        } catch (error: any) {

            if (error?.code === "23505")
            throw new AppError("Email or username already exists.", 409);

            console.error("Auth signup failed:", { message: error?.message, code: error?.code });
            throw new AppError("Failed to create account.", 500);

        }
    }

}

export default new AuthSignup();