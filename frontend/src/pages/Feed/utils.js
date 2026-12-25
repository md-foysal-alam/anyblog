/* =============================================================
   Feed utilities: identity, scoring, formatting, localStorage.
   ============================================================= */

import { KEYS } from "./constants.js";
import {
  buildGroupPostPath,
  buildPostPath,
  buildProfilePath,
} from "../../api/postUrl.js";
import { getOptimizedImageUrl } from "../../api/mediaUrl.js";

/* ---------- field fallbacks (API-shape tolerant) ---------- */

export function getRawTimestamp(post) {
  return (
    post?.publishedAt ??
    post?.published_at ??
    post?.createdAt ??
    post?.created_at ??
    post?.timestamp ??
    post?.date ??
    null
  );
}

export function hasCoverPhoto(post) {
  if (post?.coverUrl) return true;
  if (!Array.isArray(post?.media)) return false;
  return post.media.some(
    (item) => item?.url && item.type !== "video"
  );
}

export function getRawEngagement(post) {
  return {
    votes: Number(post?.voteCount ?? post?.votes ?? 0) || 0,
    comments: Number(post?.commentCount ?? post?.comments ?? 0) || 0,
    likes: Number(post?.likeCount ?? post?.likes ?? 0) || 0,
  };
}

export function authorKey(post) {
  const author = post?.author;
  if (!author) return "";
  return String(author.username || author.id || author.displayName || "")
    .trim()
    .toLowerCase();
}

export function authorName(post) {
  const author = post?.author;
  if (!author) return "Unknown author";
  return author.displayName || author.username || "Unknown author";
}

export function excerpt(content) {
  return String(content || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function getAvatarUrl(author) {
  if (!author) return "";
  if (author.avatarUrl) return getOptimizedImageUrl(author.avatarUrl, 160);
  const seed = author.username || author.id || "user";
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
    seed
  )}`;
}

export function getAwardTier(post) {
  const score = Number(post?.awardTier ?? post?.award ?? 0);
  if (score >= 3) return "gold";
  if (score === 2) return "silver";
  if (score === 1) return "bronze";
  return null;
}

export function getPublicPostUrl(post) {
  if (!post) return "";

  const groupSlug = post.group?.slug || post.groupSlug;
  if (groupSlug) {
    const groupPostPath = buildGroupPostPath(groupSlug, post.id);
    if (groupPostPath) return groupPostPath;
  }

  const path = buildPostPath(post.author?.username ?? post.username, post.slug);
  if (path) return path;

  if (post.canonicalUrl) return post.canonicalUrl;
  return "";
}

export function getPublicProfileUrl(author) {
  return buildProfilePath(author?.username);
}

export function getTags(post) {
  const tags = post?.tags ?? post?.tagList ?? [];
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => (typeof t === "string" ? t : t?.name || t?.slug || ""))
    .filter(Boolean);
}

export function getTimestamp(value) {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function readingTime(contentOrPost) {
  if (contentOrPost && typeof contentOrPost === "object") {
    const provided = Number(
      contentOrPost.readingTime ?? contentOrPost.readingMinutes
    );
    if (Number.isFinite(provided) && provided > 0) {
      return Math.max(1, Math.round(provided));
    }
    return readingTime(contentOrPost.excerpt ?? contentOrPost.content);
  }

  const words = String(contentOrPost || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function getAbsolutePostUrl(post) {
  const path = getPublicPostUrl(post);
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}${path}`;
}

export function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  return target.isContentEditable === true;
}

/* ---------- scoring ---------- */

export function getEngagement(post) {
  const { votes, comments, likes } = getRawEngagement(post);
  return votes + comments * 2 + likes * 1.5;
}

export function getHotScore(post, now = Date.now()) {
  const ageHours = Math.max(
    0.1,
    (now - getTimestamp(getRawTimestamp(post))) / 3_600_000
  );
  return (getEngagement(post) + 1) / Math.pow(ageHours + 2, 1.5);
}

export function getRisingScore(post, now = Date.now()) {
  const ageHours = Math.max(
    0.5,
    (now - getTimestamp(getRawTimestamp(post))) / 3_600_000
  );
  return (getEngagement(post) + 1) / ageHours;
}

export function getBestScore(post, now = Date.now()) {
  const ageDays = Math.max(
    1,
    (now - getTimestamp(getRawTimestamp(post))) / 86_400_000
  );
  return (getEngagement(post) + 1) / Math.pow(ageDays, 0.6);
}

/* ---------- API response helpers ---------- */

export function extractPosts(response) {
  const data = response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.posts)) return data.posts;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

export function extractFeedPage(response) {
  const data = response?.data ?? response;
  return {
    posts: extractPosts(response),
    hasMore: Boolean(data?.hasMore),
    nextCursor: typeof data?.nextCursor === "string" ? data.nextCursor : null,
  };
}

/* ---------- localStorage ---------- */

export function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

export function readList(key) {
  const value = readJson(key, []);
  return Array.isArray(value) ? value.map(String) : [];
}

export function readPrefs() {
  return readJson(KEYS.prefs, {}) || {};
}

export function readStreak() {
  return readJson(KEYS.streak, {
    count: 0,
    best: 0,
    date: "",
  });
}

export function bumpStreak() {
  const prev = readStreak();
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();

  let count = 1;
  if (prev.date === today) count = prev.count || 1;
  else if (prev.date === yesterday) count = (prev.count || 0) + 1;

  const next = {
    count,
    best: Math.max(prev.best || 0, count),
    date: today,
  };
  writeJson(KEYS.streak, next);
  return next;
}