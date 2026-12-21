import { SAVED_POSTS_KEY } from "../constants.js";

export const readStored = (key, fallback) => {
  try { return window.localStorage.getItem(key) ?? fallback; }
  catch { return fallback; }
};

export const writeStored = (key, value) => {
  try { window.localStorage.setItem(key, value); } catch { /* ignore */ }
};

export const isPostSaved = (postId) => {
  try {
    const stored = JSON.parse(readStored(SAVED_POSTS_KEY, "[]"));
    return Array.isArray(stored) && stored.map(String).includes(String(postId));
  } catch { return false; }
};