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

import { redisClient, isRedisReady, redisKey } from "../../db/redis.ts";

export const POST_CACHE_PREFIX = "post-service";
const POST_CACHE_VERSION_KEY = `${POST_CACHE_PREFIX}:version`;
export const POST_CACHE_TTL_SECONDS = 60;

export const cacheViewer = (currentUserId?: string) =>
    encodeURIComponent(currentUserId ?? "anon");

export async function getPostCache<T>(key: string): Promise<T | null> {
    if (!redisClient || !isRedisReady()) return null;

    try {
        const cached = await redisClient.get(redisKey(key));
        return cached ? (JSON.parse(cached) as T) : null;
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Read Error:",
            (error as Error).message,
        );
        return null;
    }
}

export async function setPostCache<T>(
    key: string,
    value: T,
    ttlSeconds: number,
): Promise<void> {
    if (!redisClient || !isRedisReady()) return;

    try {
        await redisClient.setEx(
            redisKey(key),
            ttlSeconds,
            JSON.stringify(value),
        );
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Write Error:",
            (error as Error).message,
        );
    }
}

async function getPostCacheVersion(): Promise<string> {
    if (!redisClient || !isRedisReady()) return "0";

    try {
        return (
            (await redisClient.get(redisKey(POST_CACHE_VERSION_KEY))) ?? "0"
        );
    } catch {
        return "0";
    }
}

export async function getOrSetPostCache<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
): Promise<T> {
    if (!redisClient || !isRedisReady()) return loader();

    const version = await getPostCacheVersion();
    const versionedKey = `${POST_CACHE_PREFIX}:v${version}:${key}`;
    const cached = await getPostCache<T>(versionedKey);
    if (cached !== null) return cached;

    const value = await loader();
    await setPostCache(versionedKey, value, ttlSeconds);
    return value;
}

export async function invalidatePostServiceCaches(): Promise<void> {
    if (!redisClient || !isRedisReady()) return;

    try {
        await redisClient.incr(redisKey(POST_CACHE_VERSION_KEY));
    } catch (error) {
        console.error(
            "❌ Post Redis Cache Invalidation Error:",
            (error as Error).message,
        );
    }
}
