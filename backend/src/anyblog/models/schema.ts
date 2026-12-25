// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { v7 as uuidv7 } from "uuid";
import { relations, sql } from "drizzle-orm";
import {
    pgTable,
    uuid,
    text,
    timestamp,
    pgEnum,
    boolean,
    integer,
    jsonb,
    index,
    uniqueIndex,
    check,
    type AnyPgColumn,
} from "drizzle-orm/pg-core";

/* ============================================
 * ENUMS
 * ============================================ */

export const mediaTypeEnum = pgEnum("media_type", ["photo", "video"]);
export const postStatusEnum = pgEnum("post_status", ["draft", "published"]);
export const postVoteDirectionEnum = pgEnum("post_vote_direction", [
    "upvote",
    "downvote",
]);
export const otpPurposeEnum = pgEnum("otp_purpose", [
    "signin",
    "password_reset",
]);
export const accountRoleEnum = pgEnum("account_role", [
    "user",
    "moderator",
    "admin",
]);
export const contentTargetTypeEnum = pgEnum("content_target_type", [
    "post",
    "comment",
    "reel",
    "reel_comment",
    "discuss_message",
    "group_post",
    "group_comment",
    "user",
]);
export const reportReasonEnum = pgEnum("report_reason", [
    "spam",
    "harassment",
    "hate",
    "nudity",
    "violence",
    "misinformation",
    "impersonation",
    "other",
]);
export const reportStatusEnum = pgEnum("report_status", [
    "open",
    "reviewing",
    "resolved",
    "dismissed",
]);
export const moderationActionTypeEnum = pgEnum("moderation_action_type", [
    "remove_content",
    "suspend_user",
    "unsuspend_user",
]);

/* ============================================
 * ACCOUNTS
 * ============================================ */

export const accounts = pgTable(
    "accounts",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        email: text("email").notNull().unique(),
        username: text("username").notNull().unique(),
        displayName: text("display_name"),
        avatarUrl: text("avatar_url"),
        coverUrl: text("cover_url"),
        bio: text("bio"),
        currentCity: text("current_city"),
        hometown: text("hometown"),
        workplace: text("workplace"),
        education: text("education"),
        relationshipStatus: text("relationship_status"),
        birthday: text("birthday"),
        gender: text("gender"),
        languages: text("languages"),
        interests: text("interests"),
        showPersonalDetailsOnProfile: boolean("show_personal_details_on_profile")
            .default(false)
            .notNull(),
        phoneNumber: text("phone_number"),
        showPhoneOnProfile: boolean("show_phone_on_profile")
            .default(false)
            .notNull(),
        websiteUrl: text("website_url"),
        twitterUrl: text("twitter_url"),
        facebookUrl: text("facebook_url"),
        githubUrl: text("github_url"),
        linkedinUrl: text("linkedin_url"),
        bloodGroup: text("blood_group"),
        showGroupsOnProfile: boolean("show_groups_on_profile")
            .default(true)
            .notNull(),

        emailVerified: boolean("email_verified").default(false).notNull(),
        role: accountRoleEnum("role").default("user").notNull(),
        suspendedAt: timestamp("suspended_at"),
        suspensionReason: text("suspension_reason"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        // The first character must be lowercase; the rest keeps the user's casing.
        check(
            "accounts_username_first_lowercase_chk",
            sql`${table.username} = lower(left(${table.username}, 1)) || substr(${table.username}, 2)`,
        ),
        check(
            "accounts_email_lowercase_chk",
            sql`${table.email} = lower(${table.email})`,
        ),
        check(
            "accounts_blood_group_chk",
            sql`${table.bloodGroup} is null or ${table.bloodGroup} in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')`,
        ),
        uniqueIndex("accounts_username_lower_idx").on(
            sql`lower(${table.username})`,
        ),
        index("accounts_username_trgm_idx").using(
            "gin",
            sql`${table.username} gin_trgm_ops`,
        ),
        index("accounts_display_name_trgm_idx").using(
            "gin",
            sql`${table.displayName} gin_trgm_ops`,
        ),
    ],
);

/* ============================================
 * CREDENTIALS
 * ============================================ */

export const credentials = pgTable(
    "credentials",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        passwordHash: text("password_hash").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [uniqueIndex("credentials_account_idx").on(table.accountId)],
);

/* ============================================
 * SESSIONS
 * ============================================ */

export const sessions = pgTable(
    "sessions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        tokenHash: text("token_hash").notNull().unique(),
        userAgent: text("user_agent"),
        ipAddress: text("ip_address"),
        expiresAt: timestamp("expires_at").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("sessions_account_idx").on(table.accountId),
        index("sessions_expires_idx").on(table.expiresAt),
    ],
);

/* ============================================
 * EMAIL VERIFICATIONS
 * ============================================ */

export const emailVerifications = pgTable(
    "email_verifications",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        tokenHash: text("token_hash").notNull().unique(),
        expiresAt: timestamp("expires_at").notNull(),
        usedAt: timestamp("used_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("email_verifications_account_idx").on(table.accountId),
        index("email_verifications_expires_idx").on(table.expiresAt),
    ],
);

