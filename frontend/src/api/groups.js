import { request } from "./base.js";

const groupPath = (slug) => `/groups/${encodeURIComponent(slug)}`;

const queryString = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
};

export const groupsApi = {
  paidPreview: (slugOrId, token, signal) =>
    request(`/groups/public/${encodeURIComponent(slugOrId)}`, { token, signal }),
  createPaid: (data, token) =>
    request("/groups/paid", { method: "POST", body: data, token }),
  paidCheckout: (groupId, phoneNumber, token) =>
    request(`/groups/paid/${encodeURIComponent(groupId)}/checkout`, {
      method: "POST", body: { phoneNumber }, token,
    }),
  updatePaidPrice: (groupId, priceBdt, token) =>
    request(`/groups/paid/${encodeURIComponent(groupId)}/price`, {
      method: "PATCH", body: { priceBdt }, token,
    }),
  paidContent: (groupId, token, signal) =>
    request(`/groups/paid/${encodeURIComponent(groupId)}/content`, { token, signal }),
  paidVideoStream: (groupId, videoId, token) =>
    request(`/groups/paid/${encodeURIComponent(groupId)}/videos/${encodeURIComponent(videoId)}/stream`, { token }),
  paidWallet: (token) => request("/groups/paid/wallet", { token }),
  list: ({ q, scope, category, sort, limit, offset, token, signal } = {}) =>
    request(`/groups${queryString({ q, scope, category, sort, limit, offset })}`, {
      token,
      signal,
    }),

  create: (data, token) =>
    request("/groups", { method: "POST", body: data, token }),

  publicFeed: ({ limit, offset, token, signal } = {}) =>
    request(`/groups/feed${queryString({ limit, offset })}`, { token, signal }),

  get: (slug, token, signal) =>
    request(groupPath(slug), { token, signal }),

  update: (slug, data, token) =>
    request(groupPath(slug), { method: "PATCH", body: data, token }),

  remove: (slug, token) =>
    request(groupPath(slug), { method: "DELETE", token }),

  join: (slug, token) =>
    request(`${groupPath(slug)}/join`, { method: "POST", token }),

  leave: (slug, token) =>
    request(`${groupPath(slug)}/leave`, { method: "POST", token }),

  members: (slug, { status, q, token, signal } = {}) =>
    request(`${groupPath(slug)}/members${queryString({ status, q })}`, {
      token,
      signal,
    }),

  approveMember: (slug, accountId, token) =>
    request(
      `${groupPath(slug)}/members/${encodeURIComponent(accountId)}/approve`,
      { method: "POST", token }
    ),

  rejectMember: (slug, accountId, token) =>
    request(
      `${groupPath(slug)}/members/${encodeURIComponent(accountId)}/reject`,
      { method: "POST", token }
    ),

  updateMemberRole: (slug, accountId, role, token) =>
    request(`${groupPath(slug)}/members/${encodeURIComponent(accountId)}`, {
      method: "PATCH",
      body: { role },
      token,
    }),

  removeMember: (slug, accountId, token) =>
    request(`${groupPath(slug)}/members/${encodeURIComponent(accountId)}`, {
      method: "DELETE",
      token,
    }),

  banMember: (slug, accountId, token) =>
    request(
      `${groupPath(slug)}/members/${encodeURIComponent(accountId)}/ban`,
      { method: "POST", token }
    ),

  unbanMember: (slug, accountId, token) =>
    request(
      `${groupPath(slug)}/members/${encodeURIComponent(accountId)}/unban`,
      { method: "POST", token }
    ),

  invites: (token, signal) =>
    request("/groups/invites", { token, signal }),

  acceptInvite: (inviteId, token) =>
    request(`/groups/invites/${encodeURIComponent(inviteId)}/accept`, {
      method: "POST",
      token,
    }),

  declineInvite: (inviteId, token) =>
    request(`/groups/invites/${encodeURIComponent(inviteId)}/decline`, {
      method: "POST",
      token,
    }),

  invitable: (slug, { q, token, signal } = {}) =>
    request(`${groupPath(slug)}/invitable${queryString({ q })}`, {
      token,
      signal,
    }),

  inviteMembers: (slug, accountIds, token) =>
    request(`${groupPath(slug)}/invites`, {
      method: "POST",
      body: { accountIds },
      token,
    }),

  posts: (slug, { limit, offset, token, signal } = {}) =>
    request(`${groupPath(slug)}/posts${queryString({ limit, offset })}`, {
      token,
      signal,
    }),

  createPost: (slug, data, token) =>
    request(`${groupPath(slug)}/posts`, {
      method: "POST",
      body: data,
      token,
    }),

  getPost: (slug, postId, token, signal) =>
    request(`${groupPath(slug)}/posts/${encodeURIComponent(postId)}`, {
      token,
      signal,
    }),

  updatePost: (slug, postId, data, token) =>
    request(`${groupPath(slug)}/posts/${encodeURIComponent(postId)}`, {
      method: "PATCH",
      body: data,
      token,
    }),

  deletePost: (slug, postId, token) =>
    request(`${groupPath(slug)}/posts/${encodeURIComponent(postId)}`, {
      method: "DELETE",
      token,
    }),

  toggleReaction: (slug, postId, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/react`,
      { method: "POST", token }
    ),

  votePost: (slug, postId, direction, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/vote`,
      { method: "POST", body: { direction }, token }
    ),

  approvePost: (slug, postId, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/approve`,
      { method: "POST", token }
    ),

  rejectPost: (slug, postId, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/reject`,
      { method: "POST", token }
    ),

  pinPost: (slug, postId, pinned, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/pin`,
      { method: "POST", body: { pinned }, token }
    ),

  comments: (slug, postId, token, signal) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/comments`,
      { token, signal }
    ),

  createComment: (slug, postId, data, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(postId)}/comments`,
      { method: "POST", body: data, token }
    ),

  updateComment: (slug, postId, commentId, data, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(
        postId
      )}/comments/${encodeURIComponent(commentId)}`,
      { method: "PATCH", body: data, token }
    ),

  toggleCommentReaction: (slug, postId, commentId, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(
        postId
      )}/comments/${encodeURIComponent(commentId)}/react`,
      { method: "POST", token }
    ),

  deleteComment: (slug, postId, commentId, token) =>
    request(
      `${groupPath(slug)}/posts/${encodeURIComponent(
        postId
      )}/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE", token }
    ),
};
