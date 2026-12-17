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

import { and, eq, or, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { db } from "../db/db.ts";
import { blocks } from "../models/schema.ts";

type QueryExecutor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * SQL predicate that is true when no block exists in either direction between
 * the viewer and the referenced account column.
 */
export const notBlockedWith = (
    viewerId: string,
    otherColumn: SQL | AnyColumn,
): SQL<boolean> => sql<boolean>`not exists (
    select 1
    from "blocks"
    where ("blocks"."blocker_id" = ${viewerId} and "blocks"."blocked_id" = ${otherColumn})
       or ("blocks"."blocker_id" = ${otherColumn} and "blocks"."blocked_id" = ${viewerId})
)`;

export const isBlockedBetween = async (
    a: string,
    b: string,
    executor: QueryExecutor = db,
): Promise<boolean> => {
    if (a === b) return false;

    const [row] = await executor
        .select({ id: blocks.id })
        .from(blocks)
        .where(
            or(
                and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
                and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
            ),
        )
        .limit(1);

    return Boolean(row);
};
