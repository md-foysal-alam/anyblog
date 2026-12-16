// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import rateLimit from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisClient, isRedisReady } from "../db/redis.ts";

const json = (message: string) => ({ success: false, message });

// Each limiter needs its own Redis prefix, otherwise their counters collide
// on the same key (`prefix + ip`) and the strictest limit wins for all routes.
const store = (namespace: string) =>
    redisClient && isRedisReady()
        ? new RedisStore({
              sendCommand: (...args: string[]) =>
                  redisClient!.sendCommand(args),
              prefix: `rl:${namespace}:`,
          })
        : undefined;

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
