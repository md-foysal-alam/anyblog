// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import "dotenv/config";
import { createClient } from "redis";

/**
 * Redis is OPTIONAL in development.
 * In production, `REDIS_URL` MUST be set. If missing, the app still boots —
 * everything falls back to no-cache mode, and a warning is logged.
 */
const REDIS_URL = process.env.REDIS_URL;

if (!REDIS_URL) {
    console.warn(
        "[redis] ⚠️  REDIS_URL not set — running without cache. " +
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
    console.error("❌ Redis Client Error:", err.message);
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