/* ============================================
 * OTP CODES
 * ============================================ */

export const otpCodes = pgTable(
    "otp_codes",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        purpose: otpPurposeEnum("purpose").notNull(),
        codeHash: text("code_hash").notNull(),
        attempts: integer("attempts").default(0).notNull(),
        expiresAt: timestamp("expires_at").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("otp_codes_account_purpose_unique").on(
            table.accountId,
            table.purpose,
        ),
        index("otp_codes_expires_idx").on(table.expiresAt),
    ],
);

/* ============================================
 * POSTS
 * Public URL format:
 * /:username/:slug
 *
 * The UUID remains internal for relations and API operations.
 * ============================================ */

export const posts = pgTable(
    "posts",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        title: text("title").notNull(),
        content: text("content").notNull(),
        coverUrl: text("cover_url"),
        theme: text("theme").default("default").notNull(),
        tags: text("tags")
            .array()
            .default(sql`'{}'::text[]`)
            .notNull(),
        taggedUserIds: uuid("tagged_user_ids")
            .array()
            .default(sql`'{}'::uuid[]`)
            .notNull(),

        slug: text("slug").notNull(),

        status: postStatusEnum("status").default("draft").notNull(),
        publishedAt: timestamp("published_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("posts_slug_unique").on(table.slug),
        index("posts_author_status_created_idx").on(
            table.authorId,
            table.status,
            table.createdAt,
        ),
        index("posts_published_at_idx").on(table.publishedAt),
        index("posts_published_created_idx")
            .on(table.createdAt.desc())
            .where(sql`${table.status} = 'published'`),
        index("posts_tags_idx").using("gin", table.tags),
        index("posts_tagged_user_ids_idx").using("gin", table.taggedUserIds),
        index("posts_title_trgm_idx").using(
            "gin",
            sql`${table.title} gin_trgm_ops`,
        ),
        index("posts_content_trgm_idx").using(
            "gin",
            sql`${table.content} gin_trgm_ops`,
        ),
    ],
);

/* ============================================
 * MEDIA
 * ============================================ */

export const media = pgTable(
    "media",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => posts.id, { onDelete: "cascade" }),
        type: mediaTypeEnum("type").notNull(),
        url: text("url").notNull(),
        altText: text("alt_text"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [index("media_post_idx").on(table.postId)],
);

export const videos = pgTable(
    "videos",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => posts.id, { onDelete: "cascade" }),
        url: text("url").notNull(),
        altText: text("alt_text"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [index("videos_post_idx").on(table.postId)],
);

/* ============================================
 * POST REACTIONS
 * One row per (post, user). Toggling deletes/inserts.
 * ============================================ */

export const postReactions = pgTable(
    "post_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => posts.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("post_reactions_post_account_unique").on(
            table.postId,
            table.accountId,
        ),
        index("post_reactions_post_idx").on(table.postId),
        index("post_reactions_account_idx").on(table.accountId),
    ],
);

/* ============================================
 * POST VOTES
 * One directional vote per (post, user).
 * ============================================ */

export const postVotes = pgTable(
    "post_votes",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => posts.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        direction: postVoteDirectionEnum("direction").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("post_votes_post_account_unique").on(
            table.postId,
            table.accountId,
        ),
        index("post_votes_post_idx").on(table.postId),
        index("post_votes_account_idx").on(table.accountId),
    ],
);

/* ============================================
 * FOLLOWS
 * One row per (follower -> following). Unfollow deletes the row.
 * "Follow back" = the reverse row exists.
 * ============================================ */

export const follows = pgTable(
    "follows",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        followerId: uuid("follower_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        followingId: uuid("following_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("follows_follower_following_unique").on(
            table.followerId,
            table.followingId,
        ),
        index("follows_follower_idx").on(table.followerId),
        index("follows_following_idx").on(table.followingId),
        check(
            "follows_no_self_follow_chk",
            sql`${table.followerId} <> ${table.followingId}`,
        ),
    ],
);

/* ============================================
 * BLOCKS
 * One row per (blocker -> blocked). Blocks are enforced in both
 * directions for feeds, profiles, search, comments and interactions.
 * ============================================ */

export const blocks = pgTable(
    "blocks",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        blockerId: uuid("blocker_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        blockedId: uuid("blocked_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("blocks_blocker_blocked_unique").on(
            table.blockerId,
            table.blockedId,
        ),
        index("blocks_blocker_idx").on(table.blockerId),
        index("blocks_blocked_idx").on(table.blockedId),
        check(
            "blocks_no_self_block_chk",
            sql`${table.blockerId} <> ${table.blockedId}`,
        ),
    ],
);

/* ============================================
 * COMMENTS
 * ============================================ */

