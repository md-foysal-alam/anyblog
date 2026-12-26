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

import { Router } from "express";
import VerifySession from "../controllers/auth/verifySession/verifySession.ts";
import { contentLimiter, searchLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    AddGroupMemberInput,
    ConversationParams,
    CreateConversationInput,
    CreateGroupInput,
    DiscussMessageListQuery,
    DiscussMessageParams,
    EditDiscussMessageInput,
    GroupMemberParams,
    MarkDiscussDeliveredInput,
    ReactDiscussMessageInput,
    SearchDiscussMessagesQuery,
    SendDiscussMessageInput,
    UpdateGroupInput,
    UpdateGroupMemberInput,
} from "../schemas/api.schemas.ts";
import { discussController } from "../controllers/discuss/discuss.controller.ts";

/* ============================================================
   DISCUSS ROUTER — mount at /discuss
   Owns its mount path, so a whole-router session guard is safe.
   Real-time delivery lives on the WebSocket at /anyblog/discuss/ws.
   ============================================================ */

const discussRouter = Router();
discussRouter.use(VerifySession);

discussRouter.get(
    "/contacts",
    searchLimiter,
    discussController.getContacts,
);
discussRouter.get(
    "/unread-count",
    searchLimiter,
    discussController.getUnreadCount,
);
discussRouter.get(
    "/bootstrap",
    searchLimiter,
    discussController.getBootstrap,
);
discussRouter.post(
    "/ws-ticket",
    contentLimiter,
    discussController.getWsTicket,
);
discussRouter.get(
    "/conversations",
    searchLimiter,
    discussController.getConversations,
);
discussRouter.post(
    "/conversations",
    contentLimiter,
    validate({ body: CreateConversationInput }),
    discussController.createConversation,
);
discussRouter.post(
    "/groups",
    contentLimiter,
    validate({ body: CreateGroupInput }),
    discussController.createGroup,
);
discussRouter.get(
    "/groups/:conversationId",
    validate({ params: ConversationParams }),
    discussController.getGroup,
);
discussRouter.patch(
    "/groups/:conversationId",
    contentLimiter,
    validate({ params: ConversationParams, body: UpdateGroupInput }),
    discussController.updateGroup,
);
discussRouter.delete(
    "/groups/:conversationId",
    contentLimiter,
    validate({ params: ConversationParams }),
    discussController.deleteGroup,
);
discussRouter.post(
    "/groups/:conversationId/members",
    contentLimiter,
    validate({
        params: ConversationParams,
        body: AddGroupMemberInput,
    }),
    discussController.addGroupMember,
);
discussRouter.patch(
    "/groups/:conversationId/members/:accountId",
    contentLimiter,
    validate({
        params: GroupMemberParams,
        body: UpdateGroupMemberInput,
    }),
    discussController.updateGroupMember,
);
discussRouter.delete(
    "/groups/:conversationId/members/:accountId",
    contentLimiter,
    validate({ params: GroupMemberParams }),
    discussController.removeGroupMember,
);
discussRouter.post(
    "/groups/:conversationId/leave",
    contentLimiter,
    validate({ params: ConversationParams }),
    discussController.leaveGroup,
);
discussRouter.delete(
    "/conversations/:conversationId",
    contentLimiter,
    validate({ params: ConversationParams }),
    discussController.deleteConversation,
);
discussRouter.post(
    "/conversations/:conversationId/meeting",
    contentLimiter,
    validate({ params: ConversationParams }),
    discussController.startMeeting,
);
discussRouter.get(
    "/conversations/:conversationId/messages",
    validate({
        params: ConversationParams,
        query: DiscussMessageListQuery,
    }),
    discussController.getMessages,
);
discussRouter.get(
    "/conversations/:conversationId/messages/search",
    searchLimiter,
    validate({
        params: ConversationParams,
        query: SearchDiscussMessagesQuery,
    }),
    discussController.searchMessages,
);
discussRouter.post(
    "/conversations/:conversationId/messages",
    contentLimiter,
    validate({
        params: ConversationParams,
        body: SendDiscussMessageInput,
    }),
    discussController.sendMessage,
);
discussRouter.patch(
    "/conversations/:conversationId/messages/:messageId",
    contentLimiter,
    validate({
        params: DiscussMessageParams,
        body: EditDiscussMessageInput,
    }),
    discussController.editMessage,
);
discussRouter.delete(
    "/conversations/:conversationId/messages/:messageId",
    contentLimiter,
    validate({ params: DiscussMessageParams }),
    discussController.deleteMessage,
);
discussRouter.put(
    "/conversations/:conversationId/messages/:messageId/reaction",
    contentLimiter,
    validate({
        params: DiscussMessageParams,
        body: ReactDiscussMessageInput,
    }),
    discussController.reactToMessage,
);
discussRouter.patch(
    "/conversations/:conversationId/delivered",
    contentLimiter,
    validate({
        params: ConversationParams,
        body: MarkDiscussDeliveredInput,
    }),
    discussController.markDelivered,
);
discussRouter.patch(
    "/conversations/:conversationId/read",
    contentLimiter,
    validate({ params: ConversationParams }),
    discussController.markRead,
);

export default discussRouter;
