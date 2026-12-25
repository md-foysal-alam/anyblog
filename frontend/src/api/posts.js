import { ApiError, request } from "./base.js";

// Safely encode database IDs.
const encodeId = (id) =>
  encodeURIComponent(String(id ?? ""));

// ============================================================
// POST API
// ============================================================

export const postApi = {
  // Get published posts as paginated summaries.
  getFeed: (token, options = {}) => {
    const params = new URLSearchParams();

    if (options.limit) params.set("limit", String(options.limit));
    if (options.cursor) params.set("cursor", String(options.cursor));
    if (options.sort) params.set("sort", String(options.sort));
    if (options.range) params.set("range", String(options.range));
    if (options.q) params.set("q", String(options.q));
    if (options.tag) params.set("tag", String(options.tag));
    if (Array.isArray(options.tags) && options.tags.length > 0) {
      params.set("tags", options.tags.join(","));
    }
    if (Array.isArray(options.filterTags) && options.filterTags.length > 0) {
      params.set("filterTags", options.filterTags.join(","));
    }
    if (options.following) params.set("following", "true");
    if (options.ids !== undefined) {
      params.set("ids", options.ids.join(","));
    }

    const query = params.toString();
    return request(`/posts${query ? `?${query}` : ""}`, {
      token,
      signal: options.signal,
    });
  },

  // Get a post using internal UUID. Used by the editor.
  getPost: (id, token) =>
    request(`/posts/${encodeId(id)}`, { token }),

  // Get stories related to a post, ranked by shared tags, author and engagement.
  getRelatedPosts: (id, token, options = {}) => {
    const params = new URLSearchParams();
    if (options.limit) params.set("limit", String(options.limit));
    const query = params.toString();
    return request(
      `/posts/${encodeId(id)}/related${query ? `?${query}` : ""}`,
      { token, signal: options.signal }
    );
  },

  // Get a post by its public URL parts: /:username/post/:slug
  getPostByPath: (username, slug, token) => {
    const user = String(username ?? "").trim();
    const value = String(slug ?? "").trim();

    if (!user || !value) {
      throw new ApiError(
        "A username and post slug are required.",
        400
      );
    }

    return request(
      `/posts/${encodeURIComponent(user)}/post/${encodeURIComponent(value)}`,
      { token }
    );
  },

  // Create a new post.
  createPost: (payload, token) =>
    request("/posts", {
      method: "POST",
      body: payload,
      token,
    }),

  // Update an existing post.
  updatePost: (id, payload, token) =>
    request(`/posts/${encodeId(id)}`, {
      method: "PATCH",
      body: payload,
      token,
    }),

  // Delete a post.
  deletePost: (id, token) =>
    request(`/posts/${encodeId(id)}`, {
      method: "DELETE",
      token,
    }),

  // Get comments. Supports pagination, sorting, and lazy replies.
  getComments: (postId, token, options = {}) => {
    const params = new URLSearchParams();

    if (options.limit) params.set("limit", String(options.limit));
    if (options.cursor) params.set("cursor", String(options.cursor));
    if (options.sort) params.set("sort", String(options.sort));
    if (options.parentId) {
      params.set("parentId", String(options.parentId));
    }

    const query = params.toString();

    return request(
      `/posts/${encodeId(postId)}/comments${query ? `?${query}` : ""}`,
      { token }
    );
  },

  // Add a comment or reply.
  addComment: (postId, content, parentId, token) =>
    request(
      `/posts/${encodeId(postId)}/comments`,
      {
        method: "POST",
        body: {
          content,
          parentId: parentId || null,
        },
        token,
      }
    ),

  // Edit a comment or reply.
  updateComment: (postId, commentId, content, token) =>
    request(
      `/posts/${encodeId(postId)}/comments/${encodeId(commentId)}`,
      {
        method: "PATCH",
        body: { content },
        token,
      }
    ),

  deleteComment: (postId, commentId, token) =>
    request(
      `/posts/${encodeId(postId)}/comments/${encodeId(commentId)}`,
      {
        method: "DELETE",
        token,
      }
    ),

  // Like or unlike a comment or reply.
  reactToComment: (postId, commentId, token) =>
    request(
      `/posts/${encodeId(postId)}/comments/${encodeId(commentId)}/react`,
      {
        method: "POST",
        token,
      }
    ),

  // Like or unlike a post.
  reactToPost: (postId, token) =>
    request(
      `/posts/${encodeId(postId)}/react`,
      {
        method: "POST",
        token,
      }
    ),

  // Set, change, or clear a directional post vote.
  votePost: (postId, direction, token) =>
    request(
      `/posts/${encodeId(postId)}/vote`,
      {
        method: "POST",
        body: { direction },
        token,
      }
    ),
};
