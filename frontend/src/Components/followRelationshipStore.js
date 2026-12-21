// Shared follow-state cache used by FollowButton and block actions.
const relationshipCache = new Map();
const relationshipListeners = new Map();

export const cacheKey = (viewerId, username) => `${viewerId}:${username}`;

export const viewerCacheId = (account) =>
  account?.id ?? account?._id ?? account?.username ?? "guest";

export const getCachedRelationship = (key) => relationshipCache.get(key);

export const setCachedRelationship = (key, value) => {
  relationshipCache.set(key, value);
};

export const deleteCachedRelationship = (key, value) => {
  if (relationshipCache.get(key) === value) relationshipCache.delete(key);
};

export const storeRelationship = (key, state) => {
  relationshipCache.set(key, state);
  relationshipListeners.get(key)?.forEach((listener) => listener(state));
};

export const subscribeToRelationship = (key, listener) => {
  const listeners = relationshipListeners.get(key) ?? new Set();
  relationshipListeners.set(key, listeners);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) relationshipListeners.delete(key);
  };
};

// Used when an action such as blocking removes a follow on the server, so
// other FollowButtons for the same account don't keep a stale cached state.
export function resetFollowRelationship(account, username) {
  const key = cacheKey(
    viewerCacheId(account),
    String(username ?? "").trim().toLowerCase()
  );
  const cleared = { isFollowing: false, followersCount: null };

  relationshipCache.delete(key);
  relationshipListeners.get(key)?.forEach((listener) => listener(cleared));
}
