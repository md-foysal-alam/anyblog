export const displayNameOf = (user) =>
  user?.displayName || user?.username || "Unknown user";

export const initialsOf = (user) => {
  const name = displayNameOf(user).trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const formatDuration = (seconds) => {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
};

export const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
};

export const dayKeyOf = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

export const formatDayLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - target) / 86400000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7 && diffDays > 1) {
    return date.toLocaleDateString([], { weekday: "long" });
  }
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
};

export const mediaLabelOf = (message) => {
  if (message?.mediaType === "image") return "Photo";
  if (message?.mediaType === "video") return "Video";
  if (message?.mediaType === "audio") return "Voice message";
  return "";
};

export const previewOfMessage = (message, accountId, senderLabel = "") => {
  if (!message) return "";
  if (message.deletedAt) {
    return `${message.senderId === accountId ? "You: " : ""}This message was deleted`;
  }
  const prefix =
    message.senderId === accountId
      ? "You: "
      : senderLabel
        ? `${senderLabel}: `
        : "";
  const text = (message.content || "").trim();
  if (text) return `${prefix}${text}`;
  const media = mediaLabelOf(message);
  return media ? `${prefix}${media}` : `${prefix}Message`;
};

// Split plain message text into text/link segments so URLs (including meeting
// invites) render as safe, clickable links without any HTML injection.
export const splitLinks = (value) => {
  const text = String(value ?? "");
  const parts = [];
  const pattern = /(https?:\/\/[^\s<>"']+)/g;
  let lastIndex = 0;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    let url = match[0];
    // Keep trailing sentence punctuation outside the link.
    const trailing = url.match(/[.,!?;:)]+$/)?.[0] ?? "";
    if (trailing) url = url.slice(0, -trailing.length);
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "link", value: url });
    if (trailing) parts.push({ type: "text", value: trailing });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
  return parts.length > 0 ? parts : [{ type: "text", value: text }];
};

export const snippetOf = (message) => {
  if (!message) return "";
  if (message.deletedAt) return "This message was deleted";
  const text = message.content || "";
  if (text) return text.length > 120 ? `${text.slice(0, 120)}…` : text;
  return mediaLabelOf(message);
};

export const applyReactionLocally = (reactions, accountId, emoji) => {
  const map = new Map();
  for (const reaction of reactions || []) {
    map.set(reaction.emoji, new Set(reaction.accountIds || []));
  }
  for (const set of map.values()) {
    set.delete(accountId);
  }
  if (emoji) {
    const set = map.get(emoji) ?? new Set();
    set.add(accountId);
    map.set(emoji, set);
  }
  return [...map.entries()]
    .filter(([, set]) => set.size > 0)
    .map(([value, set]) => {
      const accountIds = [...set];
      return {
        emoji: value,
        count: accountIds.length,
        accountIds,
        reactedByMe: accountIds.includes(accountId),
      };
    });
};

// `reactedByMe` is computed for the user who triggered the server response.
// Realtime broadcasts reuse that payload for everyone, so when accountIds is
// present it is the only reliable source of truth for the current viewer.
export const hasReacted = (reaction, accountId) => {
  if (Array.isArray(reaction?.accountIds)) {
    return reaction.accountIds.includes(accountId);
  }
  return Boolean(reaction?.reactedByMe);
};

export const isOlderMessage = (message, pivot) => {
  if (!pivot) return true;
  if (message.createdAt !== pivot.createdAt) {
    return message.createdAt < pivot.createdAt;
  }
  return String(message.id) < String(pivot.id);
};

export const isNewerMessage = (message, pivot) => {
  if (!pivot) return true;
  if (message.createdAt !== pivot.createdAt) {
    return message.createdAt > pivot.createdAt;
  }
  return String(message.id) > String(pivot.id);
};

// Merge a freshly fetched newest page with whatever is already on screen so
// optimistic/just-arrived messages aren't lost during a background refresh.
export const mergeMessages = (fresh, existing) => {
  const freshList = Array.isArray(fresh) ? fresh : [];
  const existingList = Array.isArray(existing) ? existing : [];
  const map = new Map();
  for (const message of freshList) {
    map.set(message.id, message);
  }
  const oldestFresh = freshList[0] ?? null;
  const newestFresh = freshList[freshList.length - 1] ?? null;

  for (const message of existingList) {
    if (message.pending || message.failed) {
      if (!map.has(message.id)) map.set(message.id, message);
      continue;
    }
    if (map.has(message.id)) {
      const freshMessage = map.get(message.id);
      map.set(message.id, {
        ...message,
        ...freshMessage,
        deliveredAt: freshMessage.deliveredAt ?? message.deliveredAt ?? null,
        readAt: freshMessage.readAt ?? message.readAt ?? null,
      });
      continue;
    }
    if (
      isOlderMessage(message, oldestFresh) ||
      isNewerMessage(message, newestFresh)
    ) {
      map.set(message.id, message);
    }
  }

  return [...map.values()].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime();
    const timeB = new Date(b.createdAt).getTime();
    if (timeA !== timeB) return timeA - timeB;
    return String(a.id).localeCompare(String(b.id));
  });
};
