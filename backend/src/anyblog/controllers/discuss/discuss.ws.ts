// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { z } from "zod";
import { WebSocket, WebSocketServer } from "ws";
import AppError from "../../utils/appError.ts";
import { resolveSessionToken } from "../auth/verifySession/verifySession.ts";
import {
    ConversationParams,
    EditDiscussMessageInput,
    MarkDiscussDeliveredInput,
    ReactDiscussMessageInput,
    SendDiscussMessageInput,
} from "../../schemas/api.schemas.ts";
import { discussService } from "./discuss.service.ts";
import {
    createRedisSubscriber,
    isRedisReady,
    redisClient,
    redisKey,
} from "../../db/redis.ts";
import { isAllowedOrigin } from "../../config/cors.ts";
import { logger } from "../../utils/logger.ts";
import { verifyWsTicket } from "../../utils/wsTicket.ts";
import { isAccountActive } from "../auth/verifySession/verifySession.ts";
import { wsConnectionsGauge } from "../../observability/metrics.ts";

/**
 * Browser WebSocket clients cannot send an Authorization header. Prefer a
 * short-lived ticket from POST /anyblog/discuss/ws-ticket via `?ticket=`;
 * `?token=` with a session Bearer token remains supported during rollout.
 * Upgrade requests also validate the browser Origin header.
 */
export const DISCUSS_WS_PATH = "/anyblog/discuss/ws";

const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_CONNECTIONS_PER_ACCOUNT = 8;
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX_EVENTS = 60;
const MAX_ACCOUNT_EVENTS = 120;
const PRESENCE_TTL_MS = 60_000;
const EVENTS_CHANNEL = redisKey("discuss:events");
const PRESENCE_KEY = redisKey("discuss:presence");
const INSTANCE_ID = randomUUID();
const messageIdSchema = z.string().uuid();

type ClientMessage = {
    type?: unknown;
    conversationId?: unknown;
    messageId?: unknown;
    content?: unknown;
    mediaUrl?: unknown;
    mediaType?: unknown;
    replyToId?: unknown;
    emoji?: unknown;
    clientId?: unknown;
    clientMessageId?: unknown;
    isTyping?: unknown;
};

type RealtimeEvent =
    | { origin: string; kind: "all"; payload: unknown }
    | { origin: string; kind: "accounts"; accountIds: string[]; payload: unknown }
    | { origin: string; kind: "disconnect"; accountIds: string[] };

const connections = new Map<string, Set<WebSocket>>();
const socketAccounts = new Map<WebSocket, string>();
const socketConnectionIds = new Map<WebSocket, string>();
const alive = new Map<WebSocket, boolean>();
const rateLimits = new Map<WebSocket, { count: number; resetAt: number }>();
const accountRateLimits = new Map<string, { count: number; resetAt: number }>();
const localPresence = new Map<string, number>();

let wss: WebSocketServer | null = null;
let heartbeat: NodeJS.Timeout | null = null;
let subscriber: ReturnType<typeof createRedisSubscriber> | null = null;

function send(ws: WebSocket, payload: unknown) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
        ws.send(JSON.stringify(payload));
    } catch {
        /* socket closed between the readyState check and send */
    }
}

function deliverToAccounts(accountIds: string[], payload: unknown) {
    for (const accountId of new Set(accountIds)) {
        const sockets = connections.get(accountId);
        if (!sockets) continue;
        for (const ws of sockets) send(ws, payload);
    }
}

function deliverToAll(payload: unknown) {
    for (const sockets of connections.values()) {
        for (const ws of sockets) send(ws, payload);
    }
}

async function publishRealtime(event: RealtimeEvent): Promise<void> {
    if (!isRedisReady() || !redisClient) return;
    try {
        await redisClient.publish(EVENTS_CHANNEL, JSON.stringify(event));
    } catch (error) {
        logger.error({ err: error }, "Discuss realtime publish failed");
    }
}

export function broadcastToAccounts(accountIds: string[], payload: unknown) {
    const uniqueIds = [...new Set(accountIds)];
    deliverToAccounts(uniqueIds, payload);
    void publishRealtime({
        origin: INSTANCE_ID,
        kind: "accounts",
        accountIds: uniqueIds,
        payload,
    });
}

