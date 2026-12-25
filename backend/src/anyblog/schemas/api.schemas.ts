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

import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
    normalizeUsername,
    USERNAME_ERROR_MESSAGE,
    USERNAME_RE,
} from "../utils/username.ts";

extendZodWithOpenApi(z);

const dateTime = () => z.string().openapi({ format: "date-time" });
const loose = <T extends z.ZodRawShape>(shape: T) =>
    z.object(shape).passthrough();

const usernameField = () =>
    z
        .string()
        .trim()
        .transform((value) => normalizeUsername(value))
        .refine((value) => USERNAME_RE.test(value), {
            message: USERNAME_ERROR_MESSAGE,
        })
        .openapi({ example: "your_username" });

const emailField = () =>
    z
        .string()
        .trim()
        .toLowerCase()
        .max(254, "Invalid email address.")
        .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address.")
        .openapi({ format: "email", example: "you@example.com" });

const isHttpUrl = (value: string) => {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
};

const httpUrlField = (field: string, maxLength: number, allowEmpty = false) =>
    z
        .string()
        .trim()
        .max(maxLength, `${field} can be at most ${maxLength} characters.`)
        .refine(
            (value) => (allowEmpty && value === "") || isHttpUrl(value),
            `${field} must be a valid http(s) URL.`,
        )
        .openapi({ format: "uri", example: "https://example.com" });

const profileUrlField = (field: string) =>
    z.union([z.null(), httpUrlField(field, 500, true)]).optional();

const booleanStringField = () =>
    z
        .preprocess(
            (value) => {
                if (value === "true") return true;
                if (value === "false") return false;
                return value;
            },
            z.boolean().optional(),
        )
        .optional();

const PHONE_ALLOWED_RE = /^[+()\d\s.-]{6,24}$/;
const phoneDigitCount = (value: string) => value.replace(/\D/g, "").length;

export const isValidPhoneNumber = (value: string): boolean => {
    const trimmed = value.trim();
    if (!PHONE_ALLOWED_RE.test(trimmed)) return false;
    const digits = phoneDigitCount(trimmed);
    return digits >= 6 && digits <= 15;
};

const phoneNumberField = () =>
    z
        .union([
            z.null(),
            z.literal(""),
            z
                .string()
                .trim()
                .refine(
                    (value) => value === "" || isValidPhoneNumber(value),
                    "Enter a valid mobile number (6–15 digits).",
                )
                .openapi({ example: "+8801700000000" }),
        ])
        .optional();

const assetUrlField = () => httpUrlField("URL", 2048);

export const BLOOD_GROUP_VALUES = [
    "A+",
    "A-",
    "B+",
    "B-",
    "AB+",
    "AB-",
    "O+",
    "O-",
] as const;

export const BloodGroup = z
    .enum(BLOOD_GROUP_VALUES)
    .openapi("BloodGroup", { example: "O+" });

export const IdParam = z.object({
    id: z.string().uuid(),
});

export const PostIdParam = z.object({
    postId: z.string().uuid(),
});

export const CommentParams = z.object({
    postId: z.string().uuid(),
    commentId: z.string().uuid(),
});

export const UserIdParam = z.object({
    userId: z.string().uuid(),
});

export const UsernameParam = z.object({
    username: usernameField(),
});

export const PostByUsernameParam = z.object({
    username: usernameField(),
    slug: z.string().trim().min(1),
});

