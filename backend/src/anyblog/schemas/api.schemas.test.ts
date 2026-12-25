import { describe, expect, it } from "vitest";

import {
    CommentInput,
    CreatePostInput,
    HealthResponse,
    SearchQuery,
    SigninInput,
    SignupInput,
    UpdateProfileInput,
} from "./api.schemas.ts";

const firstIssue = (result: {
    success: boolean;
    error?: { issues: { message: string }[] };
}) => {
    expect(result.success).toBe(false);
    return result.error?.issues[0]?.message;
};

describe("SignupInput", () => {
    it("normalizes email and only the first letter of username", () => {
        const parsed = SignupInput.parse({
            email: "  User@Example.COM ",
            username: "  My_User ",
            password: "password123",
            displayName: "  Jane Doe ",
        });

        expect(parsed).toEqual({
            email: "user@example.com",
            username: "my_User",
            password: "password123",
            displayName: "Jane Doe",
        });

        expect(
            SignupInput.parse({
                email: "user@example.com",
                username: "JohnDoe",
                password: "password123",
            }).username,
        ).toBe("johnDoe");
    });

    it("rejects short passwords and invalid usernames", () => {
        expect(
            firstIssue(
                SignupInput.safeParse({
                    email: "user@example.com",
                    username: "valid_user",
                    password: "short",
                }),
            ),
        ).toBe("password must be at least 8 characters.");

        expect(
            firstIssue(
                SignupInput.safeParse({
                    email: "user@example.com",
                    username: "no spaces!",
                    password: "password123",
                }),
            ),
        ).toContain("username must be 3-30 chars");
    });
});

describe("SigninInput", () => {
    it("trims and lowercases the identifier", () => {
        expect(
            SigninInput.parse({
                identifier: "  User@Example.com ",
                password: "secret",
            }),
        ).toEqual({
            identifier: "user@example.com",
            password: "secret",
        });
    });

    it("rejects an empty password", () => {
        expect(
            firstIssue(
                SigninInput.safeParse({
                    identifier: "user@example.com",
                    password: "",
                }),
            ),
        ).toBe("identifier and password are required.");
    });
});

describe("CreatePostInput", () => {
    const validPost = {
        title: "  My First Post  ",
        content: "Body",
        status: "published",
    };

    it("trims the title and accepts a minimal post", () => {
        expect(CreatePostInput.parse(validPost)).toMatchObject({
            title: "My First Post",
            status: "published",
        });
    });

    it("rejects blank titles and invalid themes", () => {
        expect(
            firstIssue(
                CreatePostInput.safeParse({ ...validPost, title: "   " }),
            ),
        ).toBe("Title is required.");

        expect(
            CreatePostInput.safeParse({ ...validPost, theme: "not-a-theme" })
                .success,
        ).toBe(false);
    });

    it("rejects non-http(s) media URLs", () => {
        expect(
            firstIssue(
                CreatePostInput.safeParse({
                    ...validPost,
                    imageUrl: "javascript:alert(1)",
                }),
            ),
        ).toBe("imageUrl must be a valid http(s) URL.");
    });

    it("limits posts to 10 tags", () => {
        const tags = Array.from({ length: 11 }, (_, index) => `tag${index}`);
        expect(
            firstIssue(CreatePostInput.safeParse({ ...validPost, tags })),
        ).toBe("A post can have at most 10 tags.");
    });
});

