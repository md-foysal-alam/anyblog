// src/api/discuss.js
import { BASE_URL, request } from "./base.js";

const encodeId = (id) => encodeURIComponent(String(id ?? ""));

const unwrap = (response) => {
  if (response?.success === false) {
    throw new Error(response.message || "Discuss request failed.");
  }
  return response?.data ?? null;
};

export const discussApi = {
  getContacts: (token, signal) =>
    request("/discuss/contacts", { token, signal }).then(unwrap),

  getBootstrap: (token, signal) =>
    request("/discuss/bootstrap", { token, signal }).then(unwrap),

  getUnreadCount: (token, signal) =>
    request("/discuss/unread-count", { token, signal }).then(unwrap),

  getConversations: (token, signal) =>
    request("/discuss/conversations", { token, signal }).then(unwrap),

  createConversation: (userId, token) =>
    request("/discuss/conversations", {
      method: "POST",
      token,
      body: { userId },
    }).then(unwrap),

  createGroup: (name, participantIds, iconUrl, token) =>
    request("/discuss/groups", {
      method: "POST",
      token,
      body: {
        name,
        participantIds,
        ...(iconUrl ? { iconUrl } : {}),
      },
    }).then(unwrap),

  getGroup: (conversationId, token, signal) =>
    request(`/discuss/groups/${encodeId(conversationId)}`, {
      token,
      signal,
    }).then(unwrap),

  updateGroup: (conversationId, updates, token) =>
    request(`/discuss/groups/${encodeId(conversationId)}`, {
      method: "PATCH",
      token,
      body: updates,
    }).then(unwrap),

  deleteGroup: (conversationId, token) =>
    request(`/discuss/groups/${encodeId(conversationId)}`, {
      method: "DELETE",
      token,
    }).then(unwrap),

  addGroupMember: (conversationId, userId, token) =>
    request(`/discuss/groups/${encodeId(conversationId)}/members`, {
      method: "POST",
      token,
      body: { userId },
    }).then(unwrap),

  updateGroupMember: (conversationId, accountId, role, token) =>
    request(
      `/discuss/groups/${encodeId(conversationId)}/members/${encodeId(
        accountId
      )}`,
      {
        method: "PATCH",
        token,
        body: { role },
      }
    ).then(unwrap),

  removeGroupMember: (conversationId, accountId, token) =>
    request(
      `/discuss/groups/${encodeId(conversationId)}/members/${encodeId(
        accountId
      )}`,
      {
        method: "DELETE",
        token,
      }
    ).then(unwrap),

  leaveGroup: (conversationId, token) =>
    request(`/discuss/groups/${encodeId(conversationId)}/leave`, {
      method: "POST",
      token,
    }).then(unwrap),

  getMessages: (conversationId, { limit = 30, before, signal } = {}, token) => {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    if (before) params.set("before", before);

    return request(
      `/discuss/conversations/${encodeId(conversationId)}/messages?${params.toString()}`,
      { token, signal }
    ).then(unwrap);
  },

  searchMessages: (
    conversationId,
    { q, limit = 50, before, signal } = {},
    token
  ) => {
    const params = new URLSearchParams();
    params.set("q", String(q ?? ""));
    params.set("limit", String(limit));
    if (before) params.set("before", before);

    return request(
      `/discuss/conversations/${encodeId(
        conversationId
      )}/messages/search?${params.toString()}`,
      { token, signal }
    ).then(unwrap);
  },

  deleteConversation: (conversationId, token) =>
    request(`/discuss/conversations/${encodeId(conversationId)}`, {
      method: "DELETE",
      token,
    }).then(unwrap),

  sendMessage: (
    conversationId,
    content,
    token,
    {
      replyToId = null,
      mediaUrl = null,
      mediaType = null,
      clientMessageId = null,
    } = {}
  ) =>
    request(`/discuss/conversations/${encodeId(conversationId)}/messages`, {
      method: "POST",
      token,
      body: {
        content,
        ...(replyToId ? { replyToId } : {}),
        ...(mediaUrl ? { mediaUrl } : {}),
        ...(mediaUrl && mediaType ? { mediaType } : {}),
        ...(clientMessageId ? { clientMessageId } : {}),
      },
    }).then(unwrap),

  editMessage: (conversationId, messageId, content, token) =>
    request(
      `/discuss/conversations/${encodeId(conversationId)}/messages/${encodeId(
        messageId
      )}`,
      {
        method: "PATCH",
        token,
        body: { content },
      }
    ).then(unwrap),

  deleteMessage: (conversationId, messageId, token) =>
    request(
      `/discuss/conversations/${encodeId(conversationId)}/messages/${encodeId(
        messageId
      )}`,
      {
        method: "DELETE",
        token,
      }
    ).then(unwrap),

  reactToMessage: (conversationId, messageId, emoji, token) =>
    request(
      `/discuss/conversations/${encodeId(conversationId)}/messages/${encodeId(
        messageId
      )}/reaction`,
      {
        method: "PUT",
        token,
        body: { emoji },
      }
    ).then(unwrap),

  markDelivered: (conversationId, token, messageId = null) =>
    request(
      `/discuss/conversations/${encodeId(conversationId)}/delivered`,
      {
        method: "PATCH",
        token,
        body: messageId ? { messageId } : {},
      }
    ).then(unwrap),

  markRead: (conversationId, token) =>
    request(`/discuss/conversations/${encodeId(conversationId)}/read`, {
      method: "PATCH",
      token,
    }).then(unwrap),

  startMeeting: (conversationId, token) =>
    request(`/discuss/conversations/${encodeId(conversationId)}/meeting`, {
      method: "POST",
      token,
    }).then(unwrap),

  createWsTicket: (token) =>
    request("/discuss/ws-ticket", { method: "POST", token }).then(unwrap),

  // Browser WebSockets cannot send an Authorization header. The socket uses a
  // short-lived ticket fetched from POST /discuss/ws-ticket.
  socketUrl: (ticket) => {
    const wsBase = BASE_URL.replace(/^http/i, "ws");
    return `${wsBase}/discuss/ws?ticket=${encodeURIComponent(ticket)}`;
  },
};
