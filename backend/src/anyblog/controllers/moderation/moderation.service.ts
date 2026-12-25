import { and, desc, eq } from "drizzle-orm";

import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    auditLogs,
    comments,
    communityGroupPostComments,
    communityGroupPostMedia,
    communityGroupPosts,
    contentReports,
    discussMessages,
    media,
    moderationActions,
    posts,
    reelComments,
    reels,
    sessions,
    videos,
} from "../../models/schema.ts";
import { enqueueOutbox } from "../../jobs/store.ts";
import { invalidatePostServiceCaches } from "../post/post.cache.ts";
import { disconnectAccount } from "../discuss/discuss.ws.ts";
import { writeAuditLog } from "./audit.service.ts";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ModerationTargetType =
    | "post"
    | "comment"
    | "reel"
    | "reel_comment"
    | "discuss_message"
    | "group_post"
    | "group_comment"
    | "user";

export type ModerationActionType =
    | "remove_content"
    | "suspend_user"
    | "unsuspend_user";

export type CreateReportInput = {
    targetType: ModerationTargetType;
    targetId: string;
    reason: string;
    details?: string;
};

export type UpdateReportInput = {
    status: "reviewing" | "resolved" | "dismissed";
    resolutionNote?: string | null;
};

export type ApplyActionInput = {
    action: ModerationActionType;
    targetType: ModerationTargetType;
    targetId: string;
    reason?: string;
    reportId?: string;
};

async function targetExists(
    executor: Executor,
    targetType: ModerationTargetType,
    targetId: string,
): Promise<boolean> {
    let row: { id: string } | undefined;
    switch (targetType) {
        case "post":
            [row] = await executor
                .select({ id: posts.id })
                .from(posts)
                .where(eq(posts.id, targetId))
                .limit(1);
            break;
        case "comment":
            [row] = await executor
                .select({ id: comments.id })
                .from(comments)
                .where(eq(comments.id, targetId))
                .limit(1);
            break;
        case "reel":
            [row] = await executor
                .select({ id: reels.id })
                .from(reels)
                .where(eq(reels.id, targetId))
                .limit(1);
            break;
        case "reel_comment":
            [row] = await executor
                .select({ id: reelComments.id })
                .from(reelComments)
                .where(eq(reelComments.id, targetId))
                .limit(1);
            break;
        case "discuss_message":
            [row] = await executor
                .select({ id: discussMessages.id })
                .from(discussMessages)
                .where(eq(discussMessages.id, targetId))
                .limit(1);
            break;
        case "group_post":
            [row] = await executor
                .select({ id: communityGroupPosts.id })
                .from(communityGroupPosts)
                .where(eq(communityGroupPosts.id, targetId))
                .limit(1);
            break;
        case "group_comment":
            [row] = await executor
                .select({ id: communityGroupPostComments.id })
                .from(communityGroupPostComments)
                .where(eq(communityGroupPostComments.id, targetId))
                .limit(1);
            break;
        case "user":
            [row] = await executor
                .select({ id: accounts.id })
                .from(accounts)
                .where(eq(accounts.id, targetId))
                .limit(1);
            break;
    }
    return Boolean(row);
}

class ModerationService {
    public async createReport(reporterId: string, input: CreateReportInput) {
        if (input.targetType === "user" && input.targetId === reporterId) {
            throw new AppError("You cannot report yourself.", 400);
        }

        const exists = await targetExists(
            db,
            input.targetType,
            input.targetId,
        );
        if (!exists) {
            throw new AppError("Reported content not found.", 404);
        }

        const details = input.details?.trim() || null;
        try {
            return await db.transaction(async (tx) => {
                const [report] = await tx
                    .insert(contentReports)
                    .values({
                        reporterId,
                        targetType: input.targetType,
                        targetId: input.targetId,
                        reason: input.reason as typeof contentReports.$inferInsert.reason,
                        details,
                    })
                    .returning();
                await writeAuditLog(tx, {
                    actorId: reporterId,
                    action: "report.created",
                    entityType: "content_report",
                    entityId: report.id,
                    metadata: {
                        targetType: input.targetType,
                        targetId: input.targetId,
                        reason: input.reason,
                    },
                });
                return report;
            });
        } catch (error: any) {
            if (error?.code === "23505") {
                throw new AppError(
                    "You already reported this content.",
                    409,
                );
            }
            throw error;
        }
    }

    public async listReports(options: {
        status?: string;
        limit?: number;
        offset?: number;
    }) {
        const limit = Math.min(
            Math.max(Number(options.limit) || 50, 1),
            100,
        );
        const offset = Math.min(
            Math.max(Number(options.offset) || 0, 0),
            10_000,
        );
        const conditions = options.status
            ? [eq(contentReports.status, options.status as any)]
            : [];
        const rows = await db
            .select()
            .from(contentReports)
            .where(conditions.length ? and(...conditions) : undefined)
            .orderBy(desc(contentReports.createdAt))
            .limit(limit + 1)
            .offset(offset);
        const hasMore = rows.length > limit;
        return {
            reports: hasMore ? rows.slice(0, limit) : rows,
            hasMore,
        };
    }