export const SearchQuery = z.object({
    q: z
        .string()
        .trim()
        .min(2, "Search needs at least 2 characters.")
        .transform((value) => value.replace(/\s+/g, " ").slice(0, 100))
        .optional(),
    tag: z
        .string()
        .trim()
        .transform((value) =>
            value.replace(/^#+/, "").trim().toLowerCase().slice(0, 30),
        )
        .optional(),
    offset: z.coerce.number().int().min(0).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const FeedQuery = z.object({
    limit: z.coerce.number().int().optional(),
    cursor: z.string().optional(),
    sort: z.string().optional(),
    range: z.string().optional(),
    q: z.string().optional(),
    tag: z.string().optional(),
    tags: z.string().optional(),
    filterTags: z.string().optional(),
    ids: z.string().optional(),
    following: z.string().optional(),
});

export const RelatedQuery = z
    .object({
        limit: z.coerce.number().int().min(1).max(12).optional(),
    })
    .openapi("RelatedQuery");

export const CommentListQuery = z.object({
    limit: z.coerce.number().int().optional(),
    cursor: z.string().optional(),
    sort: z.string().optional(),
    parentId: z.string().uuid().optional(),
});

export const NotificationListQuery = z.object({
    limit: z.coerce.number().int().min(1).max(50).optional(),
    before: z.string().optional(),
});

export const ErrorResponse = z
    .object({
        success: z.literal(false),
        message: z.string(),
    })
    .openapi("ErrorResponse");

export const MessageResponse = z
    .object({
        success: z.literal(true),
        message: z.string(),
    })
    .openapi("MessageResponse");

export const HealthResponse = z
    .object({
        success: z.literal(true),
        message: z.string(),
        database: z.literal("connected"),
        redis: z.enum(["connected", "disabled"]),
    })
    .openapi("HealthResponse");

export const Account = loose({
    id: z.string().uuid(),
    email: z.string().email(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable().optional(),
    bio: z.string().nullable(),
    currentCity: z.string().nullable().optional(),
    hometown: z.string().nullable().optional(),
    workplace: z.string().nullable().optional(),
    education: z.string().nullable().optional(),
    relationshipStatus: z.string().nullable().optional(),
    birthday: z.string().nullable().optional(),
    gender: z.string().nullable().optional(),
    languages: z.string().nullable().optional(),
    interests: z.string().nullable().optional(),
    showPersonalDetailsOnProfile: z.boolean().optional(),
    phoneNumber: z.string().nullable().optional(),
    showPhoneOnProfile: z.boolean().optional(),
    websiteUrl: z.string().nullable(),
    twitterUrl: z.string().nullable(),
    facebookUrl: z.string().nullable(),
    githubUrl: z.string().nullable(),
    linkedinUrl: z.string().nullable(),
    bloodGroup: BloodGroup.nullable(),
    showGroupsOnProfile: z.boolean(),
    emailVerified: z.boolean(),
    role: z.enum(["user", "moderator", "admin"]).optional(),
    createdAt: dateTime().optional(),
}).openapi("Account");

export const SignupAccount = loose({
    id: z.string().uuid(),
    email: z.string().email(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    bio: z.string().nullable(),
    emailVerified: z.boolean(),
    createdAt: dateTime(),
}).openapi("SignupAccount");

export const SignupInput = z
    .object({
        email: emailField(),
        username: usernameField(),
        password: z
            .string({ error: "password is required." })
            .min(8, "password must be at least 8 characters.")
            .max(128, "Password must be at most 128 characters."),
        displayName: z
            .string()
            .trim()
            .max(80, "displayName can be at most 80 characters.")
            .nullable()
            .optional(),
    })
    .openapi("SignupInput");

export const SigninInput = z
    .object({
        identifier: z
            .string({ error: "identifier and password are required." })
            .trim()
            .transform((value) =>
                value.includes("@")
                    ? value.toLowerCase()
                    : normalizeUsername(value),
            )
            .pipe(
                z
                    .string()
                    .min(1, "identifier and password are required.")
                    .max(254, "Invalid credentials."),
            ),
        password: z
            .string({ error: "identifier and password are required." })
            .min(1, "identifier and password are required.")
            .max(128, "Invalid credentials."),
    })
    .openapi("SigninInput");

export const VerifyOtpInput = z
    .object({
        identifier: z
            .string({ error: "identifier and otp are required." })
            .trim()
            .transform((value) =>
                value.includes("@")
                    ? value.toLowerCase()
                    : normalizeUsername(value),
            )
            .pipe(
                z
                    .string()
                    .min(1, "identifier and otp are required.")
                    .max(254, "Invalid or expired code."),
            ),
        otp: z
            .string({ error: "identifier and otp are required." })
            .trim()
            .min(1, "identifier and otp are required."),
    })
    .openapi("VerifyOtpInput");

export const ForgotPasswordInput = z
    .object({
        email: emailField(),
    })
    .openapi("ForgotPasswordInput");

export const ResetPasswordInput = z
    .object({
        email: emailField(),
        otp: z
            .string({ error: "email, otp, and newPassword are required." })
            .trim()
            .min(1, "email, otp, and newPassword are required."),
        newPassword: z
            .string({ error: "email, otp, and newPassword are required." })
            .min(8, "Password must be at least 8 characters.")
            .max(128, "Password must be at most 128 characters."),
    })
    .openapi("ResetPasswordInput");

export const VerifyEmailInput = z
    .object({
        token: z
            .string({ error: "token is required." })
            .trim()
            .min(1, "token is required."),
    })
    .openapi("VerifyEmailInput");

export const SigninOtpData = z
    .object({
        otpRequired: z.literal(true),
        identifier: z.string(),
        maskedEmail: z.string(),
    })
    .openapi("SigninOtpData");

export const AuthSession = z
    .object({
        token: z.string(),
        expiresAt: dateTime(),
        account: z.object({
            id: z.string().uuid(),
            email: z.string().email(),
            username: z.string(),
            displayName: z.string().nullable(),
            avatarUrl: z.string().url().nullable(),
            emailVerified: z.literal(true),
        }),
    })
    .openapi("AuthSession");

export const DashboardStats = z
    .object({
        totalPosts: z.number().int(),
        publishedPosts: z.number().int(),
        draftPosts: z.number().int(),
    })
    .openapi("DashboardStats");

export const AccountPost = z
    .object({
        id: z.string().uuid(),
        title: z.string(),
        tags: z.array(z.string()),
        status: z.enum(["draft", "published"]),
        publishedAt: dateTime().nullable(),
        createdAt: dateTime(),
    })
    .openapi("AccountPost");

export const MeData = z
    .object({
        account: Account,
        stats: DashboardStats,
        posts: z.array(AccountPost),
    })
    .openapi("MeData");

export const UpdateProfileInput = z
    .object({
        username: usernameField().optional(),
        displayName: z
            .string()
            .trim()
            .max(80, "displayName can be at most 80 characters.")
            .nullable()
            .optional(),
        bio: z
            .string()
            .trim()
            .max(1000, "bio can be at most 1000 characters.")
            .nullable()
            .optional(),
        currentCity: z.string().trim().max(120).nullable().optional(),
        hometown: z.string().trim().max(120).nullable().optional(),
        workplace: z.string().trim().max(160).nullable().optional(),
        education: z.string().trim().max(200).nullable().optional(),
        relationshipStatus: z.string().trim().max(80).nullable().optional(),
        birthday: z.iso.date().nullable().optional(),
        gender: z.string().trim().max(80).nullable().optional(),
        languages: z.string().trim().max(300).nullable().optional(),
        interests: z.string().trim().max(500).nullable().optional(),
        showPersonalDetailsOnProfile: booleanStringField(),
        avatarUrl: profileUrlField("avatarUrl"),
        coverUrl: profileUrlField("coverUrl"),
        removeCover: booleanStringField(),
        phoneNumber: phoneNumberField(),
        showPhoneOnProfile: booleanStringField(),
        websiteUrl: profileUrlField("websiteUrl"),
        twitterUrl: profileUrlField("twitterUrl"),
        facebookUrl: profileUrlField("facebookUrl"),
        githubUrl: profileUrlField("githubUrl"),
        linkedinUrl: profileUrlField("linkedinUrl"),
        bloodGroup: z
            .union([BloodGroup, z.literal("")])
            .nullable()
            .optional(),
        showGroupsOnProfile: booleanStringField(),
    })
    .openapi("UpdateProfileInput");

export const PublicUser = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    bio: z.string().nullable(),
    bloodGroup: BloodGroup.nullable(),
}).openapi("PublicUser");

export const PublicProfile = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable().optional(),
    bio: z.string().nullable(),
    currentCity: z.string().nullable().optional(),
    hometown: z.string().nullable().optional(),
    workplace: z.string().nullable().optional(),
    education: z.string().nullable().optional(),
    relationshipStatus: z.string().nullable().optional(),
    birthday: z.string().nullable().optional(),
    gender: z.string().nullable().optional(),
    languages: z.string().nullable().optional(),
    interests: z.string().nullable().optional(),
    showPersonalDetailsOnProfile: z.boolean().optional(),
    phoneNumber: z.string().nullable().optional(),
    showPhoneOnProfile: z.boolean().optional(),
    websiteUrl: z.string().nullable(),
    twitterUrl: z.string().nullable(),
    facebookUrl: z.string().nullable(),
    githubUrl: z.string().nullable(),
    linkedinUrl: z.string().nullable(),
    bloodGroup: BloodGroup.nullable(),
    showGroupsOnProfile: z.boolean().optional(),
    groups: z
        .array(
            z.object({
                id: z.string().uuid(),
                name: z.string(),
                slug: z.string(),
                coverUrl: z.string().nullable(),
                privacy: z.enum(["public", "private"]),
                category: z.string(),
                role: z.string(),
                joinedAt: dateTime().nullable(),
            }),
        )
        .optional(),
    followerCount: z.number().int(),
    followingCount: z.number().int(),
    postCount: z.number().int(),
}).openapi("PublicProfile");

export const FollowListData = z
    .object({
        username: z.string(),
        users: z.array(PublicUser),
    })
    .openapi("FollowListData");

export const FindBloodQuery = z
    .object({
        scope: z.enum(["all", "following", "followers"]).optional(),
        group: z.union([BloodGroup, z.literal("")]).optional(),
        q: z.string().trim().max(100).optional(),
    })
    .openapi("FindBloodQuery");

export const FindBloodPerson = z
    .object({
        id: z.string().uuid(),
        username: z.string(),
        displayName: z.string().nullable(),
        avatarUrl: z.string().url().nullable(),
        bloodGroup: BloodGroup.nullable(),
        phoneNumber: z.string().nullable().optional(),
        isFollowing: z.boolean(),
        isFollower: z.boolean(),
    })
    .openapi("FindBloodPerson");

export const FindBloodData = z
    .object({
        people: z.array(FindBloodPerson),
        total: z.number().int(),
        counts: z.object({
            all: z.number().int(),
            following: z.number().int(),
            followers: z.number().int(),
            withBloodGroup: z.number().int(),
        }),
    })
    .openapi("FindBloodData");

export const PostAuthor = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
}).openapi("PostAuthor");

