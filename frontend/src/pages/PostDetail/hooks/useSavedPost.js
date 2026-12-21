import { useState } from "react";
import { SAVED_POSTS_KEY } from "../constants.js";
import { readStored, writeStored } from "../utils/storage.js";

export default function useSavedPost(postId, initialSaved) {
  const [saved, setSaved] = useState(Boolean(initialSaved));

  const toggleSaved = () => {
    if (!postId) return;
    const key = String(postId);
    try {
      const stored = JSON.parse(readStored(SAVED_POSTS_KEY, "[]"));
      const current = Array.isArray(stored) ? stored.map(String) : [];
      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key];
      writeStored(SAVED_POSTS_KEY, JSON.stringify(next));
      setSaved(next.includes(key));
    } catch {
      // Ignore storage failures so saving stays usable in memory.
    }
  };

  return { saved, toggleSaved };
}