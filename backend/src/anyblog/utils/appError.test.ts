import { describe, expect, it } from "vitest";

import AppError from "./appError.ts";

describe("AppError", () => {
    it("marks 4xx errors as operational failures", () => {
        const error = new AppError("Not found", 404);

        expect(error).toBeInstanceOf(Error);
        expect(error).toBeInstanceOf(AppError);
        expect(error.name).toBe("AppError");
        expect(error.message).toBe("Not found");
        expect(error.statusCode).toBe(404);
        expect(error.status).toBe("fail");
        expect(error.isOperational).toBe(true);
    });

    it("marks 5xx errors as server errors", () => {
        const error = new AppError("Database down", 500);

        expect(error.status).toBe("error");
    });
});
