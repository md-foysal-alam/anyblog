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
import {
    and,
    desc,
    eq,
    gt,
    ilike,
    inArray,
    isNotNull,
    isNull,
    lt,
    lte,
    ne,
    notInArray,
    or,
    sql,
} from "drizzle-orm";
import AppError from "../../utils/appError.ts";
import { isBlockedBetween, notBlockedWith } from "../../utils/blocking.ts";
import {
    deleteCloudinaryAsset,
    resolveCloudinaryAsset,
} from "../../utils/cloudinary.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    blocks,
    conversationMembers,
    conversations,
    discussMessageReactions,
    discussMessages,
    follows,
} from "../../models/schema.ts";

const MAX_MESSAGE_LENGTH = 4000;
const MAX_REACTION_LENGTH = 32;
const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;
const MAX_GROUP_NAME_LENGTH = 80;
const MAX_GROUP_MEMBERS = 100;

export type GroupRole = "owner" | "admin" | "member";
type AttachmentType = "image" | "video" | "audio";

const publicUserColumns = {
    id: accounts.id,
    username: accounts.username,
    displayName: accounts.displayName,
    avatarUrl: accounts.avatarUrl,
    bio: accounts.bio,
    bloodGroup: accounts.bloodGroup,
};

const messageSenderColumns = {
    id: accounts.id,
    username: accounts.username,
    displayName: accounts.displayName,
    avatarUrl: accounts.avatarUrl,
};

const messageColumns = {
    id: discussMessages.id,
    conversationId: discussMessages.conversationId,
    senderId: discussMessages.senderId,
    content: discussMessages.content,
    clientMessageId: discussMessages.clientMessageId,
    mediaUrl: discussMessages.mediaUrl,
    mediaType: discussMessages.mediaType,
    replyToId: discussMessages.replyToId,
    deliveredAt: discussMessages.deliveredAt,
    readAt: discussMessages.readAt,
    editedAt: discussMessages.editedAt,
    deletedAt: discussMessages.deletedAt,
    createdAt: discussMessages.createdAt,
};

const replyPreviewColumns = {
    id: discussMessages.id,
    senderId: discussMessages.senderId,
    content: discussMessages.content,
    mediaUrl: discussMessages.mediaUrl,
    mediaType: discussMessages.mediaType,
    deletedAt: discussMessages.deletedAt,
};

type ConversationRow = typeof conversations.$inferSelect;
type MemberRow = typeof conversationMembers.$inferSelect;

type MessageRow = {
    id: string;
    conversationId: string;
    senderId: string;
    content: string;
    clientMessageId: string | null;
    mediaUrl: string | null;
    mediaType: string | null;
    replyToId: string | null;
    deliveredAt: Date | null;
    readAt: Date | null;
    editedAt: Date | null;
    deletedAt: Date | null;
    createdAt: Date;
};

type ReplyPreviewRow = {
    id: string;
    senderId: string;
    content: string;
    mediaUrl: string | null;
    mediaType: string | null;
    deletedAt: Date | null;
};

type SenderDto = {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
};

type ReactionDto = {
    emoji: string;
    count: number;
    accountIds: string[];
    reactedByMe: boolean;
};

const normalizeRole = (role: string | null | undefined): GroupRole => {
    if (role === "owner" || role === "admin") return role;
    return "member";
};

const isGroupManager = (role: GroupRole | null) =>
    role === "owner" || role === "admin";

function serializeMessage(
    row: MessageRow,
    replyTo: ReplyPreviewRow | null,
    reactions: ReactionDto[],
    sender: SenderDto | null = null,
    replySender: SenderDto | null = null,
) {
    const deleted = Boolean(row.deletedAt);
    return {
        ...row,
        sender,
        content: deleted ? "" : row.content,
        mediaUrl: deleted ? null : row.mediaUrl ?? null,
        mediaType: deleted ? null : row.mediaType ?? null,
        replyTo:
            row.replyToId && replyTo
                ? {
                      id: replyTo.id,
                      senderId: replyTo.senderId,
                      sender: replySender,
                      content: replyTo.deletedAt ? "" : replyTo.content,
                      mediaUrl: replyTo.deletedAt
                          ? null
                          : replyTo.mediaUrl ?? null,
                      mediaType: replyTo.deletedAt
                          ? null
                          : replyTo.mediaType ?? null,
                      deletedAt: replyTo.deletedAt ?? null,
                  }
                : null,
        reactions: deleted ? [] : reactions,
    };
}

async function hasFollowRelationship(
    accountId: string,
    otherId: string,
): Promise<boolean> {
    const [row] = await db
        .select({ id: follows.id })
        .from(follows)
        .where(
            or(
                and(
                    eq(follows.followerId, accountId),
                    eq(follows.followingId, otherId),
                ),
                and(
                    eq(follows.followerId, otherId),
                    eq(follows.followingId, accountId),
                ),
            ),
        )
        .limit(1);
    return Boolean(row);
}

async function hydrateMessages(
    accountId: string,
    rows: MessageRow[],
): Promise<ReturnType<typeof serializeMessage>[]> {
    if (rows.length === 0) return [];

    const replyIds = [
        ...new Set(
            rows
                .map((row) => row.replyToId)
                .filter((id): id is string => Boolean(id)),
        ),
    ];
    const messageIds = rows.map((row) => row.id);

    const [replyRows, reactionRows] = await Promise.all([
        replyIds.length
            ? db
                  .select(replyPreviewColumns)
                  .from(discussMessages)
                  .where(inArray(discussMessages.id, replyIds))
            : Promise.resolve([] as ReplyPreviewRow[]),
        messageIds.length
            ? db
                  .select({
                      messageId: discussMessageReactions.messageId,
                      accountId: discussMessageReactions.accountId,
                      emoji: discussMessageReactions.emoji,
                  })
                  .from(discussMessageReactions)
                  .where(
                      inArray(discussMessageReactions.messageId, messageIds),
                  )
            : Promise.resolve([]),
    ]);
    const replyMap = new Map(replyRows.map((row) => [row.id, row]));

    const senderIds = [
        ...new Set([
            ...rows.map((row) => row.senderId),
            ...replyRows.map((row) => row.senderId),
        ]),
    ];
    const senderRows = senderIds.length
        ? await db
              .select(messageSenderColumns)
              .from(accounts)
              .where(inArray(accounts.id, senderIds))
        : [];
    const senderMap = new Map(senderRows.map((row) => [row.id, row]));

    const reactionMap = new Map<string, Map<string, string[]>>();
    for (const reaction of reactionRows) {
        let byEmoji = reactionMap.get(reaction.messageId);
        if (!byEmoji) {
            byEmoji = new Map();
            reactionMap.set(reaction.messageId, byEmoji);
        }
        const accountIds = byEmoji.get(reaction.emoji) ?? [];
        accountIds.push(reaction.accountId);
        byEmoji.set(reaction.emoji, accountIds);
    }

    // Group read receipts are derived from each member's lastReadAt cursor.
    const conversationIds = [...new Set(rows.map((row) => row.conversationId))];
    const groupConversationRows = conversationIds.length
        ? await db
              .select({ id: conversations.id, type: conversations.type })
              .from(conversations)
              .where(inArray(conversations.id, conversationIds))
        : [];
    const groupIds = groupConversationRows
        .filter((conversation) => conversation.type === "group")
        .map((conversation) => conversation.id);
    const groupMemberRows = groupIds.length
        ? await db
              .select({
                  conversationId: conversationMembers.conversationId,
                  accountId: conversationMembers.accountId,
                  lastReadAt: conversationMembers.lastReadAt,
                  joinedAt: conversationMembers.joinedAt,
              })
              .from(conversationMembers)
              .where(inArray(conversationMembers.conversationId, groupIds))
        : [];
    const groupMembersMap = new Map<
        string,
        {
            accountId: string;
            lastReadAt: Date | null;
            joinedAt: Date;
        }[]
    >();
    for (const member of groupMemberRows) {
        const list = groupMembersMap.get(member.conversationId) ?? [];
        list.push({
            accountId: member.accountId,
            lastReadAt: member.lastReadAt,
            joinedAt: member.joinedAt,
        });
        groupMembersMap.set(member.conversationId, list);
    }

    return rows.map((row) => {
        const byEmoji = reactionMap.get(row.id);
        const reactions: ReactionDto[] = byEmoji
            ? [...byEmoji.entries()].map(([emoji, accountIds]) => ({
                  emoji,
                  count: accountIds.length,
                  accountIds,
                  reactedByMe: accountIds.includes(accountId),
              }))
            : [];
        const replyTo = row.replyToId ? replyMap.get(row.replyToId) ?? null : null;
        const serialized = serializeMessage(
            row,
            replyTo,
            reactions,
            senderMap.get(row.senderId) ?? null,
            replyTo ? senderMap.get(replyTo.senderId) ?? null : null,
        );

        const groupMembers = groupMembersMap.get(row.conversationId);
        if (!groupMembers) return serialized;

        const createdAtMs = new Date(row.createdAt).getTime();
        const others = groupMembers.filter(
            (member) =>
                member.accountId !== row.senderId &&
                new Date(member.joinedAt).getTime() <= createdAtMs,
        );
        const seenBy = others.filter(
            (member) =>
                member.lastReadAt &&
                new Date(member.lastReadAt).getTime() >= createdAtMs,
        );
        return {
            ...serialized,
            memberCount: groupMembers.length,
            seenByCount: seenBy.length,
            readByAll: others.length > 0 && seenBy.length >= others.length,
        };
    });
}