export const comments = pgTable(
    "comments",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => posts.id, { onDelete: "cascade" }),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        parentId: uuid("parent_id").references((): any => comments.id, {
            onDelete: "cascade",
        }),
        content: text("content").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("comments_post_created_idx").on(table.postId, table.createdAt),
        index("comments_author_idx").on(table.authorId),
        index("comments_parent_idx").on(table.parentId),
    ],
);

/* ============================================
 * COMMENT REACTIONS
 * One row per (comment, user). Toggling deletes/inserts.
 * ============================================ */

export const commentReactions = pgTable(
    "comment_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        commentId: uuid("comment_id")
            .notNull()
            .references(() => comments.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("comment_reactions_comment_account_unique").on(
            table.commentId,
            table.accountId,
        ),
        index("comment_reactions_comment_idx").on(table.commentId),
        index("comment_reactions_account_idx").on(table.accountId),
    ],
);

/* ============================================
 * REELS — short vertical videos with likes, comments, saves and views.
 * ============================================ */

export const reelVisibilityEnum = pgEnum("reel_visibility", [
    "public",
    "followers",
    "private",
]);

export const reels = pgTable(
    "reels",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        caption: text("caption").notNull().default(""),
        videoUrl: text("video_url").notNull(),
        thumbnailUrl: text("thumbnail_url"),
        audioName: text("audio_name"),
        // True when the reel reuses a video already attached to a site post;
        // deleting the reel must not destroy that shared video asset.
        reuseVideo: boolean("reuse_video").default(false).notNull(),
        visibility: reelVisibilityEnum("visibility")
            .default("public")
            .notNull(),
        viewCount: integer("view_count").default(0).notNull(),
        shareCount: integer("share_count").default(0).notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("reels_author_created_idx").on(
            table.authorId,
            table.createdAt.desc(),
            table.id.desc(),
        ),
        index("reels_created_idx").on(
            table.createdAt.desc(),
            table.id.desc(),
        ),
        index("reels_visibility_idx").on(table.visibility),
    ],
);

export const reelReactions = pgTable(
    "reel_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        reelId: uuid("reel_id")
            .notNull()
            .references(() => reels.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("reel_reactions_reel_account_unique").on(
            table.reelId,
            table.accountId,
        ),
        index("reel_reactions_reel_idx").on(table.reelId),
        index("reel_reactions_account_idx").on(table.accountId),
    ],
);

export const reelSaves = pgTable(
    "reel_saves",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        reelId: uuid("reel_id")
            .notNull()
            .references(() => reels.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("reel_saves_reel_account_unique").on(
            table.reelId,
            table.accountId,
        ),
        index("reel_saves_reel_idx").on(table.reelId),
        index("reel_saves_account_idx").on(table.accountId),
    ],
);

export const reelComments = pgTable(
    "reel_comments",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        reelId: uuid("reel_id")
            .notNull()
            .references(() => reels.id, { onDelete: "cascade" }),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        parentId: uuid("parent_id").references(
            (): AnyPgColumn => reelComments.id,
            { onDelete: "cascade" },
        ),
        content: text("content").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("reel_comments_reel_created_idx").on(
            table.reelId,
            table.createdAt,
            table.id,
        ),
        index("reel_comments_author_idx").on(table.authorId),
        index("reel_comments_parent_idx").on(table.parentId),
    ],
);

export const reelCommentReactions = pgTable(
    "reel_comment_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        commentId: uuid("comment_id")
            .notNull()
            .references(() => reelComments.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("reel_comment_reactions_comment_account_unique").on(
            table.commentId,
            table.accountId,
        ),
        index("reel_comment_reactions_comment_idx").on(table.commentId),
        index("reel_comment_reactions_account_idx").on(table.accountId),
    ],
);

export const notificationTypeEnum = pgEnum("notification_type", [
    "reaction",
    "comment",
    "reply",
    "follow",
    "tag",
    "reel_reaction",
    "reel_comment",
    "group_invite",
    "group_join_request",
    "group_request_approved",
    "group_post_pending",
    "group_post_approved",
]);