describe("UpdateProfileInput", () => {
    it("preprocesses boolean strings for showGroupsOnProfile", () => {
        expect(
            UpdateProfileInput.parse({ showGroupsOnProfile: "true" }),
        ).toMatchObject({ showGroupsOnProfile: true });

        expect(
            UpdateProfileInput.parse({ showGroupsOnProfile: "false" }),
        ).toMatchObject({ showGroupsOnProfile: false });
    });

    it("accepts null or empty profile URLs and rejects non-http URLs", () => {
        expect(
            UpdateProfileInput.parse({ websiteUrl: "", avatarUrl: null }),
        ).toMatchObject({ websiteUrl: "", avatarUrl: null });

        expect(
            firstIssue(
                UpdateProfileInput.safeParse({ websiteUrl: "ftp://example.com" }),
            ),
        ).toBe("websiteUrl must be a valid http(s) URL.");
    });

    it("validates phoneNumber, showPhoneOnProfile, coverUrl and removeCover", () => {
        expect(
            UpdateProfileInput.parse({
                phoneNumber: "  +880 1700-000000  ",
                showPhoneOnProfile: "true",
                coverUrl: "https://example.com/cover.jpg",
                removeCover: "false",
            }),
        ).toMatchObject({
            phoneNumber: "+880 1700-000000",
            showPhoneOnProfile: true,
            coverUrl: "https://example.com/cover.jpg",
            removeCover: false,
        });

        expect(
            UpdateProfileInput.parse({ phoneNumber: "" }),
        ).toMatchObject({ phoneNumber: "" });

        expect(
            firstIssue(
                UpdateProfileInput.safeParse({ phoneNumber: "abc" }),
            ),
        ).toBe("Enter a valid mobile number (6–15 digits).");

        expect(
            firstIssue(
                UpdateProfileInput.safeParse({ coverUrl: "javascript:alert(1)" }),
            ),
        ).toBe("coverUrl must be a valid http(s) URL.");
    });
});

describe("CommentInput", () => {
    it("trims content and allows empty or null parentId", () => {
        expect(
            CommentInput.parse({ content: "  Nice post  ", parentId: "" }),
        ).toEqual({ content: "Nice post", parentId: "" });

        expect(
            CommentInput.parse({ content: "Reply", parentId: null }),
        ).toEqual({ content: "Reply", parentId: null });
    });

    it("rejects blank content", () => {
        expect(firstIssue(CommentInput.safeParse({ content: "   " }))).toBe(
            "Comment cannot be empty.",
        );
    });
});

describe("SearchQuery", () => {
    it("normalizes q and tag and coerces pagination numbers", () => {
        expect(
            SearchQuery.parse({
                q: "  hello   world  ",
                tag: " ##JavaScript ",
                offset: "10",
                limit: "25",
            }),
        ).toEqual({
            q: "hello world",
            tag: "javascript",
            offset: 10,
            limit: 25,
        });
    });

    it("rejects one-character searches and out-of-range limits", () => {
        expect(
            firstIssue(SearchQuery.safeParse({ q: "a" })),
        ).toBe("Search needs at least 2 characters.");

        expect(SearchQuery.safeParse({ limit: "51" }).success).toBe(false);
        expect(SearchQuery.safeParse({ offset: "-1" }).success).toBe(false);
    });
});

describe("HealthResponse", () => {
    it("accepts the documented health payload", () => {
        expect(
            HealthResponse.safeParse({
                success: true,
                message: "API is running",
                database: "connected",
                redis: "disabled",
            }).success,
        ).toBe(true);
    });
});

describe("moderation and account schemas", () => {
    it("validates report creation and actions", async () => {
        const {
            CreateReportInput,
            DeleteAccountInput,
            ModerationActionInput,
            RevokeSessionsQuery,
        } = await import("./api.schemas.ts");

        expect(
            CreateReportInput.safeParse({
                targetType: "post",
                targetId: "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11",
                reason: "spam",
                details: "Looks like spam",
            }).success,
        ).toBe(true);

        expect(
            CreateReportInput.safeParse({
                targetType: "unknown",
                targetId: "not-a-uuid",
                reason: "spam",
            }).success,
        ).toBe(false);

        expect(
            ModerationActionInput.safeParse({
                action: "suspend_user",
                targetType: "user",
                targetId: "7f9f9a52-4c6f-4f1e-9f2a-1f6f9f8f0a11",
                reason: "Abuse",
            }).success,
        ).toBe(true);

        expect(DeleteAccountInput.safeParse({ password: "" }).success).toBe(
            false,
        );
        expect(RevokeSessionsQuery.safeParse({ keepCurrent: "false" }).success).toBe(
            true,
        );
    });
});