type MessageCursor = {
    createdAt: string;
    id: string;
};

function encodeCursor(row: { createdAt: Date; id: string }): string {
    const cursor: MessageCursor = {
        createdAt: row.createdAt.toISOString(),
        id: row.id,
    };
    return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeCursor(value: string): MessageCursor {
    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64url").toString("utf8"),
        ) as MessageCursor;
        const date = new Date(parsed.createdAt);

        if (
            typeof parsed.createdAt !== "string" ||
            typeof parsed.id !== "string" ||
            Number.isNaN(date.getTime())
        ) {
            throw new Error("Invalid cursor");
        }

        return { createdAt: date.toISOString(), id: parsed.id };
    } catch {
        throw new AppError("Invalid message cursor.", 400);
    }
}

const canonicalPair = (a: string, b: string): [string, string] =>
    a < b ? [a, b] : [b, a];

const otherParticipant = (
    conversation: {
        participantOneId: string | null;
        participantTwoId: string | null;
    },
    accountId: string,
): string | null =>
    conversation.participantOneId === accountId
        ? conversation.participantTwoId
        : conversation.participantOneId;

const directParticipantIds = (conversation: ConversationRow): string[] =>
    [conversation.participantOneId, conversation.participantTwoId].filter(
        (id): id is string => Boolean(id),
    );

const resolveAttachment = (
    rawMediaUrl: string,
    requestedMediaType: string | null | undefined,
    accountId: string,
): { url: string; type: AttachmentType } | null => {
    if (!rawMediaUrl) return null;

    const asset = resolveCloudinaryAsset(rawMediaUrl, accountId);
    if (!asset) {
        throw new AppError(
            "Attachments must be uploaded from your account.",
            400,
        );
    }

    const requestedType: AttachmentType | null =
        requestedMediaType === "image" ||
        requestedMediaType === "video" ||
        requestedMediaType === "audio"
            ? requestedMediaType
            : null;
    if (!requestedType) {
        throw new AppError(
            "Attachment type must be image, video or audio.",
            400,
        );
    }

    // Cloudinary stores audio assets under the "video" resource type.
    const expectedResourceType =
        requestedType === "audio" ? "video" : requestedType;
    if (asset.resourceType !== expectedResourceType) {
        throw new AppError(
            "Attachment type does not match the uploaded file.",
            400,
        );
    }

    return { url: rawMediaUrl, type: requestedType };
};

const resolveGroupIconPath = (
    rawIconUrl: string | null | undefined,
    accountId: string,
): string | null => {
    if (!rawIconUrl) return null;
    const asset = resolveCloudinaryAsset(rawIconUrl, accountId);
    if (!asset || asset.resourceType !== "image") {
        throw new AppError(
            "Group icons must be images uploaded from your account.",
            400,
        );
    }
    return rawIconUrl;
};

const deleteUploadedAsset = (
    url: string | null | undefined,
    ownerIds: Array<string | null | undefined>,
): void => {
    if (!url) return;
    const candidates = [
        ...new Set(ownerIds.filter((id): id is string => Boolean(id))),
    ];
    if (candidates.length === 0) return;
    void (async () => {
        for (const ownerId of candidates) {
            try {
                if (await deleteCloudinaryAsset(url, ownerId)) return;
            } catch {
                /* best effort cleanup; never block the request */
            }
        }
    })();
};

/* ============================================================
   DISCUSS SERVICE — direct messages and group chats
   ============================================================ */

export class DiscussService {
    /**
     * People the account follows or is followed by (deduplicated), excluding
     * anyone blocked in either direction.
     */
    public async listContacts(accountId: string) {
        const [followingRows, followerRows, existingConversations] =
            await Promise.all([
                db
                    .select(publicUserColumns)
                    .from(follows)
                    .innerJoin(
                        accounts,
                        eq(accounts.id, follows.followingId),
                    )
                    .where(
                        and(
                            eq(follows.followerId, accountId),
                            notBlockedWith(accountId, follows.followingId),
                        ),
                    ),
                db
                    .select(publicUserColumns)
                    .from(follows)
                    .innerJoin(
                        accounts,
                        eq(accounts.id, follows.followerId),
                    )
                    .where(
                        and(
                            eq(follows.followingId, accountId),
                            notBlockedWith(accountId, follows.followerId),
                        ),
                    ),
                db
                    .select({
                        id: conversations.id,
                        participantOneId: conversations.participantOneId,
                        participantTwoId: conversations.participantTwoId,
                    })
                    .from(conversations)
                    .where(
                        and(
                            eq(conversations.type, "direct"),
                            or(
                                eq(conversations.participantOneId, accountId),
                                eq(conversations.participantTwoId, accountId),
                            ),
                        ),
                    ),
            ]);

        const contacts = new Map<
            string,
            {
                id: string;
                username: string;
                displayName: string | null;
                avatarUrl: string | null;
                bio: string | null;
                bloodGroup: string | null;
                isFollowing: boolean;
                isFollower: boolean;
                conversationId: string | null;
            }
        >();

        for (const user of followingRows) {
            contacts.set(user.id, {
                ...user,
                isFollowing: true,
                isFollower: false,
                conversationId: null,
            });
        }

        for (const user of followerRows) {
            const existing = contacts.get(user.id);
            if (existing) {
                existing.isFollower = true;
            } else {
                contacts.set(user.id, {
                    ...user,
                    isFollowing: false,
                    isFollower: true,
                    conversationId: null,
                });
            }
        }

        if (contacts.size === 0) return { contacts: [] };

        for (const conversation of existingConversations) {
            const otherId = otherParticipant(conversation, accountId);
            if (!otherId) continue;
            const contact = contacts.get(otherId);
            if (contact) contact.conversationId = conversation.id;
        }

        const sorted = [...contacts.values()].sort((a, b) => {
            if (a.isFollowing !== b.isFollowing) {
                return a.isFollowing ? -1 : 1;
            }
            const nameA = (a.displayName || a.username).toLowerCase();
            const nameB = (b.displayName || b.username).toLowerCase();
            return nameA.localeCompare(nameB);
        });

        return { contacts: sorted };
    }

    /**
     * One-shot payload for the Discuss page: sidebar conversations, contacts
     * and the total unread count, fetched in parallel to avoid multiple
     * client round trips during startup.
     */
    public async getBootstrap(accountId: string) {
        const [conversationData, contactData] = await Promise.all([
            this.listConversations(accountId),
            this.listContacts(accountId),
        ]);

        const unreadCount = conversationData.conversations.reduce(
            (sum, conversation) =>
                sum + (Number(conversation.unreadCount) || 0),
            0,
        );

        return {
            conversations: conversationData.conversations,
            contacts: contactData.contacts,
            unreadCount,
        };
    }

