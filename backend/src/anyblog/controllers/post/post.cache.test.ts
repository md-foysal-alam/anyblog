import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
    const store = new Map<string, string>();
    const tagSets = new Map<string, Set<string>>();

    const multi = () => {
        const ops: Array<() => void> = [];
        const api = {
            setEx(key: string, _ttl: number, value: string) {
                ops.push(() => store.set(key, value));
                return api;
            },
            sAdd(key: string, member: string) {
                ops.push(() => {
                    let set = tagSets.get(key);
                    if (!set) {
                        set = new Set();
                        tagSets.set(key, set);
                    }
                    set.add(member);
                });
                return api;
            },
            expire() {
                return api;
            },
            async exec() {
                ops.forEach((fn) => fn());
                return [];
            },
        };
        return api;
    };

    const redisClient = {
        isReady: true,
        async get(key: string) {
            return store.get(key) ?? null;
        },
        async del(keys: string[] | string) {
            for (const key of Array.isArray(keys) ? keys : [keys]) {
                store.delete(key);
                tagSets.delete(key);
            }
        },
        async sMembers(key: string) {
            return [...(tagSets.get(key) ?? [])];
        },
        multi,
    };

    return { store, tagSets, redisClient };
});

vi.mock("../../db/redis.ts", () => ({
    redisClient: h.redisClient,
    isRedisReady: () => true,
    redisKey: (key: string) => key,
}));

import {
    getOrSetPostCache,
    invalidatePostServiceCaches,
} from "./post.cache.ts";

beforeEach(() => {
    h.store.clear();
    h.tagSets.clear();
});

describe("post cache", () => {
    it("caches a loader result and serves it on the next call", async () => {
        let loads = 0;
        const loader = async () => ({ n: (loads += 1) });

        const first = await getOrSetPostCache("feed:basic", 30, loader, [
            "feed",
        ]);
        const second = await getOrSetPostCache("feed:basic", 30, loader, [
            "feed",
        ]);

        expect(first).toEqual({ n: 1 });
        expect(second).toEqual({ n: 1 });
        expect(loads).toBe(1);
    });

    it("removes a tag entry on invalidation", async () => {
        let loads = 0;
        const loader = async () => ({ n: (loads += 1) });

        await getOrSetPostCache("feed:tagged", 30, loader, ["feed"]);
        await invalidatePostServiceCaches();
        const reloaded = await getOrSetPostCache("feed:tagged", 30, loader, [
            "feed",
        ]);

        expect(reloaded).toEqual({ n: 2 });
        expect(loads).toBe(2);
    });

    it("does not cache an in-flight load that races with an invalidation", async () => {
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        let signalStarted!: () => void;
        const started = new Promise<void>((resolve) => {
            signalStarted = resolve;
        });
        let calls = 0;
        const loader = async () => {
            calls += 1;
            if (calls === 1) {
                signalStarted();
                await gate;
            }
            return { version: calls };
        };

        const pending = getOrSetPostCache("feed:race", 30, loader, ["feed"]);
        // Wait until the loader is actually running, then invalidate mid-flight.
        await started;
        await invalidatePostServiceCaches();
        release();
        const first = await pending;

        // The stale result was returned to that caller but not cached, so the
        // next read recomputes instead of serving stale data.
        const second = await getOrSetPostCache("feed:race", 30, loader, [
            "feed",
        ]);

        expect(first).toEqual({ version: 1 });
        expect(second).toEqual({ version: 2 });
        expect(calls).toBe(2);
    });
});