    public async updateReport(
        reportId: string,
        moderatorId: string,
        input: UpdateReportInput,
    ) {
        const now = new Date();
        return db.transaction(async (tx) => {
            const [updated] = await tx
                .update(contentReports)
                .set({
                    status: input.status,
                    resolutionNote:
                        input.resolutionNote === undefined
                            ? undefined
                            : input.resolutionNote?.trim() || null,
                    reviewedById: moderatorId,
                    reviewedAt: now,
                    updatedAt: now,
                })
                .where(eq(contentReports.id, reportId))
                .returning();
            if (!updated) throw new AppError("Report not found.", 404);
            await writeAuditLog(tx, {
                actorId: moderatorId,
                action: `report.${input.status}`,
                entityType: "content_report",
                entityId: reportId,
                metadata: {
                    resolutionNote: updated.resolutionNote ?? null,
                },
            });
            return updated;
        });
    }

    public async applyAction(
        moderatorId: string,
        actorRole: "user" | "moderator" | "admin",
        input: ApplyActionInput,
    ) {
        const reason = input.reason?.trim() || null;
        if (input.action === "remove_content" && input.targetType === "user") {
            throw new AppError("Use suspend_user for user targets.", 400);
        }
        if (
            input.action !== "remove_content" &&
            input.targetType !== "user"
        ) {
            throw new AppError("User actions require targetType 'user'.", 400);
        }
        if (input.action === "suspend_user" && !reason) {
            throw new AppError("A reason is required to suspend a user.", 400);
        }

        let invalidatePostCache = false;
        let disconnectAccountId: string | null = null;

        const result = await db.transaction(async (tx) => {
            const now = new Date();

            if (input.action === "remove_content") {
                const exists = await targetExists(
                    tx,
                    input.targetType,
                    input.targetId,
                );
                if (!exists) {
                    throw new AppError("Reported content not found.", 404);
                }

                switch (input.targetType) {
                    case "post": {
                        const [post] = await tx
                            .select({ authorId: posts.authorId })
                            .from(posts)
                            .where(eq(posts.id, input.targetId))
                            .limit(1);
                        const [postMedia, postVideos] = await Promise.all([
                            tx
                                .select({ url: media.url })
                                .from(media)
                                .where(eq(media.postId, input.targetId)),
                            tx
                                .select({ url: videos.url })
                                .from(videos)
                                .where(eq(videos.postId, input.targetId)),
                        ]);
                        await tx
                            .delete(posts)
                            .where(eq(posts.id, input.targetId));
                        const urls = [
                            ...new Set([
                                ...postMedia.map((row) => row.url),
                                ...postVideos.map((row) => row.url),
                            ]),
                        ];
                        if (post && urls.length > 0) {
                            await enqueueOutbox(
                                tx,
                                "media.deleteCloudinary",
                                { urls, ownerId: post.authorId },
                            );
                        }
                        invalidatePostCache = true;
                        break;
                    }
                    case "comment": {
                        await tx
                            .delete(comments)
                            .where(eq(comments.id, input.targetId));
                        invalidatePostCache = true;
                        break;
                    }
                    case "reel": {
                        const [reel] = await tx
                            .select({
                                authorId: reels.authorId,
                                videoUrl: reels.videoUrl,
                                thumbnailUrl: reels.thumbnailUrl,
                                reuseVideo: reels.reuseVideo,
                            })
                            .from(reels)
                            .where(eq(reels.id, input.targetId))
                            .limit(1);
                        await tx
                            .delete(reels)
                            .where(eq(reels.id, input.targetId));
                        const urls = reel
                            ? [
                                  ...(reel.reuseVideo
                                      ? []
                                      : [reel.videoUrl]),
                                  ...(reel.thumbnailUrl
                                      ? [reel.thumbnailUrl]
                                      : []),
                              ].filter(Boolean)
                            : [];
                        if (reel && urls.length > 0) {
                            await enqueueOutbox(
                                tx,
                                "media.deleteCloudinary",
                                { urls, ownerId: reel.authorId },
                            );
                        }
                        break;
                    }
                    case "reel_comment": {
                        await tx
                            .delete(reelComments)
                            .where(eq(reelComments.id, input.targetId));
                        break;
                    }
                    case "discuss_message": {
                        const [message] = await tx
                            .select({
                                senderId: discussMessages.senderId,
                                mediaUrl: discussMessages.mediaUrl,
                            })
                            .from(discussMessages)
                            .where(eq(discussMessages.id, input.targetId))
                            .limit(1);
                        await tx
                            .delete(discussMessages)
                            .where(eq(discussMessages.id, input.targetId));
                        if (message?.mediaUrl) {
                            await enqueueOutbox(
                                tx,
                                "media.deleteCloudinary",
                                {
                                    urls: [message.mediaUrl],
                                    ownerId: message.senderId,
                                },
                            );
                        }
                        break;
                    }
                    case "group_post": {
                        const [post] = await tx
                            .select({
                                authorId: communityGroupPosts.authorId,
                                videoUrl: communityGroupPosts.videoUrl,
                            })
                            .from(communityGroupPosts)
                            .where(
                                eq(communityGroupPosts.id, input.targetId),
                            )
                            .limit(1);
                        const postMedia = await tx
                            .select({ url: communityGroupPostMedia.url })
                            .from(communityGroupPostMedia)
                            .where(
                                eq(
                                    communityGroupPostMedia.postId,
                                    input.targetId,
                                ),
                            );
                        await tx
                            .delete(communityGroupPosts)
                            .where(
                                eq(communityGroupPosts.id, input.targetId),
                            );
                        const urls = [
                            ...new Set([
                                ...postMedia.map((row) => row.url),
                                ...(post?.videoUrl ? [post.videoUrl] : []),
                            ]),
                        ].filter(Boolean);
                        if (post && urls.length > 0) {
                            await enqueueOutbox(
                                tx,
                                "media.deleteCloudinary",
                                { urls, ownerId: post.authorId },
                            );
                        }
                        invalidatePostCache = true;
                        break;
                    }
                    case "group_comment": {
                        await tx
                            .delete(communityGroupPostComments)
                            .where(
                                eq(
                                    communityGroupPostComments.id,
                                    input.targetId,
                                ),
                            );
                        invalidatePostCache = true;
                        break;
                    }
                    default:
                        throw new AppError("Unsupported report target.", 400);
                }
            } else {
                const [target] = await tx
                    .select({ id: accounts.id, role: accounts.role })
                    .from(accounts)
                    .where(eq(accounts.id, input.targetId))
                    .limit(1);
                if (!target) throw new AppError("User not found.", 404);
                if (target.id === moderatorId) {
                    throw new AppError(
                        "You cannot moderate your own account.",
                        400,
                    );
                }
                if (target.role !== "user" && actorRole !== "admin") {
                    throw new AppError(
                        "Only admins can moderate staff accounts.",
                        403,
                    );
                }

                if (input.action === "suspend_user") {
                    await tx
                        .update(accounts)
                        .set({
                            suspendedAt: now,
                            suspensionReason: reason,
                            updatedAt: now,
                        })
                        .where(eq(accounts.id, input.targetId));
                    await tx
                        .delete(sessions)
                        .where(eq(sessions.accountId, input.targetId));
                    disconnectAccountId = input.targetId;
                } else {
                    await tx
                        .update(accounts)
                        .set({
                            suspendedAt: null,
                            suspensionReason: null,
                            updatedAt: now,
                        })
                        .where(eq(accounts.id, input.targetId));
                }
            }

            if (input.reportId) {
                const [report] = await tx
                    .update(contentReports)
                    .set({
                        status: "resolved",
                        resolutionNote:
                            reason ?? "Moderation action taken.",
                        reviewedById: moderatorId,
                        reviewedAt: now,
                        updatedAt: now,
                    })
                    .where(eq(contentReports.id, input.reportId))
                    .returning({ id: contentReports.id });
                if (!report) throw new AppError("Report not found.", 404);
            }

            const [action] = await tx
                .insert(moderationActions)
                .values({
                    moderatorId,
                    action: input.action,
                    targetType: input.targetType,
                    targetId: input.targetId,
                    reason,
                    reportId: input.reportId ?? null,
                    metadata: {},
                })
                .returning();

            await writeAuditLog(tx, {
                actorId: moderatorId,
                action: `moderation.${input.action}`,
                entityType: input.targetType,
                entityId: input.targetId,
                metadata: {
                    reason,
                    reportId: input.reportId ?? null,
                    moderationActionId: action.id,
                },
            });

            return action;
        });

        if (invalidatePostCache) {
            await invalidatePostServiceCaches();
        }
        if (disconnectAccountId) {
            disconnectAccount(disconnectAccountId);
        }
        return result;
    }

    public async listAuditLogs(options: {
        limit?: number;
        offset?: number;
    }) {
        const limit = Math.min(
            Math.max(Number(options.limit) || 50, 1),
            100,
        );
        const offset = Math.min(
            Math.max(Number(options.offset) || 0, 0),
            10_000,
        );
        const rows = await db
            .select()
            .from(auditLogs)
            .orderBy(desc(auditLogs.createdAt))
            .limit(limit + 1)
            .offset(offset);
        const hasMore = rows.length > limit;
        return {
            logs: hasMore ? rows.slice(0, limit) : rows,
            hasMore,
        };
    }
}

export const moderationService = new ModerationService();
export default moderationService;
