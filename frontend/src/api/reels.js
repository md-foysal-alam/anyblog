import { request } from "./base.js";

const encodeId = (id) => encodeURIComponent(String(id ?? ""));

export const reelsApi = {
  list: (token, options = {}) => {
    const params = new URLSearchParams();
    if (options.limit) params.set("limit", String(options.limit));
    if (options.cursor) params.set("cursor", String(options.cursor));
    if (options.sort) params.set("sort", options.sort);
    if (options.username) params.set("username", options.username);
    if (options.saved) params.set("saved", String(options.saved));
    const query = params.toString();
    return request(`/reels${query ? `?${query}` : ""}`, {
      token,
      signal: options.signal,
    });
  },

  get: (id, token) => request(`/reels/${encodeId(id)}`, { token }),

  videoLibrary: (token) => request("/reels/video-library", { token }),

  create: (payload, token) =>
    request("/reels", { method: "POST", body: payload, token }),

  update: (id, payload, token) =>
    request(`/reels/${encodeId(id)}`, {
      method: "PATCH",
      body: payload,
      token,
    }),

  remove: (id, token) =>
    request(`/reels/${encodeId(id)}`, { method: "DELETE", token }),

  removeAll: (token) => request("/reels", { method: "DELETE", token }),

  react: (id, token) =>
    request(`/reels/${encodeId(id)}/react`, { method: "POST", token }),

  save: (id, token) =>
    request(`/reels/${encodeId(id)}/save`, { method: "POST", token }),

  view: (id, token) =>
    request(`/reels/${encodeId(id)}/view`, { method: "POST", token }),

  share: (id, token) =>
    request(`/reels/${encodeId(id)}/share`, { method: "POST", token }),

  comments: (id, token) =>
    request(`/reels/${encodeId(id)}/comments`, { token }),

  addComment: (id, content, parentId, token) =>
    request(`/reels/${encodeId(id)}/comments`, {
      method: "POST",
      body: { content, parentId: parentId || null },
      token,
    }),

  updateComment: (id, commentId, content, token) =>
    request(`/reels/${encodeId(id)}/comments/${encodeId(commentId)}`, {
      method: "PATCH",
      body: { content },
      token,
    }),

  deleteComment: (id, commentId, token) =>
    request(`/reels/${encodeId(id)}/comments/${encodeId(commentId)}`, {
      method: "DELETE",
      token,
    }),

  reactComment: (id, commentId, token) =>
    request(`/reels/${encodeId(id)}/comments/${encodeId(commentId)}/react`, {
      method: "POST",
      token,
    }),
};
