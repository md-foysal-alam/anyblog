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

// src/db/db.ts
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../models/schema.ts";
import AppError from "../utils/appError.ts";

if (!process.env.DATABASE_URL) {
    throw new AppError("DATABASE_URL is not set in environment variables", 400);
}

const configuredPoolMax = Number(process.env.DB_POOL_MAX);
const poolMax =
    Number.isFinite(configuredPoolMax) && configuredPoolMax > 0
        ? Math.min(50, Math.trunc(configuredPoolMax))
        : 20;

const client = postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: poolMax,
    idle_timeout: 20,
    connect_timeout: 10,
});

export const db = drizzle(client, { schema });

// Hosted deployments do not always run `npm run db:migrate`. Keep the one
// post-baseline column verified at startup so authenticated requests (which
// read accounts.blood_group in optionalSession) cannot fail after a deploy.
// async function ensureAccountSchema(): Promise<void> {
//     await client.begin(async (tx) => {
//         await tx`select pg_advisory_xact_lock(hashtext('anyblog:accounts:schema'))`;

//         const [column] = await tx`
//             select 1
//             from information_schema.columns
//             where table_schema = 'public'
//               and table_name = 'accounts'
//               and column_name = 'blood_group'
//             limit 1
//         `;
//         if (!column) {
//             console.log("Applying pending schema change: accounts.blood_group");
//             await tx`
//                 alter table "accounts"
//                 add column if not exists "blood_group" text
//             `;
//         }

//         const [constraint] = await tx`
//             select 1
//             from pg_constraint
//             where conname = 'accounts_blood_group_chk'
//               and conrelid = 'public.accounts'::regclass
//             limit 1
//         `;
//         if (!constraint) {
//             await tx`
//                 alter table "accounts"
//                 add constraint "accounts_blood_group_chk"
//                 check (
//                     "blood_group" is null
//                     or "blood_group" in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
//                 )
//             `;
//         }
//     });
// }

export async function connectDb(): Promise<void> {
    try {
        await client`SELECT 1`;
        // await ensureAccountSchema();
        console.log("Connected to Supabase PostgreSQL for anyBlog");
    } catch (error) {
        console.error("Postgres connection failed:", error);
        throw new AppError("Postgres connection failed for anyBlog", 500);
    }
}

export async function disconnectDb(): Promise<void> {
    await client.end({ timeout: 5 }).catch(() => {});
}
