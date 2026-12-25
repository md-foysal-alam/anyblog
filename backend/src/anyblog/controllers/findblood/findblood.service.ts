// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { and, eq } from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { db } from "../../db/db.ts";
import { accounts, follows } from "../../models/schema.ts";

const MAX_CONNECTIONS = 500;

export type FindBloodOptions = {
    scope?: "all" | "following" | "followers";
    group?: string;
    q?: string;
};

type Connection = {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
    bloodGroup: string | null;
    phoneNumber: string | null;
    isFollowing: boolean;
    isFollower: boolean;
};

const personColumns = {
    id: accounts.id,
    username: accounts.username,
    displayName: accounts.displayName,
    avatarUrl: accounts.avatarUrl,
    bloodGroup: accounts.bloodGroup,
    phoneNumber: accounts.phoneNumber,
    showPhoneOnProfile: accounts.showPhoneOnProfile,
};

class FindBloodService {
    public async getConnections(
        viewerId: string,
        options: FindBloodOptions = {},
    ) {
        if (!viewerId) throw new AppError("Unauthorized.", 401);

        // Only the viewer's own followers and following, never anyone else.
        const [followingRows, followerRows] = await Promise.all([
            db
                .select(personColumns)
                .from(follows)
                .innerJoin(accounts, eq(accounts.id, follows.followingId))
                .where(
                    and(
                        eq(follows.followerId, viewerId),
                        notBlockedWith(viewerId, accounts.id),
                    ),
                )
                .limit(MAX_CONNECTIONS),
            db
                .select(personColumns)
                .from(follows)
                .innerJoin(accounts, eq(accounts.id, follows.followerId))
                .where(
                    and(
                        eq(follows.followingId, viewerId),
                        notBlockedWith(viewerId, accounts.id),
                    ),
                )
                .limit(MAX_CONNECTIONS),
        ]);

        const byId = new Map<string, Connection>();

        const toConnection = (
            user: (typeof followingRows)[number],
            flags: { isFollowing: boolean; isFollower: boolean },
        ): Connection => ({
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            bloodGroup: user.bloodGroup,
            // Only expose mobile numbers when the user explicitly opted in.
            phoneNumber: user.showPhoneOnProfile ? user.phoneNumber : null,
            ...flags,
        });

        for (const user of followingRows) {
            byId.set(
                user.id,
                toConnection(user, { isFollowing: true, isFollower: false }),
            );
        }

        for (const user of followerRows) {
            const existing = byId.get(user.id);
            byId.set(
                user.id,
                existing
                    ? { ...existing, isFollower: true }
                    : toConnection(user, {
                          isFollowing: false,
                          isFollower: true,
                      }),
            );
        }

        const all = [...byId.values()].sort((first, second) => {
            const groupOrder =
                Number(Boolean(second.bloodGroup)) -
                Number(Boolean(first.bloodGroup));
            if (groupOrder !== 0) return groupOrder;

            return (
                first.displayName || first.username
            ).localeCompare(second.displayName || second.username, undefined, {
                sensitivity: "base",
            });
        });

        const counts = {
            all: all.length,
            following: all.filter((person) => person.isFollowing).length,
            followers: all.filter((person) => person.isFollower).length,
            withBloodGroup: all.filter((person) => Boolean(person.bloodGroup))
                .length,
        };

        const scope = options.scope ?? "all";
        const group = options.group ?? "";
        const needle = String(options.q ?? "")
            .trim()
            .toLowerCase()
            .replace(/^@+/, "");

        const people = all.filter((person) => {
            if (scope === "following" && !person.isFollowing) return false;
            if (scope === "followers" && !person.isFollower) return false;
            if (group && person.bloodGroup !== group) return false;
            if (!needle) return true;

            return (
                person.username.toLowerCase().includes(needle) ||
                String(person.displayName ?? "")
                    .toLowerCase()
                    .includes(needle)
            );
        });

        return { people, total: all.length, counts };
    }
}

export default new FindBloodService();
