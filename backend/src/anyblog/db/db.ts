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
import { logger } from "../utils/logger.ts";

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

export async function connectDb(): Promise<void> {
    try {
        await client`SELECT 1`;
        logger.info("Connected to PostgreSQL for anyBlog");
    } catch (error) {
        logger.error({ err: error }, "Postgres connection failed");
        throw new AppError("Postgres connection failed for anyBlog", 500);
    }
}

export async function isDbHealthy(timeoutMs = 3000): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
        await Promise.race([
            client`SELECT 1`,
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error("Database health check timed out")),
                    timeoutMs,
                );
            }),
        ]);
        return true;
    } catch {
        return false;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

export async function disconnectDb(): Promise<void> {
    await client.end({ timeout: 5 }).catch(() => {});
}
