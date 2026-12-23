import process from "node:process";

// Base site URL (the public frontend). Override with SITE_URL in production.
const SITE_URL = (
  process.env.SITE_URL || "https://anyblog.cardostation.site"
).replace(/\/+$/, "");

// Public API base that exposes the published feed.
const API_BASE_URL = (
  process.env.SITEMAP_API_URL ||
  process.env.VITE_API_URL ||
  "https://api-anyblog.cardostation.site/anyblog"
).replace(/\/+$/, "");

const FEED_PAGE_SIZE = 50;
const MAX_FEED_PAGES = 60; // up to 3,000 published posts per sitemap
const REQUEST_TIMEOUT_MS = 10000;

// Indexable static routes (kept in sync with frontend/src/config/site.js).
const STATIC_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/groups", changefreq: "weekly", priority: "0.7" },
  { path: "/findblood", changefreq: "weekly", priority: "0.5" },
];

const escapeXml = (value) =>
  String(value).replace(/[<>&'"]/g, (character) => {
    const entities = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "'": "&apos;",
      '"': "&quot;",
    };
    return entities[character];
  });

const toLastMod = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const normalizeFeedPage = (payload) => {
  const data = payload?.data;
  // Current API shape: { data: { posts, hasMore, nextCursor } }.
  if (data && !Array.isArray(data) && Array.isArray(data.posts)) {
    return {
      posts: data.posts,
      hasMore: Boolean(data.hasMore),
      nextCursor: data.nextCursor ?? null,
    };
  }
  // Backwards-compatible shape: { data: [...] }.
  if (Array.isArray(data)) {
    return { posts: data, hasMore: false, nextCursor: null };
  }
  throw new Error("Posts API returned an invalid feed.");
};

async function fetchPublishedPosts() {
  const posts = [];
  const seenCursors = new Set();
  let cursor = null;

  for (let page = 0; page < MAX_FEED_PAGES; page += 1) {
    const params = new URLSearchParams({
      limit: String(FEED_PAGE_SIZE),
      sort: "new",
    });
    if (cursor) params.set("cursor", cursor);

    const response = await fetch(`${API_BASE_URL}/posts?${params}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Posts API returned HTTP ${response.status}`);
    }

    const feed = normalizeFeedPage(await response.json());
    posts.push(...feed.posts);

    if (!feed.hasMore || !feed.nextCursor || seenCursors.has(feed.nextCursor)) {
      break;
    }
    seenCursors.add(feed.nextCursor);
    cursor = feed.nextCursor;
  }

  return posts;
}

const buildEntries = (posts) => {
  const entriesByUrl = new Map();
  let latestPostDate;

  for (const route of STATIC_ROUTES) {
    const url = new URL(route.path, `${SITE_URL}/`).toString();
    entriesByUrl.set(url, {
      url,
      changefreq: route.changefreq,
      priority: route.priority,
    });
  }

  for (const post of posts) {
    if (!post || (post.status && post.status !== "published")) continue;
    const username = post.author?.username;
    if (!post.slug || !username) continue;

    const lastmod = toLastMod(
      post.updatedAt || post.publishedAt || post.createdAt
    );
    if (lastmod && (!latestPostDate || lastmod > latestPostDate)) {
      latestPostDate = lastmod;
    }

    const postUrl = new URL(
      `/${encodeURIComponent(username)}/post/${encodeURIComponent(post.slug)}`,
      `${SITE_URL}/`
    ).toString();
    entriesByUrl.set(postUrl, {
      url: postUrl,
      lastmod,
      changefreq: "monthly",
      priority: "0.8",
    });

    const profileUrl = new URL(
      `/user/${encodeURIComponent(username)}`,
      `${SITE_URL}/`
    ).toString();
    if (!entriesByUrl.has(profileUrl)) {
      entriesByUrl.set(profileUrl, {
        url: profileUrl,
        changefreq: "weekly",
        priority: "0.6",
      });
    }
    const profileEntry = entriesByUrl.get(profileUrl);
    if (lastmod && (!profileEntry.lastmod || lastmod > profileEntry.lastmod)) {
      profileEntry.lastmod = lastmod;
    }
  }

  const homeUrl = new URL("/", `${SITE_URL}/`).toString();
  const homeEntry = entriesByUrl.get(homeUrl);
  if (homeEntry && latestPostDate) homeEntry.lastmod = latestPostDate;

  return [...entriesByUrl.values()].slice(0, 49999);
};

const renderUrlSet = (entries) => {
  const urls = entries
    .map(({ url, lastmod, changefreq, priority }) => {
      const tags = [`    <loc>${escapeXml(url)}</loc>`];
      if (lastmod) tags.push(`    <lastmod>${lastmod}</lastmod>`);
      if (changefreq) tags.push(`    <changefreq>${changefreq}</changefreq>`);
      if (priority) tags.push(`    <priority>${priority}</priority>`);
      return `  <url>\n${tags.join("\n")}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
};

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method Not Allowed");
  }

  let posts = [];
  try {
    posts = await fetchPublishedPosts();
  } catch (error) {
    // Keep serving a valid sitemap with the static public routes if the API
    // is temporarily unavailable. Search engines retry on the next crawl.
    console.error("Could not load posts for sitemap:", error);
  }

  const xml = renderUrlSet(buildEntries(posts));

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=3600, stale-while-revalidate=86400"
  );
  return res.status(200).send(xml);
}
