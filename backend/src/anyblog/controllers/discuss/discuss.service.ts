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
import { db } from "../../db/db.ts";
import {
    accounts,
    blocks,
    conversations,
    discussMessages,
    follows,
} from "../../models/schema.ts";

const MAX_MESSAGE_LENGTH = 4000;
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
    readAt: discussMessages.readAt,
    createdAt: discussMessages.createdAt,
};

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
                    lastMessage: lastMessage ?? null,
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

        return {
            messages: page.reverse(),
            hasMore,
            nextCursor,
        };
    }

    public async sendMessage(
        accountId: string,
        conversationId: string,
        content: string,
    ) {
        const text = typeof content === "string" ? content.trim() : "";
        if (!text) throw new AppError("Message cannot be empty.", 400);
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
        const otherId = otherParticipant(conversation, accountId);

        if (await isBlockedBetween(accountId, otherId)) {
            throw new AppError("You can't message this user.", 403);
        }

        const now = new Date();
        const message = await db.transaction(async (trx) => {
            const [created] = await trx
                .insert(discussMessages)
                .values({
                    conversationId,
                    senderId: accountId,
                    content: text,
                })
                .returning(messageColumns);

            await trx
                .update(conversations)
                .set({ lastMessageAt: now })
                .where(eq(conversations.id, conversationId));

            return created;
        });

        return {
            message,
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
            .set({ readAt: now })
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