export const POST_THEME_IDS = [
    "default",
    "rose",
    "technical",
    "cool",
    "fire",
    "romantic",
    "sunset",
    "ocean",
    "forest",
    "lavender",
    "midnight",
    "sand",
    "mint",
    "berry",
    "slate",
    "sunrise",
    "crimson",
    "aurora",
    "galaxy",
    "neon",
    "cherry",
    "golden",
    "peach",
    "sky",
    "ember",
    "matcha",
    "cocoa",
    "orchid",
    "arctic",
] as const;

export const PostTheme = z
    .enum(POST_THEME_IDS)
    .openapi("PostTheme", { example: "sunset" });

export const Post = loose({
    id: z.string().uuid(),
    slug: z.string(),
    title: z.string(),
    content: z.string(),
    coverUrl: z.string().url().nullable().optional(),
    theme: PostTheme.optional(),
    status: z.enum(["draft", "published"]),
    tags: z.array(z.string()),
    authorId: z.string().uuid(),
    author: PostAuthor.optional(),
    createdAt: dateTime(),
    updatedAt: dateTime().optional(),
    publishedAt: dateTime().nullable(),
}).openapi("Post");

export const CreatePostInput = z
    .object({
        title: z
            .string({ error: "Title is required." })
            .trim()
            .min(1, "Title is required.")
            .max(200, "Title can be at most 200 characters."),
        content: z
            .string({ error: "content must be a string." })
            .trim()
            .max(100000, "Content can be at most 100000 characters."),
        coverUrl: z
            .union([z.null(), httpUrlField("coverUrl", 2048, true)])
            .optional(),
        theme: PostTheme.optional(),
        status: z.enum(["draft", "published"]),
        tags: z
            .array(
                z
                    .string()
                    .trim()
                    .max(30, "Each tag can be at most 30 characters."),
            )
            .max(10, "A post can have at most 10 tags.")
            .optional(),
        taggedUserIds: z
            .array(z.string().uuid())
            .max(10, "A post can have at most 10 tagged users.")
            .optional(),
        imageUrl: z
            .union([z.null(), httpUrlField("imageUrl", 2048, true)])
            .optional(),
        imageUrls: z.array(assetUrlField()).max(20).optional(),
        videoUrls: z.array(assetUrlField()).max(10).optional(),
    })
    .openapi("CreatePostInput");

export const UpdatePostInput = z
    .object({
        title: z
            .string()
            .trim()
            .min(1, "Title cannot be empty.")
            .max(200, "Title can be at most 200 characters.")
            .optional(),
        content: z
            .string()
            .trim()
            .max(100000, "Content can be at most 100000 characters.")
            .optional(),
        coverUrl: z
            .union([z.null(), httpUrlField("coverUrl", 2048, true)])
            .optional(),
        theme: PostTheme.optional(),
        status: z.enum(["draft", "published"]).optional(),
        tags: z
            .array(
                z
                    .string()
                    .trim()
                    .max(30, "Each tag can be at most 30 characters."),
            )
            .max(10, "A post can have at most 10 tags.")
            .optional(),
        taggedUserIds: z
            .array(z.string().uuid())
            .max(10, "A post can have at most 10 tagged users.")
            .optional(),
        imageUrl: httpUrlField("imageUrl", 2048, true).optional(),
        imageUrls: z.array(assetUrlField()).max(20).optional(),
        videoUrls: z.array(assetUrlField()).max(10).optional(),
        removeImage: z.boolean().optional(),
    })
    .openapi("UpdatePostInput");

export const VoteInput = z
    .object({
        direction: z.enum(["upvote", "downvote"]),
    })
    .openapi("VoteInput");

export const FeedData = z
    .object({
        posts: z.array(Post),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
    })
    .openapi("FeedData");

export const Comment = loose({
    id: z.string().uuid(),
    postId: z.string().uuid(),
    parentId: z.string().uuid().nullable(),
    content: z.string(),
    author: PublicUser.optional(),
    createdAt: dateTime(),
    updatedAt: dateTime().optional(),
}).openapi("Comment");

export const CommentInput = z
    .object({
        content: z
            .string({ error: "Comment cannot be empty." })
            .trim()
            .min(1, "Comment cannot be empty."),
        parentId: z
            .union([z.string().uuid(), z.literal(""), z.null()])
            .optional(),
    })
    .openapi("CommentInput");

export const CommentUpdateInput = z
    .object({
        content: z
            .string({ error: "Comment cannot be empty." })
            .trim()
            .min(1, "Comment cannot be empty."),
    })
    .openapi("CommentUpdateInput");

export const CommentListData = loose({
    comments: z.array(Comment),
    nextCursor: z.string().nullable().optional(),
    hasMore: z.boolean().optional(),
}).openapi("CommentListData");

export const ToggleResult = loose({
    liked: z.boolean(),
}).openapi("ToggleResult");

export const Notification = loose({
    id: z.string().uuid(),
    type: z.string(),
    read: z.boolean(),
    readAt: dateTime().nullable(),
    createdAt: dateTime(),
    actor: PublicUser.nullable(),
    post: loose({
        id: z.string().uuid(),
        title: z.string(),
        slug: z.string(),
        author: z.object({ username: z.string() }).optional(),
    }).nullable(),
    comment: z
        .object({
            id: z.string().uuid(),
            preview: z.string(),
        })
        .nullable(),
}).openapi("Notification");

export const NotificationListData = z
    .object({
        items: z.array(Notification),
        nextCursor: z.string().nullable(),
    })
    .openapi("NotificationListData");

export const UnreadCountData = z
    .object({
        count: z.number().int(),
    })
    .openapi("UnreadCountData");

export const MarkAllReadData = loose({}).openapi("MarkAllReadData");

export const MarkReadData = loose({}).openapi("MarkReadData");

