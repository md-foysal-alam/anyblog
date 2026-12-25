import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";

import AppError from "../utils/appError.ts";
import { requireRole } from "./requireRole.ts";

const run = (account: unknown, roles: Parameters<typeof requireRole>) => {
    const next = vi.fn<NextFunction>();
    requireRole(...roles)(
        { account } as Request,
        {} as Response,
        next as unknown as NextFunction,
    );
    return next;
};

describe("requireRole", () => {
    it("allows an account with an allowed role", () => {
        const next = run({ id: "u1", role: "moderator" }, ["moderator", "admin"]);
        expect(next).toHaveBeenCalledWith();
    });

    it("rejects missing roles and wrong roles with 403", () => {
        expect(run({ id: "u1" }, ["admin"]).mock.calls[0]?.[0]).toBeInstanceOf(
            AppError,
        );
        const error = run({ id: "u1", role: "user" }, ["moderator", "admin"])
            .mock.calls[0]?.[0] as unknown as AppError;
        expect(error.statusCode).toBe(403);
    });
});
