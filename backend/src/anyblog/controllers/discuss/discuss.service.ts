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

import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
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
    conversations,
    discussMessageReactions,
    discussMessages,
    follows,
} from "../../models/schema.ts";

const MAX_MESSAGE_LENGTH = 4000;
const MAX_REACTION_LENGTH = 32;
const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;

const publicUserColumns = {
    id: accounts.id,
    username: accounts.username,
    displayName: accounts.displayName,
    avatarUrl: accounts.avatarUrl,
    bio: accounts.bio,
    bloodGroup: accounts.bloodGroup,
};

const messageColumns = {
    id: discussMessages.id,
    conversationId: discussMessages.conversationId,
    senderId: discussMessages.senderId,
    content: discussMessages.content,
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

type MessageRow = {
    id: string;
    conversationId: string;
    senderId: string;
    content: string;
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

type ReactionDto = {
    emoji: string;
    count: number;
    accountIds: string[];
    reactedByMe: boolean;
};

function serializeMessage(
    row: MessageRow,
    replyTo: ReplyPreviewRow | null,
    reactions: ReactionDto[],
) {
    const deleted = Boolean(row.deletedAt);
    return {
        ...row,
        content: deleted ? "" : row.content,
        mediaUrl: deleted ? null : row.mediaUrl ?? null,
        mediaType: deleted ? null : row.mediaType ?? null,
        replyTo:
            row.replyToId && replyTo
                ? {
                      id: replyTo.id,
                      senderId: replyTo.senderId,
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
    const replyRows = replyIds.length
        ? await db
              .select(replyPreviewColumns)
              .from(discussMessages)
              .where(inArray(discussMessages.id, replyIds))
        : [];
    const replyMap = new Map(replyRows.map((row) => [row.id, row]));

    const messageIds = rows.map((row) => row.id);
    const reactionRows = messageIds.length
        ? await db
              .select({
                  messageId: discussMessageReactions.messageId,
                  accountId: discussMessageReactions.accountId,
                  emoji: discussMessageReactions.emoji,
              })
              .from(discussMessageReactions)
              .where(inArray(discussMessageReactions.messageId, messageIds))
        : [];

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
        return serializeMessage(row, replyTo, reactions);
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
    conversation: { participantOneId: string; participantTwoId: string },
    accountId: string,
): string =>
    conversation.participantOneId === accountId
        ? conversation.participantTwoId
        : conversation.participantOneId;

/* ============================================================
   DISCUSS SERVICE — direct messages for followers/following
   ============================================================ */

export class DiscussService {
    /**
     * People the account follows or is followed by (deduplicated), excluding
     * anyone blocked in either direction.
     */
    public async listContacts(accountId: string) {
        const followingRows = await db
            .select(publicUserColumns)
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followingId))
            .where(
                and(
                    eq(follows.followerId, accountId),
                    notBlockedWith(accountId, follows.followingId),
                ),
            );

        const followerRows = await db
            .select(publicUserColumns)
            .from(follows)
            .innerJoin(accounts, eq(accounts.id, follows.followerId))
            .where(
                and(
                    eq(follows.followingId, accountId),
                    notBlockedWith(accountId, follows.followerId),
                ),
            );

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

        const existingConversations = await db
            .select({
                id: conversations.id,
                participantOneId: conversations.participantOneId,
                participantTwoId: conversations.participantTwoId,
            })
            .from(conversations)
            .where(
                or(
                    eq(conversations.participantOneId, accountId),
                    eq(conversations.participantTwoId, accountId),
                ),
            );

        for (const conversation of existingConversations) {
            const otherId = otherParticipant(conversation, accountId);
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

    public async listConversations(accountId: string) {
        const rows = await db
            .select()
            .from(conversations)
            .where(
                or(
                    eq(conversations.participantOneId, accountId),
                    eq(conversations.participantTwoId, accountId),
                ),
            )
            .orderBy(
                desc(
                    sql`coalesce(${conversations.lastMessageAt}, ${conversations.createdAt})`,
                ),
            );

        if (rows.length === 0) return { conversations: [] };

        // Hide conversations with accounts blocked in either direction.
        const blockedRows = await db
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
            );

        const blockedIds = new Set(
            blockedRows.map((row) =>
                row.blockerId === accountId ? row.blockedId : row.blockerId,
            ),
        );

        const visible = rows.filter(
            (row) => !blockedIds.has(otherParticipant(row, accountId)),
        );
        if (visible.length === 0) return { conversations: [] };

        const otherIds = [
            ...new Set(visible.map((row) => otherParticipant(row, accountId))),
        ];
        const users = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(inArray(accounts.id, otherIds));
        const userMap = new Map(users.map((user) => [user.id, user]));

        const conversationIds = visible.map((row) => row.id);
        const unreadRows = await db
            .select({
                conversationId: discussMessages.conversationId,
                count: sql<number>`count(*)::int`,
            })
            .from(discussMessages)
            .where(
                and(
                    inArray(discussMessages.conversationId, conversationIds),
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.readAt),
                ),
            )
            .groupBy(discussMessages.conversationId);
        const unreadMap = new Map(
            unreadRows.map((row) => [row.conversationId, Number(row.count)]),
        );

        const withLastMessage = await Promise.all(
            visible.map(async (conversation) => {
                const [lastMessage] = await db
                    .select(messageColumns)
                    .from(discussMessages)
                    .where(
                        eq(discussMessages.conversationId, conversation.id),
                    )
                    .orderBy(
                        desc(discussMessages.createdAt),
                        desc(discussMessages.id),
                    )
                    .limit(1);

                return {
                    id: conversation.id,
                    otherUser:
                        userMap.get(otherParticipant(conversation, accountId)) ??
                        null,
                    lastMessage: lastMessage
                        ? serializeMessage(lastMessage, null, [])
                        : null,
                    unreadCount: unreadMap.get(conversation.id) ?? 0,
                    lastMessageAt: conversation.lastMessageAt,
                    createdAt: conversation.createdAt,
                };
            }),
        );

        return {
            conversations: withLastMessage.filter(
                (conversation) => conversation.otherUser !== null,
            ),
        };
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
            .values({ participantOneId, participantTwoId })
            .onConflictDoNothing()
            .returning();

        let conversation = inserted;
        if (!conversation) {
            const [existing] = await db
                .select()
                .from(conversations)
                .where(
                    and(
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
                otherUser: target,
                lastMessageAt: conversation.lastMessageAt,
                createdAt: conversation.createdAt,
            },
        };
    }

    public async getMessages(
        accountId: string,
        conversationId: string,
        options: { limit?: number; before?: string } = {},
    ) {
        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
        const otherId = otherParticipant(conversation, accountId);

        if (await isBlockedBetween(accountId, otherId)) {
            throw new AppError("You can't view this conversation.", 403);
        }

        const rawLimit = Number(options.limit);
        const limit =
            Number.isFinite(rawLimit) && rawLimit > 0
                ? Math.min(Math.trunc(rawLimit), MAX_PAGE_SIZE)
                : DEFAULT_PAGE_SIZE;

        const conditions = [eq(discussMessages.conversationId, conversationId)];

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

    public async sendMessage(
        accountId: string,
        conversationId: string,
        content: string,
        options: {
            replyToId?: string | null;
            mediaUrl?: string | null;
            mediaType?: string | null;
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
        let media: { url: string; type: "image" | "video" } | null = null;
        if (rawMediaUrl) {
            const asset = resolveCloudinaryAsset(rawMediaUrl, accountId);
            if (!asset) {
                throw new AppError(
                    "Attachments must be uploaded from your account.",
                    400,
                );
            }
            const requestedType =
                options.mediaType === "image" || options.mediaType === "video"
                    ? options.mediaType
                    : null;
            if (!requestedType) {
                throw new AppError(
                    "Attachment type must be image or video.",
                    400,
                );
            }
            if (asset.resourceType !== requestedType) {
                throw new AppError(
                    "Attachment type does not match the uploaded file.",
                    400,
                );
            }
            media = { url: rawMediaUrl, type: requestedType };
        }

        if (!text && !media) {
            throw new AppError("Message cannot be empty.", 400);
        }

        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
        const otherId = otherParticipant(conversation, accountId);

        if (await isBlockedBetween(accountId, otherId)) {
            throw new AppError("You can't message this user.", 403);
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
                    mediaUrl: media?.url ?? null,
                    mediaType: media?.type ?? null,
                    replyToId: replyTarget?.id ?? null,
                })
                .returning(messageColumns);

            await trx
                .update(conversations)
                .set({ lastMessageAt: now })
                .where(eq(conversations.id, conversationId));

            return inserted;
        });

        return {
            message: serializeMessage(created, replyTarget, []),
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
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

        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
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
                ),
            )
            .returning(messageColumns);

        if (!updated) throw new AppError("Message not found.", 404);
        const [hydrated] = await hydrateMessages(accountId, [updated]);

        return {
            message: hydrated,
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
        };
    }

    public async deleteMessage(
        accountId: string,
        conversationId: string,
        messageId: string,
    ) {
        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
        const message = await this.requireOwnMessage(
            accountId,
            conversationId,
            messageId,
        );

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
                void deleteCloudinaryAsset(message.mediaUrl, accountId);
            }
            target = updated ?? message;
        }

        const [hydrated] = await hydrateMessages(accountId, [target]);

        return {
            message: hydrated,
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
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

        const conversation = await this.requireParticipant(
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
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
        };
    }

    public async markRead(accountId: string, conversationId: string) {
        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );

        const now = new Date();
        const updated = await db
            .update(discussMessages)
            .set({
                readAt: now,
                deliveredAt: sql`coalesce(${discussMessages.deliveredAt}, ${now})`,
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
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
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
        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
        const now = new Date();
        const conditions = [
            eq(discussMessages.conversationId, conversationId),
            ne(discussMessages.senderId, accountId),
            isNull(discussMessages.deliveredAt),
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
            participantIds: [
                conversation.participantOneId,
                conversation.participantTwoId,
            ],
        };
    }

    /**
     * Called when a user's socket comes online: every still-undelivered message
     * addressed to them is marked delivered and broadcast per conversation.
     */
    public async markAllPendingDelivered(accountId: string) {
        const pending = await db
            .select({
                id: discussMessages.id,
                conversationId: discussMessages.conversationId,
            })
            .from(discussMessages)
            .where(
                and(
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.deliveredAt),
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
                ],
            })),
        };
    }

    public async getUnreadCount(accountId: string) {
        const [row] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(discussMessages)
            .innerJoin(
                conversations,
                eq(conversations.id, discussMessages.conversationId),
            )
            .where(
                and(
                    or(
                        eq(conversations.participantOneId, accountId),
                        eq(conversations.participantTwoId, accountId),
                    ),
                    ne(discussMessages.senderId, accountId),
                    isNull(discussMessages.readAt),
                ),
            );

        return { unreadCount: Number(row?.count ?? 0) };
    }

    /** Used by the WebSocket layer to forward typing events safely. */
    public async getParticipantIds(
        accountId: string,
        conversationId: string,
    ) {
        const conversation = await this.requireParticipant(
            accountId,
            conversationId,
        );
        return [
            conversation.participantOneId,
            conversation.participantTwoId,
        ];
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

    private async requireParticipant(
        accountId: string,
        conversationId: string,
    ) {
        const [conversation] = await db
            .select()
            .from(conversations)
            .where(eq(conversations.id, conversationId))
            .limit(1);

        if (
            !conversation ||
            (conversation.participantOneId !== accountId &&
                conversation.participantTwoId !== accountId)
        ) {
            // 404 rather than 403 so conversation ids can't be probed.
            throw new AppError("Conversation not found.", 404);
        }

        return conversation;
    }
}

export const discussService = new DiscussService();
export default discussService;