export const SearchData = z
    .object({
        users: z.array(PublicUser),
        tags: z.array(
            z.object({
                name: z.string(),
                count: z.number().int(),
            }),
        ),
        groups: z.array(
            z.object({
                id: z.string().uuid(),
                name: z.string(),
                slug: z.string(),
                description: z.string().nullable(),
                coverUrl: z.string().nullable(),
                privacy: z.enum(["public", "private"]),
                memberCount: z.number().int(),
                postCount: z.number().int(),
                createdAt: dateTime(),
            }),
        ),
        posts: z.array(
            z.object({
                id: z.string().uuid(),
                title: z.string(),
                tags: z.array(z.string()),
                slug: z.string(),
                createdAt: dateTime(),
                snippet: z.string(),
                author: z.object({
                    username: z.string(),
                    displayName: z.string().nullable(),
                    avatarUrl: z.string().url().nullable(),
                }),
            }),
        ),
        pagination: z.object({
            hasMore: z.boolean(),
            nextOffset: z.number().int(),
            limit: z.number().int(),
        }),
    })
    .openapi("SearchData");

export const UploadSignatureInput = z
    .object({
        resourceType: z.enum(["image", "video", "audio"]).optional(),
    })
    .openapi("UploadSignatureInput");

export const UploadSignature = z
    .object({
        cloudName: z.string(),
        apiKey: z.string(),
        folder: z.string(),
        timestamp: z.number().int(),
        signature: z.string(),
        eager: z.string().optional(),
        eager_async: z.boolean().optional(),
    })
    .openapi("UploadSignature");

export const BlockedListData = z
    .object({
        users: z.array(PublicUser).optional(),
    })
    .passthrough()
    .openapi("BlockedListData");

export const BlockResult = loose({}).openapi("BlockResult");

export const FollowResult = loose({}).openapi("FollowResult");

export const ProfileResponse = Account;

export const SignupResponse = z
    .object({
        account: SignupAccount,
    })
    .openapi("SignupResponse");

export const CommentDeleteData = loose({}).openapi("CommentDeleteData");

/* ============================================================
 * Discuss — direct messages between followers/following
 * ============================================================ */

export const ConversationParams = z.object({
    conversationId: z.string().uuid(),
});

export const CreateConversationInput = z
    .object({
        userId: z.string().uuid(),
    })
    .openapi("CreateConversationInput");

export const DiscussMessageParams = z.object({
    conversationId: z.string().uuid(),
    messageId: z.string().uuid(),
});

export const DiscussMessageListQuery = z.object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    before: z.string().optional(),
});

export const SearchDiscussMessagesQuery = z.object({
    q: z.string().trim().min(1, "Search query is required.").max(200),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    before: z.string().optional(),
});

export const CreateGroupInput = z
    .object({
        name: z
            .string()
            .trim()
            .min(1, "Group name is required.")
            .max(80, "Group name can be at most 80 characters."),
        participantIds: z
            .array(z.string().uuid())
            .min(1, "Add at least one other member.")
            .max(99, "A group can have at most 100 members."),
        iconUrl: z.string().trim().url().nullable().optional(),
    })
    .openapi("CreateGroupInput");

export const UpdateGroupInput = z
    .object({
        name: z
            .string()
            .trim()
            .min(1, "Group name is required.")
            .max(80, "Group name can be at most 80 characters.")
            .optional(),
        iconUrl: z.string().trim().url().nullable().optional(),
    })
    .openapi("UpdateGroupInput");

export const AddGroupMemberInput = z
    .object({
        userId: z.string().uuid(),
    })
    .openapi("AddGroupMemberInput");

export const UpdateGroupMemberInput = z
    .object({
        role: z.enum(["owner", "admin", "member"]),
    })
    .openapi("UpdateGroupMemberInput");

export const GroupMemberParams = z.object({
    conversationId: z.string().uuid(),
    accountId: z.string().uuid(),
});

export const DiscussGroupRole = z
    .enum(["owner", "admin", "member"])
    .openapi("DiscussGroupRole");

export const DiscussGroupMember = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    bio: z.string().nullable(),
    role: DiscussGroupRole,
    joinedAt: dateTime(),
}).openapi("DiscussGroupMember");

export const DiscussGroupDetails = z
    .object({
        id: z.string().uuid(),
        type: z.literal("group"),
        name: z.string(),
        iconUrl: z.string().url().nullable(),
        createdById: z.string().uuid().nullable(),
        myRole: DiscussGroupRole,
        memberCount: z.number().int(),
        members: z.array(DiscussGroupMember),
        lastMessageAt: dateTime().nullable(),
        createdAt: dateTime(),
    })
    .openapi("DiscussGroupDetails");

export const DiscussGroupData = z
    .object({
        group: DiscussGroupDetails,
    })
    .openapi("DiscussGroupData");

export const DiscussGroupMutationData = loose({
    conversationId: z.string().uuid(),
    removedAccountId: z.string().uuid().optional(),
    deleted: z.boolean().optional(),
}).openapi("DiscussGroupMutationData");

export const SendDiscussMessageInput = z
    .object({
        content: z
            .string()
            .trim()
            .max(4000, "Message can be at most 4000 characters.")
            .optional()
            .default(""),
        mediaUrl: z.string().trim().url().nullable().optional(),
        mediaType: z.enum(["image", "video", "audio"]).nullable().optional(),
        replyToId: z.string().uuid().nullable().optional(),
        clientMessageId: z.string().trim().min(1).max(100, "clientMessageId can be at most 100 characters.").optional(),
    })
    .openapi("SendDiscussMessageInput");

export const EditDiscussMessageInput = z
    .object({
        content: z
            .string()
            .trim()
            .max(4000, "Message can be at most 4000 characters.")
            .optional()
            .default(""),
    })
    .openapi("EditDiscussMessageInput");

export const ReactDiscussMessageInput = z
    .object({
        emoji: z
            .string()
            .trim()
            .max(32, "Reaction can be at most 32 characters."),
    })
    .openapi("ReactDiscussMessageInput");

export const MarkDiscussDeliveredInput = z
    .object({
        messageId: z.string().uuid().nullable().optional(),
    })
    .openapi("MarkDiscussDeliveredInput");

export const DiscussDeliveredData = loose({
    conversationId: z.string().uuid(),
    deliveredAt: dateTime(),
    messageIds: z.array(z.string().uuid()),
}).openapi("DiscussDeliveredData");

export const DiscussUnreadCountData = z
    .object({
        unreadCount: z.number().int(),
    })
    .openapi("DiscussUnreadCountData");

export const DiscussContact = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    bio: z.string().nullable(),
    bloodGroup: BloodGroup.nullable(),
    isFollowing: z.boolean(),
    isFollower: z.boolean(),
    conversationId: z.string().uuid().nullable(),
}).openapi("DiscussContact");

