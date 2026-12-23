import { useEffect, useMemo } from "react";
import {
  SITE_NAME,
  SITE_URL,
  DEFAULT_TITLE,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
} from "../config/site.js";
import {
  setMetaContent,
  setCanonicalUrl,
  setRobots,
  setJsonLd,
} from "../utils/seo.js";

const buildTitle = (title) => {
  if (!title) return DEFAULT_TITLE;
  if (title.includes(SITE_NAME)) return title;
  return `${title} | ${SITE_NAME}`;
};

const resolveUrl = (path, url) => {
  if (url) return url;
  const pathname = path || "/";
  return new URL(pathname, `${SITE_URL}/`).toString();
};

const resetHead = () => {
  document.title = DEFAULT_TITLE;
  setMetaContent("name", "description", DEFAULT_DESCRIPTION);
  setRobots("index, follow");
  setCanonicalUrl(`${SITE_URL}/`);
  setMetaContent("property", "og:type", "website");
  setMetaContent("property", "og:title", DEFAULT_TITLE);
  setMetaContent("property", "og:description", DEFAULT_DESCRIPTION);
  setMetaContent("property", "og:url", `${SITE_URL}/`);
  setMetaContent("property", "og:image", DEFAULT_OG_IMAGE);
  setMetaContent("property", "article:published_time", null);
  setMetaContent("property", "article:modified_time", null);
  setMetaContent("property", "article:author", null);
  setMetaContent("name", "twitter:card", "summary_large_image");
  setMetaContent("name", "twitter:title", DEFAULT_TITLE);
  setMetaContent("name", "twitter:description", DEFAULT_DESCRIPTION);
  setMetaContent("name", "twitter:image", DEFAULT_OG_IMAGE);
};

/**
 * Sets document title, description, canonical URL, Open Graph, Twitter and
 * optional JSON-LD structured data for the current page. Restores defaults on
 * unmount so pages never leak metadata into one another.
 */
export default function usePageMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  path,
  url,
  image = DEFAULT_OG_IMAGE,
  type = "website",
  noindex = false,
  jsonLd,
  jsonLdId = "page-structured-data",
  publishedTime,
  modifiedTime,
  author,
  enabled = true,
} = {}) {
  const fullTitle = buildTitle(title);
  const canonicalUrl = resolveUrl(path, url);
  const imageUrl = image || DEFAULT_OG_IMAGE;
  const jsonLdString = useMemo(
    () => (jsonLd ? JSON.stringify(jsonLd).replace(/</g, "\\u003c") : ""),
    [jsonLd]
  );

  useEffect(() => {
    if (!enabled) return undefined;
    document.title = fullTitle;
    setMetaContent("name", "description", description);
    setRobots(noindex ? "noindex, nofollow" : "index, follow");
    setCanonicalUrl(canonicalUrl);

    setMetaContent("property", "og:type", type);
    setMetaContent("property", "og:title", fullTitle);
    setMetaContent("property", "og:description", description);
    setMetaContent("property", "og:url", canonicalUrl);
    setMetaContent("property", "og:image", imageUrl);
    setMetaContent("property", "article:published_time", publishedTime || null);
    setMetaContent("property", "article:modified_time", modifiedTime || null);
    setMetaContent("property", "article:author", author || null);

    setMetaContent("name", "twitter:card", "summary_large_image");
    setMetaContent("name", "twitter:title", fullTitle);
    setMetaContent("name", "twitter:description", description);
    setMetaContent("name", "twitter:image", imageUrl);

    setJsonLd(jsonLdId, jsonLdString);

    return () => {
      resetHead();
      if (jsonLdId !== "page-structured-data") {
        setJsonLd(jsonLdId, "");
      }
      setJsonLd("page-structured-data", "");
    };
  }, [
    enabled,
    fullTitle,
    description,
    noindex,
    canonicalUrl,
    imageUrl,
    type,
    publishedTime,
    modifiedTime,
    author,
    jsonLdId,
    jsonLdString,
  ]);
}
