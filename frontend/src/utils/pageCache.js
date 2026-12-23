// Session-level cache shared between page components so navigating away and
// back renders the last known data immediately while a quiet refresh runs in
// the background. Nothing here is persisted across full browser reloads.
const MAX_ENTRIES = 120;
const store = new Map();

export function getPageCache(key) {
  return store.get(key);
}

export function setPageCache(key, value) {
  if (!key) return;
  if (store.has(key)) store.delete(key);
  store.set(key, value);
  if (store.size > MAX_ENTRIES) {
    store.delete(store.keys().next().value);
  }
}

export function deletePageCache(key) {
  store.delete(key);
}

export function clearPageCache(prefix) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of [...store.keys()]) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
