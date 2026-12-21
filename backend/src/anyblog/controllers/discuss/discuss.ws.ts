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
import { WebSocket, WebSocketServer } from "ws";
import AppError from "../../utils/appError.ts";
import { resolveSessionToken } from "../auth/verifySession/verifySession.ts";
import { discussService } from "./discuss.service.ts";

/**
 * Browser WebSocket clients cannot send an Authorization header, so the
 * session token is passed as `?token=` on the upgrade request. It is verified
 * with the same hashed-session lookup used by VerifySession before any socket
 * is accepted. HTTP request logs redact query tokens.
 */
export const DISCUSS_WS_PATH = "/anyblog/discuss/ws";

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

function registerSocket(ws: WebSocket, accountId: string) {
    socketAccounts.set(ws, accountId);
    alive.set(ws, true);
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
        const set = connections.get(accountId);
        if (!set) return;
        set.delete(ws);
        if (set.size === 0) connections.delete(accountId);
    });

    ws.on("error", () => {
        /* close handler cleans up */
    });

    send(ws, { type: "ready", data: { accountId } });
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

    const clientId =
        typeof payload.clientId === "string"
            ? payload.clientId.slice(0, 64)
            : undefined;
    const conversationId =
        typeof payload.conversationId === "string"
            ? payload.conversationId
            : "";

    try {
        switch (payload.type) {
            case "ping":
                send(ws, { type: "pong" });
                return;

            case "message:send": {
                const content =
                    typeof payload.content === "string" ? payload.content : "";
                const replyToId =
                    typeof payload.replyToId === "string"
                        ? payload.replyToId
                        : null;
                const mediaUrl =
                    typeof payload.mediaUrl === "string"
                        ? payload.mediaUrl
                        : null;
                const mediaType =
                    typeof payload.mediaType === "string"
                        ? payload.mediaType
                        : null;
                const { message, participantIds } =
                    await discussService.sendMessage(
                        accountId,
                        conversationId,
                        content,
                        { replyToId, mediaUrl, mediaType },
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:new",
                    data: clientId ? { ...message, clientId } : message,
                });
                return;
            }

            case "message:edit": {
                const messageId =
                    typeof payload.messageId === "string"
                        ? payload.messageId
                        : "";
                const content =
                    typeof payload.content === "string" ? payload.content : "";
                const { message, participantIds } =
                    await discussService.editMessage(
                        accountId,
                        conversationId,
                        messageId,
                        content,
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:updated",
                    data: message,
                });
                return;
            }

            case "message:delete": {
                const messageId =
                    typeof payload.messageId === "string"
                        ? payload.messageId
                        : "";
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
                const messageId =
                    typeof payload.messageId === "string"
                        ? payload.messageId
                        : "";
                const emoji =
                    typeof payload.emoji === "string" ? payload.emoji : "";
                const { message, participantIds } =
                    await discussService.reactToMessage(
                        accountId,
                        conversationId,
                        messageId,
                        emoji,
                    );
                broadcastToAccounts(participantIds, {
                    type: "message:reaction",
                    data: message,
                });
                return;
            }

            case "message:delivered": {
                const messageId =
                    typeof payload.messageId === "string"
                        ? payload.messageId
                        : undefined;
                if (conversationId) {
                    const { result, participantIds } =
                        await discussService.markDelivered(
                            accountId,
                            conversationId,
                            messageId,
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
                const { result, participantIds } =
                    await discussService.markRead(accountId, conversationId);
                broadcastToAccounts(participantIds, {
                    type: "conversation:read",
                    data: result,
                });
                return;
            }

            case "typing": {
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
            ...(conversationId ? { conversationId } : {}),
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

    wss = new WebSocketServer({ noServer: true });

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
}