export function broadcastToAll(payload: unknown) {
    deliverToAll(payload);
    void publishRealtime({ origin: INSTANCE_ID, kind: "all", payload });
}

function disconnectLocalAccounts(accountIds: string[], reason: string) {
    for (const accountId of accountIds) {
        const sockets = connections.get(accountId);
        if (!sockets) continue;
        for (const ws of [...sockets]) {
            try {
                ws.close(4001, reason);
            } catch {
                ws.terminate();
            }
        }
    }
}

export function disconnectAccount(
    accountId: string,
    reason = "Session ended",
): void {
    disconnectLocalAccounts([accountId], reason);
    void publishRealtime({
        origin: INSTANCE_ID,
        kind: "disconnect",
        accountIds: [accountId],
    });
}

async function startRealtimeSubscriber(): Promise<void> {
    if (subscriber || !redisClient) return;
    subscriber = createRedisSubscriber();
    if (!subscriber) return;
    try {
        await subscriber.connect();
        await subscriber.subscribe(EVENTS_CHANNEL, (message: string) => {
            try {
                const event = JSON.parse(message) as RealtimeEvent;
                if (!event || event.origin === INSTANCE_ID) return;
                if (event.kind === "accounts" && Array.isArray(event.accountIds)) {
                    deliverToAccounts(event.accountIds, event.payload);
                } else if (event.kind === "all") {
                    deliverToAll(event.payload);
                } else if (
                    event.kind === "disconnect" &&
                    Array.isArray(event.accountIds)
                ) {
                    disconnectLocalAccounts(event.accountIds, "Session ended");
                }
            } catch (error) {
                logger.error({ err: error }, "Discuss realtime message error");
            }
        });
    } catch (error) {
        logger.error({ err: error }, "Discuss realtime subscriber failed");
    }
}

function presenceMember(accountId: string, connectionId: string) {
    return `${accountId}|${connectionId}`;
}

async function addPresence(
    accountId: string,
    connectionId: string,
): Promise<void> {
    const member = presenceMember(accountId, connectionId);
    const expiry = Date.now() + PRESENCE_TTL_MS;
    if (isRedisReady() && redisClient) {
        try {
            await redisClient.zAdd(PRESENCE_KEY, {
                score: expiry,
                value: member,
            });
            return;
        } catch (error) {
            logger.error({ err: error }, "Discuss presence add failed");
        }
    }
    localPresence.set(member, expiry);
}

async function removePresence(
    accountId: string,
    connectionId: string,
): Promise<void> {
    const member = presenceMember(accountId, connectionId);
    if (isRedisReady() && redisClient) {
        try {
            await redisClient.zRem(PRESENCE_KEY, member);
            return;
        } catch (error) {
            logger.error({ err: error }, "Discuss presence remove failed");
        }
    }
    localPresence.delete(member);
}

async function refreshLocalPresence(): Promise<void> {
    for (const [ws, accountId] of socketAccounts) {
        const connectionId = socketConnectionIds.get(ws);
        if (connectionId) await addPresence(accountId, connectionId);
    }
}

async function getOnlineAccountIds(): Promise<string[]> {
    const now = Date.now();
    if (isRedisReady() && redisClient) {
        try {
            await redisClient.zRemRangeByScore(PRESENCE_KEY, 0, now);
            const members = await redisClient.zRangeByScore(
                PRESENCE_KEY,
                now,
                "+inf",
            );
            return [
                ...new Set(
                    members
                        .map((member) => member.split("|")[0])
                        .filter(Boolean),
                ),
            ];
        } catch (error) {
            logger.error({ err: error }, "Discuss presence read failed");
        }
    }
    for (const [member, expiry] of localPresence) {
        if (expiry <= now) localPresence.delete(member);
    }
    return [
        ...new Set(
            [...localPresence.keys()]
                .map((member) => member.split("|")[0])
                .filter(Boolean),
        ),
    ];
}