    public async listConversations(accountId: string) {
        const [directRows, groupRows, blockedRows, followRows] =
            await Promise.all([
                db
                    .select()
                    .from(conversations)
                    .where(
                        and(
                            eq(conversations.type, "direct"),
                            or(
                                eq(conversations.participantOneId, accountId),
                                eq(conversations.participantTwoId, accountId),
                            ),
                        ),
                    ),
                db
                    .select({
                        conversation: conversations,
                        member: conversationMembers,
                    })
                    .from(conversationMembers)
                    .innerJoin(
                        conversations,
                        eq(conversations.id, conversationMembers.conversationId),
                    )
                    .where(
                        and(
                            eq(conversationMembers.accountId, accountId),
                            eq(conversations.type, "group"),
                        ),
                    ),
                db
                    .select({
                        blockerId: blocks.blockerId,
                        blockedId: blocks.blockedId,
                    })
                    .from(blocks)
                    .where(
                        or(
                            eq(blocks.blockerId, accountId),
                            eq(blocks.blockedId, accountId),
                        ),
                    ),
                db
                    .select({
                        followerId: follows.followerId,
                        followingId: follows.followingId,
                    })
                    .from(follows)
                    .where(
                        or(
                            eq(follows.followerId, accountId),
                            eq(follows.followingId, accountId),
                        ),
                    ),
            ]);

        // Hide direct conversations with accounts blocked in either direction.
        const blockedIds = new Set(
            blockedRows.map((row) =>
                row.blockerId === accountId ? row.blockedId : row.blockerId,
            ),
        );

        // Direct chat is only available inside the follow graph: if a block
        // removed the follow links and the account is later unblocked, the old
        // conversation must stay hidden until one of them follows again.
        const relatedIds = new Set(
            followRows.map((row) =>
                row.followerId === accountId ? row.followingId : row.followerId,
            ),
        );

        const visibleDirect = directRows.filter((row) => {
            const otherId = otherParticipant(row, accountId);
            return (
                Boolean(otherId) &&
                !blockedIds.has(otherId as string) &&
                relatedIds.has(otherId as string)
            );
        });

        if (visibleDirect.length === 0 && groupRows.length === 0) {
            return { conversations: [] };
        }

        const otherIds = [
            ...new Set(
                visibleDirect
                    .map((row) => otherParticipant(row, accountId))
                    .filter((id): id is string => Boolean(id)),
            ),
        ];
        const directConversationIds = visibleDirect.map((row) => row.id);
        const groupIds = groupRows.map((row) => row.conversation.id);
        const allConversationIds = [
            ...directConversationIds,
            ...groupIds,
        ];

        const [lastMessageRows, unreadRows, groupMemberCountRows, groupUnreadRows] =
            await Promise.all([
                allConversationIds.length
                    ? db
                          .selectDistinctOn(
                              [discussMessages.conversationId],
                              messageColumns,
                          )
                          .from(discussMessages)
                          .where(
                              inArray(
                                  discussMessages.conversationId,
                                  allConversationIds,
                              ),
                          )
                          .orderBy(
                              discussMessages.conversationId,
                              desc(discussMessages.createdAt),
                              desc(discussMessages.id),
                          )
                    : Promise.resolve([] as MessageRow[]),
                directConversationIds.length
                    ? db
                          .select({
                              conversationId:
                                  discussMessages.conversationId,
                              count: sql<number>`count(*)::int`,
                          })
                          .from(discussMessages)
                          .where(
                              and(
                                  inArray(
                                      discussMessages.conversationId,
                                      directConversationIds,
                                  ),
                                  ne(discussMessages.senderId, accountId),
                                  isNull(discussMessages.readAt),
                                  isNull(discussMessages.deletedAt),
                              ),
                          )
                          .groupBy(discussMessages.conversationId)
                    : Promise.resolve(
                          [] as { conversationId: string; count: number }[],
                      ),
                groupIds.length
                    ? db
                          .select({
                              conversationId:
                                  conversationMembers.conversationId,
                              count: sql<number>`count(*)::int`,
                          })
                          .from(conversationMembers)
                          .where(
                              inArray(
                                  conversationMembers.conversationId,
                                  groupIds,
                              ),
                          )
                          .groupBy(conversationMembers.conversationId)
                    : Promise.resolve(
                          [] as { conversationId: string; count: number }[],
                      ),
                groupIds.length
                    ? db
                          .select({
                              conversationId:
                                  conversationMembers.conversationId,
                              count: sql<number>`count(*)::int`,
                          })
                          .from(conversationMembers)
                          .innerJoin(
                              discussMessages,
                              eq(
                                  discussMessages.conversationId,
                                  conversationMembers.conversationId,
                              ),
                          )
                          .where(
                              and(
                                  inArray(
                                      conversationMembers.conversationId,
                                      groupIds,
                                  ),
                                  eq(
                                      conversationMembers.accountId,
                                      accountId,
                                  ),
                                  ne(discussMessages.senderId, accountId),
                                  isNull(discussMessages.deletedAt),
                                  lte(
                                      conversationMembers.joinedAt,
                                      discussMessages.createdAt,
                                  ),
                                  or(
                                      isNull(conversationMembers.lastReadAt),
                                      gt(
                                          discussMessages.createdAt,
                                          conversationMembers.lastReadAt,
                                      ),
                                  ),
                              ),
                          )
                          .groupBy(conversationMembers.conversationId)
                    : Promise.resolve(
                          [] as { conversationId: string; count: number }[],
                      ),
            ]);

        const lastMessageMap = new Map(
            lastMessageRows.map((row) => [row.conversationId, row]),
        );
        const unreadMap = new Map(
            unreadRows.map((row) => [row.conversationId, Number(row.count)]),
        );
        const groupMemberCountMap = new Map(
            groupMemberCountRows.map((row) => [
                row.conversationId,
                Number(row.count),
            ]),
        );
        const groupUnreadMap = new Map(
            groupUnreadRows.map((row) => [
                row.conversationId,
                Number(row.count),
            ]),
        );

        const lastSenderIds = [
            ...new Set(lastMessageRows.map((row) => row.senderId)),
        ];
        const accountIds = [...new Set([...otherIds, ...lastSenderIds])];
        const userRows = accountIds.length
            ? await db
                  .select(publicUserColumns)
                  .from(accounts)
                  .where(inArray(accounts.id, accountIds))
            : [];
        const userMap = new Map(userRows.map((user) => [user.id, user]));

        const senderOf = (id: string) => {
            const user = userMap.get(id);
            return user
                ? {
                      id: user.id,
                      username: user.username,
                      displayName: user.displayName,
                      avatarUrl: user.avatarUrl,
                  }
                : null;
        };

        const serializeLastMessage = (row: MessageRow | null) =>
            row
                ? serializeMessage(
                      row,
                      null,
                      [],
                      senderOf(row.senderId),
                  )
                : null;

        // The sidebar shows receipt ticks for each chat's newest message, so
        // group conversations need the same per-member cursor aggregation
        // that hydrateMessages applies to loaded message pages.
        const groupReceiptConversationIds = groupIds.filter((id) =>
            lastMessageMap.has(id),
        );
        const groupReceiptMemberRows = groupReceiptConversationIds.length
            ? await db
                  .select({
                      conversationId: conversationMembers.conversationId,
                      accountId: conversationMembers.accountId,
                      lastReadAt: conversationMembers.lastReadAt,
                      joinedAt: conversationMembers.joinedAt,
                  })
                  .from(conversationMembers)
                  .where(
                      inArray(
                          conversationMembers.conversationId,
                          groupReceiptConversationIds,
                      ),
                  )
            : [];
        const groupReceiptMembersMap = new Map<
            string,
            {
                accountId: string;
                lastReadAt: Date | null;
                joinedAt: Date;
            }[]
        >();
        for (const member of groupReceiptMemberRows) {
            const list =
                groupReceiptMembersMap.get(member.conversationId) ?? [];
            list.push({
                accountId: member.accountId,
                lastReadAt: member.lastReadAt,
                joinedAt: member.joinedAt,
            });
            groupReceiptMembersMap.set(member.conversationId, list);
        }
        const serializeGroupLastMessage = (conversationId: string) => {
            const row = lastMessageMap.get(conversationId) ?? null;
            const serialized = serializeLastMessage(row);
            if (!row || !serialized) return null;
            const members = groupReceiptMembersMap.get(conversationId);
            if (!members) return serialized;
            const createdAtMs = new Date(row.createdAt).getTime();
            const others = members.filter(
                (member) =>
                    member.accountId !== row.senderId &&
                    new Date(member.joinedAt).getTime() <= createdAtMs,
            );
            const seenBy = others.filter(
                (member) =>
                    member.lastReadAt &&
                    new Date(member.lastReadAt).getTime() >= createdAtMs,
            );
            return {
                ...serialized,
                memberCount:
                    groupMemberCountMap.get(conversationId) ?? members.length,
                seenByCount: seenBy.length,
                readByAll: others.length > 0 && seenBy.length >= others.length,
            };
        };

        const directItems = visibleDirect
            .map((conversation) => {
                const otherId = otherParticipant(conversation, accountId);
                const otherUser = otherId
                    ? userMap.get(otherId) ?? null
                    : null;
                if (!otherUser) return null;
                return {
                    id: conversation.id,
                    type: "direct" as const,
                    otherUser,
                    name: null,
                    iconUrl: null,
                    memberCount: 2,
                    myRole: null,
                    lastMessage: serializeLastMessage(
                        lastMessageMap.get(conversation.id) ?? null,
                    ),
                    unreadCount: unreadMap.get(conversation.id) ?? 0,
                    lastMessageAt: conversation.lastMessageAt,
                    createdAt: conversation.createdAt,
                };
            })
            .filter((item): item is NonNullable<typeof item> => Boolean(item));

        const groupItems = groupRows.map(({ conversation, member }) => ({
            id: conversation.id,
            type: "group" as const,
            otherUser: null,
            name: conversation.name || "Group",
            iconUrl: conversation.iconUrl ?? null,
            memberCount: groupMemberCountMap.get(conversation.id) ?? 1,
            myRole: normalizeRole(member.role),
            lastMessage: serializeGroupLastMessage(conversation.id),
            unreadCount: groupUnreadMap.get(conversation.id) ?? 0,
            lastMessageAt: conversation.lastMessageAt,
            createdAt: conversation.createdAt,
        }));

        const items = [...directItems, ...groupItems].sort((a, b) => {
            const timeA = new Date(
                a.lastMessageAt ?? a.lastMessage?.createdAt ?? a.createdAt,
            ).getTime();
            const timeB = new Date(
                b.lastMessageAt ?? b.lastMessage?.createdAt ?? b.createdAt,
            ).getTime();
            return timeB - timeA;
        });

        return { conversations: items };
    }

