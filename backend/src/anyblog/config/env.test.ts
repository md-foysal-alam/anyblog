import { describe, expect, it } from "vitest";

import {
    getRecommendedMissingProductionEnv,
    validateEnv,
} from "./env.ts";

describe("validateEnv", () => {
    it("allows development without production infrastructure", () => {
        const env = validateEnv({ NODE_ENV: "development" });
        expect(env.NODE_ENV).toBe("development");
        expect(env.PORT).toBe(5000);
    });

    it("requires Redis, database, OTP secret, and CORS origin in production", () => {
        expect(() => validateEnv({ NODE_ENV: "production" })).toThrow(
            /DATABASE_URL, OTP_SECRET, REDIS_URL, CLIENT_URL/,
        );
    });

    it("accepts a complete production configuration", () => {
        const env = validateEnv({
            NODE_ENV: "production",
            DATABASE_URL: "postgres://user:pass@localhost:5432/anyblog",
            OTP_SECRET: "super-secret",
            REDIS_URL: "redis://localhost:6379",
            CLIENT_URL: "https://anyblog.example",
        });
        expect(env.NODE_ENV).toBe("production");
    });

    it("rejects wildcard CORS in production", () => {
        expect(() =>
            validateEnv({
                NODE_ENV: "production",
                DATABASE_URL: "postgres://user:pass@localhost:5432/anyblog",
                OTP_SECRET: "super-secret",
                REDIS_URL: "redis://localhost:6379",
                CLIENT_URL: "https://anyblog.example,*",
            }),
        ).toThrow(/explicit origins in production/);
    });

    it("rejects invalid port values", () => {
        expect(() =>
            validateEnv({ NODE_ENV: "development", PORT: "not-a-port" }),
        ).toThrow(/Invalid environment configuration/);
    });

    it("lists missing recommended production services", () => {
        const missing = getRecommendedMissingProductionEnv({
            APP_URL: "https://anyblog.example",
        });
        expect(missing).toContain("BREVO_API_KEY");
        expect(missing).toContain("CLOUDINARY_CLOUD_NAME");
        expect(missing).not.toContain("APP_URL");
    });
});
