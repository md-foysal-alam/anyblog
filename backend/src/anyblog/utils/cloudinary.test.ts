import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolveCloudinaryAsset } from "./cloudinary.ts";

const OWNER = "user-1";

beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("resolveCloudinaryAsset", () => {
    it("resolves an owned image URL and strips version/extension", () => {
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/demo/image/upload/v123/anyblog/user-1/posts/cover.png?x=1",
                OWNER,
            ),
        ).toEqual({
            publicId: "anyblog/user-1/posts/cover",
            resourceType: "image",
        });
    });

    it("resolves an owned video URL", () => {
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/demo/video/upload/anyblog/user-1/reel.mp4",
                OWNER,
            ),
        ).toEqual({
            publicId: "anyblog/user-1/reel",
            resourceType: "video",
        });
    });

    it("rejects URLs from another cloud or host", () => {
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/other/image/upload/anyblog/user-1/a.png",
                OWNER,
            ),
        ).toBeNull();

        expect(
            resolveCloudinaryAsset(
                "https://example.com/demo/image/upload/anyblog/user-1/a.png",
                OWNER,
            ),
        ).toBeNull();
    });

    it("rejects assets outside the anyblog/ prefix", () => {
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/demo/image/upload/other/user-1/a.png",
                OWNER,
            ),
        ).toBeNull();
    });

    it("rejects assets owned by another user", () => {
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/demo/image/upload/anyblog/user-2/a.png",
                OWNER,
            ),
        ).toBeNull();

        // Prefix must match the full owner segment, not a shared prefix.
        expect(
            resolveCloudinaryAsset(
                "https://res.cloudinary.com/demo/image/upload/anyblog/user-10/a.png",
                OWNER,
            ),
        ).toBeNull();
    });

    it("returns null for non-Cloudinary or malformed input", () => {
        expect(resolveCloudinaryAsset("not a url", OWNER)).toBeNull();
        expect(resolveCloudinaryAsset("", OWNER)).toBeNull();
    });
});
