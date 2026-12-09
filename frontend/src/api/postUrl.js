
/**
 * ============================================================
 * anyBlog Post URL Utilities
 * ============================================================
 *
 * Public URL format:
 * /username/post-slug
 *
 * Example:
 * /foysal-alam-rohan/my-first-blog-a1b2c3d4
 *
 * Database UUID is never included in public URLs.
 */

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

// Generate public post URL.
export const getPostUrl = (post, usernameOverride) => {
  if (!post || typeof post !== "object") {
    throw new TypeError("getPostUrl requires a valid post object.");
  }

  const slug = String(post.slug ?? "").trim();

  const rawUsername =
    usernameOverride ??
    post.author?.username ??
    post.username;

  const username = String(rawUsername ?? "")
    .trim()
    .toLowerCase();

  if (!username || !slug) {
    console.error("Cannot generate post URL.", {
      username,
      slug,
      post,
    });

    return null;
  }

  return `/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`;
};

// Extract route parameters.
export const getPostRoute = (params = {}) => ({
  username: String(params.username ?? "").trim().toLowerCase(),
  slug: String(params.slug ?? "").trim(),
});
