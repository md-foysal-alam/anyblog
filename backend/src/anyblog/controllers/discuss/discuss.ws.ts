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

/**
 * Browser WebSocket clients cannot send an Authorization header, so the
 * session token is passed as `?token=` on the upgrade request. It is verified
 * with the same hashed-session lookup used by VerifySession before any socket
 * is accepted. HTTP request logs redact query tokens.
 */
export const DISCUSS_WS_PATH = "/anyblog/discuss/ws";

const MAX_PAYLOAD_BYTES = 64 * 1024;
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX_EVENTS = 60;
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
    isTyping?: unknown;
};

const connections = new Map<string, Set<WebSocket>>();
const socketAccounts = new Map<WebSocket, string>();
const alive = new Map<WebSocket, boolean>();
const rateLimits = new Map<WebSocket, { count: number; resetAt: number }>();

let wss: WebSocketServer | null = null;
let heartbeat: NodeJS.Timeout | null = null;

function send(ws: WebSocket, payload: unknown) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
        ws.send(JSON.stringify(payload));
    } catch {
        /* socket closed between the readyState check and send */
    }
}

export function broadcastToAccounts(accountIds: string[], payload: unknown) {
    for (const accountId of new Set(accountIds)) {
        const sockets = connections.get(accountId);
        if (!sockets) continue;
        for (const ws of sockets) send(ws, payload);
    }
}

export function broadcastToAll(payload: unknown) {
    for (const sockets of connections.values()) {
        for (const ws of sockets) send(ws, payload);
    }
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
    alive.set(ws, true);
    const wasOnline = connections.has(accountId);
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
        socketAccounts.delete(ws);
        alive.delete(ws);
        rateLimits.delete(ws);
        const set = connections.get(accountId);
        if (!set) return;
        set.delete(ws);
        if (set.size === 0) {
            connections.delete(accountId);
            broadcastToAll({
                type: "presence",
                data: { accountId, online: false },
            });
        }
    });

    ws.on("error", () => {
        /* close handler cleans up */
    });

    send(ws, {
        type: "ready",
        data: {
            accountId,
            onlineAccountIds: [...connections.keys()],
        },
    });

    if (!wasOnline) {
        broadcastToAll({
            type: "presence",
            data: { accountId, online: true },
        });
    }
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

    if (!allowEvent(ws)) {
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
        if (!(error instanceof AppError)) console.error("Discuss WS error:", error);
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

    server.on("upgrade", (request, socket, head) => {
        const url = new URL(request.url || "/", "http://localhost");

        if (url.pathname !== DISCUSS_WS_PATH) {
            socket.destroy();
            return;
        }

        void (async () => {
            try {
                const session = await resolveSessionToken(
                    url.searchParams.get("token"),
                );

                if (!session) {
                    socket.write(
                        "HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n",
                    );
                    socket.destroy();
                    return;
                }

                wss?.handleUpgrade(request, socket, head, (ws) => {
                    registerSocket(ws, session.account.id);
                });
            } catch (error) {
                console.error("Discuss WS upgrade error:", error);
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
    connections.clear();
    socketAccounts.clear();
    alive.clear();
    rateLimits.clear();
}
