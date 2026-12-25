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
import { z } from "zod";
import VerifySession, {
    optionalSession,
} from "../controllers/auth/verifySession/verifySession.ts";
import GroupsController from "../controllers/groups/groups.controller.ts";
import { contentLimiter, searchLimiter } from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    CommunityGroupCommentParams,
    CommunityGroupInvitableQuery,
    CommunityGroupInviteParams,
    CommunityGroupListQuery,
    CommunityGroupMemberParams,
    CommunityGroupMembersQuery,
    CommunityGroupPostParams,
    CommunityGroupPostsQuery,
    CommunityGroupSlugParam,
    CreatePaidGroupInput,
    PaidGroupCheckoutInput,
    PaidGroupIdParams,
    PaidGroupMemberParams,
    PaidGroupPriceInput,
    PaidGroupRevokeInput,
    PaidGroupVideoParams,
    CreateCommunityGroupCommentInput,
    CreateCommunityGroupInput,
    CreateCommunityGroupPostInput,
    InviteCommunityGroupMembersInput,
    PinCommunityGroupPostInput,
    UpdateCommunityGroupCommentInput,
    UpdateCommunityGroupInput,
    UpdateCommunityGroupMemberRoleInput,
    UpdateCommunityGroupPostInput,
    VoteInput,
} from "../schemas/api.schemas.ts";

const router = Router();

router.get(
    "/public/:slugOrId",
    optionalSession,
    validate({
        params: z.object({ slugOrId: z.string().min(1).max(180) }),
    }),
    GroupsController.paidGroupPreview,
);
router.post(
    "/paid",
    VerifySession,
    contentLimiter,
    validate({ body: CreatePaidGroupInput }),
    GroupsController.createPaidGroup,
);
router.post(
    "/paid/:groupId/checkout",
    VerifySession,
    contentLimiter,
    validate({ params: PaidGroupIdParams, body: PaidGroupCheckoutInput }),
    GroupsController.initiatePaidCheckout,
);
router.patch(
    "/paid/:groupId/price",
    VerifySession,
    contentLimiter,
    validate({ params: PaidGroupIdParams, body: PaidGroupPriceInput }),
    GroupsController.updatePaidPrice,
);
router.get("/paid/wallet", VerifySession, GroupsController.paidWallet);
router.get(
    "/paid/:groupId/content",
    VerifySession,
    validate({ params: PaidGroupIdParams }),
    GroupsController.paidGroupContent,
);
router.get(
    "/paid/:groupId/videos/:videoId/stream",
    optionalSession,
    validate({ params: PaidGroupVideoParams }),
    GroupsController.paidVideoStream,
);
router.post(
    "/paid/:groupId/members/:accountId/revoke",
    VerifySession,
    contentLimiter,
    validate({ params: PaidGroupMemberParams, body: PaidGroupRevokeInput }),
    GroupsController.revokePaidMember,
);

router.get(
    "/",
    searchLimiter,
    optionalSession,
    validate({ query: CommunityGroupListQuery }),
    GroupsController.listGroups,
);

router.post(
    "/",
    VerifySession,
    contentLimiter,
    validate({ body: CreateCommunityGroupInput }),
    GroupsController.createGroup,
);

router.get(
    "/feed",
    optionalSession,
    validate({ query: CommunityGroupPostsQuery }),
    GroupsController.getPublicFeed,
);

router.get(
    "/invites",
    VerifySession,
    GroupsController.listMyInvites,
);

router.post(
    "/invites/:inviteId/accept",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupInviteParams }),
    GroupsController.acceptInvite,
);

router.post(
    "/invites/:inviteId/decline",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupInviteParams }),
    GroupsController.declineInvite,
);

router.get(
    "/:slug",
    optionalSession,
    validate({ params: CommunityGroupSlugParam }),
    GroupsController.getGroup,
);

router.patch(
    "/:slug",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupSlugParam,
        body: UpdateCommunityGroupInput,
    }),
    GroupsController.updateGroup,
);

