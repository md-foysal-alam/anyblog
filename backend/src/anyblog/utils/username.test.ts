import { describe, expect, it } from "vitest";

import {
    isReservedUsername,
    normalizeUsername,
    RESERVED_USERNAME_MESSAGE,
    USERNAME_RE,
} from "./username.ts";

describe("normalizeUsername", () => {
    it("lowercases only the first letter and keeps the rest", () => {
        expect(normalizeUsername("JohnDoe")).toBe("johnDoe");
        expect(normalizeUsername("  JohnDoe ")).toBe("johnDoe");
        expect(normalizeUsername("my_User")).toBe("my_User");
        expect(normalizeUsername("_John")).toBe("_John");
        expect(normalizeUsername("1John")).toBe("1John");
    });
});

describe("USERNAME_RE", () => {
    it("accepts mixed case after a lowercase first character", () => {
        expect(USERNAME_RE.test("johnDoe")).toBe(true);
        expect(USERNAME_RE.test("my_User")).toBe(true);
        expect(USERNAME_RE.test("johndoe")).toBe(true);
    });

    it("rejects an uppercase first character", () => {
        expect(USERNAME_RE.test("JohnDoe")).toBe(false);
    });
});

describe("isReservedUsername", () => {
    it("blocks reserved names and their variants", () => {
        expect(isReservedUsername("aimoon")).toBe(true);
        expect(isReservedUsername("Aimoon")).toBe(true);
        expect(isReservedUsername("maliha")).toBe(true);
        expect(isReservedUsername("aimoon_maliha")).toBe(true);
        expect(isReservedUsername("aimoon123")).toBe(true);
        expect(isReservedUsername("maliha_2")).toBe(true);
        expect(isReservedUsername("aimoonmaliha")).toBe(true);
    });

    it("allows unrelated usernames", () => {
        expect(isReservedUsername("johnDoe")).toBe(false);
        expect(isReservedUsername("rohan")).toBe(false);
    });
});
