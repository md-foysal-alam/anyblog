import { request } from "./base.js";

const encodeId = (id) => encodeURIComponent(id);
const encodeSlug = (slug) => encodeURIComponent(slug);

export const postApi = {
  getFeed(token) {
    return request("/posts", { token });
  },

  getPost(id, token) {
    return request(`/posts/${encodeId(id)}`, { token });
  },

  getPostBySlug(slug, token) {
    return request(`/posts/slug/${encodeSlug(slug)}`, { token });
  },

  createPost(data, token) {
    return request("/posts", {
      method: "POST",
      body: data,
      token,
    });
  },

  updatePost(id, data, token) {
    return request(`/posts/${encodeId(id)}`, {
      method: "PATCH",
      body: data,
      token,
    });
  },

  deletePost(id, token) {
    return request(`/posts/${encodeId(id)}`, {
      method: "DELETE",
      token,
    });
  },

  getComments(postId, token) {
    return request(`/posts/${encodeId(postId)}/comments`, { token });
  },

  addComment(postId, content, parentId, token) {
    return request(`/posts/${encodeId(postId)}/comments`, {
      method: "POST",
      body: {
        content,
        parentId: parentId || null,
      },
      token,
    });
  },

  reactToPost(postId, token) {
    return request(`/posts/${encodeId(postId)}/react`, {
      method: "POST",
      token,
    });
  },
};