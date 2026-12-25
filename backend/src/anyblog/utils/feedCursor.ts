import AppError from "./appError.ts";

export type FeedCursor =
    | { mode: "offset"; offset: number }
    | { mode: "keyset"; time: Date; id: string };

const MAX_OFFSET = 1_000_000;
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
            offset > MAX_OFFSET
        ) {
            throw new Error("bad offset");
        }
        return { mode: "offset", offset };
    } catch {
        throw new AppError("Invalid feed cursor.", 400);
    }
}
