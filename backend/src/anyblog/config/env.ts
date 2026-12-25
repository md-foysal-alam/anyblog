import { z } from "zod";

const optionalString = z.string().trim().optional();

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: optionalString,
    OTP_SECRET: optionalString,
    REDIS_URL: optionalString,
    CLIENT_URL: optionalString,
    APP_URL: optionalString,
    APP_NAME: optionalString,
    BREVO_API_KEY: optionalString,
    MAIL_SENDER_EMAIL: optionalString,
    CLOUDINARY_CLOUD_NAME: optionalString,
    CLOUDINARY_API_KEY: optionalString,
    CLOUDINARY_API_SECRET: optionalString,
    METRICS_TOKEN: optionalString,
    MEETING_BASE_URL: optionalString,
    LOG_LEVEL: z
        .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
        .optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export const REQUIRED_PRODUCTION_ENV = [
    "DATABASE_URL",
    "OTP_SECRET",
    "REDIS_URL",
    "CLIENT_URL",
] as const;

const RECOMMENDED_PRODUCTION_ENV = [
    "APP_URL",
    "BREVO_API_KEY",
    "MAIL_SENDER_EMAIL",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
] as const;

/**
 * Parse and validate environment variables. Production requires the core
 * infrastructure (Postgres, Redis, OTP secret, CORS origin) up front.
 */
export function validateEnv(
    input: NodeJS.ProcessEnv = process.env,
): AppEnv {
    const parsed = envSchema.safeParse(input);
    if (!parsed.success) {
        const details = parsed.error.issues
            .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
            .join("; ");
        throw new Error(`Invalid environment configuration: ${details}`);
    }

    const env = parsed.data;
    if (env.NODE_ENV === "production") {
        const missing = REQUIRED_PRODUCTION_ENV.filter((key) => !env[key]);
        if (missing.length > 0) {
            throw new Error(
                `Missing required production environment variables: ${missing.join(", ")}`,
            );
        }
        const configuredOrigins = (env.CLIENT_URL ?? "")
            .split(",")
            .map((origin) => origin.trim());
        if (configuredOrigins.includes("*")) {
            throw new Error(
                "CLIENT_URL must list explicit origins in production; wildcard CORS is not allowed.",
            );
        }
    }

    return env;
}

export function getRecommendedMissingProductionEnv(
    input: NodeJS.ProcessEnv = process.env,
): string[] {
    return RECOMMENDED_PRODUCTION_ENV.filter((key) => !input[key]);
}

export const isProduction = (): boolean =>
    process.env.NODE_ENV === "production";

export const isTest = (): boolean => process.env.NODE_ENV === "test";
