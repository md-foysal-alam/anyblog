import { useMemo } from "react";
import { KNOWN_LANGUAGE_CODES, RANGES } from "../constants.js";
import {
  getBestScore,
  getEngagement,
  getHotScore,
  getRawTimestamp,
  getRisingScore,
  getTags,
  getTimestamp,
  hasCoverPhoto,
  readingTime,
} from "../utils.js";

const currentTime = () => Date.now();

export default function useVisiblePosts({
  posts,
  searchQuery,
  sortBy,
  range,
  filter,
  activeTag,
  language,
  minRead,
  hideRead,
  onlyCovers,
  isHiddenPost,
  savedSet,
  readSet,
  followedTagSet,
  serverSearch = false,
  serverSorted = false,
  serverFilterTags = false,
}) {
  return useMemo(() => {
    const query = searchQuery.toLocaleLowerCase();
    const now = currentTime();
    const rangeMs =
      RANGES.find((item) => item.value === range)?.ms ?? Infinity;

    const isFollowingAuthor = (post) =>
      post.author?.relationship?.isFollowing ?? post.author?.isFollowing;

    const createdTs = (post) => getTimestamp(getRawTimestamp(post));

    const matching = posts.filter((post) => {
      const id = String(post.id);
      const hidden = isHiddenPost(post);

      if (filter === "hidden" ? !hidden : hidden) return false;
      if (filter === "read" && !readSet.has(id)) return false;
      if (hideRead && filter !== "read" && readSet.has(id)) return false;
      if (filter === "saved" && !savedSet.has(id)) return false;
      if (filter === "following" && !isFollowingAuthor(post)) return false;

      if (
        filter === "mytags" &&
        !serverFilterTags &&
        !getTags(post).some((tag) => followedTagSet.has(tag))
      ) {
        return false;
      }

      if (activeTag && !getTags(post).includes(activeTag)) return false;

      if (language) {
        const postLanguage = String(post.language ?? "")
          .trim()
          .toLowerCase();

        if (language === "other") {
          if (!postLanguage || KNOWN_LANGUAGE_CODES.has(postLanguage)) {
            return false;
          }
        } else if (postLanguage !== language) {
          return false;
        }
      }

      if (minRead && readingTime(post) < minRead) return false;
      if (onlyCovers && !hasCoverPhoto(post)) return false;

      if (
        !serverSorted &&
        (sortBy === "top" || sortBy === "best") &&
        now - createdTs(post) > rangeMs
      ) {
        return false;
      }

      if (!query || serverSearch) return true;

      const searchable = [
        post.title,
        post.excerpt ?? post.content,
        post.author?.username,
        post.author?.displayName,
        ...getTags(post),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();

      return searchable.includes(query);
    });

    if (serverSorted) return matching;

    const byRecency = (a, b) => createdTs(b) - createdTs(a);

    const sortByScore = (scoreOf) =>
      [...matching].sort((a, b) => {
        const diff = scoreOf(b) - scoreOf(a);
        if (Math.abs(diff) > 1e-12) return diff;
        // final tiebreaker: id desc so equal-score posts still get
        // a stable, deterministic order (not the input order)
        return String(b.id).localeCompare(String(a.id));
      });

    if (sortBy === "new") {
      return [...matching].sort((a, b) => {
        const diff = byRecency(a, b);
        return diff !== 0 ? diff : getEngagement(b) - getEngagement(a);
      });
    }

    if (sortBy === "top") {
      return [...matching].sort((a, b) => {
        const diff = getEngagement(b) - getEngagement(a);
        return diff !== 0 ? diff : byRecency(a, b);
      });
    }

    if (sortBy === "rising")
      return sortByScore((p) => getRisingScore(p, now));

    if (sortBy === "best") return sortByScore((p) => getBestScore(p, now));

    if (sortBy === "for you") {
      return sortByScore((post) => {
        let score = getHotScore(post, now);

        let matches = 0;
        for (const tag of getTags(post)) {
          if (followedTagSet.has(tag)) {
            matches += 1;
            if (matches >= 3) break;
          }
        }
        if (matches > 0) score *= 1 + 0.15 * matches;

        if (isFollowingAuthor(post)) score *= 1.3;

        return score;
      });
    }

    return sortByScore((post) => getHotScore(post, now));
  }, [
    posts,
    searchQuery,
    sortBy,
    range,
    filter,
    activeTag,
    language,
    minRead,
    hideRead,
    onlyCovers,
    isHiddenPost,
    savedSet,
    readSet,
    followedTagSet,
    serverSearch,
    serverSorted,
    serverFilterTags,
  ]);
}