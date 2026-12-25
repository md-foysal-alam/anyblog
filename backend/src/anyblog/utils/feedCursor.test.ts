import { describe, expect, it } from "vitest";

import AppError from "./appError.ts";
import {
    decodeFeedCursor,
    encodeKeysetCursor,
    encodeOffsetCursor,
} from "./feedCursor.ts";

const ID = "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11";

describe("feed cursors", () => {
    it("round-trips a legacy offset cursor", () => {
        expect(decodeFeedCursor(encodeOffsetCursor(40))).toEqual({
            mode: "offset",
            offset: 40,
        });
    });

    it("round-trips a keyset cursor with a UUID tie-breaker", () => {
        const time = new Date("2026-12-25T10:00:00.000Z");
        const decoded = decodeFeedCursor(encodeKeysetCursor(time, ID));
        expect(decoded).toEqual({ mode: "keyset", time, id: ID });
    });

    it("defaults to the first page when no cursor is provided", () => {
        expect(decodeFeedCursor()).toEqual({ mode: "offset", offset: 0 });
    });

    it("rejects malformed, negative, and invalid keyset cursors", () => {
        expect(() => decodeFeedCursor("not-base64-json")).toThrow(AppError);
        expect(() => decodeFeedCursor(encodeOffsetCursor(-1))).toThrow(
            "Invalid feed cursor.",
        );

        const badId = Buffer.from(
            JSON.stringify({ v: 2, t: new Date().toISOString(), id: "nope" }),
        ).toString("base64url");
        expect(() => decodeFeedCursor(badId)).toThrow("Invalid feed cursor.");
    });
});
