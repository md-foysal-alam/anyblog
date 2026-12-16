import process from "node:process";

const SITE_URL = (
  process.env.SITE_URL || "https://anyblog.cardostation.site"
).replace(/\/+$/, "");
const API_BASE_URL = (
  process.env.SITEMAP_API_URL ||
  process.env.VITE_API_URL ||
  "https://api-anyblog.cardostation.site/anyblog"
).replace(/\/+$/, "");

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

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method Not Allowed");
  }

  try {
    const response = await fetch(`${API_BASE_URL}/posts`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`Posts API returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (!Array.isArray(payload?.data)) {
      throw new Error("Posts API returned an invalid feed.");
    }

    const entries = [
      { url: `${SITE_URL}/` },
      ...payload.data
        .filter(
          (post) =>
            post?.status === "published" &&
            post.slug &&
            post.author?.username
        )
        .slice(0, 49999)
        .map((post) => {
          const path = `/${encodeURIComponent(
            post.author.username
          )}/post/${encodeURIComponent(post.slug)}`;
          const updatedAt = post.updatedAt || post.publishedAt;
          const lastModified = updatedAt
            ? new Date(updatedAt)
            : null;

          return {
            url: new URL(path, `${SITE_URL}/`).toString(),
            lastModified:
              lastModified && !Number.isNaN(lastModified.getTime())
                ? lastModified.toISOString().slice(0, 10)
                : undefined,
          };
        }),
    ];

    const urls = entries
      .map(
        ({ url, lastModified }) =>
          `  <url>\n    <loc>${escapeXml(url)}</loc>${
            lastModified
              ? `\n    <lastmod>${lastModified}</lastmod>`
              : ""
          }\n  </url>`
      )
      .join("\n");

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=3600, stale-while-revalidate=86400"
    );
    return res
      .status(200)
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
      );
  } catch (error) {
    console.error("Could not generate sitemap:", error);
    return res.status(502).send("Could not generate sitemap.");
  }
}
