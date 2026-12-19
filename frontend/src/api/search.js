import { request } from "./base.js";

const EMPTY = { users: [], posts: [], tags: [] };

const unwrap = (response, fallbackMessage) => {
  if (response?.success === false) {
    throw new Error(response.message || fallbackMessage);
  }

  return { ...EMPTY, ...(response?.data ?? {}) };
};

export const searchApi = {
  // People, tags and posts matching a text query.
  search: (query, { signal, token } = {}) => {
    const params = new URLSearchParams({ q: query });
    return request(`/search?${params.toString()}`, { signal, token }).then(
      (response) => unwrap(response, "Search failed."),
    );
  },

  // Every published post that uses a tag.
  byTag: (tag, { signal, token } = {}) => {
    const params = new URLSearchParams({ tag });
    return request(`/search?${params.toString()}`, { signal, token }).then(
      (response) => unwrap(response, "Tag search failed."),
    );
  },
};