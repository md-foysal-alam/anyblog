import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import "dotenv/config";

import {
    connectDb,
    disconnectDb,
    isDbHealthy,
} from "./src/anyblog/db/db.ts";
import {
    connectRedis,
    disconnectRedis,
    isRedisReady,
} from "./src/anyblog/db/redis.ts";
import { errorHandler } from "./src/anyblog/middlewares/errorHandler.ts";
import docsRouter from "./src/anyblog/docs/router.ts";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const allowedOrigins = (
    process.env.CLIENT_URL || "http://localhost:5173"
)
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

// ============================================================
// GLOBAL MIDDLEWARE
// ============================================================

app.set("trust proxy", 1);
// Scalar loads its UI module from a CDN and runs an inline bootstrap script,
// so keep the docs page free of the strict API CSP while still applying the
// other Helmet security headers.
app.use(
    "/anyblog/docs",
    helmet({ contentSecurityPolicy: false }),
    docsRouter,
);
app.use(helmet());
app.use(
    morgan((tokens, req, res) => {
        const url = (tokens.url(req, res) || "").replace(
            /([?&]token=)[^&]+/gi,
            "$1[redacted]",
        );
        return [
            tokens.method(req, res),
            url,
            tokens.status(req, res),
            `${tokens["response-time"](req, res)} ms`,
            `- ${tokens.res(req, res, "content-length") ?? "-"}`,
        ].join(" ");
    }),
);
app.use(
    cors({
        origin(origin, callback) {
            if (!origin) return callback(null, true);
            const normalized = origin.replace(/\/+$/, "");
            const allowed =
                allowedOrigins.includes("*") ||
                allowedOrigins.includes(normalized);
            return callback(null, allowed);
        },
        credentials: true,
        methods: [
            "GET",
            "POST",
            "PATCH",
            "PUT",
            "DELETE",
            "OPTIONS",
        ],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
        ],
        maxAge: 86400,
    }),
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/health", async (_req, res) => {
    const databaseHealthy = await isDbHealthy();
    const redis = isRedisReady() ? "connected" : "disabled";

    if (!databaseHealthy) {
        return res.status(503).json({
            success: false,
            message: "Database unavailable",
            database: "disconnected",
            redis,
        });
    }

    return res.status(200).json({
        success: true,
        message: "API is running",
        database: "connected",
        redis,
    });
});

// ============================================================
// START SERVER — routes imported AFTER Redis connects
// ============================================================

async function startServer() {
    try {
        if (process.env.NODE_ENV === "production") {
            const missing = ["DATABASE_URL", "OTP_SECRET"].filter(
                (key) => !process.env[key],
            );
            if (missing.length > 0) {
                throw new Error(
                    `Missing required production environment variables: ${missing.join(", ")}`,
                );
            }
            const recommended = [
                "CLIENT_URL",
                "APP_URL",
                "REDIS_URL",
                "BREVO_API_KEY",
                "MAIL_SENDER_EMAIL",
                "CLOUDINARY_CLOUD_NAME",
                "CLOUDINARY_API_KEY",
                "CLOUDINARY_API_SECRET",
            ].filter((key) => !process.env[key]);
            if (recommended.length > 0) {
                console.warn(
                    `[server] Missing recommended production environment variables: ${recommended.join(", ")}. ` +
                        "Features that depend on them (CORS, Redis cache/rate limits, email, uploads) will be degraded.",
                );
            }
        }

        await connectRedis();
        await connectDb();

        const { default: authRouter } = await import(
            "./src/anyblog/routes/auth.routes.ts"
        );
        const { default: postRouter } = await import(
            "./src/anyblog/routes/post.routes.ts"
        );
        const { default: uploadRouter } = await import(
            "./src/anyblog/routes/upload.routes.ts"
        );
        const { default: profileRouter } = await import(
            "./src/anyblog/routes/profile.routes.ts"
        );
        const { default: userRouter } = await import(
            "./src/anyblog/routes/user.routes.ts"
        );
        const { default: searchRouter } = await import(
            "./src/anyblog/routes/search.routes.ts"
        );
        const { default: groupsRouter } = await import(
            "./src/anyblog/routes/groups.routes.ts"
        );
        const { default: findBloodRouter } = await import(
            "./src/anyblog/routes/findblood.routes.ts"
        );
        const { default: blockRouter } = await import(
            "./src/anyblog/routes/block.routes.ts"
        );
        const {
            default: notificationRoutes,
            reactionRouter,
            commentRouter,
            followRouter,
        } = await import("./src/anyblog/routes/notification.routes.ts");
        const { default: discussRouter } = await import(
            "./src/anyblog/routes/discuss.routes.ts"
        );
        const { default: reelsRouter } = await import(
            "./src/anyblog/routes/reels.routes.ts"
        );
        const { attachDiscussWebSocket, closeDiscussWebSocket } = await import(
            "./src/anyblog/controllers/discuss/discuss.ws.ts"
        );

        // Mount routes
        app.use("/anyblog/user", userRouter);
        app.use("/anyblog/search", searchRouter);
        app.use("/anyblog/groups", groupsRouter);
        app.use("/anyblog/findblood", findBloodRouter);
        app.use("/anyblog", authRouter);
        app.use("/anyblog/notifications", notificationRoutes);
        app.use("/anyblog/posts", reactionRouter);
        app.use("/anyblog/posts", commentRouter);
        app.use("/anyblog/users", blockRouter);
        app.use("/anyblog/users", followRouter);
        app.use("/anyblog/posts", postRouter);
        app.use("/anyblog/upload", uploadRouter);
        app.use("/anyblog/profile", profileRouter);
        app.use("/anyblog/discuss", discussRouter);
        app.use("/anyblog/reels", reelsRouter);

        app.use((_req, res) => {
            return res
                .status(404)
                .json({ success: false, message: "Route not found" });
        });
        app.use(errorHandler);

        const server = app.listen(PORT, () => {
            console.log(`🚀 Server running at http://localhost:${PORT}`);
        });
        server.on("error", (error) => {
            console.error("❌ HTTP server error:", error);
            process.exit(1);
        });

        // Real-time Discuss chat upgrades on /anyblog/discuss/ws.
        attachDiscussWebSocket(server);

        let shuttingDown = false;
        const shutdown = (signal: string) => {
            if (shuttingDown) return;
            shuttingDown = true;
            console.log(`[server] ${signal} received, shutting down`);
            closeDiscussWebSocket();
            const forceExit = setTimeout(() => process.exit(1), 10000);
            forceExit.unref();
            server.close(async () => {
                await disconnectRedis();
                await disconnectDb();
                clearTimeout(forceExit);
                process.exit(0);
            });
            // Stop keep-alive connections from holding the server open.
            server.closeIdleConnections?.();
        };
        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("SIGINT", () => shutdown("SIGINT"));
    } catch (error) {
        console.error("❌ Failed to start server:", error);
        process.exit(1);
    }
}

process.on("unhandledRejection", (reason) => {
    console.error("[server] Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (error) => {
    console.error("[server] Uncaught exception:", error);
    process.exit(1);
});

startServer();