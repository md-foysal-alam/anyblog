import type { Request, RequestHandler, Response } from "express";
import {
    collectDefaultMetrics,
    Counter,
    Gauge,
    Histogram,
    Registry,
} from "prom-client";

export const metricsRegistry = new Registry();
collectDefaultMetrics({ register: metricsRegistry });

export const httpRequestsTotal = new Counter({
    name: "anyblog_http_requests_total",
    help: "Total HTTP requests processed",
    labelNames: ["method", "route", "status_code"] as const,
    registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
    name: "anyblog_http_request_duration_seconds",
    help: "HTTP request duration in seconds",
    labelNames: ["method", "route", "status_code"] as const,
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [metricsRegistry],
});

export const jobsProcessedTotal = new Counter({
    name: "anyblog_jobs_processed_total",
    help: "Outbox/BullMQ jobs processed by result",
    labelNames: ["type", "status"] as const,
    registers: [metricsRegistry],
});

export const rateLimitFallbacksTotal = new Counter({
    name: "anyblog_rate_limit_fallbacks_total",
    help: "Rate-limit operations that fell back to the in-memory store",
    registers: [metricsRegistry],
});

export const wsConnectionsGauge = new Gauge({
    name: "anyblog_ws_connections",
    help: "Current Discuss WebSocket connections on this instance",
    registers: [metricsRegistry],
});

const routeLabel = (req: Request): string => {
    if (req.route?.path) {
        return `${req.baseUrl}${String(req.route.path)}`;
    }
    return req.path;
};

export const metricsMiddleware = (
    req: Request,
    res: Response,
    next: () => void,
) => {
    const startedAt = process.hrtime.bigint();
    res.on("finish", () => {
        const labels = {
            method: req.method,
            route: routeLabel(req),
            status_code: String(res.statusCode),
        };
        const durationSeconds =
            Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
        httpRequestsTotal.inc(labels, 1);
        httpRequestDuration.observe(labels, durationSeconds);
    });
    next();
};

export const metricsHandler: RequestHandler = async (_req, res) => {
    res.setHeader("Content-Type", metricsRegistry.contentType);
    res.end(await metricsRegistry.metrics());
};