function allowEvent(ws: WebSocket): boolean {
    const now = Date.now();
    const entry = rateLimits.get(ws);
    if (!entry || entry.resetAt <= now) {
        rateLimits.set(ws, {
            count: 1,
            resetAt: now + RATE_LIMIT_WINDOW_MS,
        });
        return true;
    }
    if (entry.count >= RATE_LIMIT_MAX_EVENTS) return false;
    entry.count += 1;
    return true;
}

async function allowAccountEvent(accountId: string): Promise<boolean> {
    if (isRedisReady() && redisClient) {
        try {
            const key = redisKey(`rl:ws:${accountId}`);
            const count = await redisClient.incr(key);
            if (count === 1) {
                await redisClient.expire(
                    key,
                    Math.ceil(RATE_LIMIT_WINDOW_MS / 1000),
                );
            }
            return count <= MAX_ACCOUNT_EVENTS;
        } catch (error) {
            logger.error({ err: error }, "Discuss WS account limit failed");
        }
    }
    const now = Date.now();
    const entry = accountRateLimits.get(accountId);
    if (!entry || entry.resetAt <= now) {
        accountRateLimits.set(accountId, {
            count: 1,
            resetAt: now + RATE_LIMIT_WINDOW_MS,
        });
        return true;
    }
    if (entry.count >= MAX_ACCOUNT_EVENTS) return false;
    entry.count += 1;
    return true;
}

function parseOrThrow<T>(
    schema: { safeParse: (value: unknown) => { success: boolean; data?: T; error?: { issues: { message: string }[] } } },
    value: unknown,
): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
        const message =
            parsed.error?.issues?.[0]?.message || "Invalid message payload.";
        throw new AppError(message, 400);
    }
    return parsed.data as T;
}

function requireConversationId(value: unknown): string {
    return parseOrThrow<{ conversationId: string }>(ConversationParams, {
        conversationId: value,
    }).conversationId;
}

function requireMessageId(value: unknown): string {
    return parseOrThrow<string>(messageIdSchema, value);
}

function registerSocket(ws: WebSocket, accountId: string) {
    socketAccounts.set(ws, accountId);
    socketConnectionIds.set(ws, randomUUID());
    alive.set(ws, true);
    wsConnectionsGauge.inc();
    let sockets = connections.get(accountId);
    if (!sockets) {
        sockets = new Set();
        connections.set(accountId, sockets);
    }
    sockets.add(ws);

    ws.on("pong", () => {
        alive.set(ws, true);
    });

    ws.on("message", (raw) => {
        void handleMessage(ws, accountId, raw.toString());
    });

    ws.on("close", () => {
        const connectionId = socketConnectionIds.get(ws);
        socketAccounts.delete(ws);
        socketConnectionIds.delete(ws);
        alive.delete(ws);
        rateLimits.delete(ws);
        wsConnectionsGauge.dec();
        const set = connections.get(accountId);
        if (set) {
            set.delete(ws);
            if (set.size === 0) connections.delete(accountId);
        }
        void (async () => {
            if (!connectionId) return;
            await removePresence(accountId, connectionId);
            const online = await getOnlineAccountIds();
            if (!online.includes(accountId)) {
                broadcastToAll({
                    type: "presence",
                    data: { accountId, online: false },
                });
            }
        })();
    });

    ws.on("error", () => {
        /* close handler cleans up */
    });

    const connectionId = socketConnectionIds.get(ws);
    void (async () => {
        const onlineBefore = await getOnlineAccountIds();
        const wasOnline = onlineBefore.includes(accountId);
        if (connectionId) await addPresence(accountId, connectionId);
        const onlineAccountIds = await getOnlineAccountIds();
        send(ws, {
            type: "ready",
            data: { accountId, onlineAccountIds },
        });
        if (!wasOnline) {
            broadcastToAll({
                type: "presence",
                data: { accountId, online: true },
            });
        }
    })();
}

