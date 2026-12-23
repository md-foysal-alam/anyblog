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

import "dotenv/config";
import { createClient } from "redis";

/**
 * Redis is OPTIONAL in development.
 * In production, `REDIS_URL` MUST be set. If missing, the app still boots —
 * everything falls back to no-cache mode, and a warning is logged.
 */
const REDIS_URL = process.env.REDIS_URL;

// Optional namespace so multiple apps/environments can share one Redis without
// colliding on cache version keys or rate-limit counters.
const REDIS_KEY_PREFIX = (() => {
    const trimmed = (process.env.REDIS_KEY_PREFIX || "")
        .trim()
        .replace(/:+$/, "");
    return trimmed ? `${trimmed}:` : "";
})();

export const redisKey = (key: string) => `${REDIS_KEY_PREFIX}${key}`;

if (!REDIS_URL) {
    console.warn(
        "[redis] REDIS_URL not set — running without cache. " +
            "Set REDIS_URL in .env to enable caching and distributed rate limiting.",
    );
}

export const redisClient = REDIS_URL
    ? createClient({
          url: REDIS_URL,
          socket: {
              reconnectStrategy(retries) {
                  if (process.env.NODE_ENV !== "production" && retries > 5) {
                      return new Error("Redis: giving up after 5 retries");
                  }
                  return Math.min(retries * 200, 5_000);
              },
          },
      })
    : null;

redisClient?.on("error", (err) => {
    console.error(" Redis Client Error:", err.message);
});
redisClient?.on("connect", () => console.log("✅ Redis connected"));
redisClient?.on("reconnecting", () => console.warn("🔄 Redis reconnecting..."));

export function isRedisReady(): boolean {
    return Boolean(redisClient && redisClient.isReady);
}

export async function connectRedis(): Promise<void> {
    if (!redisClient) return;
    if (redisClient.isOpen) return;
    try {
        await redisClient.connect();
    } catch (error) {
        console.error(
            "❌ Redis connection failed — running without cache:",
            (error as Error).message,
        );
    }
}

export async function disconnectRedis(): Promise<void> {
    if (redisClient?.isOpen) {
        await redisClient.quit().catch(() => {});
    }
}