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
import GroupsService from "./groups.service.ts";
import { paidGroupsService } from "./paid-groups.service.ts";

const viewerIdOf = (req: Request): string | undefined =>
    (req as any).account?.id as string | undefined;

const requireViewer = (req: Request): string => {
    const accountId = viewerIdOf(req);
    if (!accountId) throw new AppError("Unauthorized.", 401);
    return accountId;
};

class GroupsController {
    public createPaidGroup = asyncHandler(
        async (req: Request, res: Response) => {
            const data = await paidGroupsService.create(
                requireViewer(req),
                req.body,
            );
            return res.status(201).json({
                success: true,
                message: "Paid group created",
                data,
            });
        },
    );

    public paidGroupPreview = asyncHandler(
        async (req: Request, res: Response) => {
            const data = await paidGroupsService.preview(
                String(req.params.slugOrId),
                viewerIdOf(req),
            );
            return res.status(200).json({
                success: true,
                message: "Paid group preview loaded",
                data,
            });
        },
    );

    public initiatePaidCheckout = asyncHandler(
        async (req: Request, res: Response) => {
            const data = await paidGroupsService.initiateCheckout(
                requireViewer(req),
                String(req.params.groupId),
                String(req.body?.phoneNumber ?? ""),
            );
            return res.status(201).json({
                success: true,
                message: "Checkout prepared",
                data,
            });
        },
    );

    public updatePaidPrice = asyncHandler(
        async (req: Request, res: Response) => {
            const data = await paidGroupsService.updatePrice(
                requireViewer(req),
                String(req.params.groupId),
                Number(req.body?.priceBdt),
            );
            return res.status(200).json({
                success: true,
                message: "Paid group price updated",
                data,
            });
        },
    );

    public paidWallet = asyncHandler(async (req: Request, res: Response) => {
        const data = await paidGroupsService.wallet(requireViewer(req));
        return res.status(200).json({
            success: true,
            message: "Creator wallet loaded",
            data,
        });
    });

    public paidVideoStream = asyncHandler(async (req: Request, res: Response) => {
        const data = await paidGroupsService.stream(
            viewerIdOf(req),
            String(req.params.groupId),
            String(req.params.videoId),
        );
        return res.status(200).json({
            success: true,
            message: "Video stream signed",
            data,
        });
    });

    public paidGroupContent = asyncHandler(async (req: Request, res: Response) => {
        const data = await paidGroupsService.content(
            requireViewer(req),
            String(req.params.groupId),
        );
        return res.status(200).json({
            success: true,
            message: "Paid group content loaded",
            data,
        });
    });

    public revokePaidMember = asyncHandler(async (req: Request, res: Response) => {
        const data = await paidGroupsService.revoke(
            requireViewer(req),
            String(req.params.groupId),
            String(req.params.accountId),
            String(req.body?.reason ?? "Access revoked"),
        );
        return res.status(200).json({
            success: true,
            message: "Paid access revoked",
            data,
        });
    });

    public listGroups = asyncHandler(async (req: Request, res: Response) => {
        const query = req.query as {
            q?: string;
            scope?: "all" | "mine";
            limit?: number;
            offset?: number;
        };
        const data = await GroupsService.listGroups(viewerIdOf(req), query);
        return res.status(200).json({
            success: true,
            message: "Groups loaded",
            data,
        });
    });

