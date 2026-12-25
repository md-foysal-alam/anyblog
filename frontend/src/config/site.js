// Central site configuration used by SEO meta tags, structured data, and the
// sitemap generator. Override the domain at build time with VITE_SITE_URL.

export const SITE_NAME = "anyBlog";

export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || "https://anyblog.cardostation.site"
).replace(/\/+$/, "");

export const DEFAULT_TITLE =
  "anyBlog: write, publish, and share your stories";

export const DEFAULT_DESCRIPTION =
  "anyBlog is a simple place to write stories, publish them, and share your public profile with anyone.";

export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;

// Routes that are indexable and should be listed in sitemap.xml.
export const PUBLIC_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/groups", changefreq: "weekly", priority: "0.7" },
  { path: "/findblood", changefreq: "weekly", priority: "0.5" },
];

// Routes excluded from search indexes (private, auth, or thin content).
export const NOINDEX_ROUTES = [
  "/dashboard",
  "/profile",
  "/settings",
  "/moderation",
  "/notifications",
  "/write",
  "/signin",
  "/signup",
  "/forgot-password",
  "/verify-email",
];