export const DiscussContactListData = z
    .object({
        contacts: z.array(DiscussContact),
    })
    .openapi("DiscussContactListData");

export const DiscussMessageReaction = z
    .object({
        emoji: z.string(),
        count: z.number().int(),
        accountIds: z.array(z.string().uuid()),
        reactedByMe: z.boolean(),
    })
    .openapi("DiscussMessageReaction");

export const DiscussMessageSender = z
    .object({
        id: z.string().uuid(),
        username: z.string(),
        displayName: z.string().nullable(),
        avatarUrl: z.string().url().nullable(),
    })
    .openapi("DiscussMessageSender");

export const DiscussReplyPreview = z
    .object({
        id: z.string().uuid(),
        senderId: z.string().uuid(),
        content: z.string(),
        mediaUrl: z.string().url().nullable(),
        mediaType: z.enum(["image", "video", "audio"]).nullable(),
        deletedAt: dateTime().nullable(),
        sender: DiscussMessageSender.nullable(),
    })
    .openapi("DiscussReplyPreview");

export const DiscussMessage = loose({
    id: z.string().uuid(),
    conversationId: z.string().uuid(),
    senderId: z.string().uuid(),
    sender: DiscussMessageSender.nullable(),
    content: z.string(),
    mediaUrl: z.string().url().nullable(),
    mediaType: z.enum(["image", "video", "audio"]).nullable(),
    replyToId: z.string().uuid().nullable(),
    replyTo: DiscussReplyPreview.nullable(),
    reactions: z.array(DiscussMessageReaction),
    deliveredAt: dateTime().nullable(),
    readAt: dateTime().nullable(),
    editedAt: dateTime().nullable(),
    deletedAt: dateTime().nullable(),
    createdAt: dateTime(),
}).openapi("DiscussMessage");

export const DiscussMessageListData = z
    .object({
        messages: z.array(DiscussMessage),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
    })
    .openapi("DiscussMessageListData");

export const DiscussConversation = loose({
    id: z.string().uuid(),
    type: z.enum(["direct", "group"]),
    otherUser: PublicUser.nullable(),
    name: z.string().nullable(),
    iconUrl: z.string().url().nullable(),
    memberCount: z.number().int(),
    myRole: DiscussGroupRole.nullable(),
    lastMessage: DiscussMessage.nullable(),
    unreadCount: z.number().int(),
    lastMessageAt: dateTime().nullable(),
    createdAt: dateTime(),
}).openapi("DiscussConversation");

export const DiscussConversationCreatedData = z
    .object({
        conversation: DiscussConversation,
    })
    .openapi("DiscussConversationCreatedData");

export const DiscussConversationListData = z
    .object({
        conversations: z.array(DiscussConversation),
    })
    .openapi("DiscussConversationListData");

export const DiscussBootstrapData = z
    .object({
        conversations: z.array(DiscussConversation),
        contacts: z.array(DiscussContact),
        unreadCount: z.number().int(),
    })
    .openapi("DiscussBootstrapData");

export const DiscussConversationData = z
    .object({
        conversation: DiscussConversation,
    })
    .openapi("DiscussConversationData");

export const DiscussSendMessageData = z
    .object({
        message: DiscussMessage,
    })
    .openapi("DiscussSendMessageData");

export const DiscussReadData = loose({
    conversationId: z.string().uuid(),
    readerId: z.string().uuid(),
    readAt: dateTime(),
    markedCount: z.number().int(),
}).openapi("DiscussReadData");

export const DiscussMeeting = z
    .object({
        conversationId: z.string().uuid(),
        room: z.string(),
        url: z.string().url(),
        startedBy: z.string().uuid(),
        startedAt: dateTime(),
    })
    .openapi("DiscussMeeting");

export const DiscussMeetingData = z
    .object({
        meeting: DiscussMeeting,
        message: DiscussMessage.nullable(),
    })
    .openapi("DiscussMeetingData");

/* ============================================================
 * COMMUNITY GROUPS — Facebook-style groups
 * ============================================================ */

export const CommunityGroupPrivacy = z
    .enum(["public", "private"])
    .openapi("CommunityGroupPrivacy");

export const CommunityGroupRole = z
    .enum(["owner", "admin", "moderator", "member"])
    .openapi("CommunityGroupRole");

export const CommunityGroupMemberStatus = z
    .enum(["active", "pending", "banned"])
    .openapi("CommunityGroupMemberStatus");

export const CommunityGroupCategory = z
    .enum([
        "general",
        "tech",
        "education",
        "sports",
        "health",
        "business",
        "arts",
        "travel",
        "food",
        "music",
        "gaming",
        "local",
        "other",
    ])
    .openapi("CommunityGroupCategory");

export const CommunityGroupPostStatus = z
    .enum(["published", "pending"])
    .openapi("CommunityGroupPostStatus");

export const CommunityGroupInviteStatus = z
    .enum(["pending", "accepted", "declined"])
    .openapi("CommunityGroupInviteStatus");

export const CommunityGroupSlugParam = z.object({
    slug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9-]{2,160}$/, "Invalid group slug."),
});

export const CommunityGroupMemberParams = CommunityGroupSlugParam.extend({
    accountId: z.string().uuid(),
});

export const CommunityGroupPostParams = CommunityGroupSlugParam.extend({
    postId: z.string().uuid(),
});

export const CommunityGroupCommentParams = CommunityGroupPostParams.extend({
    commentId: z.string().uuid(),
});

export const CommunityGroupInviteParams = z.object({
    inviteId: z.string().uuid(),
});

export const CreatePaidGroupInput = z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    tagline: z.string().trim().max(180).optional(),
    coverUrl: z.string().url().max(2048).nullable().optional(),
    priceBdt: z.number().int().min(1).max(100000000),
}).openapi("CreatePaidGroupInput");
export const PaidGroupIdParams = z.object({ groupId: z.string().uuid() });
export const PaidGroupVideoParams = PaidGroupIdParams.extend({ videoId: z.string().uuid() });
export const PaidGroupMemberParams = PaidGroupIdParams.extend({ accountId: z.string().uuid() });
export const PaidGroupCheckoutInput = z.object({ phoneNumber: z.string().trim().min(10).max(16) }).openapi("PaidGroupCheckoutInput");
export const PaidGroupPriceInput = z.object({ priceBdt: z.number().int().min(1).max(100000000) }).openapi("PaidGroupPriceInput");
export const PaidGroupRevokeInput = z.object({ reason: z.string().trim().max(160).optional() }).openapi("PaidGroupRevokeInput");

const communityGroupCoverField = () =>
    z.union([z.null(), httpUrlField("coverUrl", 2048, true)]).optional();

