import { useCallback, useMemo, useState } from "react";
import { KEYS } from "../constants.js";
import {
  authorKey,
  bumpStreak,
  readList,
  readStreak,
  writeJson,
} from "../utils.js";

export default function useFeedLists({ showToast }) {
  const [savedIds, setSavedIds] = useState(() => readList(KEYS.saved));
  const [hiddenIds, setHiddenIds] = useState(() => readList(KEYS.hidden));
  const [mutedAuthors, setMutedAuthors] = useState(() =>
    readList(KEYS.muted)
  );
  const [followedTags, setFollowedTags] = useState(() =>
    readList(KEYS.tags)
  );
  const [readIds, setReadIds] = useState(() => readList(KEYS.read));
  const [streak, setStreak] = useState(readStreak);

  const updateList = useCallback((setter, key, change) => {
    setter((current) => {
      const next = change(current);
      writeJson(key, next);
      return next;
    });
  }, []);

  /* ---------- reading list ---------- */

  const toggleSaved = useCallback(
    (id) => {
      const key = String(id);
      updateList(setSavedIds, KEYS.saved, (list) =>
        list.includes(key)
          ? list.filter((item) => item !== key)
          : [...list, key]
      );
    },
    [updateList]
  );

  const clearReadingList = useCallback(() => {
    updateList(setSavedIds, KEYS.saved, () => []);
    showToast("Reading list cleared");
  }, [showToast, updateList]);

  /* ---------- hidden posts ---------- */

  const unhidePost = useCallback(
    (id) => {
      const key = String(id);
      updateList(setHiddenIds, KEYS.hidden, (list) =>
        list.filter((item) => item !== key)
      );
    },
    [updateList]
  );

  const hidePost = useCallback(
    (id) => {
      const key = String(id);
      updateList(setHiddenIds, KEYS.hidden, (list) => [
        ...new Set([...list, key]),
      ]);
      showToast("Story hidden", () => unhidePost(key));
    },
    [showToast, unhidePost, updateList]
  );

  /* ---------- muted writers ---------- */

  const unmuteAuthor = useCallback(
    (key) => {
      updateList(setMutedAuthors, KEYS.muted, (list) =>
        list.filter((item) => item !== key)
      );
    },
    [updateList]
  );

  const muteAuthor = useCallback(
    (key, label) => {
      updateList(setMutedAuthors, KEYS.muted, (list) => [
        ...new Set([...list, key]),
      ]);
      showToast(`Hiding stories from ${label}`, () => unmuteAuthor(key));
    },
    [showToast, unmuteAuthor, updateList]
  );

  const unhideAll = useCallback(() => {
    updateList(setHiddenIds, KEYS.hidden, () => []);
    updateList(setMutedAuthors, KEYS.muted, () => []);
    showToast("Everything is visible again");
  }, [showToast, updateList]);

  /* ---------- followed tags ---------- */

  const toggleFollowTag = useCallback(
    (tag) =>
      updateList(setFollowedTags, KEYS.tags, (list) =>
        list.includes(tag)
          ? list.filter((item) => item !== tag)
          : [...list, tag]
      ),
    [updateList]
  );

  /* ---------- read state + streak ---------- */

  const markRead = useCallback(
    (id) => {
      const key = String(id);

      setStreak(bumpStreak());

      updateList(setReadIds, KEYS.read, (list) =>
        list.includes(key) ? list : [...list.slice(-499), key]
      );
    },
    [updateList]
  );

  const markManyRead = useCallback(
    (ids) => {
      updateList(setReadIds, KEYS.read, (list) => {
        const merged = new Set(list);
        ids.forEach((id) => merged.add(String(id)));
        return [...merged].slice(-500);
      });
      showToast("All visible stories marked as read");
    },
    [showToast, updateList]
  );

  /* ---------- derived sets ---------- */

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const mutedSet = useMemo(() => new Set(mutedAuthors), [mutedAuthors]);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const followedTagSet = useMemo(
    () => new Set(followedTags),
    [followedTags]
  );

  const isHiddenPost = useCallback(
    (post) =>
      hiddenSet.has(String(post.id)) ||
      (authorKey(post) !== "" && mutedSet.has(authorKey(post))),
    [hiddenSet, mutedSet]
  );

  const hiddenCount = hiddenIds.length + mutedAuthors.length;

  return {
    savedIds,
    hiddenIds,
    mutedAuthors,
    followedTags,
    readIds,
    streak,
    hiddenSet,
    mutedSet,
    savedSet,
    readSet,
    followedTagSet,
    hiddenCount,
    isHiddenPost,
    toggleSaved,
    clearReadingList,
    hidePost,
    unhidePost,
    muteAuthor,
    unmuteAuthor,
    unhideAll,
    toggleFollowTag,
    markRead,
    markManyRead,
  };
}
