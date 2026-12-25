// Copyright 2026 Foysal Alam Rohan

// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import {
    OpenAPIRegistry,
    OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
    AddGroupMemberInput,
    AuditLogListData,
    AuthSession,
    BlockedListData,
    BlockResult,
    Comment,
    CommentDeleteData,
    CommentInput,
    CommentListData,
    CommentListQuery,
    CommentParams,
    CommentUpdateInput,
    CommunityGroupComment,
    CommunityGroupCommentParams,
    CommunityGroupCommentReactionData,
    CommunityGroupCommentsData,
    CommunityGroupDetailsData,
    CommunityGroupInvitableQuery,
    CommunityGroupInvitableUsersData,
    CommunityGroupInviteParams,
    CommunityGroupInvitesData,
    CommunityGroupListData,
    CommunityGroupListQuery,
    CommunityGroupMemberParams,
    CommunityGroupMembersData,
    CommunityGroupMembersQuery,
    CommunityGroupMutationData,
    CommunityGroupPost,
    CommunityGroupPostParams,
    CommunityGroupPostsData,
    CommunityGroupPostsQuery,
    CommunityGroupReactionData,
    CommunityGroupSlugParam,
    CreatePaidGroupInput,
    PaidGroupCheckoutInput,
    PaidGroupIdParams,
    PaidGroupMemberParams,
    PaidGroupPriceInput,
    PaidGroupRevokeInput,
    PaidGroupVideoParams,
    CommunityGroupVoteData,
    ConversationParams,
    CreateCommunityGroupCommentInput,
    CreateCommunityGroupInput,
    CreateCommunityGroupPostInput,
    CreateConversationInput,
    CreateGroupInput,
    CreatePostInput,
    CreateReportInput,
    ContentReport,
    ContentReportListData,
    DeleteAccountInput,
    DiscussBootstrapData,
    DiscussContactListData,
    DiscussConversationData,
    DiscussConversationListData,
    DiscussDeliveredData,
    DiscussGroupData,
    DiscussGroupMutationData,
    DiscussMessageListData,
    DiscussMessageListQuery,
    SearchDiscussMessagesQuery,
    DiscussMessageParams,
    DiscussMeetingData,
    DiscussReadData,
    DiscussSendMessageData,
    DiscussUnreadCountData,
    EditDiscussMessageInput,
    InviteCommunityGroupMembersInput,
    PinCommunityGroupPostInput,
    GroupMemberParams,
    MarkDiscussDeliveredInput,
    ReactDiscussMessageInput,
    ErrorResponse,
    FeedData,
    FeedQuery,
    FindBloodData,
    FindBloodQuery,
    FollowListData,
    FollowResult,
    ForgotPasswordInput,
    HealthResponse,
    IdParam,
    MarkAllReadData,
    MarkReadData,
    MeData,
    ModerationAction,
    ModerationActionData,
    ModerationActionInput,
    MessageResponse,
    NotificationListData,
    NotificationListQuery,
    Post,
    PostByUsernameParam,
    PostIdParam,
    ProfileResponse,
    UpdateProfileInput,
    PublicProfile,
    RelatedQuery,
    ReportListQuery,
    ResetPasswordInput,
    RevokeSessionsData,
    RevokeSessionsQuery,
    SearchData,
    SearchQuery,
    SessionListData,
    SendDiscussMessageInput,
    SigninInput,
    SigninOtpData,
    SignupInput,
    SignupResponse,
    ToggleResult,
    UnreadCountData,
    UpdateCommunityGroupCommentInput,
    UpdateCommunityGroupInput,
    UpdateCommunityGroupMemberRoleInput,
    UpdateCommunityGroupPostInput,
    UpdateGroupInput,
    UpdateGroupMemberInput,
    UpdatePostInput,
    UpdateReportInput,
    UploadSignature,
    UploadSignatureInput,
    UserIdParam,
    UsernameParam,
    VerifyEmailInput,
    VerifyOtpInput,
    VoteInput,
    WsTicketData,
    CreateReelInput,
    UpdateReelInput,
    ReelListQuery,
    ReelIdParam,
    ReelData,
    ReelBulkDeleteData,
    ReelListData,
    ReelCommentInput,
    ReelCommentUpdateInput,
    ReelCommentParams,
    ReelComment,
    ReelCommentsData,
    ReelReactionData,
    ReelSaveData,
    ReelViewData,
    ReelShareData,
    ReelCommentReactionData,
} from "../schemas/api.schemas.ts";

type JsonSchema = z.ZodType;

const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "Session token",
});

const bearerAuth: Record<string, string[]>[] = [{ bearerAuth: [] }];
const optionalAuth: Record<string, string[]>[] = [{}, { bearerAuth: [] }];

const json = (schema: JsonSchema) => ({
    "application/json": { schema },
});

const envelope = (data: JsonSchema) =>
    z.object({
        success: z.literal(true),
        message: z.string(),
        data,
    });

const ok = (description: string, data?: JsonSchema) => ({
    description,
    content: json(data ? envelope(data) : MessageResponse),
});

const error = (description: string) => ({
    description,
    content: json(ErrorResponse),
});

const errors = {
    400: error("Invalid request."),
    401: error("Unauthorized."),
    404: error("Resource not found."),
    409: error("Resource conflict."),
    429: error("Rate limit exceeded."),
    500: error("Internal server error."),
};

const body = (schema: JsonSchema) => ({
    required: true,
    content: json(schema),
});