export const notifications = pgTable(
    "notifications",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        recipientId: uuid("recipient_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        actorId: uuid("actor_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        type: notificationTypeEnum("type").notNull(),
        postId: uuid("post_id").references(() => posts.id, {
            onDelete: "cascade",
        }),
        commentId: uuid("comment_id").references(() => comments.id, {
            onDelete: "cascade",
        }),
        groupId: uuid("group_id").references((): AnyPgColumn => communityGroups.id, {
            onDelete: "cascade",
        }),
        reelId: uuid("reel_id").references(() => reels.id, {
            onDelete: "cascade",
        }),
        reelCommentId: uuid("reel_comment_id").references(() => reelComments.id, {
            onDelete: "cascade",
        }),
        readAt: timestamp("read_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("notifications_recipient_created_id_idx").on(
            table.recipientId,
            table.createdAt.desc(),
            table.id.desc(),
        ),
        index("notifications_recipient_unread_idx")
            .on(table.recipientId)
            .where(sql`${table.readAt} is null`),
        uniqueIndex("notifications_reaction_unique")
            .on(table.recipientId, table.actorId, table.postId)
            .where(
                sql`${table.type} = 'reaction' and ${table.commentId} is null`,
            ),
        uniqueIndex("notifications_comment_reaction_unique")
            .on(table.recipientId, table.actorId, table.commentId)
            .where(
                sql`${table.type} = 'reaction' and ${table.commentId} is not null`,
            ),
        uniqueIndex("notifications_follow_unique")
            .on(table.recipientId, table.actorId)
            .where(sql`${table.type} = 'follow'`),
        uniqueIndex("notifications_tag_unique")
            .on(table.recipientId, table.actorId, table.postId)
            .where(sql`${table.type} = 'tag'`),
        // Reel ids are only used by reel_reaction rows; reel comment likes carry
        // reel_comment_id so they stay unaffected by this partial unique index.
        // Avoids referencing a newly added enum value in the creating migration.
        uniqueIndex("notifications_reel_reaction_unique")
            .on(table.recipientId, table.actorId, table.reelId)
            .where(sql`${table.reelCommentId} is null`),
        check(
            "notifications_no_self_chk",
            sql`${table.recipientId} <> ${table.actorId}`,
        ),
    ],
);

/* ============================================
 * DISCUSS — direct messages between accounts that follow each other
 * One conversation per unordered pair. participantOneId is always the
 * lexicographically smaller UUID so the pair is unique in the database.
 * ============================================ */

export const conversations = pgTable(
    "conversations",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        type: text("type").notNull().default("direct"),
        kind: text("kind").notNull().default("normal"),
        linkedGroupId: uuid("linked_group_id").references(() => communityGroups.id, { onDelete: "cascade" }),
        name: text("name"),
        iconUrl: text("icon_url"),
        createdById: uuid("created_by_id").references(() => accounts.id, {
            onDelete: "set null",
        }),
        participantOneId: uuid("participant_one_id").references(
            () => accounts.id,
            { onDelete: "cascade" },
        ),
        participantTwoId: uuid("participant_two_id").references(
            () => accounts.id,
            { onDelete: "cascade" },
        ),
        lastMessageAt: timestamp("last_message_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("conversations_pair_unique").on(
            table.participantOneId,
            table.participantTwoId,
        ),
        index("conversations_participant_one_idx").on(table.participantOneId),
        index("conversations_participant_two_idx").on(table.participantTwoId),
        index("conversations_last_message_idx").on(table.lastMessageAt),
        index("conversations_type_idx").on(table.type),
        uniqueIndex("conversations_linked_group_unique").on(table.linkedGroupId),
        check(
            "conversations_no_self_chk",
            sql`${table.participantOneId} <> ${table.participantTwoId}`,
        ),
        check("conversations_kind_chk", sql`${table.kind} in ('normal', 'paid_group')`),
    ],
);

export const conversationMembers = pgTable(
    "conversation_members",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        conversationId: uuid("conversation_id")
            .notNull()
            .references(() => conversations.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        role: text("role").notNull().default("member"),
        lastReadAt: timestamp("last_read_at"),
        joinedAt: timestamp("joined_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("conversation_members_conversation_account_unique").on(
            table.conversationId,
            table.accountId,
        ),
        index("conversation_members_conversation_idx").on(
            table.conversationId,
        ),
        index("conversation_members_account_idx").on(table.accountId),
    ],
);

export const discussMessages = pgTable(
    "discuss_messages",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        conversationId: uuid("conversation_id")
            .notNull()
            .references(() => conversations.id, { onDelete: "cascade" }),
        senderId: uuid("sender_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        content: text("content").notNull(),
        clientMessageId: text("client_message_id"),
        mediaUrl: text("media_url"),
        mediaType: text("media_type"),
        replyToId: uuid("reply_to_id").references(
            (): AnyPgColumn => discussMessages.id,
            { onDelete: "set null" },
        ),
        deliveredAt: timestamp("delivered_at"),
        readAt: timestamp("read_at"),
        editedAt: timestamp("edited_at"),
        deletedAt: timestamp("deleted_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("discuss_messages_conversation_created_idx").on(
            table.conversationId,
            table.createdAt,
            table.id,
        ),
        index("discuss_messages_sender_idx").on(table.senderId),
        index("discuss_messages_reply_idx").on(table.replyToId),
        index("discuss_messages_unread_idx")
            .on(table.conversationId, table.senderId)
            .where(sql`${table.readAt} is null`),
        uniqueIndex("discuss_messages_sender_client_message_unique")
            .on(table.senderId, table.clientMessageId)
            .where(sql`${table.clientMessageId} is not null`),
    ],
);

export const discussMessageReactions = pgTable(
    "discuss_message_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        messageId: uuid("message_id")
            .notNull()
            .references(() => discussMessages.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        emoji: text("emoji").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("discuss_message_reactions_message_account_unique").on(
            table.messageId,
            table.accountId,
        ),
        index("discuss_message_reactions_message_idx").on(table.messageId),
    ],
);

