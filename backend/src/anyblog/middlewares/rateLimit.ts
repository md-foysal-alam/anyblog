// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisClient, isRedisReady } from "../db/redis.ts";

const json = (message: string) => ({ success: false, message });

const store = () =>
    redisClient && isRedisReady()
        ? new RedisStore({
              sendCommand: (...args: string[]) =>
                  redisClient!.sendCommand(args),
              prefix: "rl:",
          })
        : undefined;

export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many attempts. Please try again later."),
    store: store(),
});

export const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many attempts. Please try again later."),
    store: store(),
});

export const forgotLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many requests. Please try again later."),
    store: store(),
});

export const accountLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: json("Too many requests. Please slow down."),
    store: store(),
    keyGenerator: (req) => {
        const accountId = (req as any).account?.id;
        return accountId ? `account:${accountId}` : ipKeyGenerator(req.ip!);
    },
});