async function handleMessage(ws: WebSocket, accountId: string, raw: string) {
    let payload: ClientMessage;
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") throw new Error("bad shape");
        payload = parsed as ClientMessage;
    } catch {
        send(ws, { type: "error", message: "Invalid message payload." });
        return;
    }

    if (!allowEvent(ws) || !(await allowAccountEvent(accountId))) {
        send(ws, {
            type: "error",
            message: "You're sending events too quickly. Please slow down.",
            ...(typeof payload.type === "string" ? { event: payload.type } : {}),
        });
        return;
    }

    const clientId =
        typeof payload.clientId === "string"
            ? payload.clientId.slice(0, 64)
            : undefined;
    const rawConversationId =
        typeof payload.conversationId === "string"
            ? payload.conversationId
            : "";

    try {
        switch (payload.type) {
            case "ping":
                send(ws, { type: "pong" });
                return;

            case "message:send": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const input = parseOrThrow(SendDiscussMessageInput, {
                    content: payload.content,
                    mediaUrl: payload.mediaUrl,
                    mediaType: payload.mediaType,
                    replyToId: payload.replyToId,
                    clientMessageId: payload.clientMessageId,
                });
                const { message, participantIds } =
                    await discussService.sendMessage(
                        accountId,
                        conversationId,
                        input.content ?? "",
                        {
                            replyToId: input.replyToId ?? null,
                            mediaUrl: input.mediaUrl ?? null,
                            mediaType: input.mediaType ?? null,
                            clientMessageId: input.clientMessageId ?? null,
                        },
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:new",
                    data: clientId ? { ...message, clientId } : message,
                });
                return;
            }

            case "message:edit": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const messageId = requireMessageId(payload.messageId);
                const input = parseOrThrow(EditDiscussMessageInput, {
                    content: payload.content,
                });
                const { message, participantIds } =
                    await discussService.editMessage(
                        accountId,
                        conversationId,
                        messageId,
                        input.content ?? "",
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:updated",
                    data: message,
                });
                return;
            }

            case "message:delete": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const messageId = requireMessageId(payload.messageId);
                const { message, participantIds } =
                    await discussService.deleteMessage(
                        accountId,
                        conversationId,
                        messageId,
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:deleted",
                    data: message,
                });
                return;
            }

            case "message:react": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const messageId = requireMessageId(payload.messageId);
                const input = parseOrThrow(ReactDiscussMessageInput, {
                    emoji: payload.emoji,
                });
                const { message, participantIds } =
                    await discussService.reactToMessage(
                        accountId,
                        conversationId,
                        messageId,
                        input.emoji,
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:reaction",
                    data: message,
                });
                return;
            }

            case "message:delivered": {
                const input = parseOrThrow(MarkDiscussDeliveredInput, {
                    messageId: payload.messageId,
                });
                if (payload.conversationId !== undefined) {
                    const conversationId = requireConversationId(
                        payload.conversationId,
                    );
                    const { result, participantIds } =
                        await discussService.markDelivered(
                            accountId,
                            conversationId,
                            input.messageId ?? undefined,
                        );
                    if (result.messageIds.length > 0) {
                        broadcastToAccounts(participantIds, {
                            type: "message:delivered",
                            data: result,
                        });
                    }
                    return;
                }

                const { deliveries } =
                    await discussService.markAllPendingDelivered(accountId);
                for (const delivery of deliveries) {
                    broadcastToAccounts(delivery.participantIds, {
                        type: "message:delivered",
                        data: {
                            conversationId: delivery.conversationId,
                            messageIds: delivery.messageIds,
                            deliveredAt: delivery.deliveredAt,
                        },
                    });
                }
                return;
            }

            case "message:read": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const { result, participantIds } =
                    await discussService.markRead(accountId, conversationId);
                if (result.markedCount > 0) {
                    broadcastToAccounts(participantIds, {
                        type: "conversation:read",
                        data: result,
                    });
                }
                return;
            }

            case "typing": {
                const conversationId = requireConversationId(
                    payload.conversationId,
                );
                const participantIds =
                    await discussService.getParticipantIds(
                        accountId,
                        conversationId,
                    );
                broadcastToAccounts(
                    participantIds.filter((id) => id !== accountId),
                    {
                        type: "typing",
                        data: {
                            conversationId,
                            userId: accountId,
                            isTyping: Boolean(payload.isTyping),
                        },
                    },
                );
                return;
            }

            default:
                throw new AppError("Unsupported WebSocket event.", 400);
        }
    } catch (error) {
        const message =
            error instanceof AppError
                ? error.message
                : "Couldn't process the message.";
        if (!(error instanceof AppError)) logger.error({ err: error }, "Discuss WS error");
        send(ws, {
            type: "error",
            message,
            ...(typeof payload.type === "string" ? { event: payload.type } : {}),
            ...(rawConversationId ? { conversationId: rawConversationId } : {}),
            ...(clientId ? { clientId } : {}),
        });
    }
}

