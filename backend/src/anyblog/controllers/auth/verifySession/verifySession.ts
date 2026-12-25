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
import type { Request, Response, NextFunction } from "express";
import { and, eq, gt } from "drizzle-orm";

import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { accounts, sessions } from "../../../models/schema.ts";

const hashToken = (raw: string) =>
    crypto.createHash("sha256").update(raw).digest("hex");

// Bearer header ONLY (a stale cookie used to override the valid token)
const extractToken = (req: Request): string | null => {
    const header = req.headers.authorization;
    if (typeof header === "string" && header.startsWith("Bearer ")) {
        const t = header.slice(7).trim();
        return t.length > 0 ? t : null;
    }
    return null;
};

// ONE query (sessions JOIN accounts) instead of two sequential ones.
// Shared with the Discuss WebSocket upgrade auth so both verify the same way.
export async function resolveSessionToken(raw: string | null | undefined) {
    if (!raw) return null;

    const [row] = await db
        .select({
            sessionId: sessions.id,
            id: accounts.id,
            email: accounts.email,
            username: accounts.username,
            displayName: accounts.displayName,
            avatarUrl: accounts.avatarUrl,
            coverUrl: accounts.coverUrl,
            bio: accounts.bio,
            currentCity: accounts.currentCity,
            hometown: accounts.hometown,
            workplace: accounts.workplace,
            education: accounts.education,
            relationshipStatus: accounts.relationshipStatus,
            birthday: accounts.birthday,
            gender: accounts.gender,
            languages: accounts.languages,
            interests: accounts.interests,
            showPersonalDetailsOnProfile: accounts.showPersonalDetailsOnProfile,
            phoneNumber: accounts.phoneNumber,
            showPhoneOnProfile: accounts.showPhoneOnProfile,
            websiteUrl: accounts.websiteUrl,
            twitterUrl: accounts.twitterUrl,
            facebookUrl: accounts.facebookUrl,
            githubUrl: accounts.githubUrl,
            linkedinUrl: accounts.linkedinUrl,
            bloodGroup: accounts.bloodGroup,
            showGroupsOnProfile: accounts.showGroupsOnProfile,
            emailVerified: accounts.emailVerified,
            role: accounts.role,
            suspendedAt: accounts.suspendedAt,
            suspensionReason: accounts.suspensionReason,
        })
        .from(sessions)
        .innerJoin(accounts, eq(accounts.id, sessions.accountId))
        .where(
            and(
                eq(sessions.tokenHash, hashToken(raw)),
                gt(sessions.expiresAt, new Date()),
            ),
        )
        .limit(1);

    if (!row) return null;

    const { sessionId, ...account } = row;
    return { account, sessionId };
}

async function resolve(req: Request) {
    return resolveSessionToken(extractToken(req));
}

export async function isAccountActive(accountId: string): Promise<boolean> {
    const [row] = await db
        .select({ suspendedAt: accounts.suspendedAt })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .limit(1);
    return Boolean(row && !row.suspendedAt);
}

const verify = async (req: Request, _res: Response, next: NextFunction) => {
    try {
        const result = await resolve(req);
        if (!result) throw new AppError("Unauthorized.", 401);
        if (result.account.suspendedAt) {
            throw new AppError("Account suspended.", 403);
        }
        (req as any).account = result.account;
        (req as any).sessionId = result.sessionId;
        next();
    } catch (err) {
        next(err);
    }
};

export const optionalSession = async (
    req: Request,
    _res: Response,
    next: NextFunction,
) => {
    try {
        const result = await resolve(req);
        if (result && !result.account.suspendedAt) {
            (req as any).account = result.account;
            (req as any).sessionId = result.sessionId;
        }
        next();
    } catch (err) {
        next(err);
    }
};

export default verify;
