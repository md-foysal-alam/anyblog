import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    createWsTicket,
    verifyWsTicket,
    WS_TICKET_TTL_MS,
} from "./wsTicket.ts";

const ACCOUNT_ID = "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11";

beforeEach(() => {
    vi.stubEnv("OTP_SECRET", "test-ws-ticket-secret");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("WS tickets", () => {
    it("creates and verifies a ticket for the account", () => {
        const now = Date.now();
        const { ticket, expiresAt } = createWsTicket(ACCOUNT_ID, now);
        expect(verifyWsTicket(ticket, now)).toBe(ACCOUNT_ID);
        expect(expiresAt.getTime()).toBe(now + WS_TICKET_TTL_MS);
    });

    it("rejects expired and tampered tickets", () => {
        const now = Date.now();
        const { ticket } = createWsTicket(ACCOUNT_ID, now);
        expect(verifyWsTicket(ticket, now + WS_TICKET_TTL_MS + 1)).toBeNull();
        expect(verifyWsTicket(`${ticket}x`, now)).toBeNull();
        expect(verifyWsTicket("malformed", now)).toBeNull();
        expect(verifyWsTicket(null, now)).toBeNull();
    });

    it("uses a different nonce per ticket", () => {
        const first = createWsTicket(ACCOUNT_ID).ticket;
        const second = createWsTicket(ACCOUNT_ID).ticket;
        expect(first).not.toBe(second);
    });
});
