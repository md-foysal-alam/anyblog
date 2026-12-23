import { request } from "./base.js";

const EMPTY_PAGINATION = { hasMore: false, nextOffset: 0, limit: 20 };

const unwrap = (response, fallbackMessage) => {
  if (response?.success === false) {
    throw new Error(response.message || fallbackMessage);
  }

  const data = response?.data ?? {};
  return {
    users: Array.isArray(data.users) ? data.users : [],
    groups: Array.isArray(data.groups) ? data.groups : [],
    posts: Array.isArray(data.posts) ? data.posts : [],
    tags: Array.isArray(data.tags) ? data.tags : [],
    pagination: {
      hasMore: Boolean(data.pagination?.hasMore),
      nextOffset:
        typeof data.pagination?.nextOffset === "number"
          ? data.pagination.nextOffset
          : EMPTY_PAGINATION.nextOffset,
      limit:
        typeof data.pagination?.limit === "number"
          ? data.pagination.limit
          : EMPTY_PAGINATION.limit,
    },
  };
};

const buildSearchParams = ({ q, tag, offset, limit } = {}) => {
  const params = new URLSearchParams();
  if (typeof q === "string" && q.trim()) params.set("q", q.trim());
  if (typeof tag === "string" && tag.trim()) params.set("tag", tag.trim());
  if (Number.isInteger(offset) && offset > 0) {
    params.set("offset", String(offset));
  }
  if (Number.isInteger(limit) && limit > 0) {
    params.set("limit", String(limit));
  }
  return params;
};

export const searchApi = {
  // People, tags and posts matching a text query. Supports offset/limit.
  search: (query, { signal, token, offset, limit } = {}) => {
    const params = buildSearchParams({ q: query, offset, limit });
    return request(`/search?${params.toString()}`, { signal, token }).then(
      (response) => unwrap(response, "Search failed."),
    );
  },

  // Every published post that uses a tag. Supports offset/limit.
  byTag: (tag, { signal, token, offset, limit } = {}) => {
    const params = buildSearchParams({ tag, offset, limit });
    return request(`/search?${params.toString()}`, { signal, token }).then(
      (response) => unwrap(response, "Tag search failed."),
    );
  },
};