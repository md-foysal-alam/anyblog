import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { discussApi } from "../../../api/discuss.js";
import { MESSAGE_PAGE_SIZE } from "../constants.js";
import {
  applyReactionLocally,
  hasReacted,
  isOlderMessage,
  mergeMessages,
} from "../utils.js";

const EMPTY_CHAT_SEARCH_STATE = {
  contextKey: null,
  query: "",
  results: [],
  loading: false,
};

// If a message sent over the WebSocket never gets a server echo (or an error
// frame) within this window, retry it through the REST API. sendMessage is
// idempotent via clientMessageId, so a late echo cannot create duplicates.
const SEND_RECOVERY_MS = 8000;

/**
 * Owns the active conversation: message history + cache, pagination, group
 * details, per-message UI state (reply/edit/delete/reaction), inline search
 * and all optimistic message mutations.
 */
export default function useDiscussChat({
  token,
  accountId,
  sendSocket,
  setConversations,
  markConversationRead,
}) {
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [chatError, setChatError] = useState("");
  const [typingUserId, setTypingUserId] = useState(null);

  const [chatSearchOpen, setChatSearchOpenValue] = useState(false);
  const [chatSearch, setChatSearchValue] = useState("");
  const [chatSearchState, setChatSearchState] = useState(
    EMPTY_CHAT_SEARCH_STATE
  );
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [reactionPickerId, setReactionPickerId] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  const [newMessagesCount, setNewMessagesCount] = useState(0);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const [groupDetails, setGroupDetails] = useState(null);
  const [groupPanelOpen, setGroupPanelOpen] = useState(false);

  const activeConversationRef = useRef(null);
  const messagesRequestRef = useRef(0);
  const groupRequestRef = useRef(0);
  const messagesEndRef = useRef(null);
  const messagesRef = useRef(null);
  const pendingPrependRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const messageCacheRef = useRef(new Map());
  const loadedMessageCacheRef = useRef(new Set());
  const prefetchInFlightRef = useRef(new Set());
  const stickToBottomRef = useRef(true);
  const pendingScrollToBottomRef = useRef(true);
  const newMessagesCountRef = useRef(0);
  const scrollSnapshotRef = useRef({
    conversationId: null,
    length: 0,
    lastId: null,
  });
  /**
   * Tracks messages currently sent over the WebSocket that are awaiting a
   * server echo. Used to auto-retry via REST if the echo never arrives.
   * Key: clientId -> { timer, conversationId, content, mediaUrl, mediaType,
   * reply, clientMessageId, sentAt }
   */
  const pendingSendsRef = useRef(new Map());

  const updateNewMessagesCount = useCallback((value) => {
    setNewMessagesCount((current) => {
      const next = typeof value === "function" ? value(current) : value;
      const safeNext = Math.max(0, Number(next) || 0);
      newMessagesCountRef.current = safeNext;
      return safeNext;
    });
  }, []);

  const closeMessageMenu = useCallback(() => {
    setActiveMenuId(null);
    setReactionPickerId(null);
  }, []);

  const toggleMessageMenu = useCallback((messageId) => {
    if (!messageId) return;
    setActiveMenuId((current) => (current === messageId ? null : messageId));
    setReactionPickerId(null);
  }, []);

  const openMessageMenu = useCallback((messageId) => {
    if (!messageId) return;
    setActiveMenuId((current) => (current === messageId ? current : messageId));
    setReactionPickerId(null);
  }, []);

  const toggleReactionPicker = useCallback((messageId) => {
    if (!messageId) return;
    setActiveMenuId((current) => current ?? messageId);
    setReactionPickerId((current) =>
      current === messageId ? null : messageId
    );
  }, []);

  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  useEffect(() => {
    // Never show another signed-in account's cached messages after a session switch.
    messageCacheRef.current.clear();
    loadedMessageCacheRef.current.clear();
    prefetchInFlightRef.current.clear();
    const pendingSends = pendingSendsRef.current;
    return () => {
      for (const entry of pendingSends.values()) {
        if (entry?.timer) clearTimeout(entry.timer);
      }
      pendingSends.clear();
    };
  }, [token]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    []
  );

  const loadGroupDetails = useCallback(
    async (conversationId) => {
      if (!token || !conversationId) return null;
      const requestId = ++groupRequestRef.current;
      try {
        const data = await discussApi.getGroup(conversationId, token);
        if (requestId === groupRequestRef.current) {
          setGroupDetails(data?.group ?? null);
        }
        return data?.group ?? null;
      } catch {
        if (requestId === groupRequestRef.current) {
          setGroupDetails(null);
        }
        return null;
      }
    },
    [token]
  );

  const invalidateGroupRequests = useCallback(() => {
    groupRequestRef.current += 1;
  }, []);

  const applyReactionMessage = useCallback(
    (updated) => {
      if (!updated?.id) return;
      setMessages((current) =>
        current.map((message) =>
          message.id === updated.id ? { ...message, ...updated } : message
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
    },
    [setConversations]
  );

  const updateConversationLastMessage = useCallback(
    (conversationId, message, { moveToTop = false } = {}) => {
      setConversations((current) => {
        const existing = current.find((entry) => entry.id === conversationId);
        if (!existing) return current;
        const updated = {
          ...existing,
          lastMessage: message,
          lastMessageAt: message.createdAt ?? existing.lastMessageAt,
        };
        if (moveToTop) {
          return [
            updated,
            ...current.filter((entry) => entry.id !== conversationId),
          ];
        }
        return current.map((entry) =>
          entry.id === conversationId ? updated : entry
        );
      });
    },
    [setConversations]
  );

  // Replaces an optimistic row with the saved REST message and removes any
  // duplicate copy that may have arrived over the WebSocket at the same time.
  const replaceOptimisticMessage = useCallback((tempId, saved, clientId) => {
    if (!saved?.id) return;
    setMessages((current) => {
      const next = [];
      let inserted = false;
      for (const message of current) {
        if (
          message.id === tempId ||
          (clientId && message.clientId === clientId)
        ) {
          if (!inserted) {
            next.push({ ...saved, clientId });
            inserted = true;
          }
          continue;
        }
        if (message.id === saved.id) {
          if (!inserted) {
            next.push({
              ...message,
              ...saved,
              clientId: message.clientId ?? clientId,
            });
            inserted = true;
          }
          continue;
        }
        next.push(message);
      }
      if (!inserted) next.push({ ...saved, clientId });
      return next;
    });
  }, []);

  /**
   * Called by the real-time layer when a WebSocket-sent message is confirmed
   * (server echo replaced the optimistic row) or rejected (error frame).
   * Cancels the pending auto-recovery timer for that clientId.
   */
  const markSendResolved = useCallback((clientId) => {
    const entry = pendingSendsRef.current.get(clientId);
    if (entry?.timer) {
      clearTimeout(entry.timer);
    }
    pendingSendsRef.current.delete(clientId);
  }, []);

  /**
   * REST fallback for a WebSocket-sent message whose server echo never arrived.
   * The send is idempotent via clientMessageId, so a late echo cannot create
   * duplicates.
   */
  const recoverPendingSend = useCallback(
    async (clientId, entry) => {
      if (!token) return;
      try {
        const data = await discussApi.sendMessage(
          entry.conversationId,
          entry.content,
          token,
          {
            replyToId: entry.replyToId ?? null,
            mediaUrl: entry.mediaUrl,
            mediaType: entry.mediaType,
            clientMessageId: entry.clientMessageId,
          }
        );
        const saved = data?.message;
        if (saved) {
          replaceOptimisticMessage(`pending-${clientId}`, saved, clientId);
          updateConversationLastMessage(entry.conversationId, saved, {
            moveToTop: true,
          });
        }
      } catch (err) {
        setChatError(err?.message || "Couldn't send the message.");
        setMessages((current) =>
          current.map((message) =>
            message.clientId === clientId
              ? { ...message, pending: false, failed: true }
              : message
          )
        );
      } finally {
        pendingSendsRef.current.delete(clientId);
      }
    },
    [
      token,
      replaceOptimisticMessage,
      updateConversationLastMessage,
      setChatError,
      setMessages,
    ]
  );

  /**
   * Registers a WebSocket-sent message so it is retried over REST if no server
   * echo (or error frame) arrives within SEND_RECOVERY_MS.
   */
  const trackPendingSend = useCallback(
    (clientId, entry) => {
      const existing = pendingSendsRef.current.get(clientId);
      if (existing?.timer) clearTimeout(existing.timer);
      const tracked = { ...entry, timer: null };
      tracked.timer = setTimeout(() => {
        void recoverPendingSend(clientId, tracked);
      }, SEND_RECOVERY_MS);
      pendingSendsRef.current.set(clientId, tracked);
    },
    [recoverPendingSend]
  );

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
    [setConversations]
  );

  const loadMessages = useCallback(
    async (conversationId, { background = false } = {}) => {
      if (!token || !conversationId) return;
      const requestId = ++messagesRequestRef.current;
      const cached = messageCacheRef.current.get(conversationId);
      const hasCached = Boolean(cached);

      setChatError("");
      setTypingUserId(null);
      if (hasCached && !background) {
        // Show the cached history instantly, then quietly refresh the newest page.
        setMessages(cached.messages || []);
        setHasMore(Boolean(cached.hasMore));
        setNextCursor(cached.nextCursor ?? null);
        setLoadingMessages(false);
      } else if (!hasCached && !background) {
        setLoadingMessages(true);
        setMessages([]);
        setHasMore(false);
        setNextCursor(null);
      } else {
        setLoadingMessages(false);
      }

      try {
        const data = await discussApi.getMessages(
          conversationId,
          { limit: MESSAGE_PAGE_SIZE },
          token
        );
        if (requestId !== messagesRequestRef.current) return;
        const fresh = Array.isArray(data?.messages) ? data.messages : [];
        loadedMessageCacheRef.current.add(conversationId);
        if (hasCached || background) {
          setMessages((current) => mergeMessages(fresh, current));
        } else {
          setMessages(fresh);
        }
        // If older pages were already loaded into the cache, keep the older
        // pagination cursor instead of rewinding it to before the newest page.
        const cachedMessages = cached?.messages ?? [];
        const oldestFresh = fresh[0] ?? null;
        const cacheHasOlderPages = Boolean(
          oldestFresh &&
            cachedMessages.length > 0 &&
            isOlderMessage(cachedMessages[0], oldestFresh)
        );
        if (cacheHasOlderPages) {
          setHasMore(Boolean(cached?.hasMore));
          setNextCursor(cached?.nextCursor ?? null);
        } else {
          setHasMore(Boolean(data?.hasMore));
          setNextCursor(data?.nextCursor ?? null);
        }
      } catch (err) {
        if (requestId !== messagesRequestRef.current) return;
        if (!hasCached && !background) {
          setChatError(err.message || "Couldn't load messages.");
        }
      } finally {
        if (requestId === messagesRequestRef.current) setLoadingMessages(false);
      }
    },
    [token]
  );

  const refreshActiveMessages = useCallback(() => {
    const activeId = activeConversationRef.current?.id;
    if (activeId) loadMessages(activeId, { background: true });
  }, [loadMessages]);

  const prefetchMessages = useCallback(
    async (conversationId) => {
      if (!token || !conversationId) return;
      if (
        messageCacheRef.current.has(conversationId) ||
        loadedMessageCacheRef.current.has(conversationId) ||
        prefetchInFlightRef.current.has(conversationId)
      ) {
        return;
      }
      prefetchInFlightRef.current.add(conversationId);
      try {
        const data = await discussApi.getMessages(
          conversationId,
          { limit: MESSAGE_PAGE_SIZE },
          token
        );
        if (!messageCacheRef.current.has(conversationId)) {
          const fresh = Array.isArray(data?.messages) ? data.messages : [];
          messageCacheRef.current.set(conversationId, {
            messages: fresh,
            hasMore: Boolean(data?.hasMore),
            nextCursor: data?.nextCursor ?? null,
          });
          loadedMessageCacheRef.current.add(conversationId);
        }
      } catch {
        /* prefetch is best-effort; opening the chat will fetch normally */
      } finally {
        prefetchInFlightRef.current.delete(conversationId);
      }
    },
    [token]
  );

  useEffect(() => {
    const id = activeConversation?.id;
    if (!id || loadingMessages) return;
    if (!loadedMessageCacheRef.current.has(id)) return;
    messageCacheRef.current.set(id, { messages, hasMore, nextCursor });
  }, [activeConversation?.id, loadingMessages, messages, hasMore, nextCursor]);

  const scrollToLatest = useCallback(() => {
    const el = messagesRef.current;
    const hadNewMessages = newMessagesCountRef.current > 0;
    stickToBottomRef.current = true;
    setIsScrolledUp(false);
    updateNewMessagesCount(0);
    closeMessageMenu();
    if (el) el.scrollTop = el.scrollHeight;
    if (hadNewMessages) {
      const activeId = activeConversationRef.current?.id;
      if (activeId) markConversationRead(activeId);
    }
  }, [closeMessageMenu, markConversationRead, updateNewMessagesCount]);

  // Scroll management lives on the message container itself (never the whole
  // page, never smooth): opening a chat jumps straight to the newest message,
  // sending pins to the bottom, incoming messages only follow when the reader
  // is already near the bottom (otherwise a "New messages" pill appears), and
  // loading older history keeps the viewport anchored.
  // Follow the typing indicator only when the reader is already at the bottom.
  useEffect(() => {
    if (!typingUserId) return;
    const el = messagesRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distance <= 140) el.scrollTop = el.scrollHeight;
  }, [typingUserId]);

  useLayoutEffect(() => {
    const el = messagesRef.current;
    const conversationId = activeConversation?.id ?? null;
    const lastMessage = messages[messages.length - 1] ?? null;
    const lastId = lastMessage?.id ?? null;
    const previousSnapshot = scrollSnapshotRef.current;
    const contextChanged =
      previousSnapshot.conversationId !== conversationId;
    const appendedCount =
      !contextChanged &&
      messages.length > previousSnapshot.length &&
      lastId &&
      lastId !== previousSnapshot.lastId
        ? messages.length - previousSnapshot.length
        : 0;
    scrollSnapshotRef.current = {
      conversationId,
      length: messages.length,
      lastId,
    };

    if (!el) return;
    const pending = pendingPrependRef.current;
    if (pending) {
      el.scrollTop = el.scrollHeight - pending.height + pending.top;
      pendingPrependRef.current = null;
      return;
    }
    if (chatSearch.trim()) return;
    if (pendingScrollToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      pendingScrollToBottomRef.current = false;
      stickToBottomRef.current = true;
      setIsScrolledUp(false);
      if (newMessagesCountRef.current !== 0) updateNewMessagesCount(0);
      return;
    }
    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      if (newMessagesCountRef.current !== 0) updateNewMessagesCount(0);
      return;
    }
    if (appendedCount > 0) {
      updateNewMessagesCount((current) => current + appendedCount);
      setIsScrolledUp(true);
    }
  }, [
    messages,
    activeConversation?.id,
    chatSearch,
    updateNewMessagesCount,
  ]);

  // Keep the newest message visible when the viewport shrinks (for example
  // while the composer expands up to five lines) if the reader was at bottom.
  useEffect(() => {
    const el = messagesRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (
        stickToBottomRef.current &&
        !pendingPrependRef.current &&
        !chatSearch.trim()
      ) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeConversation?.id, chatSearch]);

  const activeConversationId = activeConversation?.id;
  const searchQuery = chatSearch.trim();
  const searchContextKey =
    token && activeConversationId
      ? `${token}\u0000${activeConversationId}`
      : null;
  const searchActive = Boolean(
    chatSearchOpen && searchQuery && searchContextKey
  );
  const sameSearchContext = Boolean(
    searchContextKey && chatSearchState.contextKey === searchContextKey
  );
  const chatSearchResults =
    searchActive && sameSearchContext ? chatSearchState.results : [];
  const chatSearchLoading = searchActive
    ? !sameSearchContext ||
      chatSearchState.query !== searchQuery ||
      chatSearchState.loading
    : false;

  const setChatSearch = useCallback(
    (value) => {
      if (typeof value === "function") {
        setChatSearchValue(value);
        return;
      }
      setChatSearchValue(value);
      if (value === chatSearch) return;
      const nextQuery = value.trim();
      const contextKey =
        token && activeConversationId
          ? `${token}\u0000${activeConversationId}`
          : null;
      if (!nextQuery || !contextKey) {
        setChatSearchState(EMPTY_CHAT_SEARCH_STATE);
        return;
      }
      setChatSearchState((current) => ({
        contextKey,
        query: nextQuery,
        results: current.contextKey === contextKey ? current.results : [],
        loading: true,
      }));
    },
    [chatSearch, token, activeConversationId]
  );

  const setChatSearchOpen = useCallback((value) => {
    if (typeof value === "function") {
      setChatSearchOpenValue(value);
      return;
    }
    setChatSearchOpenValue(value);
    if (!value) {
      setChatSearchState(EMPTY_CHAT_SEARCH_STATE);
    }
  }, []);

  // Server-side in-chat search so messages outside the loaded page are findable.
  useEffect(() => {
    const query = chatSearch.trim();
    if (!chatSearchOpen || !query || !token || !activeConversation?.id) {
      return undefined;
    }

    const contextKey = `${token}\u0000${activeConversation.id}`;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await discussApi.searchMessages(
          activeConversation.id,
          { q: query, limit: 50, signal: controller.signal },
          token
        );
        if (controller.signal.aborted) return;
        setChatSearchState({
          contextKey,
          query,
          results: Array.isArray(data?.messages) ? data.messages : [],
          loading: false,
        });
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setChatSearchState({
          contextKey,
          query,
          results: [],
          loading: false,
        });
        setChatError(err.message || "Couldn't search messages.");
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    chatSearch,
    chatSearchOpen,
    token,
    activeConversation?.id,
    setChatError,
  ]);

  const openConversation = useCallback(
    (conversation) => {
      setActiveConversation(conversation);
      setChatError("");
      setTypingUserId(null);
      setEditingId(null);
      setEditDraft("");
      setEditSaving(false);
      setConfirmDeleteId(null);
      setReplyTarget(null);
      setActiveMenuId(null);
      setReactionPickerId(null);
      updateNewMessagesCount(0);
      setIsScrolledUp(false);
      setChatSearchValue("");
      setChatSearchOpenValue(false);
      setChatSearchState(EMPTY_CHAT_SEARCH_STATE);
      setHighlightId(null);
      setGroupPanelOpen(false);
      setGroupDetails(null);
      groupRequestRef.current += 1;
      pendingPrependRef.current = null;
      stickToBottomRef.current = true;
      pendingScrollToBottomRef.current = true;
      loadMessages(conversation.id);
      markConversationRead(conversation.id);
      if (conversation.type === "group") {
        loadGroupDetails(conversation.id);
      }
    },
    [
      loadMessages,
      loadGroupDetails,
      markConversationRead,
      updateNewMessagesCount,
    ]
  );

  const closeConversation = useCallback(() => {
    // Invalidate in-flight message/group requests so a slow response can never
    // repopulate the panel after the user backed out of the chat.
    messagesRequestRef.current += 1;
    groupRequestRef.current += 1;
    pendingPrependRef.current = null;
    setActiveConversation(null);
    setMessages([]);
    setHasMore(false);
    setNextCursor(null);
    setLoadingMessages(false);
    setLoadingMore(false);
    setChatError("");
    setGroupDetails(null);
    setGroupPanelOpen(false);
    setTypingUserId(null);
    setEditingId(null);
    setEditDraft("");
    setEditSaving(false);
    setConfirmDeleteId(null);
    setReplyTarget(null);
    setActiveMenuId(null);
    setReactionPickerId(null);
    updateNewMessagesCount(0);
    setIsScrolledUp(false);
    setHighlightId(null);
    setChatSearchValue("");
    setChatSearchOpenValue(false);
    setChatSearchState(EMPTY_CHAT_SEARCH_STATE);
    stickToBottomRef.current = true;
    pendingScrollToBottomRef.current = true;
    scrollSnapshotRef.current = {
      conversationId: null,
      length: 0,
      lastId: null,
    };
  }, [updateNewMessagesCount]);

  const loadOlder = useCallback(async () => {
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
      setMessages((current) => {
        const knownIds = new Set(current.map((message) => message.id));
        const uniqueOlder = older.filter(
          (message) => !knownIds.has(message.id)
        );
        if (uniqueOlder.length === 0) {
          pendingPrependRef.current = null;
          return current;
        }
        pendingPrependRef.current = {
          height: previousHeight,
          top: previousTop,
        };
        return [...uniqueOlder, ...current];
      });
      setHasMore(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      pendingPrependRef.current = null;
      setChatError(err.message || "Couldn't load older messages.");
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, loadingMore, loadingMessages, activeConversation, token]);

  const handleMessagesScroll = useCallback(
    (event) => {
      const el = event.currentTarget;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = distanceFromBottom <= 96;
      stickToBottomRef.current = nearBottom;
      setIsScrolledUp(!nearBottom);
      if (activeMenuId || reactionPickerId) closeMessageMenu();
      if (nearBottom) {
        if (newMessagesCountRef.current > 0) {
          updateNewMessagesCount(0);
          const activeId = activeConversationRef.current?.id;
          if (activeId) markConversationRead(activeId);
        }
      }
      if (chatSearch.trim() || loadingMessages || loadingMore || !hasMore) {
        return;
      }
      if (el.scrollTop <= 96) {
        loadOlder();
      }
    },
    [
      activeMenuId,
      reactionPickerId,
      closeMessageMenu,
      updateNewMessagesCount,
      markConversationRead,
      chatSearch,
      loadingMessages,
      loadingMore,
      hasMore,
      loadOlder,
    ]
  );

  const sendMessage = useCallback(
    async ({ conversationId, content, mediaUrl, mediaType, reply, clientId }) => {
      if (!token || !conversationId) return;
      const tempId = `pending-${clientId}`;
      const optimistic = {
        id: tempId,
        conversationId,
        senderId: accountId,
        content,
        mediaUrl,
        mediaType,
        replyToId: reply?.id ?? null,
        replyTo: reply
          ? {
              id: reply.id,
              senderId: reply.senderId,
              sender: reply.sender ?? null,
              content: reply.deletedAt ? "" : reply.content,
              mediaUrl: reply.deletedAt ? null : reply.mediaUrl ?? null,
              mediaType: reply.deletedAt ? null : reply.mediaType ?? null,
              deletedAt: reply.deletedAt ?? null,
            }
          : null,
        sender: null,
        reactions: [],
        deliveredAt: null,
        readAt: null,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        clientId,
        pending: true,
      };

      stickToBottomRef.current = true;
      pendingScrollToBottomRef.current = true;

      if (
        !sendSocket({
          type: "message:send",
          conversationId,
          content,
          clientId,
          clientMessageId: clientId,
          ...(reply?.id ? { replyToId: reply.id } : {}),
          ...(mediaUrl ? { mediaUrl, mediaType } : {}),
        })
      ) {
        setMessages((current) => [...current, optimistic]);

        try {
          const data = await discussApi.sendMessage(
            conversationId,
            content,
            token,
            {
              replyToId: reply?.id ?? null,
              mediaUrl,
              mediaType,
              clientMessageId: clientId,
            }
          );
          const saved = data?.message;
          if (saved) {
            replaceOptimisticMessage(tempId, saved, clientId);
            updateConversationLastMessage(conversationId, saved, {
              moveToTop: true,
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
      trackPendingSend(clientId, {
        conversationId,
        content,
        mediaUrl,
        mediaType,
        replyToId: reply?.id ?? null,
        clientMessageId: clientId,
      });
    },
    [
      token,
      accountId,
      sendSocket,
      updateConversationLastMessage,
      replaceOptimisticMessage,
      trackPendingSend,
    ]
  );

  const retryMessage = useCallback(
    async (message) => {
      if (
        !token ||
        !activeConversation ||
        !message?.failed ||
        message.pending
      ) {
        return;
      }
      const conversationId = activeConversation.id;
      const content = (message.content || "").trim();
      const mediaUrl = message.mediaUrl || null;
      const mediaType = message.mediaType || null;
      const replyToId = message.replyToId || message.replyTo?.id || null;
      if (!content && !mediaUrl) return;

      const clientId =
        message.clientId ||
        `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const messageKey = message.id;

      setChatError("");
      stickToBottomRef.current = true;
      pendingScrollToBottomRef.current = true;
      setMessages((current) =>
        current.map((entry) =>
          entry.id === messageKey
            ? {
                ...entry,
                clientId,
                pending: true,
                failed: false,
                createdAt: new Date().toISOString(),
              }
            : entry
        )
      );

      if (
        sendSocket({
          type: "message:send",
          conversationId,
          content,
          clientId,
          clientMessageId: clientId,
          ...(replyToId ? { replyToId } : {}),
          ...(mediaUrl ? { mediaUrl, mediaType } : {}),
        })
      ) {
        trackPendingSend(clientId, {
          conversationId,
          content,
          mediaUrl,
          mediaType,
          replyToId,
          clientMessageId: clientId,
        });
        return;
      }

      try {
        const data = await discussApi.sendMessage(
          conversationId,
          content,
          token,
          { replyToId, mediaUrl, mediaType, clientMessageId: clientId }
        );
        const saved = data?.message;
        if (saved) {
          replaceOptimisticMessage(messageKey, saved, clientId);
          updateConversationLastMessage(conversationId, saved, {
            moveToTop: true,
          });
        }
      } catch (err) {
        setChatError(err.message || "Couldn't send the message.");
        setMessages((current) =>
          current.map((entry) =>
            entry.id === messageKey
              ? { ...entry, pending: false, failed: true }
              : entry
          )
        );
      }
    },
    [
      token,
      activeConversation,
      sendSocket,
      updateConversationLastMessage,
      replaceOptimisticMessage,
      trackPendingSend,
    ]
  );

  const startEdit = useCallback((message) => {
    setEditingId(message.id);
    setEditDraft(message.content || "");
    setConfirmDeleteId(null);
    setActiveMenuId(null);
    setReactionPickerId(null);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setEditDraft("");
    setEditSaving(false);
  }, []);

  const saveEdit = useCallback(
    async (message) => {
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
    },
    [
      editDraft,
      token,
      activeConversation,
      editSaving,
      cancelEdit,
      updateMessageInState,
      sendSocket,
    ]
  );

  const deleteMessage = useCallback(
    async (message) => {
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
    },
    [
      token,
      activeConversation,
      editingId,
      replyTarget,
      cancelEdit,
      updateMessageInState,
      sendSocket,
    ]
  );

  const toggleReaction = useCallback(
    async (message, emoji) => {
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
    },
    [
      token,
      activeConversation,
      accountId,
      sendSocket,
      updateMessageInState,
    ]
  );

  const jumpToMessage = useCallback(
    (messageId) => {
      if (!messageId) return;
      const node = document.getElementById(`discuss-msg-${messageId}`);
      if (!node) {
        setChatError(
          "That message isn't loaded yet. Load older messages to find it."
        );
        return;
      }
      node.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(messageId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightId(null), 1600);
    },
    []
  );

  return {
    activeConversation,
    setActiveConversation,
    activeConversationRef,
    messages,
    setMessages,
    hasMore,
    setHasMore,
    nextCursor,
    setNextCursor,
    loadingMessages,
    loadingMore,
    chatError,
    setChatError,
    typingUserId,
    setTypingUserId,
    chatSearchOpen,
    setChatSearchOpen,
    chatSearch,
    setChatSearch,
    chatSearchResults,
    chatSearchLoading,
    editingId,
    setEditingId,
    editDraft,
    setEditDraft,
    editSaving,
    confirmDeleteId,
    setConfirmDeleteId,
    replyTarget,
    setReplyTarget,
    activeMenuId,
    setActiveMenuId,
    toggleMessageMenu,
    openMessageMenu,
    closeMessageMenu,
    reactionPickerId,
    setReactionPickerId,
    toggleReactionPicker,
    isScrolledUp,
    newMessagesCount,
    scrollToLatest,
    highlightId,
    setHighlightId,
    groupDetails,
    setGroupDetails,
    groupPanelOpen,
    setGroupPanelOpen,
    messagesRef,
    messagesEndRef,
    stickToBottomRef,
    invalidateGroupRequests,
    loadGroupDetails,
    applyReactionMessage,
    loadMessages,
    refreshActiveMessages,
    prefetchMessages,
    openConversation,
    closeConversation,
    loadOlder,
    handleMessagesScroll,
    jumpToMessage,
    sendMessage,
    markSendResolved,
    retryMessage,
    startEdit,
    cancelEdit,
    saveEdit,
    deleteMessage,
    toggleReaction,
  };
}
