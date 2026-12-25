import { useMemo } from "react";
import {
  authorKey,
  getBestScore,
  getEngagement,
  getHotScore,
  getRisingScore,
  getTags,
  getTimestamp,
} from "../utils.js";

const currentTime = () => Date.now();

export default function useFeedInsights({
  posts,
  savedPosts = null,
  isHiddenPost,
  savedSet,
}) {
  const openPosts = useMemo(
    () => posts.filter((post) => !isHiddenPost(post)),
    [posts, isHiddenPost]
  );

  const followingCount = useMemo(
    () =>
      openPosts.filter(
        (post) =>
          post.author?.relationship?.isFollowing ?? post.author?.isFollowing
      ).length,
    [openPosts]
  );

  const popularTags = useMemo(() => {
    const counts = new Map();

    openPosts.forEach((post) => {
      getTags(post).forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12);
  }, [openPosts]);

  const trendingPosts = useMemo(() => {
    const now = currentTime();
    return [...openPosts]
      .sort((a, b) => getHotScore(b, now) - getHotScore(a, now))
      .slice(0, 5);
  }, [openPosts]);

  const risingPosts = useMemo(() => {
    const now = currentTime();
    return [...openPosts]
      .sort((a, b) => getRisingScore(b, now) - getRisingScore(a, now))
      .slice(0, 5);
  }, [openPosts]);

  const bestPosts = useMemo(
    () =>
      [...openPosts]
        .sort((a, b) => getBestScore(b) - getBestScore(a))
        .slice(0, 5),
    [openPosts]
  );

  const discussions = useMemo(
    () =>
      [...openPosts]
        .filter((post) => Number(post.commentCount ?? 0) > 0)
        .sort(
          (a, b) =>
            Number(b.commentCount ?? 0) - Number(a.commentCount ?? 0)
        )
        .slice(0, 4),
    [openPosts]
  );

  const topWriters = useMemo(() => {
    const byAuthor = new Map();

    openPosts.forEach((post) => {
      const key = authorKey(post);
      if (!key) return;

      const entry = byAuthor.get(key) || {
        key,
        author: post.author,
        score: 0,
        count: 0,
      };

      entry.score += getEngagement(post);
      entry.count += 1;
      byAuthor.set(key, entry);
    });

    return [...byAuthor.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }, [openPosts]);

  const readingListPosts = useMemo(() => {
    const source = Array.isArray(savedPosts) ? savedPosts : posts;
    return source
      .filter((post) => savedSet.has(String(post.id)))
      .sort(
        (a, b) => getTimestamp(b.createdAt) - getTimestamp(a.createdAt)
      );
  }, [posts, savedPosts, savedSet]);

  return {
    openPosts,
    followingCount,
    popularTags,
    trendingPosts,
    risingPosts,
    bestPosts,
    discussions,
    topWriters,
    readingListPosts,
  };
}