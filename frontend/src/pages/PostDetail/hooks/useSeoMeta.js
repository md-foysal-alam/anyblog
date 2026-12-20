import { useEffect } from "react";
import { SITE_URL, DEFAULT_TITLE, DEFAULT_DESCRIPTION } from "../constants.js";
import { setMetaContent, setCanonicalUrl, removeCanonicalUrl } from "../utils/meta.js";
import { getVideoPosterUrl } from "../../../api/mediaUrl.js";

export default function useSeoMeta({ post, shareUrl }) {
  useEffect(() => {
    if (!post) return undefined;

    const description = String(post.content || post.title || "")
      .replace(/\s+/g, " ").trim().slice(0, 160);
    const title = `${post.title || "Untitled story"} | anyBlog`;

    const mediaItems = Array.isArray(post.media) ? post.media.filter((i) => i?.url) : [];
    const firstPhoto = mediaItems.find((i) => i.type !== "video");
    const firstVideo = mediaItems.find((i) => i.type === "video");
    const image = firstPhoto?.url ||
      (firstVideo ? getVideoPosterUrl(firstVideo.url, 1200) : "") || undefined;

    const authorName = post.author?.displayName || post.author?.username || "anyBlog author";
    const authorUrl = post.author?.username
      ? new URL(`/user/${encodeURIComponent(post.author.username)}`, SITE_URL).toString()
      : undefined;
    const datePublished = post.publishedAt || post.createdAt;

    document.title = title;
    setMetaContent("name", "description", description);
    setMetaContent("property", "og:type", "article");
    setMetaContent("property", "og:title", title);
    setMetaContent("property", "og:description", description);
    setMetaContent("property", "og:url", shareUrl);
    setMetaContent("property", "og:image", image);
    setMetaContent("name", "twitter:card", image ? "summary_large_image" : "summary");
    setMetaContent("name", "twitter:title", title);
    setMetaContent("name", "twitter:description", description);
    setMetaContent("name", "twitter:image", image);
    setCanonicalUrl(shareUrl);

    const structuredData = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title || "Untitled story",
      description,
      mainEntityOfPage: { "@type": "WebPage", "@id": shareUrl },
      author: { "@type": "Person", name: authorName, ...(authorUrl ? { url: authorUrl } : {}) },
      publisher: { "@type": "Organization", name: "anyBlog", url: SITE_URL },
      ...(datePublished ? { datePublished } : {}),
      ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
      ...(image ? { image: [image] } : {}),
    };

    const jsonLd = document.createElement("script");
    jsonLd.id = "post-structured-data";
    jsonLd.type = "application/ld+json";
    jsonLd.textContent = JSON.stringify(structuredData).replace(/</g, "\\u003c");
    document.head.appendChild(jsonLd);

    return () => {
      document.title = DEFAULT_TITLE;
      setMetaContent("name", "description", DEFAULT_DESCRIPTION);
      setMetaContent("property", "og:type", "website");
      setMetaContent("property", "og:title", DEFAULT_TITLE);
      setMetaContent("property", "og:description", DEFAULT_DESCRIPTION);
      setMetaContent("property", "og:url", null);
      setMetaContent("property", "og:image", null);
      setMetaContent("name", "twitter:card", "summary");
      setMetaContent("name", "twitter:title", DEFAULT_TITLE);
      setMetaContent("name", "twitter:description", DEFAULT_DESCRIPTION);
      setMetaContent("name", "twitter:image", null);
      removeCanonicalUrl();
      jsonLd.remove();
    };
  }, [post, shareUrl]);
}