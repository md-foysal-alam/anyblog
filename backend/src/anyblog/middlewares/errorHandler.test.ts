import type { NextFunction, Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import AppError from "../utils/appError.ts";
import { logger } from "../utils/logger.ts";
import { errorHandler } from "./errorHandler.ts";

const run = (err: unknown) => {
    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    };
    errorHandler(
        err,
        {} as Request,
        res as unknown as Response,
        vi.fn() as unknown as NextFunction,
    );
    return res;
};

afterEach(() => {
    vi.restoreAllMocks();
});

describe("errorHandler", () => {
    it("serializes an AppError with its status and message", () => {
        const res = run(new AppError("Post not found.", 404));

        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Post not found.",
        });
    });

    it("preserves a plain error's 4xx status", () => {
        const res = run(Object.assign(new Error("Forbidden."), { status: 403 }));

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Forbidden.",
        });
    });

    it.each([
        ["22P02", 400, "Invalid identifier."],
        ["23505", 409, "Resource already exists."],
    ])("maps Postgres code %s to HTTP %i", (code, status, message) => {
        const res = run(Object.assign(new Error("pg error"), { code }));

        expect(res.status).toHaveBeenCalledWith(status);
        expect(res.json).toHaveBeenCalledWith({ success: false, message });
    });

    it("maps multer errors to 400", () => {
        const res = run(
            Object.assign(new Error("Unexpected field"), {
                name: "MulterError",
            }),
        );

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Invalid uploaded file.",
        });
    });

    it("maps oversized uploads to 413", () => {
        const res = run(
            Object.assign(new Error("File too large"), {
                name: "MulterError",
                code: "LIMIT_FILE_SIZE",
            }),
        );

        expect(res.status).toHaveBeenCalledWith(413);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Uploaded file exceeds the size limit.",
        });
    });

    it("maps malformed JSON body errors to 400", () => {
        const err = Object.assign(new SyntaxError("Unexpected token"), {
            status: 400,
        });
        const res = run(err);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Invalid JSON request body.",
        });
    });

    it("hides internal details for unexpected 500 errors", () => {
        const loggerError = vi
            .spyOn(logger, "error")
            .mockImplementation(() => logger);
        const res = run(new Error("secret database detail"));

        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Internal server error",
        });
        expect(loggerError).toHaveBeenCalled();
    });
});
