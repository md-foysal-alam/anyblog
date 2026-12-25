import crypto from "node:crypto";

import AppError from "./appError.ts";

export const WS_TICKET_TTL_MS = 60_000;

type TicketPayload = {
    sub: string;
    exp: number;
    jti: string;
};

const getSecret = (): string => {
    const secret = process.env.OTP_SECRET;
    if (!secret) {
        throw new AppError(
            "Server misconfigured: OTP_SECRET is not set.",
            500,
        );
    }
    return secret;
};

const sign = (payload: string, secret: string): string =>
    crypto.createHmac("sha256", secret).update(payload).digest("base64url");

export function createWsTicket(
    accountId: string,
    now = Date.now(),
): { ticket: string; expiresAt: Date } {
    const expiresAtMs = now + WS_TICKET_TTL_MS;
    const payload: TicketPayload = {
        sub: accountId,
        exp: expiresAtMs,
        jti: crypto.randomBytes(8).toString("hex"),
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
        "base64url",
    );
    const ticket = `${encoded}.${sign(encoded, getSecret())}`;
    return { ticket, expiresAt: new Date(expiresAtMs) };
}

export function verifyWsTicket(
    ticket: string | null | undefined,
    now = Date.now(),
): string | null {
    if (!ticket) return null;
    const [encoded, signature, extra] = ticket.split(".");
    if (!encoded || !signature || extra !== undefined) return null;

    try {
        const expected = Buffer.from(sign(encoded, getSecret()));
        const given = Buffer.from(signature);
        if (
            expected.length !== given.length ||
            !crypto.timingSafeEqual(expected, given)
        ) {
            return null;
        }
        const payload = JSON.parse(
            Buffer.from(encoded, "base64url").toString("utf8"),
        ) as Partial<TicketPayload>;
        if (
            typeof payload.sub !== "string" ||
            typeof payload.exp !== "number" ||
            payload.exp <= now
        ) {
            return null;
        }
        return payload.sub;
    } catch {
        return null;
    }
}