    public createGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.createGroup(accountId, req.body);
        return res.status(201).json({
            success: true,
            message: "Group created",
            data: { group },
        });
    });

    public getGroup = asyncHandler(async (req: Request, res: Response) => {
        const group = await GroupsService.getGroup(
            String(req.params.slug),
            viewerIdOf(req),
        );
        return res.status(200).json({
            success: true,
            message: "Group loaded",
            data: { group },
        });
    });

    public updateGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.updateGroup(
            String(req.params.slug),
            accountId,
            req.body,
        );
        return res.status(200).json({
            success: true,
            message: "Group updated",
            data: { group },
        });
    });

    public deleteGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.deleteGroup(
            String(req.params.slug),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Group deleted",
            data,
        });
    });

    public joinGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.joinGroup(
            String(req.params.slug),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message:
                group.membershipStatus === "pending"
                    ? "Join request sent"
                    : "Group joined",
            data: { group },
        });
    });

    public leaveGroup = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.leaveGroup(
            String(req.params.slug),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Left the group",
            data: { group },
        });
    });

    public listMembers = asyncHandler(async (req: Request, res: Response) => {
        const query = req.query as {
            status?: "active" | "pending" | "banned";
            q?: string;
        };
        const data = await GroupsService.listMembers(
            String(req.params.slug),
            viewerIdOf(req),
            query,
        );
        return res.status(200).json({
            success: true,
            message: "Group members loaded",
            data,
        });
    });

    public approveMember = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.approveMember(
            String(req.params.slug),
            accountId,
            String(req.params.accountId),
        );
        return res.status(200).json({
            success: true,
            message: "Join request approved",
            data: { group },
        });
    });

    public rejectMember = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.rejectMember(
            String(req.params.slug),
            accountId,
            String(req.params.accountId),
        );
        return res.status(200).json({
            success: true,
            message: "Join request rejected",
            data: { group },
        });
    });

    public updateMemberRole = asyncHandler(
        async (req: Request, res: Response) => {
            const accountId = requireViewer(req);
            const group = await GroupsService.updateMemberRole(
                String(req.params.slug),
                accountId,
                String(req.params.accountId),
                (req.body as { role: "admin" | "moderator" | "member" }).role,
            );
            return res.status(200).json({
                success: true,
                message: "Member role updated",
                data: { group },
            });
        },
    );

    public removeMember = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.removeMember(
            String(req.params.slug),
            accountId,
            String(req.params.accountId),
        );
        return res.status(200).json({
            success: true,
            message: "Member removed",
            data: { group },
        });
    });

    public banMember = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.banMember(
            String(req.params.slug),
            accountId,
            String(req.params.accountId),
        );
        return res.status(200).json({
            success: true,
            message: "Member banned",
            data: { group },
        });
    });

    public unbanMember = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const group = await GroupsService.unbanMember(
            String(req.params.slug),
            accountId,
            String(req.params.accountId),
        );
        return res.status(200).json({
            success: true,
            message: "Member unbanned",
            data: { group },
        });
    });

    public listInvitable = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const query = req.query as { q?: string };
        const data = await GroupsService.listInvitable(
            String(req.params.slug),
            accountId,
            query,
        );
        return res.status(200).json({
            success: true,
            message: "People loaded",
            data,
        });
    });

    public createInvites = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.createInvites(
            String(req.params.slug),
            accountId,
            (req.body as { accountIds: string[] }).accountIds,
        );
        return res.status(201).json({
            success: true,
            message:
                data.invitedCount > 0
                    ? "Invitations sent"
                    : "No new invitations were sent",
            data,
        });
    });

    public listMyInvites = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.listMyInvites(accountId);
        return res.status(200).json({
            success: true,
            message: "Invitations loaded",
            data,
        });
    });

    public acceptInvite = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.respondToInvite(
            String(req.params.inviteId),
            accountId,
            "accept",
        );
        return res.status(200).json({
            success: true,
            message: "Invitation accepted",
            data,
        });
    });

    public declineInvite = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.respondToInvite(
            String(req.params.inviteId),
            accountId,
            "decline",
        );
        return res.status(200).json({
            success: true,
            message: "Invitation declined",
            data,
        });
    });

    public getPublicFeed = asyncHandler(async (req: Request, res: Response) => {
        const query = req.query as { limit?: number; offset?: number };
        const data = await GroupsService.listPublicFeed(viewerIdOf(req), query);
        return res.status(200).json({
            success: true,
            message: "Public group posts loaded",
            data,
        });
    });

    public listPosts = asyncHandler(async (req: Request, res: Response) => {
        const query = req.query as { limit?: number; offset?: number };
        const data = await GroupsService.listPosts(
            String(req.params.slug),
            viewerIdOf(req),
            query,
        );
        return res.status(200).json({
            success: true,
            message: "Group posts loaded",
            data,
        });
    });

    public getPost = asyncHandler(async (req: Request, res: Response) => {
        const post = await GroupsService.getPost(
            String(req.params.slug),
            String(req.params.postId),
            viewerIdOf(req),
        );
        return res.status(200).json({
            success: true,
            message: "Post loaded",
            data: { post },
        });
    });

    public createPost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const post = await GroupsService.createPost(
            String(req.params.slug),
            accountId,
            req.body,
        );
        return res.status(201).json({
            success: true,
            message: "Post created",
            data: { post },
        });
    });

    public updatePost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const post = await GroupsService.updatePost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
            req.body,
        );
        return res.status(200).json({
            success: true,
            message: "Post updated",
            data: { post },
        });
    });

    public deletePost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.deletePost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Post deleted",
            data,
        });
    });

    public approvePost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.approvePost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Post approved",
            data,
        });
    });

    public rejectPost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.rejectPost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Post rejected",
            data,
        });
    });

    public pinPost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.pinPost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
            Boolean((req.body as { pinned: boolean }).pinned),
        );
        return res.status(200).json({
            success: true,
            message: data.isPinned ? "Post pinned" : "Post unpinned",
            data,
        });
    });

    public toggleReaction = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.toggleReaction(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: data.liked ? "Post liked" : "Like removed",
            data,
        });
    });

    public votePost = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const direction = (req.body as { direction?: unknown })?.direction;
        if (direction !== "upvote" && direction !== "downvote") {
            throw new AppError(
                "Vote direction must be upvote or downvote.",
                400,
            );
        }
        const data = await GroupsService.votePost(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
            direction,
        );
        return res.status(200).json({
            success: true,
            message: data.myVote ? "Vote recorded" : "Vote removed",
            data,
        });
    });

    public listComments = asyncHandler(async (req: Request, res: Response) => {
        const data = await GroupsService.listComments(
            String(req.params.slug),
            String(req.params.postId),
            viewerIdOf(req),
        );
        return res.status(200).json({
            success: true,
            message: "Comments loaded",
            data,
        });
    });

    public createComment = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const comment = await GroupsService.createComment(
            String(req.params.slug),
            String(req.params.postId),
            accountId,
            req.body,
        );
        return res.status(201).json({
            success: true,
            message: "Comment created",
            data: { comment },
        });
    });

    public updateComment = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const comment = await GroupsService.updateComment(
            String(req.params.slug),
            String(req.params.postId),
            String(req.params.commentId),
            accountId,
            req.body,
        );
        return res.status(200).json({
            success: true,
            message: "Comment updated",
            data: { comment },
        });
    });

    public toggleCommentReaction = asyncHandler(
        async (req: Request, res: Response) => {
            const accountId = requireViewer(req);
            const data = await GroupsService.toggleCommentReaction(
                String(req.params.slug),
                String(req.params.postId),
                String(req.params.commentId),
                accountId,
            );
            return res.status(200).json({
                success: true,
                message: data.liked ? "Comment liked" : "Like removed",
                data,
            });
        },
    );

    public deleteComment = asyncHandler(async (req: Request, res: Response) => {
        const accountId = requireViewer(req);
        const data = await GroupsService.deleteComment(
            String(req.params.slug),
            String(req.params.postId),
            String(req.params.commentId),
            accountId,
        );
        return res.status(200).json({
            success: true,
            message: "Comment deleted",
            data,
        });
    });
}

export default new GroupsController();
