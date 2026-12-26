import { describe, expect, it } from "vitest";

import AppError from "./appError.ts";
import {
    buildFeedPageMeta,
    clampFeedLimit,
    decodeFeedCursor,
    encodeKeysetCursor,
    encodeOffsetCursor,
    resolveFeedPagination,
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

describe("clampFeedLimit", () => {
    it("falls back to the default for non-numeric and non-finite values", () => {
        expect(clampFeedLimit(undefined, 10, 50)).toBe(10);
        expect(clampFeedLimit("abc", 10, 50)).toBe(10);
        expect(clampFeedLimit(NaN, 10, 50)).toBe(10);
        expect(clampFeedLimit(Infinity, 10, 50)).toBe(10);
    });

    it("clamps out-of-range and fractional values into [1, max]", () => {
        expect(clampFeedLimit(0, 10, 50)).toBe(1);
        expect(clampFeedLimit(-5, 10, 50)).toBe(1);
        expect(clampFeedLimit(999, 10, 50)).toBe(50);
        expect(clampFeedLimit(12.9, 10, 50)).toBe(12);
        expect(clampFeedLimit(7, 10, 50)).toBe(7);
    });
});

describe("resolveFeedPagination", () => {
    it("uses offset pagination for an offset cursor on any sort", () => {
        expect(
            resolveFeedPagination({ mode: "offset", offset: 20 }, "hot"),
        ).toEqual({ useKeyset: false, offset: 20 });
    });

    it("uses keyset pagination for a keyset cursor on the new sort", () => {
        const cursor = { mode: "keyset" as const, time: new Date(), id: ID };
        expect(resolveFeedPagination(cursor, "new")).toEqual({
            useKeyset: true,
            offset: 0,
        });
    });

    it("rejects a keyset cursor on ranked sorts instead of resetting to page 1", () => {
        const cursor = { mode: "keyset" as const, time: new Date(), id: ID };
        for (const sort of ["hot", "top", "rising", "best", "for you"]) {
            expect(() => resolveFeedPagination(cursor, sort)).toThrow(
                "Invalid feed cursor.",
            );
        }
    });
});

describe("buildFeedPageMeta", () => {
    const lastRow = {
        id: ID,
        publishedAt: new Date("2026-12-25T10:00:00.000Z"),
        createdAt: new Date("2026-12-24T10:00:00.000Z"),
    };

    it("reports no more pages when a full extra row is not returned", () => {
        expect(
            buildFeedPageMeta({
                rowsCount: 10,
                pageSize: 10,
                idsMode: false,
                sort: "new",
                offset: 0,
                lastRow,
            }),
        ).toEqual({ hasMore: false, nextCursor: null });
    });

    it("never paginates ids mode even when more rows are present", () => {
        expect(
            buildFeedPageMeta({
                rowsCount: 11,
                pageSize: 10,
                idsMode: true,
                sort: "new",
                offset: 0,
                lastRow,
            }),
        ).toEqual({ hasMore: false, nextCursor: null });
    });

    it("emits a keyset cursor pointing at the last row for the new feed", () => {
        const meta = buildFeedPageMeta({
            rowsCount: 11,
            pageSize: 10,
            idsMode: false,
            sort: "new",
            offset: 0,
            lastRow,
        });
        expect(meta.hasMore).toBe(true);
        expect(decodeFeedCursor(meta.nextCursor ?? undefined)).toEqual({
            mode: "keyset",
            time: lastRow.publishedAt,
            id: ID,
        });
    });

    it("falls back to the createdAt timestamp when publishedAt is missing", () => {
        const meta = buildFeedPageMeta({
            rowsCount: 11,
            pageSize: 10,
            idsMode: false,
            sort: "new",
            offset: 0,
            lastRow: { id: ID, publishedAt: null, createdAt: lastRow.createdAt },
        });
        expect(decodeFeedCursor(meta.nextCursor ?? undefined)).toEqual({
            mode: "keyset",
            time: lastRow.createdAt,
            id: ID,
        });
    });

    it("falls back to an offset cursor when the last row has no usable time", () => {
        const meta = buildFeedPageMeta({
            rowsCount: 11,
            pageSize: 10,
            idsMode: false,
            sort: "new",
            offset: 10,
            lastRow: { id: ID, publishedAt: null, createdAt: null },
        });
        expect(decodeFeedCursor(meta.nextCursor ?? undefined)).toEqual({
            mode: "offset",
            offset: 20,
        });
    });

    it("emits an offset cursor for ranked feeds", () => {
        const meta = buildFeedPageMeta({
            rowsCount: 11,
            pageSize: 10,
            idsMode: false,
            sort: "hot",
            offset: 30,
            lastRow,
        });
        expect(meta.hasMore).toBe(true);
        expect(decodeFeedCursor(meta.nextCursor ?? undefined)).toEqual({
            mode: "offset",
            offset: 40,
        });
    });
});