/* ============================================
 * COMMUNITY GROUPS — Facebook-style groups with members, roles and a
 * self-contained post/comment/reaction feed.
 * ============================================ */

export const communityGroups = pgTable(
    "community_groups",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        name: text("name").notNull(),
        slug: text("slug").notNull().unique(),
        description: text("description"),
        coverUrl: text("cover_url"),
        isDedicatedPaid: boolean("is_dedicated_paid").notNull().default(false),
        currentPriceBdt: integer("current_price_bdt"),
        tagline: text("tagline"),
        platformFeeBps: integer("platform_fee_bps").notNull().default(1000),
        privacy: text("privacy").notNull().default("public"),
        category: text("category").notNull().default("general"),
        rules: text("rules"),
        requirePostApproval: boolean("require_post_approval")
            .notNull()
            .default(false),
        allowMemberPosts: boolean("allow_member_posts")
            .notNull()
            .default(true),
        ownerId: uuid("owner_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("community_groups_owner_idx").on(table.ownerId),
        index("community_groups_privacy_idx").on(table.privacy),
        index("community_groups_category_idx").on(table.category),
        index("community_groups_created_idx").on(table.createdAt),
        index("community_groups_name_trgm_idx").using(
            "gin",
            sql`${table.name} gin_trgm_ops`,
        ),
        index("community_groups_slug_trgm_idx").using(
            "gin",
            sql`${table.slug} gin_trgm_ops`,
        ),
        index("community_groups_description_trgm_idx").using(
            "gin",
            sql`${table.description} gin_trgm_ops`,
        ),
        check(
            "community_groups_privacy_chk",
            sql`${table.privacy} in ('public', 'private')`,
        ),
        check("community_groups_paid_price_chk", sql`not ${table.isDedicatedPaid} or ${table.currentPriceBdt} > 0`),
        check("community_groups_fee_bps_chk", sql`${table.platformFeeBps} between 0 and 10000`),
    ],
);

export const communityGroupMembers = pgTable(
    "community_group_members",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        groupId: uuid("group_id")
            .notNull()
            .references(() => communityGroups.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        role: text("role").notNull().default("member"),
        status: text("status").notNull().default("active"),
        phoneNumber: text("phone_number"),
        paidAmountBdt: integer("paid_amount_bdt").notNull().default(0),
        joinedAt: timestamp("joined_at").defaultNow().notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("community_group_members_group_account_unique").on(
            table.groupId,
            table.accountId,
        ),
        index("community_group_members_group_idx").on(table.groupId),
        index("community_group_members_account_idx").on(table.accountId),
        index("community_group_members_status_idx").on(
            table.groupId,
            table.status,
        ),
        check(
            "community_group_members_role_chk",
            sql`${table.role} in ('owner', 'admin', 'moderator', 'member')`,
        ),
        check(
            "community_group_members_status_chk",
            sql`${table.status} in ('active', 'pending', 'banned', 'revoked')`,
        ),
    ],
);