/**
 * Attach the Discuss WebSocket server to the HTTP server returned by
 * app.listen(). Only upgrades on DISCUSS_WS_PATH are handled here.
 */
export function attachDiscussWebSocket(server: Server) {
    if (wss) return;

    wss = new WebSocketServer({
        noServer: true,
        maxPayload: MAX_PAYLOAD_BYTES,
        perMessageDeflate: false,
    });

    void startRealtimeSubscriber();

    server.on("upgrade", (request, socket, head) => {
        const url = new URL(request.url || "/", "http://localhost");

        if (url.pathname !== DISCUSS_WS_PATH) {
            socket.destroy();
            return;
        }

        if (!isAllowedOrigin(request.headers.origin)) {
            socket.write(
                "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n",
            );
            socket.destroy();
            return;
        }

        void (async () => {
            try {
                let accountId: string | null = null;
                const ticket = url.searchParams.get("ticket");
                if (ticket) {
                    const ticketAccountId = verifyWsTicket(ticket);
                    if (
                        ticketAccountId &&
                        (await isAccountActive(ticketAccountId))
                    ) {
                        accountId = ticketAccountId;
                    }
                } else {
                    const session = await resolveSessionToken(
                        url.searchParams.get("token"),
                    );
                    accountId =
                        session && !session.account.suspendedAt
                            ? session.account.id
                            : null;
                }

                if (!accountId) {
                    socket.write(
                        "HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n",
                    );
                    socket.destroy();
                    return;
                }

                const existing = connections.get(accountId);
                if (
                    existing &&
                    existing.size >= MAX_CONNECTIONS_PER_ACCOUNT
                ) {
                    socket.write(
                        "HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n",
                    );
                    socket.destroy();
                    return;
                }

                wss?.handleUpgrade(request, socket, head, (ws) => {
                    registerSocket(ws, accountId);
                });
            } catch (error) {
                logger.error({ err: error }, "Discuss WS upgrade error");
                socket.destroy();
            }
        })();
    });

    heartbeat = setInterval(() => {
        for (const [ws, isAlive] of alive) {
            if (!isAlive) {
                ws.terminate();
                continue;
            }
            alive.set(ws, false);
            try {
                ws.ping();
            } catch {
                ws.terminate();
            }
        }
        const now = Date.now();
        for (const [ws, entry] of rateLimits) {
            if (entry.resetAt <= now) rateLimits.delete(ws);
        }
        for (const [accountId, entry] of accountRateLimits) {
            if (entry.resetAt <= now) accountRateLimits.delete(accountId);
        }
        void refreshLocalPresence();
    }, 30_000);
    heartbeat.unref?.();
}

export function closeDiscussWebSocket() {
    if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
    }
    if (!wss) return;
    for (const ws of socketAccounts.keys()) {
        try {
            ws.close(1001, "Server shutting down");
        } catch {
            ws.terminate();
        }
    }
    wss.close();
    wss = null;
    for (const [ws, accountId] of socketAccounts) {
        const connectionId = socketConnectionIds.get(ws);
        if (connectionId) void removePresence(accountId, connectionId);
    }
    connections.clear();
    socketAccounts.clear();
    socketConnectionIds.clear();
    alive.clear();
    rateLimits.clear();
    accountRateLimits.clear();
    localPresence.clear();
    wsConnectionsGauge.set(0);
    if (subscriber) {
        const client = subscriber;
        subscriber = null;
        void client
            .unsubscribe(EVENTS_CHANNEL)
            .catch(() => undefined)
            .finally(() => client.quit().catch(() => undefined));
    }
}
