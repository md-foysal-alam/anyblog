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

import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.ts";
import AppError from "../../utils/appError.ts";
import { discussService } from "./discuss.service.ts";
import { broadcastToAccounts } from "./discuss.ws.ts";
import { createWsTicket } from "../../utils/wsTicket.ts";

const getAccountId = (req: Request): string => {
    const accountId = (req as any).account?.id;
    if (!accountId) throw new AppError("Unauthorized", 401);
    return String(accountId);
};

class DiscussController {
    public getContacts = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.listContacts(getAccountId(req));

        return res.status(200).json({
            success: true,
            message: "Discuss contacts loaded",
            data: result,
        });
    });

    public getBootstrap = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.getBootstrap(getAccountId(req));

        return res.status(200).json({
            success: true,
            message: "Discuss loaded",
            data: result,
        });
    });

    public getWsTicket = asyncHandler(async (req: Request, res: Response) => {
        const issued = createWsTicket(getAccountId(req));
        return res.status(200).json({
            success: true,
            message: "WebSocket ticket issued",
            data: issued,
        });
    });

    public getConversations = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await discussService.listConversations(
                getAccountId(req),
            );

            return res.status(200).json({
                success: true,
                message: "Conversations loaded",
                data: result,
            });
        },
    );

    public createConversation = asyncHandler(
        async (req: Request, res: Response) => {
            const { userId } = req.body ?? {};
            const result = await discussService.getOrCreateConversation(
                getAccountId(req),
                String(userId),
            );

            return res.status(200).json({
                success: true,
                message: "Conversation ready",
                data: result,
            });
        },
    );

    public createGroup = asyncHandler(async (req: Request, res: Response) => {
        const { name, participantIds, iconUrl } = req.body ?? {};
        const result = await discussService.createGroup(getAccountId(req), {
            name: typeof name === "string" ? name : "",
            participantIds: Array.isArray(participantIds) ? participantIds : [],
            iconUrl: typeof iconUrl === "string" ? iconUrl : null,
        });

        broadcastToAccounts(result.participantIds, {
            type: "conversation:new",
            data: { conversationId: result.conversation.id },
        });

        return res.status(201).json({
            success: true,
            message: "Group created",
            data: { conversation: result.conversation },
        });
    });

    public getGroup = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.getGroupDetails(
            getAccountId(req),
            String(req.params.conversationId),
        );

        return res.status(200).json({
            success: true,
            message: "Group loaded",
            data: result,
        });
    });

    public updateGroup = asyncHandler(async (req: Request, res: Response) => {
        const body = req.body ?? {};
        const input: { name?: string; iconUrl?: string | null } = {};
        if (body.name !== undefined) input.name = String(body.name);
        if (body.iconUrl !== undefined) {
            input.iconUrl =
                body.iconUrl === null ? null : String(body.iconUrl);
        }

        const result = await discussService.updateGroup(
            getAccountId(req),
            String(req.params.conversationId),
            input,
        );

        broadcastToAccounts(result.participantIds, {
            type: "conversation:updated",
            data: { conversationId: String(req.params.conversationId) },
        });

        return res.status(200).json({
            success: true,
            message: "Group updated",
            data: { group: result.group },
        });
    });

    public deleteGroup = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.deleteGroup(
            getAccountId(req),
            String(req.params.conversationId),
        );

        broadcastToAccounts(result.participantIds, {
            type: "conversation:removed",
            data: { conversationId: result.conversationId },
        });

        return res.status(200).json({
            success: true,
            message: "Group deleted",
            data: { conversationId: result.conversationId },
        });
    });

    public addGroupMember = asyncHandler(
        async (req: Request, res: Response) => {
            const { userId } = req.body ?? {};
            const result = await discussService.addGroupMember(
                getAccountId(req),
                String(req.params.conversationId),
                String(userId),
            );

            broadcastToAccounts(result.participantIds, {
                type: "conversation:updated",
                data: {
                    conversationId: String(req.params.conversationId),
                    addedAccountId: String(userId),
                },
            });

            return res.status(200).json({
                success: true,
                message: "Member added",
                data: { group: result.group },
            });
        },
    );

    public removeGroupMember = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await discussService.removeGroupMember(
                getAccountId(req),
                String(req.params.conversationId),
                String(req.params.accountId),
            );

            broadcastToAccounts([result.removedAccountId], {
                type: "conversation:removed",
                data: { conversationId: result.conversationId },
            });
            if (!result.deleted && result.participantIds.length > 0) {
                broadcastToAccounts(result.participantIds, {
                    type: "conversation:updated",
                    data: { conversationId: result.conversationId },
                });
            }

            return res.status(200).json({
                success: true,
                message: "Member removed",
                data: {
                    conversationId: result.conversationId,
                    removedAccountId: result.removedAccountId,
                },
            });
        },
    );

    public leaveGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = getAccountId(req);
        const result = await discussService.leaveGroup(
            accountId,
            String(req.params.conversationId),
        );

        broadcastToAccounts([accountId], {
            type: "conversation:removed",
            data: { conversationId: result.conversationId },
        });
        if (!result.deleted && result.participantIds.length > 0) {
            broadcastToAccounts(result.participantIds, {
                type: "conversation:updated",
                data: { conversationId: result.conversationId },
            });
        }

        return res.status(200).json({
            success: true,
            message: result.deleted ? "Group deleted" : "Left the group",
            data: {
                conversationId: result.conversationId,
                deleted: result.deleted,
            },
        });
    });

    public updateGroupMember = asyncHandler(
        async (req: Request, res: Response) => {
            const { role } = req.body ?? {};
            const result = await discussService.setGroupMemberRole(
                getAccountId(req),
                String(req.params.conversationId),
                String(req.params.accountId),
                role,
            );

            broadcastToAccounts(result.participantIds, {
                type: "conversation:updated",
                data: { conversationId: String(req.params.conversationId) },
            });

            return res.status(200).json({
                success: true,
                message: "Member role updated",
                data: { group: result.group },
            });
        },
    );

    public getMessages = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.getMessages(
            getAccountId(req),
            String(req.params.conversationId),
            {
                limit:
                    req.query.limit === undefined
                        ? undefined
                        : Number(req.query.limit),
                before:
                    typeof req.query.before === "string"
                        ? req.query.before
                        : undefined,
            },
        );

        return res.status(200).json({
            success: true,
            message: "Messages loaded",
            data: result,
        });
    });

    public searchMessages = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await discussService.searchMessages(
                getAccountId(req),
                String(req.params.conversationId),
                {
                    query: typeof req.query.q === "string" ? req.query.q : "",
                    limit:
                        req.query.limit === undefined
                            ? undefined
                            : Number(req.query.limit),
                    before:
                        typeof req.query.before === "string"
                            ? req.query.before
                            : undefined,
                },
            );

            return res.status(200).json({
                success: true,
                message: "Messages searched",
                data: result,
            });
        },
    );

    public startMeeting = asyncHandler(async (req: Request, res: Response) => {
        const result = await discussService.startMeeting(
            getAccountId(req),
            String(req.params.conversationId),
        );

        if (result.message) {
            broadcastToAccounts(result.participantIds, {
                type: "message:new",
                data: result.message,
            });
        }
        broadcastToAccounts(result.participantIds, {
            type: "meeting:started",
            data: result.meeting,
        });

        return res.status(201).json({
            success: true,
            message: "Meeting started",
            data: {
                meeting: result.meeting,
                message: result.message ?? null,
            },
        });
    });

    public deleteConversation = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await discussService.deleteConversation(
                getAccountId(req),
                String(req.params.conversationId),
            );

            broadcastToAccounts(result.participantIds, {
                type: "conversation:removed",
                data: { conversationId: result.conversationId },
            });

            return res.status(200).json({
                success: true,
                message: "Conversation deleted",
                data: { conversationId: result.conversationId },
            });
        },
    );

    public sendMessage = asyncHandler(async (req: Request, res: Response) => {
        const { content, replyToId, mediaUrl, mediaType, clientMessageId } =
            req.body ?? {};
        const { message, participantIds } = await discussService.sendMessage(
            getAccountId(req),
            String(req.params.conversationId),
            typeof content === "string" ? content : "",
            {
                replyToId: typeof replyToId === "string" ? replyToId : null,
                mediaUrl: typeof mediaUrl === "string" ? mediaUrl : null,
                mediaType: typeof mediaType === "string" ? mediaType : null,
                clientMessageId:
                    typeof clientMessageId === "string"
                        ? clientMessageId
                        : null,
            },
        );

        broadcastToAccounts(participantIds, {
            type: "message:new",
            data: message,
        });

        return res.status(201).json({
            success: true,
            message: "Message sent",
            data: { message },
        });
    });

    public editMessage = asyncHandler(async (req: Request, res: Response) => {
        const { content } = req.body ?? {};
        const { message, participantIds } = await discussService.editMessage(
            getAccountId(req),
            String(req.params.conversationId),
            String(req.params.messageId),
            typeof content === "string" ? content : "",
        );

        broadcastToAccounts(participantIds, {
            type: "message:updated",
            data: message,
        });

        return res.status(200).json({
            success: true,
            message: "Message updated",
            data: { message },
        });
    });

    public deleteMessage = asyncHandler(async (req: Request, res: Response) => {
        const { message, participantIds } = await discussService.deleteMessage(
            getAccountId(req),
            String(req.params.conversationId),
            String(req.params.messageId),
        );

        broadcastToAccounts(participantIds, {
            type: "message:deleted",
            data: message,
        });

        return res.status(200).json({
            success: true,
            message: "Message deleted",
            data: { message },
        });
    });

    public reactToMessage = asyncHandler(async (req: Request, res: Response) => {
        const { emoji } = req.body ?? {};
        const { message, participantIds } =
            await discussService.reactToMessage(
                getAccountId(req),
                String(req.params.conversationId),
                String(req.params.messageId),
                typeof emoji === "string" ? emoji : "",
            );

        broadcastToAccounts(participantIds, {
            type: "message:reaction",
            data: message,
        });

        return res.status(200).json({
            success: true,
            message: "Reaction updated",
            data: { message },
        });
    });

    public markDelivered = asyncHandler(async (req: Request, res: Response) => {
        const { messageId } = req.body ?? {};
        const { result, participantIds } = await discussService.markDelivered(
            getAccountId(req),
            String(req.params.conversationId),
            typeof messageId === "string" ? messageId : undefined,
        );

        if (result.messageIds.length > 0) {
            broadcastToAccounts(participantIds, {
                type: "message:delivered",
                data: result,
            });
        }

        return res.status(200).json({
            success: true,
            message: "Messages marked as delivered",
            data: result,
        });
    });

    public getUnreadCount = asyncHandler(
        async (req: Request, res: Response) => {
            const result = await discussService.getUnreadCount(
                getAccountId(req),
            );

            return res.status(200).json({
                success: true,
                message: "Unread message count loaded",
                data: result,
            });
        },
    );

    public markRead = asyncHandler(async (req: Request, res: Response) => {
        const { result, participantIds } = await discussService.markRead(
            getAccountId(req),
            String(req.params.conversationId),
        );

        if (result.markedCount > 0) {
            broadcastToAccounts(participantIds, {
                type: "conversation:read",
                data: result,
            });
        }

        return res.status(200).json({
            success: true,
            message: "Conversation marked as read",
            data: result,
        });
    });
}

export const discussController = new DiscussController();
export default discussController;
