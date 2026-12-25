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

import "dotenv/config"; // loads .env locally before OTP_SECRET is read
import crypto from "crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";

import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { otpCodes } from "../../../models/schema.ts";

export type OtpPurpose = "signin" | "password_reset";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

// Read lazily so a missing variable gives a clear error instead of a boot crash
const getSecret = (): string => {
    const secret = process.env.OTP_SECRET;
    if (!secret)
        throw new AppError("Server misconfigured: OTP_SECRET is not set.", 500);
    return secret;
};

class AuthOtp {
    private hashCode(
        accountId: string,
        purpose: OtpPurpose,
        otp: string,
    ): string {
        return crypto
            .createHmac("sha256", getSecret())
            .update(`${accountId}:${purpose}:${otp}`)
            .digest("hex");
    }

    private async issueInExecutor(
        executor: Executor,
        accountId: string,
        purpose: OtpPurpose,
    ) {
        const now = new Date();
        const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
        const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
        const codeHash = this.hashCode(accountId, purpose, otp);

        // Serialize concurrent OTP issuance for the same account so two
        // requests cannot both send different codes and invalidate one.
        await executor.execute(
            sql`select id from "accounts" where id = ${accountId} for update`,
        );

        const [existing] = await executor
            .select({ createdAt: otpCodes.createdAt })
            .from(otpCodes)
            .where(
                and(
                    eq(otpCodes.accountId, accountId),
                    eq(otpCodes.purpose, purpose),
                ),
            )
            .limit(1);

        if (
            existing &&
            now.getTime() - existing.createdAt.getTime() < RESEND_AFTER_MS
        )
            return null;

        await executor
            .insert(otpCodes)
            .values({
                accountId,
                purpose,
                codeHash,
                attempts: 0,
                expiresAt,
                createdAt: now,
            })
            .onConflictDoUpdate({
                target: [otpCodes.accountId, otpCodes.purpose],
                set: { codeHash, attempts: 0, expiresAt, createdAt: now },
            });

        return { otp, expiresAt };
    }

    public async issue(
        accountId: string,
        purpose: OtpPurpose,
        executor?: Executor,
    ) {
        if (executor) {
            return this.issueInExecutor(executor, accountId, purpose);
        }
        return db.transaction((tx) =>
            this.issueInExecutor(tx, accountId, purpose),
        );
    }

    public async revoke(
        accountId: string,
        purpose: OtpPurpose,
        executor: Executor = db,
    ): Promise<void> {
        await executor
            .delete(otpCodes)
            .where(
                and(
                    eq(otpCodes.accountId, accountId),
                    eq(otpCodes.purpose, purpose),
                ),
            );
    }

    // Attempts are incremented atomically in the same statement that checks them.
    public async verifyAndConsume(
        accountId: string,
        purpose: OtpPurpose,
        otp: string,
        executor: Executor = db,
    ): Promise<void> {
        const normalizedOtp = String(otp ?? "").trim();
        if (!/^\d{6}$/.test(normalizedOtp))
            throw new AppError("Invalid or expired code.", 401);

        const [row] = await executor
            .update(otpCodes)
            .set({ attempts: sql`${otpCodes.attempts} + 1` })
            .where(
                and(
                    eq(otpCodes.accountId, accountId),
                    eq(otpCodes.purpose, purpose),
                    lt(otpCodes.attempts, MAX_ATTEMPTS),
                    gt(otpCodes.expiresAt, new Date()),
                ),
            )
            .returning();

        if (!row) throw new AppError("Invalid or expired code.", 401);

        const given = Buffer.from(
            this.hashCode(accountId, purpose, normalizedOtp),
        );
        const expected = Buffer.from(row.codeHash);
        const matches =
            given.length === expected.length &&
            crypto.timingSafeEqual(given, expected);

        if (!matches) {
            if (row.attempts >= MAX_ATTEMPTS) {
                await this.revoke(accountId, purpose, executor);
                throw new AppError(
                    "Too many wrong attempts. Please request a new code.",
                    429,
                );
            }
            throw new AppError("Invalid or expired code.", 401);
        }

        const consumed = await executor
            .delete(otpCodes)
            .where(
                and(
                    eq(otpCodes.id, row.id),
                    eq(otpCodes.codeHash, row.codeHash),
                ),
            )
            .returning({ id: otpCodes.id });

        if (consumed.length === 0)
            throw new AppError("Invalid or expired code.", 401);
    }
}

export default new AuthOtp();
