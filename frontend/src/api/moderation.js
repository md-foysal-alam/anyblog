import { request } from "./base.js";

const encodeId = (id) => encodeURIComponent(String(id ?? ""));

const unwrap = (response) => {
  if (response?.success === false) {
    throw new Error(response.message || "Moderation request failed.");
  }
  return response?.data ?? null;
};

export const moderationApi = {
  createReport: ({ targetType, targetId, reason, details }, token) =>
    request("/moderation/reports", {
      method: "POST",
      token,
      body: {
        targetType,
        targetId,
        reason,
        ...(details ? { details } : {}),
      },
    }).then(unwrap),

  getReports: ({ status, limit = 50, offset = 0 } = {}, token, signal) => {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    params.set("offset", String(offset));
    if (status) params.set("status", status);
    return request(`/moderation/reports?${params.toString()}`, {
      token,
      signal,
    }).then(unwrap);
  },

  updateReport: (reportId, payload, token) =>
    request(`/moderation/reports/${encodeId(reportId)}`, {
      method: "PATCH",
      token,
      body: payload,
    }).then(unwrap),

  applyAction: (payload, token) =>
    request("/moderation/actions", {
      method: "POST",
      token,
      body: payload,
    }).then(unwrap),

  getAuditLogs: ({ limit = 30, offset = 0 } = {}, token, signal) => {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    params.set("offset", String(offset));
    return request(`/moderation/audit-logs?${params.toString()}`, {
      token,
      signal,
    }).then(unwrap);
  },
};