export const CreateCommunityGroupInput = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Group name must be at least 2 characters.")
            .max(80, "Group name can be at most 80 characters."),
        description: z
            .string()
            .trim()
            .max(1000, "Description can be at most 1000 characters.")
            .nullable()
            .optional(),
        coverUrl: communityGroupCoverField(),
        privacy: CommunityGroupPrivacy.optional().default("public"),
        category: CommunityGroupCategory.optional().default("general"),
        rules: z
            .string()
            .trim()
            .max(3000, "Rules can be at most 3000 characters.")
            .nullable()
            .optional(),
        requirePostApproval: z.boolean().optional().default(false),
        allowMemberPosts: z.boolean().optional().default(true),
    })
    .openapi("CreateCommunityGroupInput");

export const UpdateCommunityGroupInput = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Group name must be at least 2 characters.")
            .max(80, "Group name can be at most 80 characters.")
            .optional(),
        description: z
            .string()
            .trim()
            .max(1000, "Description can be at most 1000 characters.")
            .nullable()
            .optional(),
        coverUrl: communityGroupCoverField(),
        privacy: CommunityGroupPrivacy.optional(),
        category: CommunityGroupCategory.optional(),
        rules: z
            .string()
            .trim()
            .max(3000, "Rules can be at most 3000 characters.")
            .nullable()
            .optional(),
        requirePostApproval: z.boolean().optional(),
        allowMemberPosts: z.boolean().optional(),
    })
    .openapi("UpdateCommunityGroupInput");

export const CommunityGroupListQuery = z.object({
    q: z.string().trim().max(100).optional(),
    scope: z.enum(["all", "mine"]).optional().default("all"),
    category: z.union([CommunityGroupCategory, z.literal("all")]).optional(),
    sort: z.enum(["recent", "popular", "name"]).optional().default("recent"),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    offset: z.coerce.number().int().min(0).max(10000).optional(),
});

export const CommunityGroupMembersQuery = z.object({
    status: z.enum(["active", "pending", "banned"]).optional().default("active"),
    q: z.string().trim().max(100).optional(),
});

export const CommunityGroupPostsQuery = z.object({
    limit: z.coerce.number().int().min(1).max(50).optional(),
    offset: z.coerce.number().int().min(0).max(10000).optional(),
});

export const CreateCommunityGroupPostInput = z
    .object({
        title: z
            .string()
            .trim()
            .max(200, "Title can be at most 200 characters.")
            .optional(),
        content: z
            .string()
            .trim()
            .max(100000, "Content can be at most 100000 characters.")
            .optional(),
        coverUrl: z
            .union([z.null(), httpUrlField("coverUrl", 2048, true)])
            .optional(),
        theme: PostTheme.optional(),
        tags: z
            .array(
                z
                    .string()
                    .trim()
                    .max(30, "Each tag can be at most 30 characters."),
            )
            .max(10, "A post can have at most 10 tags.")
            .optional(),
        taggedUserIds: z
            .array(z.string().uuid())
            .max(10, "A post can have at most 10 tagged users.")
            .optional(),
        imageUrl: z.union([z.null(), httpUrlField("imageUrl", 2048)]).optional(),
        imageUrls: z.array(assetUrlField()).max(20).optional(),
        videoUrl: z.union([z.null(), httpUrlField("videoUrl", 2048)]).optional(),
        videoUrls: z.array(assetUrlField()).max(10).optional(),
    })
    .openapi("CreateCommunityGroupPostInput");

export const UpdateCommunityGroupPostInput = z
    .object({
        title: z
            .string()
            .trim()
            .max(200, "Title can be at most 200 characters.")
            .optional(),
        content: z
            .string()
            .trim()
            .max(100000, "Content can be at most 100000 characters.")
            .optional(),
        coverUrl: z
            .union([z.null(), httpUrlField("coverUrl", 2048, true)])
            .optional(),
        theme: PostTheme.optional(),
        tags: z
            .array(
                z
                    .string()
                    .trim()
                    .max(30, "Each tag can be at most 30 characters."),
            )
            .max(10, "A post can have at most 10 tags.")
            .optional(),
        taggedUserIds: z
            .array(z.string().uuid())
            .max(10, "A post can have at most 10 tagged users.")
            .optional(),
        imageUrl: z.union([z.null(), httpUrlField("imageUrl", 2048)]).optional(),
        imageUrls: z.array(assetUrlField()).max(20).optional(),
        videoUrl: z.union([z.null(), httpUrlField("videoUrl", 2048)]).optional(),
        videoUrls: z.array(assetUrlField()).max(10).optional(),
    })
    .openapi("UpdateCommunityGroupPostInput");

export const CreateCommunityGroupCommentInput = z
    .object({
        content: z
            .string()
            .trim()
            .min(1, "Write a comment first.")
            .max(2000, "Comments can be at most 2000 characters."),
        parentId: z.string().uuid().nullable().optional(),
    })
    .openapi("CreateCommunityGroupCommentInput");

export const UpdateCommunityGroupCommentInput = z
    .object({
        content: z
            .string()
            .trim()
            .min(1, "Comment cannot be empty.")
            .max(2000, "Comments can be at most 2000 characters."),
    })
    .openapi("UpdateCommunityGroupCommentInput");

export const UpdateCommunityGroupMemberRoleInput = z
    .object({
        role: z.enum(["admin", "moderator", "member"]),
    })
    .openapi("UpdateCommunityGroupMemberRoleInput");

export const InviteCommunityGroupMembersInput = z
    .object({
        accountIds: z.array(z.string().uuid()).min(1).max(20),
    })
    .openapi("InviteCommunityGroupMembersInput");

export const PinCommunityGroupPostInput = z
    .object({
        pinned: z.boolean(),
    })
    .openapi("PinCommunityGroupPostInput");

export const CommunityGroupInvitableQuery = z.object({
    q: z.string().trim().max(100).optional(),
});

export const CommunityGroupSummary = loose({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
    coverUrl: z.string().url().nullable(),
    privacy: CommunityGroupPrivacy,
    category: CommunityGroupCategory,
    owner: PublicUser.nullable(),
    memberCount: z.number().int(),
    postCount: z.number().int(),
    myRole: CommunityGroupRole.nullable(),
    membershipStatus: CommunityGroupMemberStatus.nullable(),
    createdAt: dateTime(),
}).openapi("CommunityGroupSummary");

