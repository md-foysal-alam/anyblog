// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import type { Request, Response, NextFunction } from "express";
import { redisClient, isRedisReady } from "../db/redis.ts";

interface CacheOptions {
    namespace?: string;
}

function buildCacheKey(req: Request, namespace: string): string {
    const accountId = (req as any).account?.id as string | undefined;
    const viewer = accountId ?? "anon";

    const sortedQuery = new URLSearchParams(
        Object.entries(req.query)
            .filter(([, v]) => typeof v === "string")
            .map(([k, v]) => [k, String(v)]),
    ).toString();

    return `cache:${namespace}:${viewer}:${req.path}${
        sortedQuery ? `?${sortedQuery}` : ""
    }`;
}

/**
 * HTTP response cache middleware.
 *
 * - Only caches GET.
 * - Skips entirely when Redis is not ready.
 * - Cache key includes viewer id → authenticated responses never shared.
 * - On cache read/write error → falls through silently.
 */
export const cacheResponse = (ttlSeconds = 60, options: CacheOptions = {}) => {
    const namespace = options.namespace ?? "default";

    return async (req: Request, res: Response, next: NextFunction) => {
        if (req.method !== "GET") return next();
        if (!redisClient || !isRedisReady()) return next();

        const cacheKey = buildCacheKey(req, namespace);

        try {
            const cached = await redisClient.get(cacheKey);
            if (cached) {
                return res
                    .status(200)
                    .setHeader("X-Cache", "HIT")
                    .json(JSON.parse(cached));
            }
        } catch (error) {
            console.error(
                "❌ Redis Cache Read Error:",
                (error as Error).message,
            );
        }

        res.setHeader("X-Cache", "MISS");

        const originalJson = res.json.bind(res);
        res.json = (body: unknown) => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
                redisClient
                    ?.setEx(cacheKey, ttlSeconds, JSON.stringify(body))
                    .catch((err) =>
                        console.error(
                            "❌ Redis Cache Write Error:",
                            err.message,
                        ),
                    );
            }
            return originalJson(body);
        };

        next();
    };
};

/**
 * Delete every cache entry matching a Redis MATCH pattern.
 * Pattern is appended to `cache:`.
 *
 * Examples:
 *   clearCacheByPattern("feed:*")       → cache:feed:*
 *   clearCacheByPattern("post:*:/anyblog/posts/42") → specific post views
 *   clearCacheByPattern("*")            → everything
 */
export async function clearCacheByPattern(pattern: string): Promise<number> {
    if (!redisClient || !isRedisReady()) return 0;

    const fullPattern = `cache:${pattern}`;
    let cursor = "0";
    let deleted = 0;

    try {
        do {
            const reply = await redisClient.scan(cursor, {
                MATCH: fullPattern,
                COUNT: 500,
            });
            cursor = reply.cursor;
            if (reply.keys.length > 0) {
                deleted += await redisClient.del(reply.keys);
            }
        } while (cursor !== "0");

        if (deleted > 0) {
            console.log(
                `🧹 Cache cleared: ${deleted} keys matching "${fullPattern}"`,
            );
        }
    } catch (error) {
        console.error(
            "❌ Redis Cache Invalidation Error:",
            (error as Error).message,
        );
    }

    return deleted;
}