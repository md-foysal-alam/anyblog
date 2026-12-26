import AppError from "./appError.ts";

export type FeedCursor =
    | { mode: "offset"; offset: number }
    | { mode: "keyset"; time: Date; id: string };

export const FEED_MAX_OFFSET = 1_000_000;
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Normalizes a requested feed limit into a safe integer range. Non-numeric or
 * non-finite inputs fall back to the default so `?limit=abc` or `?limit=` can
 * never produce an unbounded or zero page.
 */
export function clampFeedLimit(
    rawLimit: unknown,
    defaultLimit: number,
    maxLimit: number,
): number {
    const value = Number(rawLimit);
    if (!Number.isFinite(value)) return defaultLimit;
    return Math.min(maxLimit, Math.max(1, Math.trunc(value)));
}

/**
 * Resolves how a feed page should be paginated for a given sort. Only the
 * chronological `new` feed supports keyset cursors; a keyset cursor sent with
 * any other sort is rejected instead of silently resetting to the first page.
 */
export function resolveFeedPagination(
    cursor: FeedCursor,
    sort: string,
): { useKeyset: boolean; offset: number } {
    if (cursor.mode === "keyset") {
        if (sort !== "new") {
            throw new AppError("Invalid feed cursor.", 400);
        }
        return { useKeyset: true, offset: 0 };
    }
    return { useKeyset: false, offset: cursor.offset };
}

export function encodeOffsetCursor(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), "utf8").toString(
        "base64url",
    );
}

export function encodeKeysetCursor(time: Date, id: string): string {
    return Buffer.from(
        JSON.stringify({ v: 2, t: time.toISOString(), id }),
        "utf8",
    ).toString("base64url");
}

/**
 * Decodes both the legacy offset cursor and the keyset cursor. New feeds use
 * keyset cursors; legacy cursors keep working during rollout.
 */
export function decodeFeedCursor(value?: string): FeedCursor {
    if (!value) return { mode: "offset", offset: 0 };

    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64url").toString("utf8"),
        ) as { offset?: unknown; v?: unknown; t?: unknown; id?: unknown };

        if (parsed.v === 2) {
            if (
                typeof parsed.t !== "string" ||
                typeof parsed.id !== "string" ||
                !UUID_PATTERN.test(parsed.id)
            ) {
                throw new Error("bad keyset cursor");
            }
            const time = new Date(parsed.t);
            if (Number.isNaN(time.getTime())) {
                throw new Error("bad cursor timestamp");
            }
            return { mode: "keyset", time, id: parsed.id };
        }

        const offset = Number(parsed.offset);
        if (
            !Number.isSafeInteger(offset) ||
            offset < 0 ||
            offset > FEED_MAX_OFFSET
        ) {
            throw new Error("bad offset");
        }
        return { mode: "offset", offset };
    } catch {
        throw new AppError("Invalid feed cursor.", 400);
    }
}

export type FeedPageRow = {
    id?: string | number | null;
    publishedAt?: Date | string | null;
    createdAt?: Date | string | null;
};

export type FeedPageMeta = {
    hasMore: boolean;
    nextCursor: string | null;
};

/**
 * Computes `hasMore` and the next cursor from the number of rows fetched for a
 * page (one more than the page size signals another page). The `new` feed uses
 * a keyset cursor pointing at the last row and falls back to an offset cursor
 * when that row has no usable timestamp; ranked feeds always use offset cursors.
 */
export function buildFeedPageMeta({
    rowsCount,
    pageSize,
    idsMode,
    sort,
    offset,
    lastRow,
}: {
    rowsCount: number;
    pageSize: number;
    idsMode: boolean;
    sort: string;
    offset: number;
    lastRow?: FeedPageRow | null;
}): FeedPageMeta {
    const hasMore = !idsMode && rowsCount > pageSize;
    if (!hasMore) return { hasMore: false, nextCursor: null };

    if (sort === "new" && lastRow) {
        const raw = lastRow.publishedAt ?? lastRow.createdAt ?? null;
        const time = raw instanceof Date ? raw : raw ? new Date(raw) : null;
        if (
            time &&
            !Number.isNaN(time.getTime()) &&
            lastRow.id !== undefined &&
            lastRow.id !== null &&
            String(lastRow.id) !== ""
        ) {
            return {
                hasMore: true,
                nextCursor: encodeKeysetCursor(time, String(lastRow.id)),
            };
        }
    }

    return {
        hasMore: true,
        nextCursor: encodeOffsetCursor(offset + pageSize),
    };
}
