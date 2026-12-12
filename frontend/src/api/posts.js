import { ApiError } from "./auth.js";

const DEFAULT_API_URL = "http://localhost:5000/anyblog";

const BASE_URL = (
  import.meta.env.VITE_API_URL || DEFAULT_API_URL
).replace(/\/+$/, "");

// Reusable API request function
async function request(
  path,
  {
    method = "GET",
    body,
    token,
    headers: extraHeaders,
  } = {}
) {
  const headers = { ...(extraHeaders || {}) };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(
      `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`,
      {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : JSON.stringify(body),
      }
    );
  } catch {
    throw new ApiError(
      "Network error. Is the backend running?",
      0
    );
  }

  if (response.status === 204) {
    return null;
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    // Ignore empty or invalid JSON responses.
  }

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Request failed (${response.status})`,
      response.status
    );
  }

  return data;
}

// Safely encode database IDs.
const encodeId = (id) =>
  encodeURIComponent(String(id ?? ""));

// ============================================================
// POST API
// ============================================================

export const postApi = {
  // Get all published posts.
  getFeed: (token) =>
    request("/posts", { token }),

  // Get post using internal UUID. Used by the editor.
  getPost: (id, token) =>
    request(`/posts/${encodeId(id)}`, { token }),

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

  // Get comments.
  getComments: (postId, token) =>
    request(
      `/posts/${encodeId(postId)}/comments`,
      { token }
    ),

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

  deleteComment: (postId, commentId, token) =>
    request(
      `/posts/${encodeId(postId)}/comments/${encodeId(commentId)}`,
      {
        method: "DELETE",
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