/**
 * ============================================================
 * anyBlog Post URL Utilities
 * ============================================================
 *
 * Public URL format:
 * /username/post/post-slug
 *
 * Example:
 * /rohan/post/the-one-hour-rule-that-changed-my-coding-career-d92b16d6519b
 *
 * The database UUID is never included in public URLs.
 * The API loads posts with: GET /anyblog/posts/:username/post/:slug
 */

import { logger } from "../utils/logger.js";

// Convert text into a URL-friendly slug.
export const slugify = (value = "") => {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140)
    .replace(/-+$/g, "");
};

// Build /username/post/slug from raw parts.
export const buildPostPath = (username, slug) => {
  const cleanUsername = String(username ?? "").trim().toLowerCase();
  const cleanSlug = String(slug ?? "").trim();

  if (!cleanUsername || !cleanSlug) return null;

  return `/${encodeURIComponent(cleanUsername)}/post/${encodeURIComponent(
    cleanSlug
  )}`;
};

// Build /user/username from a raw username.
export const buildProfilePath = (username) => {
  const cleanUsername = String(username ?? "").trim();

  if (!cleanUsername) return "";

  return `/user/${encodeURIComponent(cleanUsername)}`;
};

// Build /groups/:slug for a group's own page.
export const buildGroupPath = (slug) => {
  const cleanSlug = String(slug ?? "").trim();
  if (!cleanSlug) return "";
  return `/groups/${encodeURIComponent(cleanSlug)}`;
};

// Build /groups/:slug/posts/:postId for a group post's detail page.
export const buildGroupPostPath = (slug, postId) => {
  const cleanSlug = String(slug ?? "").trim();
  const cleanPostId = String(postId ?? "").trim();
  if (!cleanSlug || !cleanPostId) return null;
  return `/groups/${encodeURIComponent(cleanSlug)}/posts/${encodeURIComponent(
    cleanPostId
  )}`;
};

// Generate public post URL from a post object.
export const getPostUrl = (post, usernameOverride) => {
  if (!post || typeof post !== "object") {
    throw new TypeError("getPostUrl requires a valid post object.");
  }

  const rawUsername =
    usernameOverride ?? post.author?.username ?? post.username;

  const path = buildPostPath(rawUsername, post.slug);

  if (!path) {
    logger.error("Cannot generate post URL.", {
      username: rawUsername,
      slug: post.slug,
      post,
    });
  }

  return path;
};

// Extract route parameters.
export const getPostRoute = (params = {}) => ({
  username: String(params.username ?? "").trim().toLowerCase(),
  slug: String(params.slug ?? "").trim(),
});