    public async getOrCreateConversation(
        accountId: string,
        targetUserId: string,
    ) {
        if (accountId === targetUserId) {
            throw new AppError(
                "You cannot start a conversation with yourself.",
                400,
            );
        }

        const [target] = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(eq(accounts.id, targetUserId))
            .limit(1);
        if (!target) throw new AppError("User not found.", 404);

        if (await isBlockedBetween(accountId, targetUserId)) {
            throw new AppError("You can't message this user.", 403);
        }

        // Discuss is limited to the follow graph: people you follow or followers.
        const [relationship] = await db
            .select({ id: follows.id })
            .from(follows)
            .where(
                or(
                    and(
                        eq(follows.followerId, accountId),
                        eq(follows.followingId, targetUserId),
                    ),
                    and(
                        eq(follows.followerId, targetUserId),
                        eq(follows.followingId, accountId),
                    ),
                ),
            )
            .limit(1);

        if (!relationship) {
            throw new AppError(
                "You can only chat with your followers and the people you follow.",
                403,
            );
        }

        const [participantOneId, participantTwoId] = canonicalPair(
            accountId,
            targetUserId,
        );

        const [inserted] = await db
            .insert(conversations)
            .values({
                type: "direct",
                participantOneId,
                participantTwoId,
            })
            .onConflictDoNothing()
            .returning();

        let conversation = inserted;
        if (!conversation) {
            const [existing] = await db
                .select()
                .from(conversations)
                .where(
                    and(
                        eq(conversations.type, "direct"),
                        eq(conversations.participantOneId, participantOneId),
                        eq(conversations.participantTwoId, participantTwoId),
                    ),
                )
                .limit(1);
            conversation = existing;
        }

        if (!conversation) {
            throw new AppError("Couldn't create conversation.", 500);
        }

        return {
            conversation: {
                id: conversation.id,
                type: "direct" as const,
                otherUser: target,
                name: null,
                iconUrl: null,
                memberCount: 2,
                myRole: null,
                lastMessageAt: conversation.lastMessageAt,
                createdAt: conversation.createdAt,
            },
        };
    }

    public async createGroup(
        accountId: string,
        input: {
            name: string;
            participantIds: string[];
            iconUrl?: string | null;
        },
    ) {
        const name = String(input.name ?? "").trim();
        if (!name) throw new AppError("Group name is required.", 400);
        if (name.length > MAX_GROUP_NAME_LENGTH) {
            throw new AppError(
                `Group name can be at most ${MAX_GROUP_NAME_LENGTH} characters.`,
                400,
            );
        }

        const rawIds = Array.isArray(input.participantIds)
            ? input.participantIds.map(String)
            : [];
        const participantIds = [
            ...new Set(rawIds.filter((id) => id && id !== accountId)),
        ];
        if (participantIds.length === 0) {
            throw new AppError("Add at least one other member.", 400);
        }
        if (participantIds.length + 1 > MAX_GROUP_MEMBERS) {
            throw new AppError(
                `A group can have at most ${MAX_GROUP_MEMBERS} members.`,
                400,
            );
        }

        const iconUrl = resolveGroupIconPath(input.iconUrl, accountId);

        const foundAccounts = await db
            .select({ id: accounts.id })
            .from(accounts)
            .where(inArray(accounts.id, participantIds));
        if (foundAccounts.length !== participantIds.length) {
            throw new AppError(
                "One or more selected people no longer exist.",
                400,
            );
        }

        // Group creation follows the same follow-graph rule as direct Discuss.
        const relationshipRows = await db
            .select({
                followerId: follows.followerId,
                followingId: follows.followingId,
            })
            .from(follows)
            .where(
                or(
                    and(
                        eq(follows.followerId, accountId),
                        inArray(follows.followingId, participantIds),
                    ),
                    and(
                        eq(follows.followingId, accountId),
                        inArray(follows.followerId, participantIds),
                    ),
                ),
            );
        const relatedIds = new Set<string>();
        for (const row of relationshipRows) {
            if (row.followerId === accountId) relatedIds.add(row.followingId);
            if (row.followingId === accountId) relatedIds.add(row.followerId);
        }
        if (participantIds.some((id) => !relatedIds.has(id))) {
            throw new AppError(
                "You can only add your followers and the people you follow.",
                403,
            );
        }

        for (const targetId of participantIds) {
            if (await isBlockedBetween(accountId, targetId)) {
                throw new AppError(
                    "One or more selected people can't be added to a group with you.",
                    403,
                );
            }
        }

        const now = new Date();
        const created = await db.transaction(async (trx) => {
            const [conversation] = await trx
                .insert(conversations)
                .values({
                    type: "group",
                    name,
                    iconUrl,
                    createdById: accountId,
                    participantOneId: null,
                    participantTwoId: null,
                })
                .returning();

            await trx.insert(conversationMembers).values([
                {
                    conversationId: conversation.id,
                    accountId,
                    role: "owner",
                    lastReadAt: now,
                },
                ...participantIds.map((participantId) => ({
                    conversationId: conversation.id,
                    accountId: participantId,
                    role: "member",
                    lastReadAt: now,
                })),
            ]);

            return conversation;
        });

        const memberIds = [accountId, ...participantIds];
        return {
            conversation: {
                id: created.id,
                type: "group" as const,
                otherUser: null,
                name: created.name || name,
                iconUrl: created.iconUrl ?? null,
                memberCount: memberIds.length,
                myRole: "owner" as const,
                lastMessage: null,
                unreadCount: 0,
                lastMessageAt: created.lastMessageAt,
                createdAt: created.createdAt,
            },
            participantIds: memberIds,
        };
    }

    public async getGroupDetails(accountId: string, conversationId: string) {
        const { conversation, role, member } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        return {
            group: await this.buildGroupDetails(
                conversation,
                normalizeRole(member?.role ?? role),
            ),
        };
    }

    public async updateGroup(
        accountId: string,
        conversationId: string,
        input: { name?: string; iconUrl?: string | null },
    ) {
        const { conversation, role } = await this.requireGroupManager(
            accountId,
            conversationId,
        );

        const updates: Partial<typeof conversations.$inferInsert> = {};
        if (input.name !== undefined) {
            const name = String(input.name).trim();
            if (!name) throw new AppError("Group name is required.", 400);
            if (name.length > MAX_GROUP_NAME_LENGTH) {
                throw new AppError(
                    `Group name can be at most ${MAX_GROUP_NAME_LENGTH} characters.`,
                    400,
                );
            }
            updates.name = name;
        }
        if (input.iconUrl !== undefined) {
            updates.iconUrl =
                input.iconUrl === null || input.iconUrl === ""
                    ? null
                    : resolveGroupIconPath(input.iconUrl, accountId);
        }
        if (Object.keys(updates).length === 0) {
            throw new AppError("Provide a group name or icon to update.", 400);
        }

        const previousIcon = conversation.iconUrl ?? null;

        const [updated] = await db
            .update(conversations)
            .set(updates)
            .where(eq(conversations.id, conversationId))
            .returning();
        if (!updated) throw new AppError("Group not found.", 404);

        // Only clean up the previous icon after the update has committed.
        if (
            input.iconUrl !== undefined &&
            previousIcon &&
            previousIcon !== updates.iconUrl
        ) {
            deleteUploadedAsset(previousIcon, [
                accountId,
                conversation.createdById,
            ]);
        }

        const participantIds = await this.getMemberIds(updated);
        return {
            group: await this.buildGroupDetails(
                updated,
                normalizeRole(role),
            ),
            participantIds,
        };
    }

