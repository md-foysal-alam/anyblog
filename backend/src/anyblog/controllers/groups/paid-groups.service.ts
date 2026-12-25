import { v2 as cloudinary } from "cloudinary";
import { and, eq, or, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";

import { db } from "../../db/db.ts";
import {
    accounts,
    communityGroupMembers,
    communityGroups,
    conversationMembers,
    conversations,
    creatorWalletLedger,
    creatorWallets,
    paidGroupPayments,
    paidGroupPlaylists,
    paidGroupVideos,
} from "../../models/schema.ts";
import AppError from "../../utils/appError.ts";
import { slugify } from "../../utils/postSlug.ts";
import { broadcastToAccounts } from "../discuss/discuss.ws.ts";

const shareBase = () =>
    (process.env.APP_URL || process.env.CLIENT_URL || "http://localhost:5173")
        .replace(/\/+$/, "");

export const paidGroupsService = {
    async create(
        ownerId: string,
        input: {
            name: string;
            description?: string;
            tagline?: string;
            coverUrl?: string | null;
            priceBdt: number;
        },
    ) {
        const name = input.name.trim();
        if (
            !name ||
            name.length > 120 ||
            !Number.isSafeInteger(input.priceBdt) ||
            input.priceBdt < 1
        ) {
            throw new AppError("Enter a group name and a valid BDT price.", 400);
        }

        const slug = `${slugify(name).slice(0, 110) || "group"}-${randomBytes(4).toString("hex")}`;
        const result = await db.transaction(async (trx) => {
            const [group] = await trx
                .insert(communityGroups)
                .values({
                    name,
                    slug,
                    description: input.description?.trim() || null,
                    tagline: input.tagline?.trim() || null,
                    coverUrl: input.coverUrl ?? null,
                    ownerId,
                    privacy: "private",
                    isDedicatedPaid: true,
                    currentPriceBdt: input.priceBdt,
                })
                .returning();

            await trx.insert(communityGroupMembers).values({
                groupId: group.id,
                accountId: ownerId,
                role: "owner",
                status: "active",
                paidAmountBdt: 0,
            });

            const [room] = await trx
                .insert(conversations)
                .values({
                    type: "group",
                    kind: "paid_group",
                    linkedGroupId: group.id,
                    name,
                    createdById: ownerId,
                })
                .returning();

            await trx.insert(conversationMembers).values({
                conversationId: room.id,
                accountId: ownerId,
                role: "owner",
            });
            await trx.insert(creatorWallets).values({ accountId: ownerId }).onConflictDoNothing();

            return { group, room };
        });

        return {
            groupId: result.group.id,
            slug: result.group.slug,
            shareUrl: `${shareBase()}/groups/${encodeURIComponent(result.group.slug)}`,
            roomId: result.room.id,
        };
    },

    async preview(slugOrId: string, viewerId?: string) {
        const [group] = await db
            .select({
                id: communityGroups.id,
                slug: communityGroups.slug,
                name: communityGroups.name,
                description: communityGroups.description,
                tagline: communityGroups.tagline,
                coverUrl: communityGroups.coverUrl,
                priceBdt: communityGroups.currentPriceBdt,
                ownerId: communityGroups.ownerId,
                creatorName: accounts.displayName,
                creatorUsername: accounts.username,
                creatorAvatar: accounts.avatarUrl,
            })
            .from(communityGroups)
            .innerJoin(accounts, eq(accounts.id, communityGroups.ownerId))
            .where(
                and(
                    eq(communityGroups.isDedicatedPaid, true),
                    or(
                        eq(communityGroups.slug, slugOrId),
                        eq(communityGroups.id, slugOrId),
                    ),
                ),
            )
            .limit(1);

        if (!group) throw new AppError("Paid group not found.", 404);

        const playlists = await db
            .select({
                id: paidGroupPlaylists.id,
                title: paidGroupPlaylists.title,
                videoCount: sql<number>`count(${paidGroupVideos.id})::int`,
            })
            .from(paidGroupPlaylists)
            .leftJoin(
                paidGroupVideos,
                eq(paidGroupVideos.playlistId, paidGroupPlaylists.id),
            )
            .where(eq(paidGroupPlaylists.groupId, group.id))
            .groupBy(paidGroupPlaylists.id)
            .orderBy(paidGroupPlaylists.sortOrder);

        const previews = await db
            .select({
                id: paidGroupVideos.id,
                playlistId: paidGroupVideos.playlistId,
                title: paidGroupVideos.title,
                durationSeconds: paidGroupVideos.durationSeconds,
            })
            .from(paidGroupVideos)
            .where(
                and(
                    eq(paidGroupVideos.groupId, group.id),
                    eq(paidGroupVideos.isPreview, true),
                ),
            )
            .orderBy(paidGroupVideos.sortOrder);

        const [counts] = await db
            .select({
                members: sql<number>`count(*)::int`,
                videos: sql<number>`(select count(*)::int from paid_group_videos where group_id = ${group.id})`,
            })
            .from(communityGroupMembers)
            .where(
                and(
                    eq(communityGroupMembers.groupId, group.id),
                    eq(communityGroupMembers.status, "active"),
                ),
            );

        let membershipStatus: "none" | "active" | "revoked" | "owner" = "none";
        if (viewerId) {
            const [membership] = await db
                .select({
                    role: communityGroupMembers.role,
                    status: communityGroupMembers.status,
                })
                .from(communityGroupMembers)
                .where(
                    and(
                        eq(communityGroupMembers.groupId, group.id),
                        eq(communityGroupMembers.accountId, viewerId),
                    ),
                )
                .limit(1);

            if (membership?.status === "active") {
                membershipStatus = membership.role === "owner" ? "owner" : "active";
            } else if (membership?.status === "revoked" || membership?.status === "banned") {
                membershipStatus = "revoked";
            }
        }

        const [room] = await db
            .select({ id: conversations.id })
            .from(conversations)
            .where(eq(conversations.linkedGroupId, group.id))
            .limit(1);

        return {
            ...group,
            roomId: room?.id ?? null,
            currentPriceBdt: group.priceBdt,
            playlists,
            previewVideos: previews,
            videoCount: counts?.videos ?? 0,
            memberCount: counts?.members ?? 0,
            membershipStatus,
        };
    },

    async initiateCheckout(_accountId: string, _groupId: string, _phoneNumber: string) {
        throw new AppError(
            "bKash merchant checkout is not configured. No payment has been initiated.",
            503,
        );
    },

    async updatePrice(ownerId: string, groupId: string, priceBdt: number) {
        if (!Number.isSafeInteger(priceBdt) || priceBdt < 1) {
            throw new AppError("Price must be a positive whole number of BDT.", 400);
        }

        const [updated] = await db
            .update(communityGroups)
            .set({ currentPriceBdt: priceBdt })
            .where(
                and(
                    eq(communityGroups.id, groupId),
                    eq(communityGroups.ownerId, ownerId),
                    eq(communityGroups.isDedicatedPaid, true),
                ),
            )
            .returning({
                id: communityGroups.id,
                priceBdt: communityGroups.currentPriceBdt,
            });

        if (!updated) throw new AppError("Paid group not found or you are not its owner.", 404);
        return updated;
    },

    async grantAccess(
        paymentId: string,
        verifiedTrxId: string,
        verifiedAmountBdt: number,
        rawPayload: unknown,
    ) {
        if (!verifiedTrxId.trim()) {
            throw new AppError("Verified transaction id is required.", 400);
        }

        const granted = await db.transaction(async (trx) => {
            const [payment] = await trx
                .select()
                .from(paidGroupPayments)
                .where(eq(paidGroupPayments.id, paymentId))
                .for("update")
                .limit(1);

            if (!payment) throw new AppError("Payment not found.", 404);
            if (payment.status === "completed") {
                return {
                    accountId: payment.accountId,
                    groupId: payment.groupId,
                    roomId: null,
                    alreadyGranted: true,
                };
            }
            if (
                payment.status !== "pending" ||
                payment.expectedAmountBdt !== verifiedAmountBdt
            ) {
                throw new AppError("Payment verification did not match the pending checkout.", 409);
            }

            const [group] = await trx
                .select()
                .from(communityGroups)
                .where(eq(communityGroups.id, payment.groupId))
                .limit(1);
            if (!group) throw new AppError("Paid group not found.", 404);

            await trx
                .update(paidGroupPayments)
                .set({
                    status: "completed",
                    trxId: verifiedTrxId,
                    rawPayload: rawPayload as Record<string, unknown>,
                })
                .where(eq(paidGroupPayments.id, payment.id));

            await trx
                .insert(communityGroupMembers)
                .values({
                    groupId: payment.groupId,
                    accountId: payment.accountId,
                    role: "member",
                    status: "active",
                    phoneNumber: payment.phoneNumber,
                    paidAmountBdt: payment.expectedAmountBdt,
                })
                .onConflictDoUpdate({
                    target: [communityGroupMembers.groupId, communityGroupMembers.accountId],
                    set: {
                        status: "active",
                        role: "member",
                        phoneNumber: payment.phoneNumber,
                        paidAmountBdt: payment.expectedAmountBdt,
                        joinedAt: new Date(),
                    },
                });

            const [room] = await trx
                .select({ id: conversations.id })
                .from(conversations)
                .where(eq(conversations.linkedGroupId, payment.groupId))
                .limit(1);
            if (room) {
                await trx
                    .insert(conversationMembers)
                    .values({
                        conversationId: room.id,
                        accountId: payment.accountId,
                        role: "member",
                    })
                    .onConflictDoNothing();
            }

            const net = Math.floor(
                (payment.expectedAmountBdt * (10000 - payment.platformFeeBps)) / 10000,
            );
            await trx.insert(creatorWallets).values({ accountId: group.ownerId }).onConflictDoNothing();
            await trx
                .update(creatorWallets)
                .set({ pendingBalanceBdt: sql`${creatorWallets.pendingBalanceBdt} + ${net}` })
                .where(eq(creatorWallets.accountId, group.ownerId));
            await trx.insert(creatorWalletLedger).values({
                accountId: group.ownerId,
                paymentId: payment.id,
                kind: "sale_pending",
                amountBdt: net,
            });

            return {
                accountId: payment.accountId,
                groupId: payment.groupId,
                roomId: room?.id ?? null,
                alreadyGranted: false,
            };
        });

        if (granted.roomId) {
            broadcastToAccounts([granted.accountId], {
                type: "paid_group:access_granted",
                groupId: granted.groupId,
                roomId: granted.roomId,
            });
        }
        return granted;
    },

    async revoke(actorId: string, groupId: string, targetAccountId: string, reason: string) {
        const result = await db.transaction(async (trx) => {
            const [group] = await trx
                .select()
                .from(communityGroups)
                .where(eq(communityGroups.id, groupId))
                .limit(1);
            if (!group?.isDedicatedPaid || group.ownerId !== actorId) {
                throw new AppError("Paid group not found or you are not its owner.", 404);
            }

            const [membership] = await trx
                .select()
                .from(communityGroupMembers)
                .where(
                    and(
                        eq(communityGroupMembers.groupId, groupId),
                        eq(communityGroupMembers.accountId, targetAccountId),
                    ),
                )
                .for("update")
                .limit(1);
            if (!membership || membership.role === "owner") {
                throw new AppError("Paid member not found.", 404);
            }

            const [payment] = await trx
                .select()
                .from(paidGroupPayments)
                .where(
                    and(
                        eq(paidGroupPayments.groupId, groupId),
                        eq(paidGroupPayments.accountId, targetAccountId),
                        eq(paidGroupPayments.status, "completed"),
                    ),
                )
                .orderBy(sql`${paidGroupPayments.createdAt} desc`)
                .limit(1);

            if (payment) {
                await trx
                    .update(paidGroupPayments)
                    .set({ status: "refunded" })
                    .where(eq(paidGroupPayments.id, payment.id));

                const net = Math.floor(
                    (payment.expectedAmountBdt * (10000 - payment.platformFeeBps)) / 10000,
                );
                await trx
                    .update(creatorWallets)
                    .set({
                        pendingBalanceBdt: sql`greatest(${creatorWallets.pendingBalanceBdt} - ${net}, 0)`,
                        availableBalanceBdt: sql`greatest(${creatorWallets.availableBalanceBdt} - greatest(${net} - ${creatorWallets.pendingBalanceBdt}, 0), 0)`,
                    })
                    .where(eq(creatorWallets.accountId, group.ownerId));
                await trx.insert(creatorWalletLedger).values({
                    accountId: group.ownerId,
                    paymentId: payment.id,
                    kind: "refund_reversal",
                    amountBdt: -net,
                });
            }

            await trx
                .update(communityGroupMembers)
                .set({ status: "revoked" })
                .where(eq(communityGroupMembers.id, membership.id));

            const [room] = await trx
                .select({ id: conversations.id })
                .from(conversations)
                .where(eq(conversations.linkedGroupId, groupId))
                .limit(1);
            if (room) {
                await trx
                    .delete(conversationMembers)
                    .where(
                        and(
                            eq(conversationMembers.conversationId, room.id),
                            eq(conversationMembers.accountId, targetAccountId),
                        ),
                    );
            }

            return { roomId: room?.id ?? null, ownerId: group.ownerId };
        });

        if (result.roomId) {
            broadcastToAccounts([targetAccountId], {
                type: "room:access_revoked",
                roomId: result.roomId,
                groupId,
                reason: reason.slice(0, 160) || "Access revoked",
            });
        }
        return { groupId, accountId: targetAccountId, revoked: true };
    },

    async wallet(ownerId: string) {
        const [wallet] = await db
            .select()
            .from(creatorWallets)
            .where(eq(creatorWallets.accountId, ownerId))
            .limit(1);
        const entries = await db
            .select()
            .from(creatorWalletLedger)
            .where(eq(creatorWalletLedger.accountId, ownerId))
            .orderBy(sql`${creatorWalletLedger.createdAt} desc`)
            .limit(20);

        return {
            pendingBalanceBdt: wallet?.pendingBalanceBdt ?? 0,
            availableBalanceBdt: wallet?.availableBalanceBdt ?? 0,
            entries,
        };
    },

    async stream(accountId: string | undefined, groupId: string, videoId: string) {
        const [video] = await db
            .select()
            .from(paidGroupVideos)
            .where(
                and(
                    eq(paidGroupVideos.id, videoId),
                    eq(paidGroupVideos.groupId, groupId),
                ),
            )
            .limit(1);
        if (!video) throw new AppError("Video not found.", 404);

        if (!video.isPreview) {
            if (!accountId) throw new AppError("Sign in to watch this video.", 401);
            const [membership] = await db
                .select({ id: communityGroupMembers.id })
                .from(communityGroupMembers)
                .where(
                    and(
                        eq(communityGroupMembers.groupId, groupId),
                        eq(communityGroupMembers.accountId, accountId),
                        eq(communityGroupMembers.status, "active"),
                    ),
                )
                .limit(1);
            if (!membership) throw new AppError("Active group membership is required.", 403);
        }

        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;
        if (!cloudName || !apiKey || !apiSecret) {
            throw new AppError("Protected video delivery is not configured.", 503);
        }

        cloudinary.config({
            cloud_name: cloudName,
            api_key: apiKey,
            api_secret: apiSecret,
            secure: true,
        });
        const url = cloudinary.utils.private_download_url(video.storageKey, "mp4", {
            resource_type: "video",
            type: "authenticated",
            expires_at: Math.floor(Date.now() / 1000) + 300,
            attachment: false,
        });
        return {
            url,
            expiresInSeconds: 300,
            title: video.title,
            durationSeconds: video.durationSeconds,
        };
    },

    async content(accountId: string, groupId: string) {
        const [membership] = await db
            .select({
                role: communityGroupMembers.role,
                status: communityGroupMembers.status,
            })
            .from(communityGroupMembers)
            .where(
                and(
                    eq(communityGroupMembers.groupId, groupId),
                    eq(communityGroupMembers.accountId, accountId),
                ),
            )
            .limit(1);
        if (!membership || membership.status !== "active") {
            throw new AppError("Active group membership is required.", 403);
        }

        const [viewer] = await db
            .select({ email: accounts.email, phoneNumber: accounts.phoneNumber })
            .from(accounts)
            .where(eq(accounts.id, accountId))
            .limit(1);
        const playlists = await db
            .select({
                id: paidGroupPlaylists.id,
                title: paidGroupPlaylists.title,
                sortOrder: paidGroupPlaylists.sortOrder,
            })
            .from(paidGroupPlaylists)
            .where(eq(paidGroupPlaylists.groupId, groupId))
            .orderBy(paidGroupPlaylists.sortOrder);
        const videos = await db
            .select({
                id: paidGroupVideos.id,
                playlistId: paidGroupVideos.playlistId,
                title: paidGroupVideos.title,
                durationSeconds: paidGroupVideos.durationSeconds,
                sortOrder: paidGroupVideos.sortOrder,
            })
            .from(paidGroupVideos)
            .where(eq(paidGroupVideos.groupId, groupId))
            .orderBy(paidGroupVideos.sortOrder);

        return {
            playlists: playlists.map((playlist) => ({
                ...playlist,
                videos: videos.filter((video) => video.playlistId === playlist.id),
            })),
            watermark: viewer?.phoneNumber || viewer?.email || "Paid member",
        };
    },
};