export const paidGroupPayments = pgTable("paid_group_payments", {
    id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
    groupId: uuid("group_id").notNull().references(() => communityGroups.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    phoneNumber: text("phone_number").notNull(),
    provider: text("provider").notNull().default("bkash"),
    expectedAmountBdt: integer("expected_amount_bdt").notNull(),
    platformFeeBps: integer("platform_fee_bps").notNull(),
    status: text("status").notNull().default("pending"),
    trxId: text("trx_id").unique(),
    rawPayload: jsonb("raw_payload"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [
    index("paid_group_payments_group_account_idx").on(table.groupId, table.accountId),
    check("paid_group_payments_amount_chk", sql`${table.expectedAmountBdt} > 0`),
    check("paid_group_payments_status_chk", sql`${table.status} in ('pending', 'completed', 'failed', 'refunded')`),
]);

export const creatorWallets = pgTable("creator_wallets", {
    accountId: uuid("account_id").primaryKey().references(() => accounts.id, { onDelete: "cascade" }),
    pendingBalanceBdt: integer("pending_balance_bdt").notNull().default(0),
    availableBalanceBdt: integer("available_balance_bdt").notNull().default(0),
    updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
}, (table) => [
    check("creator_wallets_nonnegative_chk", sql`${table.pendingBalanceBdt} >= 0 and ${table.availableBalanceBdt} >= 0`),
]);

export const creatorWalletLedger = pgTable("creator_wallet_ledger", {
    id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").references(() => paidGroupPayments.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    amountBdt: integer("amount_bdt").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [index("creator_wallet_ledger_account_created_idx").on(table.accountId, table.createdAt)]);

export const paidGroupPlaylists = pgTable("paid_group_playlists", {
    id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
    groupId: uuid("group_id").notNull().references(() => communityGroups.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [index("paid_group_playlists_group_order_idx").on(table.groupId, table.sortOrder)]);

export const paidGroupVideos = pgTable("paid_group_videos", {
    id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
    groupId: uuid("group_id").notNull().references(() => communityGroups.id, { onDelete: "cascade" }),
    playlistId: uuid("playlist_id").notNull().references(() => paidGroupPlaylists.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    storageKey: text("storage_key").notNull(),
    isPreview: boolean("is_preview").notNull().default(false),
    durationSeconds: integer("duration_seconds"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [index("paid_group_videos_playlist_order_idx").on(table.playlistId, table.sortOrder), check("paid_group_videos_duration_chk", sql`${table.durationSeconds} is null or ${table.durationSeconds} >= 0`)]);

export const communityGroupPosts = pgTable(
    "community_group_posts",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        groupId: uuid("group_id")
            .notNull()
            .references(() => communityGroups.id, { onDelete: "cascade" }),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        title: text("title").notNull().default(""),
        content: text("content").notNull(),
        theme: text("theme").notNull().default("default"),
        tags: text("tags")
            .array()
            .default(sql`'{}'::text[]`)
            .notNull(),
        taggedUserIds: uuid("tagged_user_ids")
            .array()
            .default(sql`'{}'::uuid[]`)
            .notNull(),
        imageUrl: text("image_url"),
        videoUrl: text("video_url"),
        status: text("status").notNull().default("published"),
        isPinned: boolean("is_pinned").notNull().default(false),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("community_group_posts_group_created_idx").on(
            table.groupId,
            table.createdAt,
            table.id,
        ),
        index("community_group_posts_author_idx").on(table.authorId),
        index("community_group_posts_group_status_idx").on(
            table.groupId,
            table.status,
        ),
        check(
            "community_group_posts_status_chk",
            sql`${table.status} in ('published', 'pending')`,
        ),
        index("community_group_posts_tags_idx").using("gin", table.tags),
        index("community_group_posts_tagged_users_idx").using(
            "gin",
            table.taggedUserIds,
        ),
    ],
);

export const communityGroupPostVotes = pgTable(
    "community_group_post_votes",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => communityGroupPosts.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        direction: postVoteDirectionEnum("direction").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("community_group_post_votes_post_account_unique").on(
            table.postId,
            table.accountId,
        ),
        index("community_group_post_votes_post_idx").on(table.postId),
        index("community_group_post_votes_account_idx").on(table.accountId),
    ],
);

export const communityGroupPostMedia = pgTable(
    "community_group_post_media",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => communityGroupPosts.id, { onDelete: "cascade" }),
        type: text("type").notNull(),
        url: text("url").notNull(),
        position: integer("position").notNull().default(0),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("community_group_post_media_post_idx").on(
            table.postId,
            table.position,
        ),
        check(
            "community_group_post_media_type_chk",
            sql`${table.type} in ('image', 'video')`,
        ),
    ],
);

export const communityGroupInvites = pgTable(
    "community_group_invites",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        groupId: uuid("group_id")
            .notNull()
            .references(() => communityGroups.id, { onDelete: "cascade" }),
        inviterId: uuid("inviter_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        inviteeId: uuid("invitee_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        status: text("status").notNull().default("pending"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("community_group_invites_group_invitee_unique").on(
            table.groupId,
            table.inviteeId,
        ),
        index("community_group_invites_invitee_status_idx").on(
            table.inviteeId,
            table.status,
        ),
        index("community_group_invites_inviter_idx").on(table.inviterId),
        check(
            "community_group_invites_status_chk",
            sql`${table.status} in ('pending', 'accepted', 'declined')`,
        ),
    ],
);

export const communityGroupPostComments = pgTable(
    "community_group_post_comments",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => communityGroupPosts.id, { onDelete: "cascade" }),
        authorId: uuid("author_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        parentId: uuid("parent_id").references(
            (): AnyPgColumn => communityGroupPostComments.id,
            { onDelete: "cascade" },
        ),
        content: text("content").notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("community_group_post_comments_post_created_idx").on(
            table.postId,
            table.createdAt,
            table.id,
        ),
        index("community_group_post_comments_parent_idx").on(
            table.postId,
            table.parentId,
        ),
        index("community_group_post_comments_author_idx").on(table.authorId),
    ],
);

export const communityGroupPostReactions = pgTable(
    "community_group_post_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        postId: uuid("post_id")
            .notNull()
            .references(() => communityGroupPosts.id, { onDelete: "cascade" }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("community_group_post_reactions_post_account_unique").on(
            table.postId,
            table.accountId,
        ),
        index("community_group_post_reactions_post_idx").on(table.postId),
        index("community_group_post_reactions_account_idx").on(
            table.accountId,
        ),
    ],
);

export const communityGroupCommentReactions = pgTable(
    "community_group_comment_reactions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        commentId: uuid("comment_id")
            .notNull()
            .references(() => communityGroupPostComments.id, {
                onDelete: "cascade",
            }),
        accountId: uuid("account_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex(
            "community_group_comment_reactions_comment_account_unique",
        ).on(table.commentId, table.accountId),
        index("community_group_comment_reactions_comment_idx").on(
            table.commentId,
        ),
        index("community_group_comment_reactions_account_idx").on(
            table.accountId,
        ),
    ],
);

/* ============================================
 * RELATIONS
 * ============================================ */

export const notificationsRelations = relations(notifications, ({ one }) => ({
    recipient: one(accounts, {
        fields: [notifications.recipientId],
        references: [accounts.id],
        relationName: "notification_recipient",
    }),
    actor: one(accounts, {
        fields: [notifications.actorId],
        references: [accounts.id],
        relationName: "notification_actor",
    }),
    post: one(posts, {
        fields: [notifications.postId],
        references: [posts.id],
    }),
    comment: one(comments, {
        fields: [notifications.commentId],
        references: [comments.id],
    }),
    group: one(communityGroups, {
        fields: [notifications.groupId],
        references: [communityGroups.id],
    }),
    reel: one(reels, {
        fields: [notifications.reelId],
        references: [reels.id],
    }),
    reelComment: one(reelComments, {
        fields: [notifications.reelCommentId],
        references: [reelComments.id],
    }),
}));

export const accountsRelations = relations(accounts, ({ one, many }) => ({
    credential: one(credentials, {
        fields: [accounts.id],
        references: [credentials.accountId],
    }),
    sessions: many(sessions),
    emailVerifications: many(emailVerifications),
    otpCodes: many(otpCodes),
    posts: many(posts),
    comments: many(comments),
    reactions: many(postReactions),
    commentReactions: many(commentReactions),
    votes: many(postVotes),
    following: many(follows, { relationName: "follower" }),
    followers: many(follows, { relationName: "following" }),

    // Notifications received by this account and notifications created by it.
    notificationsReceived: many(notifications, {
        relationName: "notification_recipient",
    }),
    notificationsSent: many(notifications, {
        relationName: "notification_actor",
    }),

    conversationsAsParticipantOne: many(conversations, {
        relationName: "conversation_participant_one",
    }),
    conversationsAsParticipantTwo: many(conversations, {
        relationName: "conversation_participant_two",
    }),
    discussMessages: many(discussMessages),
}));

export const credentialsRelations = relations(credentials, ({ one }) => ({
    account: one(accounts, {
        fields: [credentials.accountId],
        references: [accounts.id],
    }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
    account: one(accounts, {
        fields: [sessions.accountId],
        references: [accounts.id],
    }),
}));

export const emailVerificationsRelations = relations(
    emailVerifications,
    ({ one }) => ({
        account: one(accounts, {
            fields: [emailVerifications.accountId],
            references: [accounts.id],
        }),
    }),
);

export const otpCodesRelations = relations(otpCodes, ({ one }) => ({
    account: one(accounts, {
        fields: [otpCodes.accountId],
        references: [accounts.id],
    }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
    author: one(accounts, {
        fields: [posts.authorId],
        references: [accounts.id],
    }),
    media: many(media),
    videos: many(videos),
    comments: many(comments),
    reactions: many(postReactions),
    votes: many(postVotes),
    notifications: many(notifications),
}));

export const mediaRelations = relations(media, ({ one }) => ({
    post: one(posts, {
        fields: [media.postId],
        references: [posts.id],
    }),
}));

export const videosRelations = relations(videos, ({ one }) => ({
    post: one(posts, {
        fields: [videos.postId],
        references: [posts.id],
    }),
}));

export const postReactionsRelations = relations(postReactions, ({ one }) => ({
    post: one(posts, {
        fields: [postReactions.postId],
        references: [posts.id],
    }),
    account: one(accounts, {
        fields: [postReactions.accountId],
        references: [accounts.id],
    }),
}));

export const postVotesRelations = relations(postVotes, ({ one }) => ({
    post: one(posts, {
        fields: [postVotes.postId],
        references: [posts.id],
    }),
    account: one(accounts, {
        fields: [postVotes.accountId],
        references: [accounts.id],
    }),
}));

export const commentsRelations = relations(comments, ({ one, many }) => ({
    post: one(posts, {
        fields: [comments.postId],
        references: [posts.id],
    }),
    author: one(accounts, {
        fields: [comments.authorId],
        references: [accounts.id],
    }),
    parent: one(comments, {
        fields: [comments.parentId],
        references: [comments.id],
        relationName: "comment_replies",
    }),
    replies: many(comments, { relationName: "comment_replies" }),
    reactions: many(commentReactions),
    notifications: many(notifications),
}));

export const commentReactionsRelations = relations(
    commentReactions,
    ({ one }) => ({
        comment: one(comments, {
            fields: [commentReactions.commentId],
            references: [comments.id],
        }),
        account: one(accounts, {
            fields: [commentReactions.accountId],
            references: [accounts.id],
        }),
    }),
);

export const followsRelations = relations(follows, ({ one }) => ({
    follower: one(accounts, {
        fields: [follows.followerId],
        references: [accounts.id],
        relationName: "follower",
    }),
    following: one(accounts, {
        fields: [follows.followingId],
        references: [accounts.id],
        relationName: "following",
    }),
}));

export const conversationsRelations = relations(
    conversations,
    ({ one, many }) => ({
        participantOne: one(accounts, {
            fields: [conversations.participantOneId],
            references: [accounts.id],
            relationName: "conversation_participant_one",
        }),
        participantTwo: one(accounts, {
            fields: [conversations.participantTwoId],
            references: [accounts.id],
            relationName: "conversation_participant_two",
        }),
        messages: many(discussMessages),
    }),
);

export const discussMessagesRelations = relations(
    discussMessages,
    ({ one, many }) => ({
        conversation: one(conversations, {
            fields: [discussMessages.conversationId],
            references: [conversations.id],
        }),
        sender: one(accounts, {
            fields: [discussMessages.senderId],
            references: [accounts.id],
        }),
        replyTo: one(discussMessages, {
            fields: [discussMessages.replyToId],
            references: [discussMessages.id],
            relationName: "discuss_message_reply",
        }),
        replies: many(discussMessages, {
            relationName: "discuss_message_reply",
        }),
        reactions: many(discussMessageReactions),
    }),
);

/* ============================================
 * MODERATION & AUDIT
 * ============================================ */

export const contentReports = pgTable(
    "content_reports",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        reporterId: uuid("reporter_id")
            .notNull()
            .references(() => accounts.id, { onDelete: "cascade" }),
        targetType: contentTargetTypeEnum("target_type").notNull(),
        targetId: uuid("target_id").notNull(),
        reason: reportReasonEnum("reason").notNull(),
        details: text("details"),
        status: reportStatusEnum("status").default("open").notNull(),
        resolutionNote: text("resolution_note"),
        reviewedById: uuid("reviewed_by_id").references(() => accounts.id, {
            onDelete: "set null",
        }),
        reviewedAt: timestamp("reviewed_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        uniqueIndex("content_reports_reporter_target_unique").on(
            table.reporterId,
            table.targetType,
            table.targetId,
        ),
        index("content_reports_status_created_idx").on(
            table.status,
            table.createdAt,
        ),
        index("content_reports_target_idx").on(
            table.targetType,
            table.targetId,
        ),
        index("content_reports_reporter_idx").on(table.reporterId),
    ],
);

export const moderationActions = pgTable(
    "moderation_actions",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        moderatorId: uuid("moderator_id").references(() => accounts.id, {
            onDelete: "set null",
        }),
        action: moderationActionTypeEnum("action").notNull(),
        targetType: contentTargetTypeEnum("target_type").notNull(),
        targetId: uuid("target_id").notNull(),
        reason: text("reason"),
        reportId: uuid("report_id").references(() => contentReports.id, {
            onDelete: "set null",
        }),
        metadata: jsonb("metadata")
            .$type<Record<string, unknown>>()
            .default(sql`'{}'::jsonb`)
            .notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("moderation_actions_moderator_idx").on(table.moderatorId),
        index("moderation_actions_target_idx").on(
            table.targetType,
            table.targetId,
        ),
        index("moderation_actions_created_idx").on(table.createdAt),
        index("moderation_actions_report_idx").on(table.reportId),
    ],
);

export const auditLogs = pgTable(
    "audit_logs",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        actorId: uuid("actor_id").references(() => accounts.id, {
            onDelete: "set null",
        }),
        action: text("action").notNull(),
        entityType: text("entity_type").notNull(),
        entityId: text("entity_id"),
        metadata: jsonb("metadata")
            .$type<Record<string, unknown>>()
            .default(sql`'{}'::jsonb`)
            .notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("audit_logs_actor_idx").on(table.actorId),
        index("audit_logs_entity_idx").on(
            table.entityType,
            table.entityId,
        ),
        index("audit_logs_created_idx").on(table.createdAt),
    ],
);

/* ============================================
 * OUTBOX JOBS
 * Transactional job intent table; BullMQ dispatches and executes rows.
 * ============================================ */

export const outboxJobs = pgTable(
    "outbox_jobs",
    {
        id: uuid("id").$defaultFn(() => uuidv7()).primaryKey(),
        type: text("type").notNull(),
        payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
        status: text("status").notNull().default("pending"),
        attempts: integer("attempts").notNull().default(0),
        lastError: text("last_error"),
        availableAt: timestamp("available_at").defaultNow().notNull(),
        completedAt: timestamp("completed_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .notNull()
            .$onUpdate(() => new Date()),
    },
    (table) => [
        index("outbox_jobs_pending_idx")
            .on(table.availableAt, table.createdAt)
            .where(sql`${table.status} = 'pending'`),
        index("outbox_jobs_status_idx").on(table.status),
    ],
);

export const discussMessageReactionsRelations = relations(
    discussMessageReactions,
    ({ one }) => ({
        message: one(discussMessages, {
            fields: [discussMessageReactions.messageId],
            references: [discussMessages.id],
        }),
        account: one(accounts, {
            fields: [discussMessageReactions.accountId],
            references: [accounts.id],
        }),
    }),
);
