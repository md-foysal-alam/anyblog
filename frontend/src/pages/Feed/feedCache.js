// Session-level cache for loaded feed pages. Post mutations clear it so the
// author (and anyone sharing the tab session) sees their changes right away.
let feedCache = null;

export const readFeedCache = () => feedCache;

export const writeFeedCache = (value) => {
  feedCache = value;
};

export const invalidateFeedCache = () => {
  feedCache = null;
};
