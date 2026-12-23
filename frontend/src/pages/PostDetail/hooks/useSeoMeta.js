import { useMemo } from "react";
import usePageMeta from "../../../hooks/usePageMeta.js";
import { SITE_URL } from "../constants.js";
import {
  getOptimizedImageUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";

export default function useSeoMeta({ post, shareUrl }) {
  const meta = useMemo(() => {
    if (!post) {
      return { url: shareUrl };
    }

    const description = String(post.content || post.title || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
    const mediaItems = Array.isArray(post.media)
      ? post.media.filter((item) => item?.url)
      : [];
    const firstPhoto = mediaItems.find((item) => item.type !== "video");
    const firstVideo = mediaItems.find((item) => item.type === "video");
    const image =
      (firstPhoto ? getOptimizedImageUrl(firstPhoto.url, 1200) : "") ||
      (firstVideo ? getVideoPosterUrl(firstVideo.url, 1200) : "") ||
      undefined;

    const title =
      post.title ||
      (post.isGroupPost
        ? `Post in ${post.group?.name || "a group"}`
        : "Untitled story");
    const authorName =
      post.author?.displayName || post.author?.username || "anyBlog author";
    const authorUrl = post.author?.username
      ? new URL(`/user/${encodeURIComponent(post.author.username)}`, SITE_URL).toString()
      : undefined;
    const datePublished = post.publishedAt || post.createdAt;

    const structuredData = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: title,
      description,
      mainEntityOfPage: { "@type": "WebPage", "@id": shareUrl },
      author: {
        "@type": "Person",
        name: authorName,
        ...(authorUrl ? { url: authorUrl } : {}),
      },
      publisher: { "@type": "Organization", name: "anyBlog", url: SITE_URL },
      ...(datePublished ? { datePublished } : {}),
      ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
      ...(image ? { image: [image] } : {}),
    };

    return {
      title,
      description,
      url: shareUrl,
      type: "article",
      image,
      jsonLd: structuredData,
      jsonLdId: "post-structured-data",
      publishedTime: datePublished,
      modifiedTime: post.updatedAt,
      author: authorName,
    };
  }, [post, shareUrl]);

  usePageMeta(meta);
}