router.delete(
    "/:slug",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupSlugParam }),
    GroupsController.deleteGroup,
);

router.post(
    "/:slug/join",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupSlugParam }),
    GroupsController.joinGroup,
);

router.post(
    "/:slug/leave",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupSlugParam }),
    GroupsController.leaveGroup,
);

router.get(
    "/:slug/members",
    optionalSession,
    validate({
        params: CommunityGroupSlugParam,
        query: CommunityGroupMembersQuery,
    }),
    GroupsController.listMembers,
);

router.post(
    "/:slug/members/:accountId/approve",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupMemberParams }),
    GroupsController.approveMember,
);

router.post(
    "/:slug/members/:accountId/reject",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupMemberParams }),
    GroupsController.rejectMember,
);

router.patch(
    "/:slug/members/:accountId",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupMemberParams,
        body: UpdateCommunityGroupMemberRoleInput,
    }),
    GroupsController.updateMemberRole,
);

router.delete(
    "/:slug/members/:accountId",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupMemberParams }),
    GroupsController.removeMember,
);

router.post(
    "/:slug/members/:accountId/ban",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupMemberParams }),
    GroupsController.banMember,
);

router.post(
    "/:slug/members/:accountId/unban",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupMemberParams }),
    GroupsController.unbanMember,
);

router.get(
    "/:slug/invitable",
    VerifySession,
    validate({
        params: CommunityGroupSlugParam,
        query: CommunityGroupInvitableQuery,
    }),
    GroupsController.listInvitable,
);

router.post(
    "/:slug/invites",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupSlugParam,
        body: InviteCommunityGroupMembersInput,
    }),
    GroupsController.createInvites,
);

router.get(
    "/:slug/posts",
    optionalSession,
    validate({
        params: CommunityGroupSlugParam,
        query: CommunityGroupPostsQuery,
    }),
    GroupsController.listPosts,
);

router.post(
    "/:slug/posts",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupSlugParam,
        body: CreateCommunityGroupPostInput,
    }),
    GroupsController.createPost,
);

router.get(
    "/:slug/posts/:postId",
    optionalSession,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.getPost,
);

router.patch(
    "/:slug/posts/:postId",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupPostParams,
        body: UpdateCommunityGroupPostInput,
    }),
    GroupsController.updatePost,
);

router.delete(
    "/:slug/posts/:postId",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.deletePost,
);

router.post(
    "/:slug/posts/:postId/react",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.toggleReaction,
);

router.post(
    "/:slug/posts/:postId/vote",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupPostParams,
        body: VoteInput,
    }),
    GroupsController.votePost,
);

router.post(
    "/:slug/posts/:postId/approve",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.approvePost,
);

router.post(
    "/:slug/posts/:postId/reject",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.rejectPost,
);

router.post(
    "/:slug/posts/:postId/pin",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupPostParams,
        body: PinCommunityGroupPostInput,
    }),
    GroupsController.pinPost,
);

router.get(
    "/:slug/posts/:postId/comments",
    optionalSession,
    validate({ params: CommunityGroupPostParams }),
    GroupsController.listComments,
);

router.post(
    "/:slug/posts/:postId/comments",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupPostParams,
        body: CreateCommunityGroupCommentInput,
    }),
    GroupsController.createComment,
);

router.patch(
    "/:slug/posts/:postId/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({
        params: CommunityGroupCommentParams,
        body: UpdateCommunityGroupCommentInput,
    }),
    GroupsController.updateComment,
);

router.post(
    "/:slug/posts/:postId/comments/:commentId/react",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupCommentParams }),
    GroupsController.toggleCommentReaction,
);

router.delete(
    "/:slug/posts/:postId/comments/:commentId",
    VerifySession,
    contentLimiter,
    validate({ params: CommunityGroupCommentParams }),
    GroupsController.deleteComment,
);

export default router;
