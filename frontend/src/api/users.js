import { request } from "./base.js";

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

export const userApi = {
  getProfile: (username, token) =>
    request(`/user/${encodeURIComponent(username)}`, { token }),

  // Backend follow routes live at /users/:userId/follow (plural, UUID).
  follow: (userId, token) =>
    request(`/users/${encodeURIComponent(userId)}/follow`, {
      method: "POST",
      token,
    }),

  unfollow: (userId, token) =>
    request(`/users/${encodeURIComponent(userId)}/follow`, {
      method: "DELETE",
      token
    }),

  getFollowers: (username, token) =>
    request(`/user/${encodeURIComponent(username)}/followers`, { token }),

  getFollowing: (username, token) =>
    request(`/user/${encodeURIComponent(username)}/following`, { token }),

  getBlocked: (token) => request("/users/blocked", { token }),

  block: (userId, token) =>
    request(`/users/${encodeURIComponent(userId)}/block`, {
      method: "POST",
      token
    }),

  unblock: (userId, token) =>
    request(`/users/${encodeURIComponent(userId)}/block`, {
      method: "DELETE",
      token
    })
};