    public async deleteGroup(accountId: string, conversationId: string) {
        const { conversation, role } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        if (normalizeRole(role) !== "owner") {
            throw new AppError("Only the group owner can delete this group.", 403);
        }

        const participantIds = await this.getMemberIds(conversation);
        const mediaRows = await db
            .select({
                mediaUrl: discussMessages.mediaUrl,
                senderId: discussMessages.senderId,
            })
            .from(discussMessages)
            .where(
                and(
                    eq(discussMessages.conversationId, conversationId),
                    isNotNull(discussMessages.mediaUrl),
                ),
            );
        await db
            .delete(conversations)
            .where(eq(conversations.id, conversationId));

        if (conversation.iconUrl) {
            deleteUploadedAsset(conversation.iconUrl, [
                accountId,
                conversation.createdById,
            ]);
        }
        for (const row of mediaRows) {
            deleteUploadedAsset(row.mediaUrl, [row.senderId]);
        }

        return { conversationId, participantIds };
    }

    public async addGroupMember(
        accountId: string,
        conversationId: string,
        userId: string,
    ) {
        const { conversation, role } = await this.requireGroupManager(
            accountId,
            conversationId,
        );
        if (userId === accountId) {
            throw new AppError("You're already in this group.", 400);
        }

        const [target] = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(eq(accounts.id, userId))
            .limit(1);
        if (!target) throw new AppError("User not found.", 404);

        // Adding a member follows the same follow-graph rule as group creation.
        const [relationship] = await db
            .select({ id: follows.id })
            .from(follows)
            .where(
                or(
                    and(
                        eq(follows.followerId, accountId),
                        eq(follows.followingId, userId),
                    ),
                    and(
                        eq(follows.followerId, userId),
                        eq(follows.followingId, accountId),
                    ),
                ),
            )
            .limit(1);
        if (!relationship) {
            throw new AppError(
                "You can only add your followers and the people you follow.",
                403,
            );
        }

        const [existing] = await db
            .select({ id: conversationMembers.id })
            .from(conversationMembers)
            .where(
                and(
                    eq(conversationMembers.conversationId, conversationId),
                    eq(conversationMembers.accountId, userId),
                ),
            )
            .limit(1);
        if (existing) {
            throw new AppError("This person is already a member.", 409);
        }

        const memberIds = await this.getMemberIds(conversation);
        if (memberIds.length + 1 > MAX_GROUP_MEMBERS) {
            throw new AppError(
                `A group can have at most ${MAX_GROUP_MEMBERS} members.`,
                400,
            );
        }
        if (await isBlockedBetween(accountId, userId)) {
            throw new AppError("You can't add this person.", 403);
        }

        await db.insert(conversationMembers).values({
            conversationId,
            accountId: userId,
            role: "member",
            lastReadAt: new Date(),
        });

        const nextMemberIds = [...memberIds, userId];
        return {
            group: await this.buildGroupDetails(
                conversation,
                normalizeRole(role),
            ),
            participantIds: nextMemberIds,
        };
    }

    public async removeGroupMember(
        accountId: string,
        conversationId: string,
        targetId: string,
    ) {
        if (targetId === accountId) {
            return this.leaveGroup(accountId, conversationId);
        }

        const { conversation, role } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        const actorRole = normalizeRole(role);
        if (!isGroupManager(actorRole)) {
            throw new AppError(
                "Only the group owner or admins can remove members.",
                403,
            );
        }

        const [target] = await db
            .select()
            .from(conversationMembers)
            .where(
                and(
                    eq(conversationMembers.conversationId, conversationId),
                    eq(conversationMembers.accountId, targetId),
                ),
            )
            .limit(1);
        if (!target) throw new AppError("Member not found.", 404);

        const targetRole = normalizeRole(target.role);
        if (targetRole === "owner") {
            throw new AppError("The group owner can't be removed.", 403);
        }
        if (actorRole === "admin" && targetRole !== "member") {
            throw new AppError(
                "Only the group owner can remove admins.",
                403,
            );
        }

        await db
            .delete(conversationMembers)
            .where(eq(conversationMembers.id, target.id));

        const remainingIds = (await this.getMemberIds(conversation)).filter(
            (id) => id !== targetId,
        );
        return {
            conversationId,
            removedAccountId: targetId,
            deleted: false,
            participantIds: remainingIds,
        };
    }

    public async leaveGroup(accountId: string, conversationId: string) {
        const { conversation, member, role } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        const actorRole = normalizeRole(member?.role ?? role);
        if (!member) throw new AppError("Conversation not found.", 404);

        const memberRows = await db
            .select()
            .from(conversationMembers)
            .where(eq(conversationMembers.conversationId, conversationId));
        const others = memberRows.filter((row) => row.accountId !== accountId);

        if (actorRole === "owner") {
            if (others.length === 0) {
                await db
                    .delete(conversations)
                    .where(eq(conversations.id, conversationId));
                return {
                    conversationId,
                    removedAccountId: accountId,
                    participantIds: [] as string[],
                    deleted: true,
                };
            }

            const successors = [...others].sort((a, b) => {
                const roleWeight = (value: string) =>
                    normalizeRole(value) === "admin" ? 0 : 1;
                const diff =
                    roleWeight(a.role) - roleWeight(b.role);
                if (diff !== 0) return diff;
                return (
                    new Date(a.joinedAt).getTime() -
                    new Date(b.joinedAt).getTime()
                );
            });
            const successor = successors[0];

            await db.transaction(async (trx) => {
                await trx
                    .update(conversationMembers)
                    .set({ role: "owner" })
                    .where(eq(conversationMembers.id, successor.id));
                await trx
                    .update(conversations)
                    .set({ createdById: successor.accountId })
                    .where(eq(conversations.id, conversationId));
                await trx
                    .delete(conversationMembers)
                    .where(eq(conversationMembers.id, member.id));
            });

            return {
                conversationId,
                removedAccountId: accountId,
                participantIds: others.map((row) => row.accountId),
                deleted: false,
            };
        }

        await db
            .delete(conversationMembers)
            .where(eq(conversationMembers.id, member.id));

        return {
            conversationId,
            removedAccountId: accountId,
            participantIds: others.map((row) => row.accountId),
            deleted: false,
        };
    }

    public async setGroupMemberRole(
        accountId: string,
        conversationId: string,
        targetId: string,
        role: GroupRole,
    ) {
        const { conversation, member, role: actorRoleRaw } =
            await this.requireAccess(accountId, conversationId);
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        const actorRole = normalizeRole(member?.role ?? actorRoleRaw);
        if (actorRole !== "owner") {
            throw new AppError(
                "Only the group owner can manage member roles.",
                403,
            );
        }
        if (targetId === accountId) {
            throw new AppError("You can't change your own role.", 400);
        }

        const [target] = await db
            .select()
            .from(conversationMembers)
            .where(
                and(
                    eq(conversationMembers.conversationId, conversationId),
                    eq(conversationMembers.accountId, targetId),
                ),
            )
            .limit(1);
        if (!target) throw new AppError("Member not found.", 404);

        const targetRole = normalizeRole(target.role);
        let nextActorRole: GroupRole = actorRole;

        if (role === "owner") {
            await db.transaction(async (trx) => {
                await trx
                    .update(conversationMembers)
                    .set({ role: "admin" })
                    .where(eq(conversationMembers.id, member!.id));
                await trx
                    .update(conversationMembers)
                    .set({ role: "owner" })
                    .where(eq(conversationMembers.id, target.id));
                await trx
                    .update(conversations)
                    .set({ createdById: target.accountId })
                    .where(eq(conversations.id, conversationId));
            });
            nextActorRole = "admin";
        } else {
            if (targetRole === "owner") {
                throw new AppError(
                    "Transfer ownership instead of changing the owner's role.",
                    400,
                );
            }
            await db
                .update(conversationMembers)
                .set({ role })
                .where(eq(conversationMembers.id, target.id));
        }

        const participantIds = await this.getMemberIds(conversation);
        return {
            group: await this.buildGroupDetails(conversation, nextActorRole),
            participantIds,
        };
    }

