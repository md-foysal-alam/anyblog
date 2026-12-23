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

import rateLimit, {
    MemoryStore,
    type ClientRateLimitInfo,
    type IncrementResponse,
    type Options,
    type Store,
} from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisClient, isRedisReady, redisKey } from "../db/redis.ts";

const json = (message: string) => ({ success: false, message });

/**
 * Uses Redis whenever the shared client is ready, and transparently falls back
 * to the in-memory store when Redis is missing, reconnecting, or returning an
 * error. This keeps the store usable if Redis becomes available after boot
 * (or goes away at runtime) without rebuilding route middleware.
 */
class ResilientStore implements Store {
    private readonly memory = new MemoryStore();
    private readonly redis: RedisStore | null;
    private redisInit: Promise<void> = Promise.resolve();

    constructor(namespace: string) {
        this.redis = redisClient
            ? new RedisStore({
                  sendCommand: (...args: string[]) =>
                      redisClient!.sendCommand(args),
                  prefix: redisKey(`rl:${namespace}:`),
              })
            : null;
    }

    public init(options: Options): void {
        this.memory.init(options);
        if (this.redis) {
            this.redisInit = Promise.resolve(this.redis.init(options)).catch(
                (error: unknown) => {
                    console.error(
                        "Rate-limit Redis init failed (using memory):",
                        (error as Error).message,
                    );
                },
            );
        }
    }

    private canUseRedis(): boolean {
        return Boolean(this.redis && isRedisReady());
    }

    public async get(key: string): Promise<ClientRateLimitInfo | undefined> {
        if (this.canUseRedis()) {
            try {
                await this.redisInit;
                return await this.redis!.get(key);
            } catch (error) {
                console.error(
                    "Rate-limit Redis get failed (using memory):",
                    (error as Error).message,
                );
            }
        }
        return this.memory.get(key);
    }

    public async increment(key: string): Promise<IncrementResponse> {
        if (this.canUseRedis()) {
            try {
                await this.redisInit;
                return await this.redis!.increment(key);
            } catch (error) {
                console.error(
                    "Rate-limit Redis increment failed (using memory):",
                    (error as Error).message,
                );
            }
        }
        return this.memory.increment(key);
    }

    public async decrement(key: string): Promise<void> {
        if (this.canUseRedis()) {
            try {
                await this.redisInit;
                await this.redis!.decrement(key);
                return;
            } catch (error) {
                console.error(
                    "Rate-limit Redis decrement failed (using memory):",
                    (error as Error).message,
                );
            }
        }
        await this.memory.decrement(key);
    }

    public async resetKey(key: string): Promise<void> {
        if (this.canUseRedis()) {
            try {
                await this.redisInit;
                await this.redis!.resetKey(key);
                return;
            } catch (error) {
                console.error(
                    "Rate-limit Redis reset failed (using memory):",
                    (error as Error).message,
                );
            }
        }
        await this.memory.resetKey(key);
    }
}

// Each limiter needs its own prefix/store, otherwise counters collide on the
// same key (`prefix + ip`) and the strictest limit wins for all routes.
const store = (namespace: string) => new ResilientStore(namespace);

export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many attempts. Please try again later."),
    store: store("auth"),
});

export const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many attempts. Please try again later."),
    store: store("otp"),
});

export const forgotLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many requests. Please try again later."),
    store: store("forgot"),
});

export const searchLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many searches. Please slow down."),
    store: store("search"),
});

export const contentLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many requests. Please slow down."),
    store: store("content"),
});

export const usernameLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many username changes. Please try again later."),
    store: store("username"),
    skip: (req) =>
        !req.body ||
        typeof req.body !== "object" ||
        req.body.username === undefined,
    keyGenerator: (req) => req.account?.id ?? "anonymous",
});
