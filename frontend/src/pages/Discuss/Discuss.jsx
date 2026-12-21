import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageSquareMore,
  Paperclip,
  Pencil,
  Reply,
  Search,
  Send,
  SmilePlus,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Header from "../../Components/Header.jsx";
import MediaLightbox from "../../Components/MediaLightbox.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { discussApi } from "../../api/discuss.js";
import { uploadChatMedia } from "../../api/media.js";
import {
  getImageSrcSet,
  getOptimizedImageUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../api/mediaUrl.js";
import EmojiPicker, { ComposerEmojiPicker } from "./EmojiPicker.jsx";
import "./Discuss.css";

const MESSAGE_PAGE_SIZE = 30;

const displayNameOf = (user) =>
  user?.displayName || user?.username || "Unknown user";

const initialsOf = (user) => {
  const name = displayNameOf(user).trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const formatTime = (value) => {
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

const dayKeyOf = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

const formatDayLabel = (value) => {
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

const mediaLabelOf = (message) => {
  if (message?.mediaType === "image") return "Photo";
  if (message?.mediaType === "video") return "Video";
  return "";
};

const previewOfMessage = (message, accountId) => {
  if (!message) return "";
  if (message.deletedAt) {
    return `${message.senderId === accountId ? "You: " : ""}This message was deleted`;
  }
  const prefix = message.senderId === accountId ? "You: " : "";
  const text = (message.content || "").trim();
  if (text) return `${prefix}${text}`;
  const media = mediaLabelOf(message);
  return media ? `${prefix}${media}` : `${prefix}Message`;
};

const snippetOf = (message) => {
  if (!message) return "";
  if (message.deletedAt) return "This message was deleted";
  const text = message.content || "";
  if (text) return text.length > 120 ? `${text.slice(0, 120)}…` : text;
  return mediaLabelOf(message);
};

const applyReactionLocally = (reactions, accountId, emoji) => {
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

const hasReacted = (reaction, accountId) =>
  Boolean(
    reaction?.reactedByMe ||
      (Array.isArray(reaction?.accountIds) &&
        reaction.accountIds.includes(accountId))
  );

function Avatar({ user, size = "md" }) {
  return (
    <span className={`discuss-avatar discuss-avatar-${size}`} aria-hidden="true">
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" loading="lazy" />
      ) : (
        initialsOf(user)
      )}
    </span>
  );
}

export default function Discuss() {
  const { token, account, loading: authLoading } = useAuth();

  const [contacts, setContacts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [sidebarTab, setSidebarTab] = useState("chats");
  const [peopleFilter, setPeopleFilter] = useState("all");
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [loadingLists, setLoadingLists] = useState(false);
  const [listError, setListError] = useState("");

  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [chatError, setChatError] = useState("");
  const [draft, setDraft] = useState("");
  const [typingUserId, setTypingUserId] = useState(null);
  const [wsStatus, setWsStatus] = useState("connecting");

  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [reactionPickerId, setReactionPickerId] = useState(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [highlightId, setHighlightId] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  const wsRef = useRef(null);
  const activeConversationRef = useRef(null);
  const messagesRequestRef = useRef(0);
  const typingTimeoutRef = useRef(null);
  const typingResetRef = useRef(null);
  const messagesEndRef = useRef(null);
  const messagesRef = useRef(null);
  const pendingPrependRef = useRef(null);
  const attachInputRef = useRef(null);
  const hasLoadedConversationsRef = useRef(false);
  const textareaRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const accountId = account?.id ?? null;

  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  const applyReactionMessage = useCallback((updated) => {
    if (!updated?.id) return;
    setMessages((current) =>
      current.map((message) =>
        message.id === updated.id || message.id === updated.tempId
          ? { ...message, ...updated }
          : message
      )
    );
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === updated.conversationId &&
        conversation.lastMessage?.id === updated.id
          ? { ...conversation, lastMessage: updated }
          : conversation
      )
    );
  }, []);

  const updateMessageInState = useCallback(
    (updated, tempId) => {
      if (!updated?.id) return;
      setMessages((current) =>
        current.map((message) => {
          if (tempId && message.id === tempId) {
            return { ...message, ...updated };
          }
          if (message.id === updated.id) {
            return { ...message, ...updated };
          }
          return message;
        })
      );
      setConversations((current) =>
        current.map((conversation) => {
          if (conversation.id !== updated.conversationId) return conversation;
          if (conversation.lastMessage?.id !== updated.id) return conversation;
          return { ...conversation, lastMessage: updated };
        })
      );
    },
    []
  );

  const loadConversations = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getConversations(token, signal);
        setConversations(
          Array.isArray(data?.conversations) ? data.conversations : []
        );
        hasLoadedConversationsRef.current = true;
      } catch (err) {
        if (err?.name === "AbortError") return;
        setListError(err.message || "Couldn't load conversations.");
      }
    },
    [token]
  );

  useEffect(() => {
    if (!hasLoadedConversationsRef.current) return;
    const count = conversations.reduce(
      (sum, conversation) => sum + (Number(conversation.unreadCount) || 0),
      0
    );
    window.dispatchEvent(
      new CustomEvent("anyblog:discuss-unread", { detail: { count } })
    );
  }, [conversations]);

  const loadContacts = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getContacts(token, signal);
        setContacts(Array.isArray(data?.contacts) ? data.contacts : []);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setListError(err.message || "Couldn't load your followers.");
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    setLoadingLists(true);
    setListError("");
    Promise.all([
      loadContacts(controller.signal),
      loadConversations(controller.signal),
    ]).finally(() => {
      if (!controller.signal.aborted) setLoadingLists(false);
    });
    return () => controller.abort();
  }, [token, loadContacts, loadConversations]);

  const sendSocket = useCallback((payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const markConversationRead = useCallback(
    (conversationId) => {
      if (!token || !conversationId) return;

      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === conversationId
            ? { ...conversation, unreadCount: 0 }
            : conversation
        )
      );

      const sent = sendSocket({
        type: "message:read",
        conversationId,
      });
      if (!sent) {
        discussApi.markRead(conversationId, token).catch(() => {
          /* unread count will refresh on next load */
        });
      }
    },
    [token, sendSocket]
  );

  const handleSocketEvent = useCallback(
    (payload) => {
      const { type, data } = payload ?? {};
      if (!type) return;

      if (type === "message:new" && data) {
        const activeId = activeConversationRef.current?.id ?? null;
        const isActive = data.conversationId === activeId;
        const isMine = data.senderId === accountId;

        setConversations((current) => {
          const existing = current.find(
            (conversation) => conversation.id === data.conversationId
          );
          if (!existing) {
            if (!isMine) loadConversations();
            return current;
          }

          const updated = {
            ...existing,
            lastMessage: data,
            lastMessageAt: data.createdAt,
            unreadCount:
              data.senderId === accountId || isActive
                ? existing.unreadCount
                : (existing.unreadCount || 0) + 1,
          };

          return [
            updated,
            ...current.filter(
              (conversation) => conversation.id !== data.conversationId
            ),
          ];
        });

        if (!isMine) {
          sendSocket({
            type: "message:delivered",
            conversationId: data.conversationId,
            messageId: data.id,
          });
        }

        if (isActive) {
          setMessages((current) => {
            const pendingIndex = data.clientId
              ? current.findIndex((message) => message.clientId === data.clientId)
              : -1;
            if (pendingIndex !== -1) {
              const next = [...current];
              next[pendingIndex] = { ...current[pendingIndex], ...data };
              return next;
            }
            if (current.some((message) => message.id === data.id)) {
              return current;
            }
            return [...current, data];
          });

          if (!isMine) {
            markConversationRead(data.conversationId);
            setTypingUserId((current) =>
              current === data.senderId ? null : current
            );
          }
        }
        return;
      }

      if (
        (type === "message:updated" ||
          type === "message:deleted" ||
          type === "message:reaction") &&
        data
      ) {
        if (activeConversationRef.current?.id === data.conversationId) {
          applyReactionMessage(data);
        }
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === data.conversationId &&
            conversation.lastMessage?.id === data.id
              ? { ...conversation, lastMessage: data }
              : conversation
          )
        );
        if (type === "message:deleted") {
          setEditingId((current) => (current === data.id ? null : current));
          setReplyTarget((current) =>
            current?.id === data.id ? null : current
          );
          setReactionPickerId((current) =>
            current === data.id ? null : current
          );
        }
        return;
      }

      if (type === "message:delivered" && data) {
        const deliveredIds = new Set(
          Array.isArray(data.messageIds) ? data.messageIds : []
        );
        if (data.conversationId) {
          setConversations((current) =>
            current.map((conversation) => {
              if (conversation.id !== data.conversationId) return conversation;
              const last = conversation.lastMessage;
              if (
                last &&
                !last.deliveredAt &&
                (deliveredIds.size === 0 || deliveredIds.has(last.id))
              ) {
                return {
                  ...conversation,
                  lastMessage: {
                    ...last,
                    deliveredAt: last.deliveredAt ?? data.deliveredAt,
                  },
                };
              }
              return conversation;
            })
          );
        }
        if (
          activeConversationRef.current?.id === data.conversationId &&
          deliveredIds.size > 0
        ) {
          setMessages((current) =>
            current.map((message) =>
              deliveredIds.has(message.id) && !message.deliveredAt
                ? { ...message, deliveredAt: data.deliveredAt }
                : message
            )
          );
        }
        return;
      }

      if (type === "conversation:read" && data) {
        if (data.readerId === accountId) {
          setConversations((current) =>
            current.map((conversation) =>
              conversation.id === data.conversationId
                ? { ...conversation, unreadCount: 0 }
                : conversation
            )
          );
          return;
        }

        if (activeConversationRef.current?.id === data.conversationId) {
          setMessages((current) =>
            current.map((message) =>
              message.senderId === accountId && !message.readAt
                ? {
                    ...message,
                    readAt: data.readAt,
                    deliveredAt: message.deliveredAt ?? data.readAt,
                  }
                : message
            )
          );
        }
        return;
      }

      if (type === "typing" && data) {
        if (data.userId === accountId) return;
        if (activeConversationRef.current?.id !== data.conversationId) return;

        if (data.isTyping) {
          setTypingUserId(data.userId);
          if (typingResetRef.current) clearTimeout(typingResetRef.current);
          typingResetRef.current = setTimeout(() => setTypingUserId(null), 4000);
        } else {
          setTypingUserId((current) =>
            current === data.userId ? null : current
          );
        }
        return;
      }

      if (type === "error") {
        const backgroundEvent =
          payload.event === "message:delivered" ||
          payload.event === "message:read" ||
          payload.event === "typing";
        if (!backgroundEvent) {
          setChatError(data?.message || payload.message || "Message failed.");
        }
        if (payload.clientId) {
          setMessages((current) =>
            current.map((message) =>
              message.clientId === payload.clientId
                ? { ...message, pending: false, failed: true }
                : message
            )
          );
        }
      }
    },
    [
      accountId,
      applyReactionMessage,
      loadConversations,
      markConversationRead,
      sendSocket,
    ]
  );

  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    let attempts = 0;
    let retryTimer = null;
    let socket = null;

    const connect = () => {
      if (cancelled) return;
      setWsStatus("connecting");
      socket = new WebSocket(discussApi.socketUrl(token));
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        attempts = 0;
        setWsStatus("online");
        try {
          socket.send(JSON.stringify({ type: "message:delivered" }));
        } catch {
          /* pending messages will be marked delivered on the next connect */
        }
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          handleSocketEvent(JSON.parse(event.data));
        } catch {
          /* ignore malformed frames */
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        if (wsRef.current === socket) wsRef.current = null;
        setWsStatus("offline");
        const delay = Math.min(1000 * 2 ** attempts, 15000);
        attempts += 1;
        retryTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          /* close handler drives reconnect */
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (socket) {
        socket.onclose = null;
        try {
          socket.close();
        } catch {
          /* already closed */
        }
      }
      if (wsRef.current === socket) wsRef.current = null;
    };
  }, [token, handleSocketEvent]);

  useEffect(
    () => () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (typingResetRef.current) clearTimeout(typingResetRef.current);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    []
  );

  useEffect(() => {
    const previewUrl = attachment?.previewUrl;
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [attachment?.previewUrl]);

  useLayoutEffect(() => {
    const pending = pendingPrependRef.current;
    const el = messagesRef.current;
    if (!pending || !el) return;
    el.scrollTop = el.scrollHeight - pending.height + pending.top;
    pendingPrependRef.current = null;
  }, [messages]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft, activeConversation?.id]);

  const lastMessageId = messages[messages.length - 1]?.id ?? null;
  useEffect(() => {
    if (chatSearch.trim()) return;
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [lastMessageId, activeConversation?.id, chatSearch]);

  useEffect(() => {
    if (!reactionPickerId && !composerEmojiOpen) return undefined;

    const handlePointer = (event) => {
      if (
        reactionPickerId &&
        !event.target.closest?.(".discuss-react-wrap")
      ) {
        setReactionPickerId(null);
      }
      if (
        composerEmojiOpen &&
        !event.target.closest?.(".discuss-emoji-wrap")
      ) {
        setComposerEmojiOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        setReactionPickerId(null);
        setComposerEmojiOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [reactionPickerId, composerEmojiOpen]);

  const loadMessages = useCallback(
    async (conversationId) => {
      if (!token || !conversationId) return;
      const requestId = ++messagesRequestRef.current;
      setLoadingMessages(true);
      setChatError("");
      setMessages([]);
      setHasMore(false);
      setNextCursor(null);
      setTypingUserId(null);

      try {
        const data = await discussApi.getMessages(
          conversationId,
          { limit: MESSAGE_PAGE_SIZE },
          token
        );
        if (requestId !== messagesRequestRef.current) return;
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        setHasMore(Boolean(data?.hasMore));
        setNextCursor(data?.nextCursor ?? null);
      } catch (err) {
        if (requestId !== messagesRequestRef.current) return;
        setChatError(err.message || "Couldn't load messages.");
      } finally {
        if (requestId === messagesRequestRef.current) setLoadingMessages(false);
      }
    },
    [token]
  );

  const openConversation = useCallback(
    (conversation) => {
      setActiveConversation(conversation);
      setDraft("");
      setChatError("");
      setEditingId(null);
      setEditDraft("");
      setConfirmDeleteId(null);
      setReplyTarget(null);
      setReactionPickerId(null);
      setComposerEmojiOpen(false);
      setAttachment(null);
      setLightboxImage(null);
      setChatSearch("");
      setChatSearchOpen(false);
      setHighlightId(null);
      pendingPrependRef.current = null;
      loadMessages(conversation.id);
      markConversationRead(conversation.id);
    },
    [loadMessages, markConversationRead]
  );

  const loadOlder = async () => {
    if (
      !nextCursor ||
      loadingMore ||
      loadingMessages ||
      !activeConversation ||
      !token
    ) {
      return;
    }
    const requestId = messagesRequestRef.current;
    const container = messagesRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    const previousTop = container?.scrollTop ?? 0;
    setLoadingMore(true);
    try {
      const data = await discussApi.getMessages(
        activeConversation.id,
        { limit: MESSAGE_PAGE_SIZE, before: nextCursor },
        token
      );
      if (requestId !== messagesRequestRef.current) return;
      const older = Array.isArray(data?.messages) ? data.messages : [];
      if (older.length > 0) {
        pendingPrependRef.current = {
          height: previousHeight,
          top: previousTop,
        };
      }
      setMessages((current) => [...older, ...current]);
      setHasMore(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      pendingPrependRef.current = null;
      setChatError(err.message || "Couldn't load older messages.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMessagesScroll = (event) => {
    if (chatQuery || loadingMessages || loadingMore || !hasMore) return;
    if (event.currentTarget.scrollTop <= 96) {
      loadOlder();
    }
  };

  const startConversation = async (contact) => {
    if (!token) return;
    setListError("");
    try {
      const data = await discussApi.createConversation(contact.id, token);
      const conversation = data?.conversation;
      if (!conversation) return;

      setContacts((current) =>
        current.map((entry) =>
          entry.id === contact.id
            ? { ...entry, conversationId: conversation.id }
            : entry
        )
      );
      const existing = conversations.find(
        (entry) => entry.id === conversation.id
      );
      const nextConversation = existing
        ? { ...existing, ...conversation }
        : {
            ...conversation,
            lastMessage: null,
            unreadCount: 0,
          };
      setConversations((current) => [
        nextConversation,
        ...current.filter((entry) => entry.id !== conversation.id),
      ]);
      setSidebarTab("chats");
      openConversation(nextConversation);
    } catch (err) {
      setListError(err.message || "Couldn't start the conversation.");
    }
  };

  const notifyTyping = (value) => {
    if (!activeConversation) return;
    if (
      !sendSocket({
        type: "typing",
        conversationId: activeConversation.id,
        isTyping: value,
      })
    ) {
      return;
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (value) {
      typingTimeoutRef.current = setTimeout(() => {
        sendSocket({
          type: "typing",
          conversationId: activeConversation.id,
          isTyping: false,
        });
      }, 1500);
    }
  };

  const handleDraftChange = (event) => {
    setDraft(event.target.value);
    notifyTyping(event.target.value.length > 0);
  };

  const insertEmoji = (emoji) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    setDraft(next);
    notifyTyping(next.length > 0);
    setComposerEmojiOpen(false);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const position = start + emoji.length;
      el.setSelectionRange(position, position);
    });
  };

  const uploadAttachment = async (file, previewUrl, mediaType) => {
    if (!token) return;
    setAttachment({
      file,
      previewUrl,
      mediaType,
      url: "",
      status: "uploading",
      progress: 0,
      error: "",
    });

    try {
      const url = await uploadChatMedia(file, token, {
        mediaType,
        onProgress: (progress) => {
          setAttachment((current) =>
            current && current.previewUrl === previewUrl
              ? { ...current, progress }
              : current
          );
        },
      });
      setAttachment((current) =>
        current && current.previewUrl === previewUrl
          ? { ...current, url, status: "ready", progress: 1, error: "" }
          : current
      );
    } catch (err) {
      setAttachment((current) =>
        current && current.previewUrl === previewUrl
          ? {
              ...current,
              status: "error",
              error: err?.message || "Couldn't upload this file.",
            }
          : current
      );
    }
  };

  const handleAttachmentSelect = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !token) return;

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setChatError("Only images and videos can be sent.");
      return;
    }

    const mediaType = isVideo ? "video" : "image";
    const previewUrl = URL.createObjectURL(file);
    setChatError("");
    uploadAttachment(file, previewUrl, mediaType);
  };

  const removeAttachment = () => {
    setAttachment(null);
  };

  const retryAttachment = () => {
    if (!attachment?.file) return;
    uploadAttachment(attachment.file, attachment.previewUrl, attachment.mediaType);
  };

  const sendMessage = async (event) => {
    event?.preventDefault?.();
    const content = draft.trim();
    const isUploading = attachment?.status === "uploading";
    const readyAttachment = attachment?.status === "ready" ? attachment : null;
    if (
      !activeConversation ||
      !token ||
      isUploading ||
      (!content && !readyAttachment)
    ) {
      return;
    }

    const conversationId = activeConversation.id;
    const reply = replyTarget;
    const replyToId = reply?.id ?? null;
    const mediaUrl = readyAttachment?.url ?? null;
    const mediaType = readyAttachment?.mediaType ?? null;
    const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const tempId = `pending-${clientId}`;
    const optimistic = {
      id: tempId,
      conversationId,
      senderId: accountId,
      content,
      mediaUrl,
      mediaType,
      replyToId,
      replyTo: reply
        ? {
            id: reply.id,
            senderId: reply.senderId,
            content: reply.deletedAt ? "" : reply.content,
            mediaUrl: reply.deletedAt ? null : reply.mediaUrl ?? null,
            mediaType: reply.deletedAt ? null : reply.mediaType ?? null,
            deletedAt: reply.deletedAt ?? null,
          }
        : null,
      reactions: [],
      deliveredAt: null,
      readAt: null,
      editedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
      clientId,
      pending: true,
    };

    setDraft("");
    setAttachment(null);
    setReplyTarget(null);
    setComposerEmojiOpen(false);
    setChatError("");
    notifyTyping(false);
    if (
      !sendSocket({
        type: "message:send",
        conversationId,
        content,
        clientId,
        ...(replyToId ? { replyToId } : {}),
        ...(mediaUrl ? { mediaUrl, mediaType } : {}),
      })
    ) {
      setMessages((current) => [...current, optimistic]);

      try {
        const data = await discussApi.sendMessage(
          conversationId,
          content,
          token,
          { replyToId, mediaUrl, mediaType }
        );
        const saved = data?.message;
        if (saved) {
          setMessages((current) =>
            current.map((message) =>
              message.id === tempId ? { ...saved, clientId } : message
            )
          );
          setConversations((current) => {
            const existing = current.find(
              (entry) => entry.id === conversationId
            );
            if (!existing) return current;
            const updated = {
              ...existing,
              lastMessage: saved,
              lastMessageAt: saved.createdAt,
            };
            return [
              updated,
              ...current.filter((entry) => entry.id !== conversationId),
            ];
          });
        }
      } catch (err) {
        setChatError(err.message || "Couldn't send the message.");
        setMessages((current) =>
          current.map((message) =>
            message.id === tempId
              ? { ...message, pending: false, failed: true }
              : message
          )
        );
      }
      return;
    }

    // WebSocket echoes message:new back with clientId; show the pending row now
    // so sending feels instant.
    setMessages((current) =>
      current.some((message) => message.clientId === clientId)
        ? current
        : [...current, optimistic]
    );
  };

  const startEdit = (message) => {
    setEditingId(message.id);
    setEditDraft(message.content || "");
    setConfirmDeleteId(null);
    setReactionPickerId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft("");
    setEditSaving(false);
  };

  const saveEdit = async (message) => {
    const content = editDraft.trim();
    if (
      (!content && !message.mediaUrl) ||
      !token ||
      !activeConversation ||
      editSaving
    ) {
      return;
    }
    if (content === (message.content || "")) {
      cancelEdit();
      return;
    }

    setEditSaving(true);
    setChatError("");
    const conversationId = activeConversation.id;
    const optimistic = {
      ...message,
      content,
      editedAt: new Date().toISOString(),
    };
    updateMessageInState(optimistic);

    if (
      !sendSocket({
        type: "message:edit",
        conversationId,
        messageId: message.id,
        content,
      })
    ) {
      try {
        const data = await discussApi.editMessage(
          conversationId,
          message.id,
          content,
          token
        );
        if (data?.message) updateMessageInState(data.message);
      } catch (err) {
        setChatError(err.message || "Couldn't edit the message.");
        updateMessageInState(message);
      }
    }
    setEditingId(null);
    setEditDraft("");
    setEditSaving(false);
  };

  const deleteMessage = async (message) => {
    if (!token || !activeConversation) return;
    setConfirmDeleteId(null);
    setChatError("");
    const conversationId = activeConversation.id;
    const snapshot = message;
    const optimistic = {
      ...message,
      content: "",
      mediaUrl: null,
      mediaType: null,
      deletedAt: new Date().toISOString(),
      editedAt: null,
      reactions: [],
    };
    updateMessageInState(optimistic);
    if (editingId === message.id) cancelEdit();
    if (replyTarget?.id === message.id) setReplyTarget(null);

    if (
      !sendSocket({
        type: "message:delete",
        conversationId,
        messageId: message.id,
      })
    ) {
      try {
        const data = await discussApi.deleteMessage(
          conversationId,
          message.id,
          token
        );
        if (data?.message) updateMessageInState(data.message);
      } catch (err) {
        setChatError(err.message || "Couldn't delete the message.");
        updateMessageInState(snapshot);
      }
    }
  };

  const toggleReaction = async (message, emoji) => {
    if (
      !token ||
      !activeConversation ||
      !accountId ||
      message.deletedAt ||
      message.pending ||
      message.failed
    ) {
      return;
    }
    setReactionPickerId(null);
    setChatError("");

    const conversationId = activeConversation.id;
    const currentMine = (message.reactions || []).find((reaction) =>
      hasReacted(reaction, accountId)
    );
    const nextEmoji = currentMine?.emoji === emoji ? "" : emoji;
    const snapshot = message;
    const optimistic = {
      ...message,
      reactions: applyReactionLocally(
        message.reactions,
        accountId,
        nextEmoji
      ),
    };
    updateMessageInState(optimistic);

    if (
      !sendSocket({
        type: "message:react",
        conversationId,
        messageId: message.id,
        emoji: nextEmoji,
      })
    ) {
      try {
        const data = await discussApi.reactToMessage(
          conversationId,
          message.id,
          nextEmoji,
          token
        );
        if (data?.message) updateMessageInState(data.message);
      } catch (err) {
        setChatError(err.message || "Couldn't update the reaction.");
        updateMessageInState(snapshot);
      }
    }
  };

  const jumpToMessage = (messageId) => {
    if (!messageId) return;
    const node = document.getElementById(`discuss-msg-${messageId}`);
    if (!node) {
      setChatError("That message isn't loaded yet. Load older messages to find it.");
      return;
    }
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightId(null), 1600);
  };

  const searchQuery = sidebarSearch.trim().toLowerCase();

  const visibleConversations = useMemo(() => {
    if (!searchQuery) return conversations;
    return conversations.filter((conversation) => {
      const user = conversation.otherUser;
      const haystack = `${displayNameOf(user)} ${user?.username || ""}`.toLowerCase();
      if (haystack.includes(searchQuery)) return true;
      const last = conversation.lastMessage;
      if (!last || last.deletedAt) return false;
      return (last.content || "").toLowerCase().includes(searchQuery);
    });
  }, [conversations, searchQuery]);

  const visibleContacts = useMemo(() => {
    let list = contacts;
    if (peopleFilter === "following") {
      list = list.filter((contact) => contact.isFollowing);
    } else if (peopleFilter === "followers") {
      list = list.filter((contact) => contact.isFollower);
    }
    if (!searchQuery) return list;
    return list.filter((contact) =>
      `${displayNameOf(contact)} ${contact.username || ""}`
        .toLowerCase()
        .includes(searchQuery)
    );
  }, [contacts, peopleFilter, searchQuery]);

  const chatQuery = chatSearch.trim().toLowerCase();
  const visibleMessages = useMemo(() => {
    if (!chatQuery) return messages;
    return messages.filter(
      (message) =>
        !message.deletedAt &&
        (message.content || "").toLowerCase().includes(chatQuery)
    );
  }, [messages, chatQuery]);

  if (authLoading) {
    return (
      <>
        <Header />
        <main className="discuss-main discuss-main-guest">
          <PageLoader label="Loading Discuss…" />
        </main>
      </>
    );
  }

  if (!token) {
    return (
      <>
        <Header />
        <main className="discuss-main discuss-main-guest">
          <section className="discuss-guest">
            <span className="discuss-guest-icon">
              <MessageSquareMore size={30} aria-hidden="true" />
            </span>
            <h1>Discuss with your people</h1>
            <p className="muted">
              Sign in to chat in real time with the people you follow and your
              followers.
            </p>
            <Link to="/signin" className="btn btn-primary">
              Sign in to Discuss
            </Link>
          </section>
        </main>
      </>
    );
  }

  const otherUser = activeConversation?.otherUser;

  return (
    <>
      <Header hideOnScroll />
      <main className="discuss-main">
        <section className="discuss-shell">
          {/* ---------- Sidebar ---------- */}
          <aside
            className={`discuss-sidebar${
              activeConversation ? " has-active-chat" : ""
            }`}
          >
            <div className="discuss-sidebar-head">
              <div>
                <h1 className="discuss-title">Discuss</h1>
                <p className="muted discuss-subtitle">
                  Followers &amp; following
                </p>
              </div>
              <span
                className={`discuss-status discuss-status-${wsStatus}`}
                title={
                  wsStatus === "online"
                    ? "Real-time connection active"
                    : wsStatus === "connecting"
                      ? "Connecting…"
                      : "Reconnecting…"
                }
              >
                {wsStatus === "online" ? (
                  <Wifi size={14} aria-hidden="true" />
                ) : (
                  <WifiOff size={14} aria-hidden="true" />
                )}
                {wsStatus === "online"
                  ? "Live"
                  : wsStatus === "connecting"
                    ? "Connecting"
                    : "Offline"}
              </span>
            </div>

            <div className="discuss-search">
              <Search size={15} aria-hidden="true" className="discuss-search-icon" />
              <input
                type="search"
                className="discuss-search-input"
                value={sidebarSearch}
                onChange={(event) => setSidebarSearch(event.target.value)}
                placeholder="Search people and chats"
                aria-label="Search people and chats"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  className="discuss-search-clear"
                  onClick={() => setSidebarSearch("")}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="discuss-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={sidebarTab === "chats"}
                className={`discuss-tab${
                  sidebarTab === "chats" ? " active" : ""
                }`}
                onClick={() => setSidebarTab("chats")}
              >
                Chats
                {conversations.some((c) => c.unreadCount > 0) && (
                  <span className="discuss-tab-dot" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sidebarTab === "people"}
                className={`discuss-tab${
                  sidebarTab === "people" ? " active" : ""
                }`}
                onClick={() => setSidebarTab("people")}
              >
                <Users size={14} aria-hidden="true" />
                People
                <span className="discuss-tab-count">{contacts.length}</span>
              </button>
            </div>

            {listError && (
              <p className="alert alert-error discuss-list-error">{listError}</p>
            )}

            {sidebarTab === "chats" && (
              <div className="discuss-list">
                {loadingLists && conversations.length === 0 && (
                  <PageLoader label="Loading chats…" />
                )}
                {!loadingLists &&
                  conversations.length === 0 &&
                  !searchQuery && (
                    <div className="discuss-empty">
                      <p className="discuss-empty-title">No conversations yet</p>
                      <p className="muted">
                        Open People to message someone you follow or a follower.
                      </p>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setSidebarTab("people")}
                      >
                        Find people
                      </button>
                    </div>
                  )}
                {!loadingLists &&
                  conversations.length > 0 &&
                  visibleConversations.length === 0 && (
                    <div className="discuss-empty">
                      <p className="discuss-empty-title">No chats found</p>
                      <p className="muted">
                        No conversations match “{sidebarSearch.trim()}”. Try the
                        People tab.
                      </p>
                    </div>
                  )}
                {visibleConversations.map((conversation) => {
                  const user = conversation.otherUser;
                  const isActive = activeConversation?.id === conversation.id;
                  const last = conversation.lastMessage;
                  const preview = last
                    ? previewOfMessage(last, accountId)
                    : "Say hello";
                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      className={`discuss-row${isActive ? " active" : ""}`}
                      onClick={() => openConversation(conversation)}
                    >
                      <Avatar user={user} />
                      <span className="discuss-row-body">
                        <span className="discuss-row-top">
                          <span className="discuss-row-name">
                            {displayNameOf(user)}
                          </span>
                          <span className="discuss-row-time">
                            {formatTime(
                              last?.createdAt || conversation.lastMessageAt
                            )}
                          </span>
                        </span>
                        <span className="discuss-row-bottom">
                          <span className="discuss-row-preview">{preview}</span>
                          {conversation.unreadCount > 0 && (
                            <span className="discuss-unread">
                              {conversation.unreadCount > 99
                                ? "99+"
                                : conversation.unreadCount}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {sidebarTab === "people" && (
              <div className="discuss-list">
                <div className="discuss-people-filter">
                  {[
                    { value: "all", label: "All" },
                    { value: "following", label: "Following" },
                    { value: "followers", label: "Followers" },
                  ].map((filter) => (
                    <button
                      key={filter.value}
                      type="button"
                      className={`discuss-filter-chip${
                        peopleFilter === filter.value ? " active" : ""
                      }`}
                      onClick={() => setPeopleFilter(filter.value)}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>

                {loadingLists && contacts.length === 0 && (
                  <PageLoader label="Loading followers…" />
                )}
                {!loadingLists &&
                  visibleContacts.length === 0 &&
                  contacts.length > 0 && (
                    <div className="discuss-empty">
                      <p className="discuss-empty-title">
                        {searchQuery ? "No people found" : "Nobody in this group"}
                      </p>
                      <p className="muted">
                        {searchQuery
                          ? `Nobody matches “${sidebarSearch.trim()}”.`
                          : "Follow people or gain followers to start chatting with them."}
                      </p>
                    </div>
                  )}
                {!loadingLists && contacts.length === 0 && (
                  <div className="discuss-empty">
                    <p className="discuss-empty-title">
                      No followers or following yet
                    </p>
                    <p className="muted">
                      Follow people or gain followers to start chatting with them.
                    </p>
                  </div>
                )}

                {visibleContacts.map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    className="discuss-row"
                    onClick={() => startConversation(contact)}
                  >
                    <Avatar user={contact} />
                    <span className="discuss-row-body">
                      <span className="discuss-row-top">
                        <span className="discuss-row-name">
                          {displayNameOf(contact)}
                        </span>
                        <span className="discuss-row-handle">
                          @{contact.username}
                        </span>
                      </span>
                      <span className="discuss-row-bottom">
                        <span className="discuss-row-badges">
                          {contact.isFollowing && (
                            <span className="discuss-badge">Following</span>
                          )}
                          {contact.isFollower && (
                            <span className="discuss-badge">Follower</span>
                          )}
                        </span>
                        <span className="discuss-row-cta">Chat</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* ---------- Chat panel ---------- */}
          <section
            className={`discuss-chat${
              activeConversation ? " has-active-chat" : ""
            }`}
          >
            {!activeConversation ? (
              <div className="discuss-chat-empty">
                <MessageSquareMore size={34} aria-hidden="true" />
                <h2>Your discussions live here</h2>
                <p className="muted">
                  Pick a follower, someone you follow, or an existing chat to
                  start talking in real time.
                </p>
              </div>
            ) : (
              <>
                <header className="discuss-chat-head">
                  <button
                    type="button"
                    className="discuss-back"
                    onClick={() => setActiveConversation(null)}
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft size={18} aria-hidden="true" />
                  </button>
                  <Avatar user={otherUser} size="sm" />
                  <div className="discuss-chat-who">
                    <strong>{displayNameOf(otherUser)}</strong>
                    <Link to={`/user/${otherUser?.username ?? ""}`}>
                      @{otherUser?.username}
                    </Link>
                  </div>
                  <span
                    className={`discuss-live-dot${
                      wsStatus === "online" ? " online" : ""
                    }`}
                    title={
                      wsStatus === "online" ? "Real-time connected" : "Reconnecting"
                    }
                  />
                  <button
                    type="button"
                    className="discuss-head-btn"
                    onClick={() => {
                      setChatSearchOpen((open) => !open);
                      if (chatSearchOpen) setChatSearch("");
                    }}
                    aria-label={chatSearchOpen ? "Close message search" : "Search messages"}
                    title={chatSearchOpen ? "Close search" : "Search messages"}
                  >
                    {chatSearchOpen ? (
                      <X size={18} aria-hidden="true" />
                    ) : (
                      <Search size={18} aria-hidden="true" />
                    )}
                  </button>
                </header>

                {chatSearchOpen && (
                  <div className="discuss-chat-search">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      value={chatSearch}
                      onChange={(event) => setChatSearch(event.target.value)}
                      placeholder={`Search in chat with ${displayNameOf(otherUser)}`}
                      aria-label="Search messages in this chat"
                      autoFocus
                    />
                    {chatSearch.trim() && (
                      <span className="discuss-chat-search-count">
                        {visibleMessages.length} found
                      </span>
                    )}
                  </div>
                )}

                <div
                  className="discuss-messages"
                  ref={messagesRef}
                  onScroll={handleMessagesScroll}
                >
                  {loadingMessages && <PageLoader label="Loading messages…" />}
                  {!loadingMessages && hasMore && !chatQuery && (
                    <div className="discuss-more">
                      <button
                        type="button"
                        className="discuss-more-btn"
                        onClick={loadOlder}
                        disabled={loadingMore}
                      >
                        {loadingMore
                          ? "Loading older messages…"
                          : "Scroll up or tap to load older messages"}
                      </button>
                    </div>
                  )}
                  {!loadingMessages && messages.length === 0 && (
                    <div className="discuss-messages-empty">
                      <p className="muted">
                        No messages yet. Say hi to {displayNameOf(otherUser)}.
                      </p>
                    </div>
                  )}
                  {!loadingMessages &&
                    messages.length > 0 &&
                    chatQuery &&
                    visibleMessages.length === 0 && (
                      <div className="discuss-messages-empty">
                        <p className="muted">
                          No messages match “{chatSearch.trim()}”.
                        </p>
                      </div>
                    )}

                  {visibleMessages.map((message, index) => {
                    const mine = message.senderId === accountId;
                    const isEditing = editingId === message.id;
                    const deleted = Boolean(message.deletedAt);
                    const previousMessage = visibleMessages[index - 1];
                    const showDaySeparator =
                      !previousMessage ||
                      dayKeyOf(previousMessage.createdAt) !==
                        dayKeyOf(message.createdAt);
                    const reactions = message.reactions || [];
                    const receipt = message.readAt
                      ? "seen"
                      : message.deliveredAt
                        ? "delivered"
                        : "sent";

                    return (
                      <div key={message.id} className="discuss-message-group">
                        {showDaySeparator && (
                          <div className="discuss-day-separator">
                            <span>{formatDayLabel(message.createdAt)}</span>
                          </div>
                        )}
                        <div
                          id={`discuss-msg-${message.id}`}
                          className={`discuss-bubble-row${mine ? " mine" : ""}`}
                        >
                          <div className="discuss-bubble-wrap">
                            <div
                              className={`discuss-bubble${
                                mine ? " mine" : ""
                              }${message.failed ? " failed" : ""}${
                                deleted ? " deleted" : ""
                              }${
                                message.mediaUrl && message.mediaType && !deleted
                                  ? " has-media"
                                  : ""
                              }${
                                highlightId === message.id ? " highlight" : ""
                              }`}
                            >
                              {message.replyTo && !deleted && (
                                <button
                                  type="button"
                                  className="discuss-reply-quote"
                                  onClick={() =>
                                    jumpToMessage(message.replyTo?.id)
                                  }
                                  title="Go to replied message"
                                >
                                  <span className="discuss-reply-quote-name">
                                    {message.replyTo.senderId === accountId
                                      ? "You"
                                      : displayNameOf(otherUser)}
                                  </span>
                                  <span className="discuss-reply-quote-text">
                                    {snippetOf(message.replyTo)}
                                  </span>
                                </button>
                              )}

                              {isEditing ? (
                                <div className="discuss-edit-box">
                                  <textarea
                                    className="discuss-edit-input"
                                    value={editDraft}
                                    onChange={(event) =>
                                      setEditDraft(event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                      if (
                                        event.key === "Enter" &&
                                        !event.shiftKey
                                      ) {
                                        event.preventDefault();
                                        saveEdit(message);
                                      } else if (event.key === "Escape") {
                                        cancelEdit();
                                      }
                                    }}
                                    rows={2}
                                    maxLength={4000}
                                    autoFocus
                                    aria-label="Edit message"
                                    placeholder={
                                      message.mediaUrl
                                        ? "Add a caption…"
                                        : "Edit message"
                                    }
                                  />
                                  <div className="discuss-edit-actions">
                                    <button
                                      type="button"
                                      className="discuss-mini-btn"
                                      onClick={cancelEdit}
                                      disabled={editSaving}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      className="discuss-mini-btn primary"
                                      onClick={() => saveEdit(message)}
                                      disabled={
                                        editSaving ||
                                        (!editDraft.trim() && !message.mediaUrl)
                                      }
                                    >
                                      {editSaving ? "Saving…" : "Save"}
                                    </button>
                                  </div>
                                </div>
                              ) : deleted ? (
                                <p className="discuss-bubble-deleted">
                                  <Trash2 size={13} aria-hidden="true" />
                                  This message was deleted
                                </p>
                              ) : (
                                <>
                                  {message.mediaUrl &&
                                    message.mediaType === "image" && (
                                      <button
                                        type="button"
                                        className="discuss-media-image-btn"
                                        onClick={() =>
                                          setLightboxImage(message.mediaUrl)
                                        }
                                        aria-label="Open shared image"
                                      >
                                        <img
                                          className="discuss-media-image"
                                          src={getOptimizedImageUrl(
                                            message.mediaUrl,
                                            800
                                          )}
                                          srcSet={getImageSrcSet(
                                            message.mediaUrl
                                          )}
                                          sizes="(max-width: 760px) 70vw, 360px"
                                          alt="Shared image"
                                          loading="lazy"
                                        />
                                      </button>
                                    )}
                                  {message.mediaUrl &&
                                    message.mediaType === "video" && (
                                      <video
                                        className="discuss-media-video"
                                        controls
                                        playsInline
                                        preload="metadata"
                                        poster={getVideoPosterUrl(
                                          message.mediaUrl,
                                          640
                                        )}
                                        src={getPlayableVideoUrl(
                                          message.mediaUrl
                                        )}
                                      />
                                    )}
                                  {message.content && (
                                    <p className={message.mediaUrl ? "discuss-bubble-caption" : undefined}>
                                      {message.content}
                                    </p>
                                  )}
                                </>
                              )}

                              {!isEditing && (
                                <span className="discuss-bubble-meta">
                                  {message.pending
                                    ? "Sending…"
                                    : message.failed
                                      ? "Not sent"
                                      : formatTime(message.createdAt)}
                                  {message.editedAt && !deleted && (
                                    <span className="discuss-edited-mark">
                                      {" "}
                                      · edited
                                    </span>
                                  )}
                                  {mine &&
                                    !message.pending &&
                                    !message.failed && (
                                      <span
                                        className={`discuss-receipt ${receipt}`}
                                        title={
                                          receipt === "seen"
                                            ? "Seen"
                                            : receipt === "delivered"
                                              ? "Delivered"
                                              : "Sent"
                                        }
                                      >
                                        {" "}
                                        ·{" "}
                                        {receipt === "sent" ? (
                                          <Check
                                            size={12}
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <CheckCheck
                                            size={13}
                                            aria-hidden="true"
                                          />
                                        )}
                                        {receipt === "sent"
                                          ? "Sent"
                                          : receipt === "delivered"
                                            ? "Delivered"
                                            : "Seen"}
                                      </span>
                                    )}
                                </span>
                              )}
                            </div>

                            {reactions.length > 0 && !deleted && (
                              <div className="discuss-reactions">
                                {reactions.map((reaction) => {
                                  const mineReacted = hasReacted(
                                    reaction,
                                    accountId
                                  );
                                  return (
                                    <button
                                      key={reaction.emoji}
                                      type="button"
                                      className={`discuss-reaction-chip${
                                        mineReacted ? " mine" : ""
                                      }`}
                                      onClick={() =>
                                        toggleReaction(message, reaction.emoji)
                                      }
                                      title={
                                        mineReacted
                                          ? "Remove your reaction"
                                          : "React with this emoji"
                                      }
                                    >
                                      <span>{reaction.emoji}</span>
                                      {reaction.count > 1 && (
                                        <span className="discuss-reaction-count">
                                          {reaction.count}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {!isEditing &&
                              !deleted &&
                              !message.pending &&
                              !message.failed &&
                              confirmDeleteId !== message.id && (
                                <div className="discuss-bubble-actions">
                                  <button
                                    type="button"
                                    className="discuss-action-btn"
                                    onClick={() => {
                                      setReplyTarget(message);
                                      setReactionPickerId(null);
                                      textareaRef.current?.focus();
                                    }}
                                    aria-label="Reply to message"
                                    title="Reply"
                                  >
                                    <Reply size={14} aria-hidden="true" />
                                  </button>
                                  <span className="discuss-react-wrap">
                                    <button
                                      type="button"
                                      className="discuss-action-btn"
                                      onClick={() =>
                                        setReactionPickerId((current) =>
                                          current === message.id
                                            ? null
                                            : message.id
                                        )
                                      }
                                      aria-label="React to message"
                                      title="React"
                                      aria-expanded={
                                        reactionPickerId === message.id
                                      }
                                    >
                                      <SmilePlus size={14} aria-hidden="true" />
                                    </button>
                                    {reactionPickerId === message.id && (
                                      <EmojiPicker
                                        onPick={(emoji) =>
                                          toggleReaction(message, emoji)
                                        }
                                      />
                                    )}
                                  </span>
                                  {mine && (
                                    <>
                                      <button
                                        type="button"
                                        className="discuss-action-btn"
                                        onClick={() => startEdit(message)}
                                        aria-label="Edit message"
                                        title="Edit"
                                      >
                                        <Pencil size={14} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        className="discuss-action-btn danger"
                                        onClick={() => {
                                          setConfirmDeleteId(message.id);
                                          setReactionPickerId(null);
                                        }}
                                        aria-label="Delete message"
                                        title="Delete"
                                      >
                                        <Trash2 size={14} aria-hidden="true" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}

                            {confirmDeleteId === message.id && (
                              <div className="discuss-delete-confirm">
                                <span>Delete this message?</span>
                                <button
                                  type="button"
                                  className="discuss-mini-btn danger"
                                  onClick={() => deleteMessage(message)}
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  className="discuss-mini-btn"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {typingUserId && (
                    <div className="discuss-typing">
                      {displayNameOf(otherUser)} is typing…
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {chatError && (
                  <p className="alert alert-error discuss-chat-error">
                    {chatError}
                  </p>
                )}

                <form className="discuss-composer" onSubmit={sendMessage}>
                  {attachment && (
                    <div
                      className={`discuss-composer-attachment ${attachment.status}`}
                    >
                      <div className="discuss-attachment-thumb">
                        {attachment.mediaType === "video" ? (
                          <video
                            src={attachment.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                          />
                        ) : (
                          <img
                            src={attachment.previewUrl}
                            alt="Attachment preview"
                          />
                        )}
                        {attachment.status === "uploading" && (
                          <span
                            className="discuss-attachment-progress"
                            aria-hidden="true"
                          >
                            <span
                              style={{
                                width: `${Math.round(
                                  (attachment.progress || 0) * 100
                                )}%`,
                              }}
                            />
                          </span>
                        )}
                      </div>
                      <div className="discuss-attachment-info">
                        <strong title={attachment.file?.name}>
                          {attachment.file?.name ||
                            (attachment.mediaType === "video"
                              ? "Video"
                              : "Photo")}
                        </strong>
                        {attachment.status === "uploading" && (
                          <span>
                            Uploading…{" "}
                            {Math.round((attachment.progress || 0) * 100)}%
                          </span>
                        )}
                        {attachment.status === "ready" && (
                          <span>Ready to send</span>
                        )}
                        {attachment.status === "error" && (
                          <span className="discuss-attachment-error">
                            {attachment.error || "Couldn't upload this file."}
                          </span>
                        )}
                        {attachment.status === "error" && (
                          <button
                            type="button"
                            className="discuss-mini-btn"
                            onClick={retryAttachment}
                          >
                            Retry
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        className="discuss-composer-icon-btn"
                        onClick={removeAttachment}
                        aria-label="Remove attachment"
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {replyTarget && (
                    <div className="discuss-composer-reply">
                      <div className="discuss-composer-reply-text">
                        <strong>
                          Replying to{" "}
                          {replyTarget.senderId === accountId
                            ? "yourself"
                            : displayNameOf(otherUser)}
                        </strong>
                        <span>{snippetOf(replyTarget)}</span>
                      </div>
                      <button
                        type="button"
                        className="discuss-composer-icon-btn"
                        onClick={() => setReplyTarget(null)}
                        aria-label="Cancel reply"
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <div className="discuss-composer-row">
                    <input
                      ref={attachInputRef}
                      type="file"
                      accept="image/*,video/*"
                      hidden
                      onChange={handleAttachmentSelect}
                    />
                    <button
                      type="button"
                      className="discuss-composer-icon-btn"
                      onClick={() => attachInputRef.current?.click()}
                      aria-label="Attach photo or video"
                      title="Photo or video"
                    >
                      <Paperclip size={19} aria-hidden="true" />
                    </button>
                    <span className="discuss-emoji-wrap">
                      <button
                        type="button"
                        className="discuss-composer-icon-btn"
                        onClick={() =>
                          setComposerEmojiOpen((open) => !open)
                        }
                        aria-label="Insert emoji"
                        title="Emoji"
                        aria-expanded={composerEmojiOpen}
                      >
                        <SmilePlus size={19} aria-hidden="true" />
                      </button>
                      {composerEmojiOpen && (
                        <ComposerEmojiPicker onPick={insertEmoji} />
                      )}
                    </span>
                    <textarea
                      ref={textareaRef}
                      value={draft}
                      onChange={handleDraftChange}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          sendMessage(event);
                        }
                      }}
                      placeholder={`Message ${displayNameOf(otherUser)}…`}
                      rows={1}
                      maxLength={4000}
                      aria-label="Message"
                    />
                    <button
                      type="submit"
                      className="btn btn-primary discuss-send"
                      disabled={
                        attachment?.status === "uploading" ||
                        attachment?.status === "error" ||
                        (!draft.trim() && attachment?.status !== "ready")
                      }
                      aria-label="Send message"
                    >
                      <Send size={16} aria-hidden="true" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </section>
      </main>
      {lightboxImage && (
        <MediaLightbox
          items={[{ type: "image", url: lightboxImage }]}
          index={0}
          title="Shared image"
          onClose={() => setLightboxImage(null)}
          onIndexChange={() => {}}
        />
      )}
    </>
  );
}
