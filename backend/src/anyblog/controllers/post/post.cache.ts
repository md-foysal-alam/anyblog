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
import { logger } from "../../utils/logger.ts";

export const POST_CACHE_PREFIX = "post-service";
export const POST_CACHE_TTL_SECONDS = 60;

const TAG_PREFIX = `${POST_CACHE_PREFIX}:tag:`;
const inFlight = new Map<string, Promise<unknown>>();

// Bumped on every invalidation so an in-flight load that started before a
// mutation cannot write stale data into the cache when it finally resolves.
let cacheEpoch = 0;

export const cacheViewer = (currentUserId?: string) =>
    encodeURIComponent(currentUserId ?? "anon");

const normalizeKey = (key: string) =>
    key.startsWith(`${POST_CACHE_PREFIX}:`)
        ? key
        : `${POST_CACHE_PREFIX}:${key}`;

const tagKey = (tag: string) => redisKey(`${TAG_PREFIX}${tag}`);

const ttlWithJitter = (ttlSeconds: number): number => {
    const safeTtl = Math.max(1, Math.trunc(ttlSeconds));
    const jitter = Math.floor(Math.random() * Math.max(1, safeTtl * 0.2));
    return safeTtl + jitter;
};

export async function getPostCache<T>(key: string): Promise<T | null> {
    if (!redisClient || !isRedisReady()) return null;

    try {
        const cached = await redisClient.get(redisKey(normalizeKey(key)));
        return cached ? (JSON.parse(cached) as T) : null;
    } catch (error) {
        logger.error({ err: error }, "Post Redis cache read error");
        return null;
    }
}

export async function setPostCache<T>(
    key: string,
    value: T,
    ttlSeconds: number,
    tags: string[] = [],
): Promise<void> {
    if (!redisClient || !isRedisReady()) return;

    try {
        const fullKey = normalizeKey(key);
        const effectiveTtl = ttlWithJitter(ttlSeconds);
        const multi = redisClient.multi();
        multi.setEx(redisKey(fullKey), effectiveTtl, JSON.stringify(value));
        const tagTtl = Math.max(effectiveTtl * 4, 300);
        for (const tag of new Set(tags)) {
            const setKey = tagKey(tag);
            multi.sAdd(setKey, fullKey);
            multi.expire(setKey, tagTtl);
        }
        await multi.exec();
    } catch (error) {
        logger.error({ err: error }, "Post Redis cache write error");
    }
}

export async function getOrSetPostCache<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    tags: string[] = [],
): Promise<T> {
    if (!redisClient || !isRedisReady()) return loader();

    const fullKey = normalizeKey(key);
    const cached = await getPostCache<T>(fullKey);
    if (cached !== null) return cached;

    // Collapse concurrent misses for the same key within this instance.
    const pending = inFlight.get(fullKey);
    if (pending) return pending as Promise<T>;

    const epoch = cacheEpoch;
    const loadPromise = (async () => {
        const value = await loader();
        // Only cache the result if no invalidation happened while loading.
        if (epoch === cacheEpoch) {
            await setPostCache(fullKey, value, ttlSeconds, tags);
        }
        return value;
    })();

    inFlight.set(fullKey, loadPromise);
    try {
        return await loadPromise;
    } finally {
        inFlight.delete(fullKey);
    }
}

/**
 * Invalidates cache entries registered under the given tags. Callers that do
 * not pass tags clear feed and post-detail caches, preserving prior behavior.
 */
export async function invalidatePostServiceCaches(
    tags: string[] = ["feed", "post-detail"],
): Promise<void> {
    if (tags.length === 0) return;
    cacheEpoch += 1;
    if (!redisClient || !isRedisReady()) return;

    try {
        const keysToDelete = new Set<string>();
        const tagKeys = [...new Set(tags)].map(tagKey);

        for (const setKey of tagKeys) {
            const members = await redisClient.sMembers(setKey);
            for (const member of members) {
                keysToDelete.add(redisKey(member));
            }
        }

        const deleteKeys = [...keysToDelete, ...tagKeys];
        if (deleteKeys.length > 0) {
            await redisClient.del(deleteKeys);
        }
    } catch (error) {
        logger.error({ err: error }, "Post Redis cache invalidation error");
    }
}
