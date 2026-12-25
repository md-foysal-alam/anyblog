import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import AppError from "../utils/appError.ts";
import validate from "./validate.ts";

const run = (
    schemas: Parameters<typeof validate>[0],
    req: Partial<Request>,
): { req: Request; next: ReturnType<typeof vi.fn> } => {
    const next = vi.fn<NextFunction>();
    validate(schemas)(
        req as Request,
        {} as Response,
        next as unknown as NextFunction,
    );
    return { req: req as Request, next };
};

describe("validate middleware", () => {
    it("parses and replaces body, params, and query", () => {
        const { req, next } = run(
            {
                params: z.object({ id: z.string().uuid() }),
                query: z.object({ limit: z.coerce.number().int().min(1) }),
                body: z.object({ title: z.string().trim().min(1) }),
            },
            {
                params: { id: "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11" },
                query: { limit: "10" },
                body: { title: "  Hello  " },
            },
        );

        expect(next).toHaveBeenCalledWith();
        expect(req.params).toEqual({
            id: "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11",
        });
        expect(req.query).toEqual({ limit: 10 });
        expect(req.body).toEqual({ title: "Hello" });
    });

    it("treats a missing body as an empty object", () => {
        const { req, next } = run(
            { body: z.object({}).passthrough() },
            {},
        );

        expect(next).toHaveBeenCalledWith();
        expect(req.body).toEqual({});
    });

    it("passes a 400 AppError with the first Zod issue to next", () => {
        const { next } = run(
            {
                body: z.object({
                    title: z.string().min(1, "Title is required."),
                }),
            },
            { body: { title: "" } },
        );

        const error = next.mock.calls[0]?.[0];
        expect(error).toBeInstanceOf(AppError);
        expect(error).toMatchObject({
            statusCode: 400,
            message: "title: Title is required.",
        });
    });

    it("forwards non-Zod errors unchanged", () => {
        const boom = new Error("boom");
        const { next } = run(
            {
                body: {
                    parse: () => {
                        throw boom;
                    },
                } as unknown as z.ZodType,
            },
            { body: {} },
        );

        expect(next).toHaveBeenCalledWith(boom);
    });
});
