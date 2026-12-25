import { randomUUID } from "node:crypto";
import pino from "pino";
import pinoHttp from "pino-http";

const level =
    process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "test" ? "silent" : "info");

export const logger = pino({
    level,
    redact: {
        paths: [
            "req.headers.authorization",
            "req.headers.cookie",
            "res.headers.set-cookie",
            "password",
            "otp",
            "token",
        ],
        censor: "[redacted]",
    },
});

const redactUrl = (url: unknown): string =>
    String(url ?? "").replace(/([?&]token=)[^&]+/gi, "$1[redacted]");

export const httpLogger = pinoHttp({
    logger,
    genReqId(req, res) {
        const header = req.headers["x-request-id"];
        const requestId =
            typeof header === "string" && header.trim().length > 0
                ? header.trim().slice(0, 128)
                : randomUUID();
        res.setHeader("x-request-id", requestId);
        return requestId;
    },
    customLogLevel(_req, res, err) {
        if (err || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
    },
    customSuccessMessage(req, res) {
        return `${req.method} ${redactUrl(req.url)} ${res.statusCode}`;
    },
    customErrorMessage(req, res) {
        return `${req.method} ${redactUrl(req.url)} ${res.statusCode}`;
    },
    serializers: {
        req(req) {
            return {
                id: req.id,
                method: req.method,
                url: redactUrl(req.url),
                remoteAddress: req.remoteAddress,
            };
        },
    },
    autoLogging: {
        ignore: (req) => req.url === "/metrics",
    },
});