    public async getMessages(
        accountId: string,
        conversationId: string,
        options: { limit?: number; before?: string } = {},
    ) {
        return this.loadMessagesPage(accountId, conversationId, options);
    }

    /**
     * Start a video meeting for a conversation: create a unique room link,
     * post it as a normal message (so history keeps the invite) and return
     * both the meeting metadata and the persisted message for broadcasting.
     */
    public async startMeeting(accountId: string, conversationId: string) {
        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );

        if (conversation.type !== "group") {
            const otherId = otherParticipant(conversation, accountId);
            if (otherId && (await isBlockedBetween(accountId, otherId))) {
                throw new AppError(
                    "You can't start a meeting in this chat.",
                    403,
                );
            }
            if (otherId && !(await hasFollowRelationship(accountId, otherId))) {
                throw new AppError(
                    "You can only chat with your followers and the people you follow.",
                    403,
                );
            }
        }

        const startedAt = new Date();
        const room = `anyblog-${conversationId
            .replace(/-/g, "")
            .slice(0, 12)}-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
        const base = (
            process.env.MEETING_BASE_URL || "https://meet.jit.si"
        ).replace(/\/+$/, "");
        const url = `${base}/${encodeURIComponent(room)}`;

        const sent = await this.sendMessage(
            accountId,
            conversationId,
            `📹 Meeting started — join here: ${url}`,
            {
                clientMessageId: `meeting-${randomUUID()}`,
            },
        );

        return {
            meeting: {
                conversationId,
                room,
                url,
                startedBy: accountId,
                startedAt: startedAt.toISOString(),
            },
            message: sent.message,
            participantIds: sent.participantIds,
        };
    }

    public async searchMessages(
        accountId: string,
        conversationId: string,
        options: { query: string; limit?: number; before?: string },
    ) {
        const query = typeof options.query === "string" ? options.query.trim() : "";
        if (!query) throw new AppError("Search query is required.", 400);
        if (query.length > 200) {
            throw new AppError(
                "Search query can be at most 200 characters.",
                400,
            );
        }
        const escaped = query.replace(/[\\%_]/g, "\\$&");
        return this.loadMessagesPage(accountId, conversationId, {
            limit: options.limit,
            before: options.before,
            search: escaped,
        });
    }

    private async loadMessagesPage(
        accountId: string,
        conversationId: string,
        options: { limit?: number; before?: string; search?: string } = {},
    ) {
        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );

        if (conversation.type !== "group") {
            const otherId = otherParticipant(conversation, accountId);
            if (otherId && (await isBlockedBetween(accountId, otherId))) {
                throw new AppError(
                    "You can't view this conversation.",
                    403,
                );
            }
            if (otherId && !(await hasFollowRelationship(accountId, otherId))) {
                throw new AppError(
                    "You can only chat with your followers and the people you follow.",
                    403,
                );
            }
        }

        const rawLimit = Number(options.limit);
        const limit =
            Number.isFinite(rawLimit) && rawLimit > 0
                ? Math.min(Math.trunc(rawLimit), MAX_PAGE_SIZE)
                : DEFAULT_PAGE_SIZE;

        const conditions = [eq(discussMessages.conversationId, conversationId)];

        if (options.search) {
            conditions.push(
                isNull(discussMessages.deletedAt),
                ilike(discussMessages.content, `%${options.search}%`),
            );
        }

        if (options.before) {
            const cursor = decodeCursor(options.before);
            const cursorDate = new Date(cursor.createdAt);
            conditions.push(
                or(
                    lt(discussMessages.createdAt, cursorDate),
                    and(
                        eq(discussMessages.createdAt, cursorDate),
                        lt(discussMessages.id, cursor.id),
                    ),
                )!,
            );
        }

        const rows = await db
            .select(messageColumns)
            .from(discussMessages)
            .where(and(...conditions))
            .orderBy(
                desc(discussMessages.createdAt),
                desc(discussMessages.id),
            )
            .limit(limit + 1);

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor =
            hasMore && page.length > 0
                ? encodeCursor(page[page.length - 1])
                : null;

        const messages = await hydrateMessages(accountId, page.reverse());

        return {
            messages,
            hasMore,
            nextCursor,
        };
    }

    public async deleteConversation(
        accountId: string,
        conversationId: string,
    ) {
        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type === "group") {
            throw new AppError(
                "Use the group delete endpoint for group conversations.",
                400,
            );
        }

        const participantIds = directParticipantIds(conversation);
        const mediaRows = await db
            .select({
                mediaUrl: discussMessages.mediaUrl,
                senderId: discussMessages.senderId,
            })
            .from(discussMessages)
            .where(
                and(
                    eq(discussMessages.conversationId, conversationId),
                    isNotNull(discussMessages.mediaUrl),
                ),
            );
        await db
            .delete(conversations)
            .where(eq(conversations.id, conversationId));

        for (const row of mediaRows) {
            deleteUploadedAsset(row.mediaUrl, [row.senderId]);
        }

        return { conversationId, participantIds };
    }

    public async sendMessage(
        accountId: string,
        conversationId: string,
        content: string,
        options: {
            replyToId?: string | null;
            mediaUrl?: string | null;
            mediaType?: string | null;
            clientMessageId?: string | null;
        } = {},
    ) {
        const text = typeof content === "string" ? content.trim() : "";
        if (text.length > MAX_MESSAGE_LENGTH) {
            throw new AppError(
                `Message can be at most ${MAX_MESSAGE_LENGTH} characters.`,
                400,
            );
        }

        const rawMediaUrl =
            typeof options.mediaUrl === "string" ? options.mediaUrl.trim() : "";
        const media = resolveAttachment(
            rawMediaUrl,
            options.mediaType,
            accountId,
        );

        if (!text && !media) {
            throw new AppError("Message cannot be empty.", 400);
        }

        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            const otherId = otherParticipant(conversation, accountId);
            if (
                otherId &&
                (await isBlockedBetween(accountId, otherId))
            ) {
                throw new AppError("You can't message this user.", 403);
            }
            if (otherId && !(await hasFollowRelationship(accountId, otherId))) {
                throw new AppError(
                    "You can only chat with your followers and the people you follow.",
                    403,
                );
            }
        }

        const rawClientMessageId =
            typeof options.clientMessageId === "string"
                ? options.clientMessageId.trim()
                : "";
        if (rawClientMessageId.length > 100) {
            throw new AppError(
                "clientMessageId can be at most 100 characters.",
                400,
            );
        }
        const clientMessageId = rawClientMessageId || null;
        const findExistingClientMessage = async () => {
            if (!clientMessageId) return null;
            const [existing] = await db
                .select(messageColumns)
                .from(discussMessages)
                .where(
                    and(
                        eq(discussMessages.senderId, accountId),
                        eq(discussMessages.clientMessageId, clientMessageId),
                    ),
                )
                .limit(1);
            if (!existing) return null;
            if (existing.conversationId !== conversationId) {
                throw new AppError(
                    "clientMessageId was already used in another conversation.",
                    409,
                );
            }
            return existing;
        };
        const existingMessage = await findExistingClientMessage();
        if (existingMessage) {
            const [message] = await hydrateMessages(accountId, [
                existingMessage,
            ]);
            const participantIds = await this.getMemberIds(conversation);
            return { message, participantIds };
        }

        let replyTarget: ReplyPreviewRow | null = null;
        const rawReplyToId =
            typeof options.replyToId === "string" && options.replyToId.trim()
                ? options.replyToId.trim()
                : null;
        if (rawReplyToId) {
            const [target] = await db
                .select(replyPreviewColumns)
                .from(discussMessages)
                .where(
                    and(
                        eq(discussMessages.id, rawReplyToId),
                        eq(discussMessages.conversationId, conversationId),
                        isNull(discussMessages.deletedAt),
                    ),
                )
                .limit(1);
            if (!target) {
                throw new AppError(
                    "The message you're replying to no longer exists.",
                    400,
                );
            }
            replyTarget = target;
        }

        const now = new Date();
        const created = await db.transaction(async (trx) => {
            const [inserted] = await trx
                .insert(discussMessages)
                .values({
                    conversationId,
                    senderId: accountId,
                    content: text,
                    clientMessageId,
                    mediaUrl: media?.url ?? null,
                    mediaType: media?.type ?? null,
                    replyToId: replyTarget?.id ?? null,
                })
                .onConflictDoNothing()
                .returning(messageColumns);

            if (!inserted) return null;

            await trx
                .update(conversations)
                .set({ lastMessageAt: now })
                .where(eq(conversations.id, conversationId));

            return inserted;
        });

        const resolved =
            created ??
            (await findExistingClientMessage()) ??
            (() => {
                throw new AppError("Could not send message.", 500);
            })();
        const [message] = await hydrateMessages(accountId, [resolved]);
        const participantIds = await this.getMemberIds(conversation);

        return {
            message,
            participantIds,
        };
    }

    public async editMessage(
        accountId: string,
        conversationId: string,
        messageId: string,
        content: string,
    ) {
        const text = typeof content === "string" ? content.trim() : "";
        if (text.length > MAX_MESSAGE_LENGTH) {
            throw new AppError(
                `Message can be at most ${MAX_MESSAGE_LENGTH} characters.`,
                400,
            );
        }

        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            const otherId = otherParticipant(conversation, accountId);
            if (
                otherId &&
                (await isBlockedBetween(accountId, otherId))
            ) {
                throw new AppError("You can't edit messages in this chat.", 403);
            }
            if (otherId && !(await hasFollowRelationship(accountId, otherId))) {
                throw new AppError(
                    "You can only chat with your followers and the people you follow.",
                    403,
                );
            }
        }

        const message = await this.requireOwnMessage(
            accountId,
            conversationId,
            messageId,
        );
        if (message.deletedAt) {
            throw new AppError("Deleted messages can't be edited.", 400);
        }
        if (!text && !message.mediaUrl) {
            throw new AppError("Message cannot be empty.", 400);
        }

        const [updated] = await db
            .update(discussMessages)
            .set({ content: text, editedAt: new Date() })
            .where(
                and(
                    eq(discussMessages.id, messageId),
                    eq(discussMessages.conversationId, conversationId),
                    isNull(discussMessages.deletedAt),
                ),
            )
            .returning(messageColumns);

        if (!updated) {
            throw new AppError("Deleted messages can't be edited.", 409);
        }
        const [hydrated] = await hydrateMessages(accountId, [updated]);

        return {
            message: hydrated,
            participantIds: await this.getMemberIds(conversation),
        };
    }

    public async deleteMessage(
        accountId: string,
        conversationId: string,
        messageId: string,
    ) {
        const { conversation, role } = await this.requireAccess(
            accountId,
            conversationId,
        );

        const [message] = await db
            .select(messageColumns)
            .from(discussMessages)
            .where(
                and(
                    eq(discussMessages.id, messageId),
                    eq(discussMessages.conversationId, conversationId),
                ),
            )
            .limit(1);
        if (!message) throw new AppError("Message not found.", 404);

        if (message.senderId !== accountId) {
            const canModerate =
                conversation.type === "group" &&
                isGroupManager(normalizeRole(role));
            if (!canModerate) {
                throw new AppError(
                    "You can only manage your own messages.",
                    403,
                );
            }
        }

        let target = message;
        if (!message.deletedAt) {
            const [updated] = await db
                .update(discussMessages)
                .set({
                    content: "",
                    mediaUrl: null,
                    mediaType: null,
                    deletedAt: new Date(),
                    editedAt: null,
                })
                .where(
                    and(
                        eq(discussMessages.id, messageId),
                        eq(discussMessages.conversationId, conversationId),
                    ),
                )
                .returning(messageColumns);

            await db
                .delete(discussMessageReactions)
                .where(eq(discussMessageReactions.messageId, messageId));
            if (message.mediaUrl) {
                void deleteCloudinaryAsset(
                    message.mediaUrl,
                    message.senderId,
                );
            }
            target = updated ?? message;
        }

        const [hydrated] = await hydrateMessages(accountId, [target]);

        return {
            message: hydrated,
            participantIds: await this.getMemberIds(conversation),
        };
    }

    public async reactToMessage(
        accountId: string,
        conversationId: string,
        messageId: string,
        emoji: string,
    ) {
        const value = typeof emoji === "string" ? emoji.trim() : "";
        if (value.length > MAX_REACTION_LENGTH) {
            throw new AppError(
                `Reaction can be at most ${MAX_REACTION_LENGTH} characters.`,
                400,
            );
        }

        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            const otherId = otherParticipant(conversation, accountId);
            if (
                otherId &&
                (await isBlockedBetween(accountId, otherId))
            ) {
                throw new AppError("You can't react in this chat.", 403);
            }
            if (otherId && !(await hasFollowRelationship(accountId, otherId))) {
                throw new AppError(
                    "You can only chat with your followers and the people you follow.",
                    403,
                );
            }
        }

        const [message] = await db
            .select(messageColumns)
            .from(discussMessages)
            .where(
                and(
                    eq(discussMessages.id, messageId),
                    eq(discussMessages.conversationId, conversationId),
                ),
            )
            .limit(1);

        if (!message) throw new AppError("Message not found.", 404);
        if (message.deletedAt) {
            throw new AppError("Deleted messages can't be reacted to.", 400);
        }

        if (!value) {
            await db
                .delete(discussMessageReactions)
                .where(
                    and(
                        eq(discussMessageReactions.messageId, messageId),
                        eq(discussMessageReactions.accountId, accountId),
                    ),
                );
        } else {
            await db
                .insert(discussMessageReactions)
                .values({ messageId, accountId, emoji: value })
                .onConflictDoUpdate({
                    target: [
                        discussMessageReactions.messageId,
                        discussMessageReactions.accountId,
                    ],
                    set: { emoji: value },
                });
        }

        const [hydrated] = await hydrateMessages(accountId, [message]);

        return {
            message: hydrated,
            participantIds: await this.getMemberIds(conversation),
        };
    }

    public async markRead(accountId: string, conversationId: string) {
        const { conversation, member, role } = await this.requireAccess(
            accountId,
            conversationId,
        );
        const now = new Date();

        if (conversation.type === "group") {
            const conditions = [
                eq(discussMessages.conversationId, conversationId),
                ne(discussMessages.senderId, accountId),
                isNull(discussMessages.deletedAt),
            ];
            if (member?.lastReadAt) {
                conditions.push(
                    gt(discussMessages.createdAt, member.lastReadAt),
                );
            }
            const result = await db.transaction(async (trx) => {
                const [countRow] = await trx
                    .select({ count: sql<number>`count(*)::int` })
                    .from(discussMessages)
                    .where(and(...conditions));

                await trx
                    .update(conversationMembers)
                    .set({ lastReadAt: now })
                    .where(
                        and(
                            eq(conversationMembers.conversationId, conversationId),
                            eq(conversationMembers.accountId, accountId),
                        ),
                    );

                return {
                    conversationId,
                    readerId: accountId,
                    readAt: now,
                    markedCount: Number(countRow?.count ?? 0),
                };
            });

            return {
                result,
                participantIds: await this.getMemberIds(conversation),
            };
        }

        const updated = await db
            .update(discussMessages)
            .set({
                readAt: now,
                deliveredAt: sql`coalesce(${discussMessages.deliveredAt}, now())`,
            })
            .where(
                and(
                    eq(discussMessages.conversationId, conversationId),
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.readAt),
                ),
            )
            .returning({ id: discussMessages.id });

        return {
            result: {
                conversationId,
                readerId: accountId,
                readAt: now,
                markedCount: updated.length,
            },
            participantIds: directParticipantIds(conversation),
        };
    }

    /**
     * Mark messages from the other participant as delivered. When messageId is
     * omitted every undelivered incoming message in the conversation is marked.
     */
    public async markDelivered(
        accountId: string,
        conversationId: string,
        messageId?: string,
    ) {
        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        const now = new Date();

        if (conversation.type === "group") {
            // Group chats track read state per member via lastReadAt; there is
            // no per-message delivered flag to update or broadcast.
            return {
                result: {
                    conversationId,
                    deliveredAt: now,
                    messageIds: [] as string[],
                },
                participantIds: [] as string[],
            };
        }

        const conditions = [
            eq(discussMessages.conversationId, conversationId),
            ne(discussMessages.senderId, accountId),
            isNull(discussMessages.deliveredAt),
            isNull(discussMessages.deletedAt),
        ];
        if (messageId) {
            conditions.push(eq(discussMessages.id, messageId));
        }

        const updated = await db
            .update(discussMessages)
            .set({ deliveredAt: now })
            .where(and(...conditions))
            .returning({ id: discussMessages.id });

        return {
            result: {
                conversationId,
                deliveredAt: now,
                messageIds: updated.map((row) => row.id),
            },
            participantIds: directParticipantIds(conversation),
        };
    }

    /**
     * Called when a user's socket comes online: every still-undelivered direct
     * message addressed to them is marked delivered and broadcast per
     * conversation. Group conversations use per-member read cursors instead.
     */
    public async markAllPendingDelivered(accountId: string) {
        const pending = await db
            .select({
                id: discussMessages.id,
                conversationId: discussMessages.conversationId,
            })
            .from(discussMessages)
            .innerJoin(
                conversations,
                eq(conversations.id, discussMessages.conversationId),
            )
            .where(
                and(
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.deliveredAt),
                    isNull(discussMessages.deletedAt),
                    eq(conversations.type, "direct"),
                    or(
                        eq(conversations.participantOneId, accountId),
                        eq(conversations.participantTwoId, accountId),
                    ),
                ),
            );

        if (pending.length === 0) return { deliveries: [] };

        const now = new Date();
        const ids = pending.map((row) => row.id);
        await db
            .update(discussMessages)
            .set({ deliveredAt: now })
            .where(inArray(discussMessages.id, ids));

        const byConversation = new Map<string, string[]>();
        for (const row of pending) {
            const list = byConversation.get(row.conversationId) ?? [];
            list.push(row.id);
            byConversation.set(row.conversationId, list);
        }

        const conversationRows = await db
            .select({
                id: conversations.id,
                participantOneId: conversations.participantOneId,
                participantTwoId: conversations.participantTwoId,
            })
            .from(conversations)
            .where(inArray(conversations.id, [...byConversation.keys()]));

        return {
            deliveries: conversationRows.map((conversation) => ({
                conversationId: conversation.id,
                messageIds: byConversation.get(conversation.id) ?? [],
                deliveredAt: now,
                participantIds: [
                    conversation.participantOneId,
                    conversation.participantTwoId,
                ].filter((id): id is string => Boolean(id)),
            })),
        };
    }

    public async getUnreadCount(accountId: string) {
        const [blockedRows, followRows] = await Promise.all([
            db
                .select({
                    blockerId: blocks.blockerId,
                    blockedId: blocks.blockedId,
                })
                .from(blocks)
                .where(
                    or(
                        eq(blocks.blockerId, accountId),
                        eq(blocks.blockedId, accountId),
                    ),
                ),
            db
                .select({
                    followerId: follows.followerId,
                    followingId: follows.followingId,
                })
                .from(follows)
                .where(
                    or(
                        eq(follows.followerId, accountId),
                        eq(follows.followingId, accountId),
                    ),
                ),
        ]);
        const blockedIds = blockedRows.map((row) =>
            row.blockerId === accountId ? row.blockedId : row.blockerId,
        );
        const relatedIds = followRows.map((row) =>
            row.followerId === accountId ? row.followingId : row.followerId,
        );

        const directConditions = [
            eq(conversations.type, "direct"),
            or(
                eq(conversations.participantOneId, accountId),
                eq(conversations.participantTwoId, accountId),
            )!,
            ne(discussMessages.senderId, accountId),
            isNull(discussMessages.readAt),
            isNull(discussMessages.deletedAt),
        ];
        if (relatedIds.length === 0) {
            directConditions.push(sql`false`);
        } else {
            directConditions.push(
                or(
                    and(
                        eq(conversations.participantOneId, accountId),
                        inArray(conversations.participantTwoId, relatedIds),
                    ),
                    and(
                        eq(conversations.participantTwoId, accountId),
                        inArray(conversations.participantOneId, relatedIds),
                    ),
                )!,
            );
        }
        if (blockedIds.length > 0) {
            directConditions.push(
                notInArray(conversations.participantOneId, blockedIds),
                notInArray(conversations.participantTwoId, blockedIds),
            );
        }

        const [directRow] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(discussMessages)
            .innerJoin(
                conversations,
                eq(conversations.id, discussMessages.conversationId),
            )
            .where(and(...directConditions));

        const [groupRow] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(conversationMembers)
            .innerJoin(
                discussMessages,
                eq(
                    discussMessages.conversationId,
                    conversationMembers.conversationId,
                ),
            )
            .where(
                and(
                    eq(conversationMembers.accountId, accountId),
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.deletedAt),
                    lte(
                        conversationMembers.joinedAt,
                        discussMessages.createdAt,
                    ),
                    or(
                        isNull(conversationMembers.lastReadAt),
                        gt(
                            discussMessages.createdAt,
                            conversationMembers.lastReadAt,
                        ),
                    ),
                ),
            );

        return {
            unreadCount:
                Number(directRow?.count ?? 0) + Number(groupRow?.count ?? 0),
        };
    }

    /** Used by the WebSocket layer to forward typing events safely. */
    public async getParticipantIds(
        accountId: string,
        conversationId: string,
    ) {
        const { conversation } = await this.requireAccess(
            accountId,
            conversationId,
        );
        return this.getMemberIds(conversation);
    }

    private async getMemberIds(conversation: ConversationRow) {
        if (conversation.type !== "group") {
            return directParticipantIds(conversation);
        }
        const rows = await db
            .select({ accountId: conversationMembers.accountId })
            .from(conversationMembers)
            .where(
                eq(conversationMembers.conversationId, conversation.id),
            );
        return rows.map((row) => row.accountId);
    }

    private async buildGroupDetails(
        conversation: ConversationRow,
        myRole: GroupRole,
    ) {
        const rows = await db
            .select({
                id: accounts.id,
                username: accounts.username,
                displayName: accounts.displayName,
                avatarUrl: accounts.avatarUrl,
                bio: accounts.bio,
                role: conversationMembers.role,
                joinedAt: conversationMembers.joinedAt,
            })
            .from(conversationMembers)
            .innerJoin(
                accounts,
                eq(accounts.id, conversationMembers.accountId),
            )
            .where(
                eq(conversationMembers.conversationId, conversation.id),
            );

        const roleWeight = (role: string) => {
            const value = normalizeRole(role);
            if (value === "owner") return 0;
            if (value === "admin") return 1;
            return 2;
        };

        const members = rows
            .map((row) => ({
                ...row,
                role: normalizeRole(row.role),
            }))
            .sort((a, b) => {
                const diff = roleWeight(a.role) - roleWeight(b.role);
                if (diff !== 0) return diff;
                return (
                    new Date(a.joinedAt).getTime() -
                    new Date(b.joinedAt).getTime()
                );
            });

        return {
            id: conversation.id,
            type: "group" as const,
            name: conversation.name || "Group",
            iconUrl: conversation.iconUrl ?? null,
            createdById: conversation.createdById ?? null,
            myRole,
            memberCount: members.length,
            members,
            lastMessageAt: conversation.lastMessageAt,
            createdAt: conversation.createdAt,
        };
    }

    private async requireOwnMessage(
        accountId: string,
        conversationId: string,
        messageId: string,
    ) {
        const [message] = await db
            .select(messageColumns)
            .from(discussMessages)
            .where(
                and(
                    eq(discussMessages.id, messageId),
                    eq(discussMessages.conversationId, conversationId),
                ),
            )
            .limit(1);

        if (!message) throw new AppError("Message not found.", 404);
        if (message.senderId !== accountId) {
            throw new AppError("You can only manage your own messages.", 403);
        }

        return message;
    }

    private async requireGroupManager(
        accountId: string,
        conversationId: string,
    ) {
        const { conversation, member, role } = await this.requireAccess(
            accountId,
            conversationId,
        );
        if (conversation.type !== "group") {
            throw new AppError("This is not a group conversation.", 400);
        }
        const actorRole = normalizeRole(member?.role ?? role);
        if (!isGroupManager(actorRole)) {
            throw new AppError(
                "Only the group owner or admins can manage this group.",
                403,
            );
        }
        return { conversation, member, role: actorRole };
    }

    private async requireAccess(accountId: string, conversationId: string) {
        const [conversation] = await db
            .select()
            .from(conversations)
            .where(eq(conversations.id, conversationId))
            .limit(1);

        if (!conversation) {
            // 404 rather than 403 so conversation ids can't be probed.
            throw new AppError("Conversation not found.", 404);
        }

        if (conversation.type === "group") {
            const [member] = await db
                .select()
                .from(conversationMembers)
                .where(
                    and(
                        eq(conversationMembers.conversationId, conversationId),
                        eq(conversationMembers.accountId, accountId),
                    ),
                )
                .limit(1);

            if (!member) {
                throw new AppError("Conversation not found.", 404);
            }

            return {
                conversation,
                member,
                role: normalizeRole(member.role) as GroupRole | null,
            };
        }

        if (
            conversation.participantOneId !== accountId &&
            conversation.participantTwoId !== accountId
        ) {
            throw new AppError("Conversation not found.", 404);
        }

        return { conversation, member: null as MemberRow | null, role: null };
    }
}

export const discussService = new DiscussService();
export default discussService;