registry.registerPath({
    method: "get",
    path: "/health",
    tags: ["Health"],
    summary: "Health check",
    responses: {
        200: {
            description: "API health status.",
            content: json(HealthResponse),
        },
        503: error("Database unavailable."),
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/signup",
    tags: ["Auth"],
    summary: "Create an account",
    request: { body: body(SignupInput) },
    responses: {
        201: ok("Account created.", SignupResponse),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/signin",
    tags: ["Auth"],
    summary: "Request a sign-in OTP",
    request: { body: body(SigninInput) },
    responses: {
        200: ok("OTP sent to the account email.", SigninOtpData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/signin/verify-otp",
    tags: ["Auth"],
    summary: "Verify sign-in OTP and create a session",
    request: { body: body(VerifyOtpInput) },
    responses: {
        200: ok("Signed in.", AuthSession),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/forgot-password",
    tags: ["Auth"],
    summary: "Request a password reset OTP",
    request: { body: body(ForgotPasswordInput) },
    responses: {
        200: ok("Reset code request accepted."),
        400: errors[400],
        429: errors[429],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reset-password",
    tags: ["Auth"],
    summary: "Reset password with an OTP",
    request: { body: body(ResetPasswordInput) },
    responses: {
        200: ok("Password reset."),
        400: errors[400],
        401: errors[401],
        429: errors[429],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/verify-email",
    tags: ["Auth"],
    summary: "Verify email address",
    request: { body: body(VerifyEmailInput) },
    responses: {
        200: ok("Email verified.", z.object({}).passthrough()),
        400: errors[400],
        429: errors[429],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/me",
    tags: ["Auth"],
    summary: "Get the signed-in dashboard account",
    security: bearerAuth,
    responses: {
        200: ok("Dashboard loaded.", MeData),
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/logout",
    tags: ["Auth"],
    summary: "Log out the current session",
    security: optionalAuth,
    responses: {
        200: ok("Logged out."),
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/user/{username}",
    tags: ["Users"],
    summary: "Get a public profile by username",
    security: optionalAuth,
    request: { params: UsernameParam },
    responses: {
        200: ok("Profile loaded.", PublicProfile),
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/user/{username}/followers",
    tags: ["Users"],
    summary: "List followers for a username",
    security: optionalAuth,
    request: { params: UsernameParam },
    responses: {
        200: ok("Followers loaded.", FollowListData),
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/user/{username}/following",
    tags: ["Users"],
    summary: "List accounts followed by a username",
    security: optionalAuth,
    request: { params: UsernameParam },
    responses: {
        200: ok("Following loaded.", FollowListData),
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/findblood",
    tags: ["Users"],
    summary: "List blood groups of your followers and following",
    description:
        "Returns the signed-in user's own followers and following, with blood groups.",
    security: bearerAuth,
    request: { query: FindBloodQuery },
    responses: {
        200: ok("Blood group connections loaded.", FindBloodData),
        400: errors[400],
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/search",
    tags: ["Search"],
    summary: "Search users, groups, tags, and published posts",
    security: optionalAuth,
    request: { query: SearchQuery },
    responses: {
        200: ok("Search results loaded.", SearchData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/notifications",
    tags: ["Notifications"],
    summary: "List notifications",
    security: bearerAuth,
    request: { query: NotificationListQuery },
    responses: {
        200: ok("Notifications loaded.", NotificationListData),
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/notifications/unread-count",
    tags: ["Notifications"],
    summary: "Get unread notification count",
    security: bearerAuth,
    responses: {
        200: ok("Unread count loaded.", UnreadCountData),
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/notifications/read-all",
    tags: ["Notifications"],
    summary: "Mark all notifications as read",
    security: bearerAuth,
    responses: {
        200: ok("All notifications marked as read.", MarkAllReadData),
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/notifications/{id}/read",
    tags: ["Notifications"],
    summary: "Mark a notification as read",
    security: bearerAuth,
    request: { params: IdParam },
    responses: {
        200: ok("Notification marked as read.", MarkReadData),
        401: errors[401],
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/notifications/{id}",
    tags: ["Notifications"],
    summary: "Delete a notification",
    security: bearerAuth,
    request: { params: IdParam },
    responses: {
        200: ok("Notification deleted."),
        401: errors[401],
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/posts",
    tags: ["Posts"],
    summary: "Get the post feed",
    description:
        "Sort modes: hot, new, top, rising, best, for you. `for you` is personalized for signed-in users using followed authors, followed tags (`tags`), and interaction history. Guests fall back to hot ranking.",
    security: optionalAuth,
    request: { query: FeedQuery },
    responses: {
        200: ok("Feed loaded.", FeedData),
        400: errors[400],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/posts/{id}/related",
    tags: ["Posts"],
    summary: "Get stories related to a post",
    description:
        "Ranks other published stories by shared tags, same author, viewer affinity and engagement.",
    security: optionalAuth,
    request: { params: IdParam, query: RelatedQuery },
    responses: {
        200: ok("Related posts loaded.", FeedData),
        400: errors[400],
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/posts/{id}",
    tags: ["Posts"],
    summary: "Get a post by ID",
    security: optionalAuth,
    request: { params: IdParam },
    responses: {
        200: ok("Post loaded.", Post),
        400: errors[400],
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/posts/{username}/post/{slug}",
    tags: ["Posts"],
    summary: "Get a post by author username and slug",
    security: optionalAuth,
    request: { params: PostByUsernameParam },
    responses: {
        200: ok("Post loaded.", Post),
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/posts",
    tags: ["Posts"],
    summary: "Create a post",
    security: bearerAuth,
    request: { body: body(CreatePostInput) },
    responses: {
        201: ok("Post created.", Post),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/posts/{id}",
    tags: ["Posts"],
    summary: "Update a post",
    security: bearerAuth,
    request: { params: IdParam, body: body(UpdatePostInput) },
    responses: {
        200: ok("Post updated.", Post),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/posts/{id}",
    tags: ["Posts"],
    summary: "Delete a post",
    security: bearerAuth,
    request: { params: IdParam },
    responses: {
        200: ok("Post deleted."),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/posts/{id}/vote",
    tags: ["Posts"],
    summary: "Vote on a post",
    security: bearerAuth,
    request: { params: IdParam, body: body(VoteInput) },
    responses: {
        200: ok("Vote saved or removed.", ToggleResult),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/posts/{postId}/comments",
    tags: ["Comments"],
    summary: "List comments for a post",
    security: optionalAuth,
    request: { params: PostIdParam, query: CommentListQuery },
    responses: {
        200: ok("Comments loaded.", CommentListData),
        400: errors[400],
        404: errors[404],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/posts/{postId}/react",
    tags: ["Reactions"],
    summary: "Toggle a like on a post",
    security: bearerAuth,
    request: { params: PostIdParam },
    responses: {
        200: ok("Post reaction toggled.", ToggleResult),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/posts/{postId}/comments",
    tags: ["Comments"],
    summary: "Create a comment",
    security: bearerAuth,
    request: { params: PostIdParam, body: body(CommentInput) },
    responses: {
        201: ok("Comment created.", Comment),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/posts/{postId}/comments/{commentId}",
    tags: ["Comments"],
    summary: "Update a comment",
    security: bearerAuth,
    request: { params: CommentParams, body: body(CommentUpdateInput) },
    responses: {
        200: ok("Comment updated.", Comment),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/posts/{postId}/comments/{commentId}",
    tags: ["Comments"],
    summary: "Delete a comment",
    security: bearerAuth,
    request: { params: CommentParams },
    responses: {
        200: ok("Comment deleted.", CommentDeleteData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/posts/{postId}/comments/{commentId}/react",
    tags: ["Reactions"],
    summary: "Toggle a like on a comment",
    security: bearerAuth,
    request: { params: CommentParams },
    responses: {
        200: ok("Comment reaction toggled.", ToggleResult),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/users/blocked",
    tags: ["Blocks"],
    summary: "List blocked users",
    security: bearerAuth,
    responses: {
        200: ok("Blocked users loaded.", BlockedListData),
        401: errors[401],
        500: errors[500],
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/users/{userId}/block",
    tags: ["Blocks"],
    summary: "Block a user",
    security: bearerAuth,
    request: { params: UserIdParam },
    responses: {
        200: ok("User blocked.", BlockResult),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/users/{userId}/block",
    tags: ["Blocks"],
    summary: "Unblock a user",
    security: bearerAuth,
    request: { params: UserIdParam },
    responses: {
        200: ok("User unblocked.", BlockResult),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/users/{userId}/follow",
    tags: ["Follows"],
    summary: "Follow a user",
    security: bearerAuth,
    request: { params: UserIdParam },
    responses: {
        200: ok("User followed.", FollowResult),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/users/{userId}/follow",
    tags: ["Follows"],
    summary: "Unfollow a user",
    security: bearerAuth,
    request: { params: UserIdParam },
    responses: {
        200: ok("User unfollowed.", FollowResult),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/upload/signature",
    tags: ["Uploads"],
    summary: "Create a Cloudinary upload signature",
    description:
        "resourceType may be image, video or audio. Audio signatures are used for Discuss voice messages; upload the file to Cloudinary with the returned signature.",
    security: bearerAuth,
    request: { body: body(UploadSignatureInput) },
    responses: {
        200: ok("Upload signature created.", UploadSignature),
        ...errors,
    },
});

registry.registerPath({
    method: "put",
    path: "/anyblog/profile",
    tags: ["Profile"],
    summary: "Update the signed-in profile",
    description:
        "Updates profile fields and optionally the username. Username changes are limited to 5 per hour per account.",
    security: bearerAuth,
    request: {
        body: {
            required: false,
            content: {
                "multipart/form-data": {
                    schema: UpdateProfileInput.extend({
                        avatar: z
                            .string()
                            .openapi({ format: "binary" })
                            .optional(),
                    }),
                },
            },
        },
    },
    responses: {
        200: ok("Profile updated.", ProfileResponse),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/unread-count",
    tags: ["Discuss"],
    summary: "Total unread Discuss messages for the signed-in account",
    security: bearerAuth,
    responses: {
        200: ok("Unread message count loaded.", DiscussUnreadCountData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/contacts",
    tags: ["Discuss"],
    summary: "List followers/following who can be messaged",
    security: bearerAuth,
    responses: {
        200: ok("Discuss contacts loaded.", DiscussContactListData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/bootstrap",
    tags: ["Discuss"],
    summary: "One-shot Discuss startup payload: conversations, contacts and unread count",
    security: bearerAuth,
    responses: {
        200: ok("Discuss loaded.", DiscussBootstrapData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/conversations",
    tags: ["Discuss"],
    summary: "List conversations with last message and unread count",
    security: bearerAuth,
    responses: {
        200: ok("Conversations loaded.", DiscussConversationListData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/conversations",
    tags: ["Discuss"],
    summary: "Get or create a conversation with a follower/following user",
    security: bearerAuth,
    request: { body: body(CreateConversationInput) },
    responses: {
        200: ok("Conversation ready.", DiscussConversationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/groups",
    tags: ["Discuss"],
    summary: "Create a group chat (creator becomes owner)",
    description:
        "Members must be followers/following of the creator. Optional iconUrl must be an image uploaded to your account via /anyblog/upload/signature first.",
    security: bearerAuth,
    request: { body: body(CreateGroupInput) },
    responses: {
        201: ok("Group created.", DiscussConversationData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/groups/{conversationId}",
    tags: ["Discuss"],
    summary: "Get group details and members",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        200: ok("Group loaded.", DiscussGroupData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/discuss/groups/{conversationId}",
    tags: ["Discuss"],
    summary: "Update group name or icon (owner/admin)",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        body: body(UpdateGroupInput),
    },
    responses: {
        200: ok("Group updated.", DiscussGroupData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/discuss/groups/{conversationId}",
    tags: ["Discuss"],
    summary: "Delete a group (owner only)",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        200: ok("Group deleted.", DiscussGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/groups/{conversationId}/members",
    tags: ["Discuss"],
    summary: "Add a member to a group (owner/admin)",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        body: body(AddGroupMemberInput),
    },
    responses: {
        200: ok("Member added.", DiscussGroupData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/discuss/groups/{conversationId}/members/{accountId}",
    tags: ["Discuss"],
    summary: "Promote/demote a member or transfer ownership (owner only)",
    security: bearerAuth,
    request: {
        params: GroupMemberParams,
        body: body(UpdateGroupMemberInput),
    },
    responses: {
        200: ok("Member role updated.", DiscussGroupData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/discuss/groups/{conversationId}/members/{accountId}",
    tags: ["Discuss"],
    summary: "Remove a member from a group (owner/admin)",
    security: bearerAuth,
    request: { params: GroupMemberParams },
    responses: {
        200: ok("Member removed.", DiscussGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/groups/{conversationId}/leave",
    tags: ["Discuss"],
    summary: "Leave a group (ownership transfers to the next admin/member)",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        200: ok("Left the group.", DiscussGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/discuss/conversations/{conversationId}",
    tags: ["Discuss"],
    summary: "Delete a direct conversation and its messages",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        200: ok("Conversation deleted.", DiscussGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/conversations/{conversationId}/meeting",
    tags: ["Discuss"],
    summary: "Start a video meeting and post the join link in the chat",
    description:
        "Creates a unique meeting room URL (domain configurable via MEETING_BASE_URL, defaults to https://meet.jit.si), posts an invite message into the conversation and broadcasts message:new plus meeting:started { conversationId, room, url, startedBy, startedAt } over the Discuss WebSocket.",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        201: ok("Meeting started.", DiscussMeetingData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/conversations/{conversationId}/messages",
    tags: ["Discuss"],
    summary: "Load conversation messages (newest page, returned in order)",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        query: DiscussMessageListQuery,
    },
    responses: {
        200: ok("Messages loaded.", DiscussMessageListData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/discuss/conversations/{conversationId}/messages/search",
    tags: ["Discuss"],
    summary: "Search messages in a conversation (case-insensitive, paginated)",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        query: SearchDiscussMessagesQuery,
    },
    responses: {
        200: ok("Messages searched.", DiscussMessageListData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/conversations/{conversationId}/messages",
    tags: ["Discuss"],
    summary: "Send a message (HTTP fallback for the Discuss WebSocket)",
    description:
        "Primary real-time sending uses WebSocket /anyblog/discuss/ws?token=<session token> with events message:send { conversationId, content, mediaUrl?, mediaType?, replyToId?, clientId? }, message:edit { conversationId, messageId, content }, message:delete { conversationId, messageId }, message:react { conversationId, messageId, emoji } (empty emoji removes the reaction), message:delivered { conversationId?, messageId? } (no conversation marks all pending incoming direct messages delivered), message:read { conversationId } and typing { conversationId, isTyping }. Incoming events are schema-validated and rate limited (60 events per 10s per socket, 64KB max frame). Image/video/audio attachments must first be uploaded directly to Cloudinary using /anyblog/upload/signature with the same account (use resourceType audio for voice messages). Broadcast events are message:new, message:updated, message:deleted, message:reaction, message:delivered, conversation:read, conversation:new, conversation:updated, conversation:removed, typing, presence { accountId, online }, ready { accountId, onlineAccountIds }, pong and error.",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        body: body(SendDiscussMessageInput),
    },
    responses: {
        201: ok("Message sent.", DiscussSendMessageData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/discuss/conversations/{conversationId}/messages/{messageId}",
    tags: ["Discuss"],
    summary: "Edit your own message",
    security: bearerAuth,
    request: {
        params: DiscussMessageParams,
        body: body(EditDiscussMessageInput),
    },
    responses: {
        200: ok("Message updated.", DiscussSendMessageData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/discuss/conversations/{conversationId}/messages/{messageId}",
    tags: ["Discuss"],
    summary: "Delete your own message (kept as a deleted-message tombstone)",
    security: bearerAuth,
    request: { params: DiscussMessageParams },
    responses: {
        200: ok("Message deleted.", DiscussSendMessageData),
        ...errors,
    },
});

registry.registerPath({
    method: "put",
    path: "/anyblog/discuss/conversations/{conversationId}/messages/{messageId}/reaction",
    tags: ["Discuss"],
    summary: "Set, replace or remove your reaction on a message",
    security: bearerAuth,
    request: {
        params: DiscussMessageParams,
        body: body(ReactDiscussMessageInput),
    },
    responses: {
        200: ok("Reaction updated.", DiscussSendMessageData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/discuss/conversations/{conversationId}/delivered",
    tags: ["Discuss"],
    summary: "Mark incoming messages as delivered",
    security: bearerAuth,
    request: {
        params: ConversationParams,
        body: body(MarkDiscussDeliveredInput),
    },
    responses: {
        200: ok("Messages marked as delivered.", DiscussDeliveredData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/discuss/conversations/{conversationId}/read",
    tags: ["Discuss"],
    summary: "Mark messages from the other participant as read",
    security: bearerAuth,
    request: { params: ConversationParams },
    responses: {
        200: ok("Conversation marked as read.", DiscussReadData),
        ...errors,
    },
});

/* ============================================================
 * COMMUNITY GROUPS
 * ============================================================ */

registry.registerPath({
    method: "get",
    path: "/anyblog/groups",
    tags: ["Groups"],
    summary: "List public groups and groups the viewer belongs to",
    security: optionalAuth,
    request: { query: CommunityGroupListQuery },
    responses: {
        200: ok("Groups loaded.", CommunityGroupListData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups",
    tags: ["Groups"],
    summary: "Create a group (creator becomes owner)",
    security: bearerAuth,
    request: { body: body(CreateCommunityGroupInput) },
    responses: {
        201: ok("Group created.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/feed",
    tags: ["Groups"],
    summary: "List public group posts for the home feed",
    security: optionalAuth,
    request: { query: CommunityGroupPostsQuery },
    responses: {
        200: ok("Public group posts loaded.", CommunityGroupPostsData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/invites",
    tags: ["Groups"],
    summary: "List pending group invitations for the viewer",
    security: bearerAuth,
    responses: {
        200: ok("Invitations loaded.", CommunityGroupInvitesData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/invites/{inviteId}/accept",
    tags: ["Groups"],
    summary: "Accept a group invitation",
    security: bearerAuth,
    request: { params: CommunityGroupInviteParams },
    responses: {
        200: ok("Invitation accepted.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/invites/{inviteId}/decline",
    tags: ["Groups"],
    summary: "Decline a group invitation",
    security: bearerAuth,
    request: { params: CommunityGroupInviteParams },
    responses: {
        200: ok("Invitation declined.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}",
    tags: ["Groups"],
    summary: "Get group details",
    security: optionalAuth,
    request: { params: CommunityGroupSlugParam },
    responses: {
        200: ok("Group loaded.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/groups/{slug}",
    tags: ["Groups"],
    summary: "Update group name, description, cover, or privacy (owner/admin)",
    security: bearerAuth,
    request: {
        params: CommunityGroupSlugParam,
        body: body(UpdateCommunityGroupInput),
    },
    responses: {
        200: ok("Group updated.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/groups/{slug}",
    tags: ["Groups"],
    summary: "Delete a group (owner only)",
    security: bearerAuth,
    request: { params: CommunityGroupSlugParam },
    responses: {
        200: ok("Group deleted.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/join",
    tags: ["Groups"],
    summary: "Join a public group or request to join a private group",
    security: bearerAuth,
    request: { params: CommunityGroupSlugParam },
    responses: {
        200: ok("Group joined or request sent.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/leave",
    tags: ["Groups"],
    summary: "Leave a group (owners cannot leave)",
    security: bearerAuth,
    request: { params: CommunityGroupSlugParam },
    responses: {
        200: ok("Left the group.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}/members",
    tags: ["Groups"],
    summary: "List active members or pending join requests",
    security: optionalAuth,
    request: {
        params: CommunityGroupSlugParam,
        query: CommunityGroupMembersQuery,
    },
    responses: {
        200: ok("Members loaded.", CommunityGroupMembersData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/members/{accountId}/approve",
    tags: ["Groups"],
    summary: "Approve a pending join request (owner/admin/moderator)",
    security: bearerAuth,
    request: { params: CommunityGroupMemberParams },
    responses: {
        200: ok("Join request approved.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/members/{accountId}/reject",
    tags: ["Groups"],
    summary: "Reject a pending join request (owner/admin/moderator)",
    security: bearerAuth,
    request: { params: CommunityGroupMemberParams },
    responses: {
        200: ok("Join request rejected.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/groups/{slug}/members/{accountId}",
    tags: ["Groups"],
    summary: "Change a member's role (owner/admin)",
    security: bearerAuth,
    request: {
        params: CommunityGroupMemberParams,
        body: body(UpdateCommunityGroupMemberRoleInput),
    },
    responses: {
        200: ok("Member role updated.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/groups/{slug}/members/{accountId}",
    tags: ["Groups"],
    summary: "Remove a member (owner/admin/moderator per hierarchy)",
    security: bearerAuth,
    request: { params: CommunityGroupMemberParams },
    responses: {
        200: ok("Member removed.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/members/{accountId}/ban",
    tags: ["Groups"],
    summary: "Ban a member from the group",
    security: bearerAuth,
    request: { params: CommunityGroupMemberParams },
    responses: {
        200: ok("Member banned.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/members/{accountId}/unban",
    tags: ["Groups"],
    summary: "Unban a member from the group",
    security: bearerAuth,
    request: { params: CommunityGroupMemberParams },
    responses: {
        200: ok("Member unbanned.", CommunityGroupDetailsData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}/invitable",
    tags: ["Groups"],
    summary: "Find people to invite to the group",
    security: bearerAuth,
    request: {
        params: CommunityGroupSlugParam,
        query: CommunityGroupInvitableQuery,
    },
    responses: {
        200: ok("People loaded.", CommunityGroupInvitableUsersData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/invites",
    tags: ["Groups"],
    summary: "Invite people to the group",
    security: bearerAuth,
    request: {
        params: CommunityGroupSlugParam,
        body: body(InviteCommunityGroupMembersInput),
    },
    responses: {
        201: ok("Invitations sent.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}/posts",
    tags: ["Groups"],
    summary: "List group posts",
    security: optionalAuth,
    request: {
        params: CommunityGroupSlugParam,
        query: CommunityGroupPostsQuery,
    },
    responses: {
        200: ok("Group posts loaded.", CommunityGroupPostsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts",
    tags: ["Groups"],
    summary: "Create a group post (active members only)",
    security: bearerAuth,
    request: {
        params: CommunityGroupSlugParam,
        body: body(CreateCommunityGroupPostInput),
    },
    responses: {
        201: ok("Post created.", z.object({ post: CommunityGroupPost })),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}/posts/{postId}",
    tags: ["Groups"],
    summary: "Get a single group post",
    security: optionalAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Post loaded.", z.object({ post: CommunityGroupPost })),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/groups/{slug}/posts/{postId}",
    tags: ["Groups"],
    summary: "Edit your own group post (active members only)",
    security: bearerAuth,
    request: {
        params: CommunityGroupPostParams,
        body: body(UpdateCommunityGroupPostInput),
    },
    responses: {
        200: ok("Post updated.", z.object({ post: CommunityGroupPost })),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/groups/{slug}/posts/{postId}",
    tags: ["Groups"],
    summary: "Delete a group post (author or moderator+)",
    security: bearerAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Post deleted.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/react",
    tags: ["Groups"],
    summary: "Toggle a like on a group post (active members only)",
    security: bearerAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Reaction updated.", CommunityGroupReactionData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/vote",
    tags: ["Groups"],
    summary: "Set, change or remove your vote on a group post (active members only)",
    security: bearerAuth,
    request: {
        params: CommunityGroupPostParams,
        body: body(VoteInput),
    },
    responses: {
        200: ok("Vote updated.", CommunityGroupVoteData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/approve",
    tags: ["Groups"],
    summary: "Approve a pending group post (owner/admin/moderator)",
    security: bearerAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Post approved.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/reject",
    tags: ["Groups"],
    summary: "Reject a pending group post (owner/admin/moderator)",
    security: bearerAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Post rejected.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/pin",
    tags: ["Groups"],
    summary: "Pin or unpin a group post (owner/admin/moderator)",
    security: bearerAuth,
    request: {
        params: CommunityGroupPostParams,
        body: body(PinCommunityGroupPostInput),
    },
    responses: {
        200: ok("Post pin updated.", CommunityGroupMutationData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/groups/{slug}/posts/{postId}/comments",
    tags: ["Groups"],
    summary: "List comments on a group post",
    security: optionalAuth,
    request: { params: CommunityGroupPostParams },
    responses: {
        200: ok("Comments loaded.", CommunityGroupCommentsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/comments",
    tags: ["Groups"],
    summary: "Comment on a group post (active members only)",
    security: bearerAuth,
    request: {
        params: CommunityGroupPostParams,
        body: body(CreateCommunityGroupCommentInput),
    },
    responses: {
        201: ok("Comment created.", z.object({ comment: CommunityGroupComment })),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/groups/{slug}/posts/{postId}/comments/{commentId}",
    tags: ["Groups"],
    summary: "Edit a group comment (author only)",
    security: bearerAuth,
    request: {
        params: CommunityGroupCommentParams,
        body: body(UpdateCommunityGroupCommentInput),
    },
    responses: {
        200: ok("Comment updated.", z.object({ comment: CommunityGroupComment })),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/groups/{slug}/posts/{postId}/comments/{commentId}/react",
    tags: ["Groups"],
    summary: "Toggle a like on a group comment (active members only)",
    security: bearerAuth,
    request: { params: CommunityGroupCommentParams },
    responses: {
        200: ok("Comment reaction updated.", CommunityGroupCommentReactionData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/groups/{slug}/posts/{postId}/comments/{commentId}",
    tags: ["Groups"],
    summary: "Delete a group comment (author or moderator+)",
    security: bearerAuth,
    request: { params: CommunityGroupCommentParams },
    responses: {
        200: ok("Comment deleted.", CommunityGroupMutationData),
        ...errors,
    },
});

/* ============================================================
 * DEDICATED PAID GROUPS
 * ============================================================ */

registry.registerPath({ method: "post", path: "/anyblog/groups/paid", tags: ["Groups"], summary: "Create a one-time paid group and locked Discuss room", security: bearerAuth, request: { body: { content: json(CreatePaidGroupInput) } }, responses: { 201: ok("Paid group created.", z.object({ groupId: z.string(), slug: z.string(), shareUrl: z.string(), roomId: z.string() })), ...errors } });
registry.registerPath({ method: "get", path: "/anyblog/groups/public/{slugOrId}", tags: ["Groups"], summary: "Load safe public paid-group preview and optional membership status", security: optionalAuth, request: { params: z.object({ slugOrId: z.string() }) }, responses: { 200: ok("Paid group preview loaded.", z.object({ id: z.string(), name: z.string(), currentPriceBdt: z.number(), previewVideos: z.array(z.object({ id: z.string(), title: z.string() })), membershipStatus: z.enum(["none", "active", "revoked", "owner"]) })), ...errors } });
registry.registerPath({ method: "post", path: "/anyblog/groups/paid/{groupId}/checkout", tags: ["Groups"], summary: "Snapshot current price and create pending bKash checkout", security: bearerAuth, request: { params: PaidGroupIdParams, body: { content: json(PaidGroupCheckoutInput) } }, responses: { 201: ok("Checkout prepared.", z.object({ paymentId: z.string(), expectedAmountBdt: z.number(), provider: z.literal("bkash"), providerReady: z.boolean() })), ...errors } });
registry.registerPath({ method: "patch", path: "/anyblog/groups/paid/{groupId}/price", tags: ["Groups"], summary: "Update paid-group price for future checkouts", security: bearerAuth, request: { params: PaidGroupIdParams, body: { content: json(PaidGroupPriceInput) } }, responses: { 200: ok("Paid group price updated.", z.object({ id: z.string(), priceBdt: z.number().nullable() })), ...errors } });
registry.registerPath({ method: "get", path: "/anyblog/groups/paid/wallet", tags: ["Groups"], summary: "Read creator wallet balances and recent ledger entries", security: bearerAuth, responses: { 200: ok("Creator wallet loaded.", z.object({ pendingBalanceBdt: z.number(), availableBalanceBdt: z.number(), entries: z.array(z.unknown()) })), ...errors } });
registry.registerPath({ method: "get", path: "/anyblog/groups/paid/{groupId}/content", tags: ["Groups"], summary: "Read paid playlist metadata for active members", security: bearerAuth, request: { params: PaidGroupIdParams }, responses: { 200: ok("Paid group content loaded.", z.object({ playlists: z.array(z.unknown()), watermark: z.string() })), ...errors } });
registry.registerPath({ method: "get", path: "/anyblog/groups/paid/{groupId}/videos/{videoId}/stream", tags: ["Groups"], summary: "Get short-lived protected video stream URL", security: optionalAuth, request: { params: PaidGroupVideoParams }, responses: { 200: ok("Video stream signed.", z.object({ url: z.string().url(), expiresInSeconds: z.number() })), ...errors } });
registry.registerPath({ method: "post", path: "/anyblog/groups/paid/{groupId}/members/{accountId}/revoke", tags: ["Groups"], summary: "Revoke membership and remove access to the linked Discuss room", security: bearerAuth, request: { params: PaidGroupMemberParams, body: { content: json(PaidGroupRevokeInput) } }, responses: { 200: ok("Paid access revoked.", z.object({ groupId: z.string(), accountId: z.string(), revoked: z.boolean() })), ...errors } });

/* ============================================================
 * REELS
 * ============================================================ */

registry.registerPath({
    method: "get",
    path: "/anyblog/reels",
    tags: ["Reels"],
    summary: "Get the reels feed",
    description:
        "Sort modes: for you, new, top, following. Filter by author username or saved=true.",
    security: optionalAuth,
    request: { query: ReelListQuery },
    responses: {
        200: ok("Reels loaded.", ReelListData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/reels/video-library",
    tags: ["Reels"],
    summary: "List videos the viewer already published on the site",
    security: bearerAuth,
    responses: {
        200: ok(
            "Video library loaded.",
            z.object({
                videos: z.array(
                    z.object({
                        id: z.string(),
                        title: z.string(),
                        videoUrl: z.string().url(),
                        source: z.enum(["post", "group"]),
                    }),
                ),
            }),
        ),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/reels/{id}",
    tags: ["Reels"],
    summary: "Get a reel by ID",
    security: optionalAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Reel loaded.", ReelData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels",
    tags: ["Reels"],
    summary: "Create a reel from an uploaded or existing site video",
    security: bearerAuth,
    request: { body: body(CreateReelInput) },
    responses: {
        201: ok("Reel created.", ReelData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/reels/{id}",
    tags: ["Reels"],
    summary: "Update a reel caption or visibility",
    security: bearerAuth,
    request: { params: ReelIdParam, body: body(UpdateReelInput) },
    responses: {
        200: ok("Reel updated.", ReelData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/reels",
    tags: ["Reels"],
    summary: "Remove all of your own reels",
    description:
        "Deletes every reel owned by the signed-in account. Videos uploaded only for reels are removed from Cloudinary; videos reused from posts are kept.",
    security: bearerAuth,
    responses: {
        200: ok("All reels removed.", ReelBulkDeleteData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/reels/{id}",
    tags: ["Reels"],
    summary: "Delete your own reel",
    security: bearerAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Reel deleted."),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/react",
    tags: ["Reels"],
    summary: "Toggle a like on a reel",
    security: bearerAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Reaction updated.", ReelReactionData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/save",
    tags: ["Reels"],
    summary: "Toggle saving a reel",
    security: bearerAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Save updated.", ReelSaveData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/view",
    tags: ["Reels"],
    summary: "Record a view for a reel",
    security: optionalAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("View recorded.", ReelViewData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/share",
    tags: ["Reels"],
    summary: "Record a share for a reel",
    security: optionalAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Share recorded.", ReelShareData),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/reels/{id}/comments",
    tags: ["Reels"],
    summary: "List comments on a reel",
    security: optionalAuth,
    request: { params: ReelIdParam },
    responses: {
        200: ok("Comments loaded.", ReelCommentsData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/comments",
    tags: ["Reels"],
    summary: "Comment on a reel",
    security: bearerAuth,
    request: {
        params: ReelIdParam,
        body: body(ReelCommentInput),
    },
    responses: {
        201: ok("Comment created.", z.object({ comment: ReelComment })),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/reels/{id}/comments/{commentId}",
    tags: ["Reels"],
    summary: "Edit your own reel comment",
    security: bearerAuth,
    request: {
        params: ReelCommentParams,
        body: body(ReelCommentUpdateInput),
    },
    responses: {
        200: ok("Comment updated.", z.object({ comment: ReelComment })),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/reels/{id}/comments/{commentId}",
    tags: ["Reels"],
    summary: "Delete a reel comment",
    security: bearerAuth,
    request: { params: ReelCommentParams },
    responses: {
        200: ok("Comment deleted."),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/reels/{id}/comments/{commentId}/react",
    tags: ["Reels"],
    summary: "Toggle a like on a reel comment",
    security: bearerAuth,
    request: { params: ReelCommentParams },
    responses: {
        200: ok("Comment reaction updated.", ReelCommentReactionData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/me",
    tags: ["Auth"],
    summary: "Delete the signed-in account",
    description: "Requires the account password. Cascades account data and queues owned media cleanup.",
    security: bearerAuth,
    request: { body: body(DeleteAccountInput) },
    responses: {
        200: ok(
            "Account deleted.",
            z.object({
                deleted: z.boolean(),
                postsRemoved: z.number().int(),
            }),
        ),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/sessions",
    tags: ["Auth"],
    summary: "List active sessions for the signed-in account",
    security: bearerAuth,
    responses: {
        200: ok("Sessions loaded.", SessionListData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/sessions",
    tags: ["Auth"],
    summary: "Revoke sessions (keeps the current session by default)",
    security: bearerAuth,
    request: { query: RevokeSessionsQuery },
    responses: {
        200: ok("Sessions revoked.", RevokeSessionsData),
        ...errors,
    },
});

registry.registerPath({
    method: "delete",
    path: "/anyblog/sessions/{id}",
    tags: ["Auth"],
    summary: "Revoke one session owned by the signed-in account",
    security: bearerAuth,
    request: { params: IdParam },
    responses: {
        200: ok("Session revoked.", z.object({ id: z.string().uuid() })),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/discuss/ws-ticket",
    tags: ["Discuss"],
    summary: "Issue a short-lived WebSocket ticket",
    description: "Use the returned ticket as `?ticket=` when upgrading to /anyblog/discuss/ws. Tickets expire after 60 seconds.",
    security: bearerAuth,
    responses: {
        200: ok("WebSocket ticket issued.", WsTicketData),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/moderation/reports",
    tags: ["Moderation"],
    summary: "Report content or a user",
    security: bearerAuth,
    request: { body: body(CreateReportInput) },
    responses: {
        201: ok(
            "Report submitted.",
            z.object({ report: ContentReport }),
        ),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/moderation/reports",
    tags: ["Moderation"],
    summary: "List content reports (moderator/admin)",
    security: bearerAuth,
    request: { query: ReportListQuery },
    responses: {
        200: ok("Reports loaded.", ContentReportListData),
        ...errors,
    },
});

registry.registerPath({
    method: "patch",
    path: "/anyblog/moderation/reports/{id}",
    tags: ["Moderation"],
    summary: "Update a report status (moderator/admin)",
    security: bearerAuth,
    request: {
        params: IdParam,
        body: body(UpdateReportInput),
    },
    responses: {
        200: ok(
            "Report updated.",
            z.object({ report: ContentReport }),
        ),
        ...errors,
    },
});

registry.registerPath({
    method: "post",
    path: "/anyblog/moderation/actions",
    tags: ["Moderation"],
    summary: "Apply a moderation action (moderator/admin)",
    description: "Remove reported content or suspend/unsuspend a user. Suspension revokes sessions and disconnects active WebSocket connections.",
    security: bearerAuth,
    request: { body: body(ModerationActionInput) },
    responses: {
        201: ok(
            "Moderation action applied.",
            z.object({ action: ModerationAction }),
        ),
        ...errors,
    },
});

registry.registerPath({
    method: "get",
    path: "/anyblog/moderation/audit-logs",
    tags: ["Moderation"],
    summary: "List audit logs (moderator/admin)",
    security: bearerAuth,
    request: {
        query: z.object({
            limit: z.coerce.number().int().min(1).max(100).optional(),
            offset: z.coerce.number().int().min(0).max(10000).optional(),
        }),
    },
    responses: {
        200: ok("Audit logs loaded.", AuditLogListData),
        ...errors,
    },
});

const generator = new OpenApiGeneratorV31(registry.definitions);

export const openApiDocument = generator.generateDocument({
    openapi: "3.1.0",
    info: {
        title: "AnyBlog API",
        version: "1.0.0",
        description: "REST API for the AnyBlog community platform.",
    },
    servers: [{ url: "/" }],
    tags: [
        { name: "Health" },
        { name: "Auth" },
        { name: "Profile" },
        { name: "Users" },
        { name: "Posts" },
        { name: "Comments" },
        { name: "Reactions" },
        { name: "Follows" },
        { name: "Blocks" },
        { name: "Discuss" },
        { name: "Groups" },
        { name: "Reels" },
        { name: "Notifications" },
        { name: "Moderation" },
        { name: "Search" },
        { name: "Uploads" },
    ],
});
