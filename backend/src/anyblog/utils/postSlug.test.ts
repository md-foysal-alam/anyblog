import { describe, expect, it } from "vitest";

import { createPostSlug, slugify } from "./postSlug.ts";

describe("slugify", () => {
    it("lowercases, strips diacritics, and collapses separators", () => {
        expect(slugify("  Crème Brûlée: A Café Story!  ")).toBe(
            "creme-brulee-a-cafe-story",
        );
    });

    it("returns an empty string when there are no alphanumerics", () => {
        expect(slugify("!!! --- ???")).toBe("");
    });

    it("truncates to 140 characters without a trailing hyphen", () => {
        const slug = slugify(`${"a".repeat(139)} b`);
        expect(slug.length).toBeLessThanOrEqual(140);
        expect(slug.endsWith("-")).toBe(false);
    });
});

describe("createPostSlug", () => {
    it("appends a 12-character random hex suffix", () => {
        expect(createPostSlug("Hello World")).toMatch(
            /^hello-world-[a-f0-9]{12}$/,
        );
    });

    it("falls back to 'post' when the title has no usable characters", () => {
        expect(createPostSlug("!!!")).toMatch(/^post-[a-f0-9]{12}$/);
    });

    it("generates a different slug for the same title", () => {
        expect(createPostSlug("Same Title")).not.toBe(
            createPostSlug("Same Title"),
        );
    });
});