export const CommunityGroupDetails = loose({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
    coverUrl: z.string().url().nullable(),
    privacy: CommunityGroupPrivacy,
    category: CommunityGroupCategory,
    rules: z.string().nullable(),
    requirePostApproval: z.boolean(),
    allowMemberPosts: z.boolean(),
    owner: PublicUser.nullable(),
    memberCount: z.number().int(),
    postCount: z.number().int(),
    myRole: CommunityGroupRole.nullable(),
    membershipStatus: CommunityGroupMemberStatus.nullable(),
    canViewContent: z.boolean(),
    canPost: z.boolean(),
    pendingRequestCount: z.number().int(),
    pendingPostCount: z.number().int(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("CommunityGroupDetails");

export const CommunityGroupListData = z
    .object({
        groups: z.array(CommunityGroupSummary),
        hasMore: z.boolean(),
        nextOffset: z.number().int(),
    })
    .openapi("CommunityGroupListData");

export const CommunityGroupDetailsData = z
    .object({ group: CommunityGroupDetails })
    .openapi("CommunityGroupDetailsData");

export const CommunityGroupMember = loose({
    id: z.string().uuid(),
    username: z.string(),
    displayName: z.string().nullable(),
    avatarUrl: z.string().url().nullable(),
    bio: z.string().nullable(),
    role: CommunityGroupRole,
    status: CommunityGroupMemberStatus,
    joinedAt: dateTime(),
}).openapi("CommunityGroupMember");

export const CommunityGroupMembersData = z
    .object({ members: z.array(CommunityGroupMember) })
    .openapi("CommunityGroupMembersData");

export const CommunityGroupComment = loose({
    id: z.string().uuid(),
    postId: z.string().uuid(),
    parentId: z.string().uuid().nullable(),
    content: z.string(),
    author: PublicUser.nullable(),
    canDelete: z.boolean(),
    canEdit: z.boolean(),
    likeCount: z.number().int(),
    likedByMe: z.boolean(),
    replyCount: z.number().int(),
    replies: z.array(z.any()).optional(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("CommunityGroupComment");

export const CommunityGroupCommentReactionData = z
    .object({
        liked: z.boolean(),
        likeCount: z.number().int(),
    })
    .openapi("CommunityGroupCommentReactionData");

export const CommunityGroupCommentsData = z
    .object({ comments: z.array(CommunityGroupComment) })
    .openapi("CommunityGroupCommentsData");

export const CommunityGroupPost = loose({
    id: z.string().uuid(),
    groupId: z.string().uuid(),
    title: z.string(),
    content: z.string(),
    theme: PostTheme.optional(),
    tags: z.array(z.string()).optional(),
    taggedUsers: z.array(PublicUser).optional(),
    media: z
        .array(
            z.object({
                type: z.enum(["image", "video"]),
                url: z.string().url(),
            }),
        )
        .optional(),
    imageUrl: z.string().url().nullable(),
    videoUrl: z.string().url().nullable(),
    status: CommunityGroupPostStatus,
    isPinned: z.boolean(),
    author: PublicUser.nullable(),
    reactionCount: z.number().int(),
    likedByMe: z.boolean(),
    voteCount: z.number().int(),
    myVote: z.enum(["upvote", "downvote"]).nullable(),
    commentCount: z.number().int(),
    canDelete: z.boolean(),
    canEdit: z.boolean().optional(),
    canPin: z.boolean(),
    canApprove: z.boolean(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("CommunityGroupPost");

export const CommunityGroupInvite = loose({
    id: z.string().uuid(),
    group: CommunityGroupSummary,
    inviter: PublicUser.nullable(),
    createdAt: dateTime(),
}).openapi("CommunityGroupInvite");

export const CommunityGroupInvitesData = z
    .object({ invites: z.array(CommunityGroupInvite) })
    .openapi("CommunityGroupInvitesData");

export const CommunityGroupInvitableUsersData = z
    .object({ users: z.array(PublicUser) })
    .openapi("CommunityGroupInvitableUsersData");

export const CommunityGroupPostsData = z
    .object({
        posts: z.array(CommunityGroupPost),
        hasMore: z.boolean(),
        nextOffset: z.number().int(),
    })
    .openapi("CommunityGroupPostsData");

export const CommunityGroupReactionData = z
    .object({
        liked: z.boolean(),
        reactionCount: z.number().int(),
    })
    .openapi("CommunityGroupReactionData");

export const CommunityGroupVoteData = z
    .object({
        myVote: z.enum(["upvote", "downvote"]).nullable(),
        voteCount: z.number().int(),
    })
    .openapi("CommunityGroupVoteData");

export const CommunityGroupMutationData = loose({
    group: CommunityGroupDetails.optional(),
    member: CommunityGroupMember.optional(),
    removedAccountId: z.string().uuid().optional(),
    deleted: z.boolean().optional(),
    membershipStatus: CommunityGroupMemberStatus.nullable().optional(),
    approved: z.boolean().optional(),
    isPinned: z.boolean().optional(),
    accepted: z.boolean().optional(),
    invitedCount: z.number().int().optional(),
    skippedCount: z.number().int().optional(),
}).openapi("CommunityGroupMutationData");

/* ============================================================
 * REELS — short vertical videos
 * ============================================================ */

export const ReelVisibility = z
    .enum(["public", "followers", "private"])
    .openapi("ReelVisibility");

export const ReelIdParam = z.object({
    id: z.string().uuid(),
});

export const ReelCommentParams = z.object({
    id: z.string().uuid(),
    commentId: z.string().uuid(),
});

export const ReelListQuery = z.object({
    limit: z.coerce.number().int().min(1).max(30).optional(),
    cursor: z.string().optional(),
    sort: z.enum(["for you", "new", "top", "following"]).optional(),
    username: z.string().trim().min(1).max(30).optional(),
    saved: z.enum(["true", "false"]).optional(),
});

export const CreateReelInput = z
    .object({
        caption: z.string().trim().max(2200).optional().default(""),
        videoUrl: assetUrlField(),
        thumbnailUrl: z
            .union([z.null(), httpUrlField("Thumbnail URL", 2048, true)])
            .optional(),
        audioName: z
            .union([z.null(), z.string().trim().max(120)])
            .optional(),
        reuseVideo: z.boolean().optional().default(false),
        visibility: ReelVisibility.optional().default("public"),
    })
    .openapi("CreateReelInput");

export const UpdateReelInput = z
    .object({
        caption: z.string().trim().max(2200).optional(),
        thumbnailUrl: z
            .union([z.null(), httpUrlField("Thumbnail URL", 2048, true)])
            .optional(),
        audioName: z
            .union([z.null(), z.string().trim().max(120)])
            .optional(),
        visibility: ReelVisibility.optional(),
    })
    .openapi("UpdateReelInput");

export const ReelCommentInput = z
    .object({
        content: z
            .string()
            .trim()
            .min(1, "Comment cannot be empty.")
            .max(2000, "Comment can be at most 2000 characters."),
        parentId: z.string().uuid().nullable().optional(),
    })
    .openapi("ReelCommentInput");

export const ReelCommentUpdateInput = z
    .object({
        content: z
            .string()
            .trim()
            .min(1, "Comment cannot be empty.")
            .max(2000, "Comment can be at most 2000 characters."),
    })
    .openapi("ReelCommentUpdateInput");

export const ReelComment = loose({
    id: z.string().uuid(),
    reelId: z.string().uuid(),
    parentId: z.string().uuid().nullable(),
    content: z.string(),
    author: PublicUser.nullable(),
    canEdit: z.boolean(),
    canDelete: z.boolean(),
    reactionCount: z.number().int(),
    likedByMe: z.boolean(),
    replyCount: z.number().int(),
    replies: z.array(z.any()).optional(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("ReelComment");

export const Reel = loose({
    id: z.string().uuid(),
    authorId: z.string().uuid(),
    caption: z.string(),
    videoUrl: z.string().url(),
    thumbnailUrl: z.string().url().nullable(),
    audioName: z.string().nullable(),
    visibility: ReelVisibility,
    viewCount: z.number().int(),
    shareCount: z.number().int(),
    reactionCount: z.number().int(),
    commentCount: z.number().int(),
    likedByMe: z.boolean(),
    savedByMe: z.boolean(),
    isFollowing: z.boolean(),
    canEdit: z.boolean(),
    author: PublicUser.nullable(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("Reel");

export const ReelListData = z
    .object({
        reels: z.array(Reel),
        hasMore: z.boolean(),
        nextCursor: z.string().nullable(),
    })
    .openapi("ReelListData");

export const ReelData = z.object({ reel: Reel }).openapi("ReelData");

export const ReelReactionData = z
    .object({
        liked: z.boolean(),
        reactionCount: z.number().int(),
    })
    .openapi("ReelReactionData");

export const ReelBulkDeleteData = z
    .object({
        deleted: z.number().int(),
    })
    .openapi("ReelBulkDeleteData");

export const ReelSaveData = z
    .object({
        saved: z.boolean(),
    })
    .openapi("ReelSaveData");

export const ReelViewData = z
    .object({
        viewCount: z.number().int(),
    })
    .openapi("ReelViewData");

export const ReelShareData = z
    .object({
        shareCount: z.number().int(),
    })
    .openapi("ReelShareData");

export const ReelCommentsData = z
    .object({ comments: z.array(ReelComment) })
    .openapi("ReelCommentsData");

export const ReelCommentReactionData = z
    .object({
        liked: z.boolean(),
        reactionCount: z.number().int(),
    })
    .openapi("ReelCommentReactionData");

/* ============================================================
   SESSIONS, ACCOUNT & MODERATION
   ============================================================ */

export const AccountRole = z
    .enum(["user", "moderator", "admin"])
    .openapi("AccountRole");

export const ModerationTargetType = z
    .enum([
        "post",
        "comment",
        "reel",
        "reel_comment",
        "discuss_message",
        "group_post",
        "group_comment",
        "user",
    ])
    .openapi("ModerationTargetType");

export const ReportReason = z
    .enum([
        "spam",
        "harassment",
        "hate",
        "nudity",
        "violence",
        "misinformation",
        "impersonation",
        "other",
    ])
    .openapi("ReportReason");

export const ReportStatus = z
    .enum(["open", "reviewing", "resolved", "dismissed"])
    .openapi("ReportStatus");

export const ModerationActionType = z
    .enum(["remove_content", "suspend_user", "unsuspend_user"])
    .openapi("ModerationActionType");

export const CreateReportInput = z
    .object({
        targetType: ModerationTargetType,
        targetId: z.string().uuid(),
        reason: ReportReason,
        details: z.string().trim().max(2000).optional(),
    })
    .openapi("CreateReportInput");

export const UpdateReportInput = z
    .object({
        status: z.enum(["reviewing", "resolved", "dismissed"]),
        resolutionNote: z.string().trim().max(2000).nullable().optional(),
    })
    .openapi("UpdateReportInput");

export const ReportListQuery = z
    .object({
        status: ReportStatus.optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
        offset: z.coerce.number().int().min(0).max(10000).optional(),
    })
    .openapi("ReportListQuery");

export const ModerationActionInput = z
    .object({
        action: ModerationActionType,
        targetType: ModerationTargetType,
        targetId: z.string().uuid(),
        reason: z.string().trim().max(1000).optional(),
        reportId: z.string().uuid().optional(),
    })
    .openapi("ModerationActionInput");

export const AuditLogListQuery = z
    .object({
        limit: z.coerce.number().int().min(1).max(100).optional(),
        offset: z.coerce.number().int().min(0).max(10000).optional(),
    })
    .openapi("AuditLogListQuery");

export const ContentReport = loose({
    id: z.string().uuid(),
    reporterId: z.string().uuid(),
    targetType: ModerationTargetType,
    targetId: z.string().uuid(),
    reason: ReportReason,
    details: z.string().nullable().optional(),
    status: ReportStatus,
    resolutionNote: z.string().nullable().optional(),
    reviewedById: z.string().uuid().nullable().optional(),
    reviewedAt: dateTime().nullable().optional(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
}).openapi("ContentReport");

export const ContentReportListData = z
    .object({
        reports: z.array(ContentReport),
        hasMore: z.boolean(),
    })
    .openapi("ContentReportListData");

export const ModerationAction = loose({
    id: z.string().uuid(),
    moderatorId: z.string().uuid().nullable().optional(),
    action: ModerationActionType,
    targetType: ModerationTargetType,
    targetId: z.string().uuid(),
    reason: z.string().nullable().optional(),
    reportId: z.string().uuid().nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    createdAt: dateTime(),
}).openapi("ModerationAction");

export const ModerationActionData = z
    .object({ action: ModerationAction })
    .openapi("ModerationActionData");

export const AuditLog = loose({
    id: z.string().uuid(),
    actorId: z.string().uuid().nullable().optional(),
    action: z.string(),
    entityType: z.string(),
    entityId: z.string().nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
    createdAt: dateTime(),
}).openapi("AuditLog");

export const AuditLogListData = z
    .object({
        logs: z.array(AuditLog),
        hasMore: z.boolean(),
    })
    .openapi("AuditLogListData");

export const SessionInfo = loose({
    id: z.string().uuid(),
    current: z.boolean(),
    userAgent: z.string().nullable(),
    ipAddress: z.string().nullable(),
    expiresAt: dateTime(),
    createdAt: dateTime(),
}).openapi("SessionInfo");

export const SessionListData = z
    .object({ sessions: z.array(SessionInfo) })
    .openapi("SessionListData");

export const RevokeSessionsQuery = z
    .object({
        keepCurrent: z.enum(["true", "false"]).optional(),
    })
    .openapi("RevokeSessionsQuery");

export const RevokeSessionsData = z
    .object({ revokedCount: z.number().int() })
    .openapi("RevokeSessionsData");

export const DeleteAccountInput = z
    .object({
        password: z
            .string({ error: "password is required." })
            .min(1, "password is required.")
            .max(128),
    })
    .openapi("DeleteAccountInput");

export const WsTicketData = z
    .object({
        ticket: z.string(),
        expiresAt: dateTime(),
    })
    .openapi("WsTicketData");
