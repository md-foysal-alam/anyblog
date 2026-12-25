import express from "express";
import cors from "cors";
import helmet from "helmet";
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
import {
    getRecommendedMissingProductionEnv,
    validateEnv,
} from "./src/anyblog/config/env.ts";
import { isAllowedOrigin } from "./src/anyblog/config/cors.ts";
import { httpLogger, logger } from "./src/anyblog/utils/logger.ts";
import {
    metricsHandler,
    metricsMiddleware,
} from "./src/anyblog/observability/metrics.ts";
import { startOutboxDispatcher, stopOutboxDispatcher } from "./src/anyblog/jobs/dispatcher.ts";
import { stopJobQueue } from "./src/anyblog/jobs/queue.ts";

const app = express();
const env = validateEnv();
const PORT = env.PORT;

// ============================================================
// GLOBAL MIDDLEWARE
// ============================================================

app.set("trust proxy", 1);
app.use(httpLogger);
app.use(metricsMiddleware);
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
    cors({
        origin(origin, callback) {
            return callback(null, isAllowedOrigin(origin));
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
            "X-Request-Id",
        ],
        maxAge: 86400,
    }),
);
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ============================================================
// OBSERVABILITY
// ============================================================

app.get("/metrics", (req, res, next) => {
    const token = env.METRICS_TOKEN;
    if (!token) {
        if (env.NODE_ENV === "production") return res.sendStatus(404);
        return next();
    }
    if (req.headers.authorization !== `Bearer ${token}`) {
        return res.status(401).json({ success: false, message: "Unauthorized." });
    }
    return next();
}, metricsHandler);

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

app.get("/health/live", (_req, res) => {
    res.status(200).json({ success: true, status: "alive" });
});

// ============================================================
// START SERVER — routes imported AFTER Redis connects
// ============================================================

async function startServer() {
    try {
        if (env.NODE_ENV === "production") {
            const recommended = getRecommendedMissingProductionEnv();
            if (recommended.length > 0) {
                logger.warn(
                    `[server] Missing recommended production environment variables: ${recommended.join(", ")}. ` +
                        "Features that depend on them (CORS, Redis cache/rate limits, email, uploads) will be degraded.",
                );
            }
        }

        await connectRedis();
        await connectDb();
        startOutboxDispatcher();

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
        const { default: moderationRouter } = await import(
            "./src/anyblog/routes/moderation.routes.ts"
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
        app.use("/anyblog/moderation", moderationRouter);

        app.use((_req, res) => {
            return res
                .status(404)
                .json({ success: false, message: "Route not found" });
        });
        app.use(errorHandler);

        const server = app.listen(PORT, () => {
            logger.info(`Server running at http://localhost:${PORT}`);
        });
        server.on("error", (error) => {
            logger.error({ err: error }, "HTTP server error");
            process.exit(1);
        });

        // Real-time Discuss chat upgrades on /anyblog/discuss/ws.
        attachDiscussWebSocket(server);

        let shuttingDown = false;
        const shutdown = (signal: string) => {
            if (shuttingDown) return;
            shuttingDown = true;
            logger.info(`[server] ${signal} received, shutting down`);
            closeDiscussWebSocket();
            const forceExit = setTimeout(() => process.exit(1), 10000);
            forceExit.unref();
            server.close(async () => {
                await stopOutboxDispatcher();
                await stopJobQueue();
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
        logger.error({ err: error }, "Failed to start server");
        process.exit(1);
    }
}

process.on("unhandledRejection", (reason) => {
    logger.error({ reason }, "[server] Unhandled promise rejection");
});
process.on("uncaughtException", (error) => {
    logger.error({ err: error }, "[server] Uncaught exception");
    process.exit(1);
});

startServer();
