import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  MessageSquareMore,
  Send,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { discussApi } from "../../api/discuss.js";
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

  const wsRef = useRef(null);
  const activeConversationRef = useRef(null);
  const messagesRequestRef = useRef(0);
  const typingTimeoutRef = useRef(null);
  const typingResetRef = useRef(null);
  const messagesEndRef = useRef(null);
  const accountId = account?.id ?? null;

  useEffect(() => {
    activeConversationRef.current = activeConversation;
  }, [activeConversation]);

  const loadConversations = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getConversations(token, signal);
        setConversations(
          Array.isArray(data?.conversations) ? data.conversations : []
        );
      } catch (err) {
        if (err?.name === "AbortError") return;
        setListError(err.message || "Couldn't load conversations.");
      }
    },
    [token]
  );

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
            lastMessage: {
              id: data.id,
              conversationId: data.conversationId,
              senderId: data.senderId,
              content: data.content,
              readAt: data.readAt ?? null,
              createdAt: data.createdAt,
            },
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

        if (isActive) {
          setMessages((current) => {
            const pendingIndex = data.clientId
              ? current.findIndex((message) => message.clientId === data.clientId)
              : -1;
            if (pendingIndex !== -1) {
              const next = [...current];
              next[pendingIndex] = { ...data, clientId: data.clientId };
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
                ? { ...message, readAt: data.readAt }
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
        setChatError(data?.message || payload.message || "Message failed.");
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
    [accountId, loadConversations, markConversationRead]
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
    },
    []
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, activeConversation?.id]);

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
      loadMessages(conversation.id);
      markConversationRead(conversation.id);
    },
    [loadMessages, markConversationRead]
  );

  const loadOlder = async () => {
    if (!nextCursor || loadingMore || !activeConversation) return;
    const requestId = messagesRequestRef.current;
    setLoadingMore(true);
    try {
      const data = await discussApi.getMessages(
        activeConversation.id,
        { limit: MESSAGE_PAGE_SIZE, before: nextCursor },
        token
      );
      if (requestId !== messagesRequestRef.current) return;
      const older = Array.isArray(data?.messages) ? data.messages : [];
      setMessages((current) => [...older, ...current]);
      setHasMore(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      setChatError(err.message || "Couldn't load older messages.");
    } finally {
      setLoadingMore(false);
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
      setConversations((current) => {
        const existing = current.find(
          (entry) => entry.id === conversation.id
        );
        const next = existing
          ? { ...existing, ...conversation }
          : {
              ...conversation,
              lastMessage: null,
              unreadCount: 0,
            };
        return [next, ...current.filter((entry) => entry.id !== conversation.id)];
      });
      setSidebarTab("chats");
      openConversation(
        conversations.find((entry) => entry.id === conversation.id) ?? {
          ...conversation,
          lastMessage: null,
          unreadCount: 0,
        }
      );
    } catch (err) {
      setListError(err.message || "Couldn't start the conversation.");
    }
  };

  const notifyTyping = (value) => {
    if (!activeConversation) return;
    if (!sendSocket({
      type: "typing",
      conversationId: activeConversation.id,
      isTyping: value,
    })) {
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

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !activeConversation || !token) return;

    const conversationId = activeConversation.id;
    const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const tempId = `pending-${clientId}`;
    const optimistic = {
      id: tempId,
      conversationId,
      senderId: accountId,
      content,
      readAt: null,
      createdAt: new Date().toISOString(),
      clientId,
      pending: true,
    };

    setDraft("");
    setChatError("");
    notifyTyping(false);
    if (!sendSocket({ type: "message:send", conversationId, content, clientId })) {
      setMessages((current) => [...current, optimistic]);

      try {
        const data = await discussApi.sendMessage(
          conversationId,
          content,
          token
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

  const visibleContacts = useMemo(() => {
    if (peopleFilter === "following") {
      return contacts.filter((contact) => contact.isFollowing);
    }
    if (peopleFilter === "followers") {
      return contacts.filter((contact) => contact.isFollower);
    }
    return contacts;
  }, [contacts, peopleFilter]);

  if (authLoading) {
    return (
      <>
        <Header />
        <main className="container discuss-main">
          <PageLoader label="Loading Discuss…" />
        </main>
      </>
    );
  }

  if (!token) {
    return (
      <>
        <Header />
        <main className="container discuss-main">
          <section className="card discuss-guest">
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
      <main className="container discuss-main">
        <section className="card discuss-shell">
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
                {!loadingLists && conversations.length === 0 && (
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
                {conversations.map((conversation) => {
                  const user = conversation.otherUser;
                  const isActive = activeConversation?.id === conversation.id;
                  const last = conversation.lastMessage;
                  const preview = last
                    ? `${last.senderId === accountId ? "You: " : ""}${last.content}`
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
                {!loadingLists && visibleContacts.length === 0 && (
                  <div className="discuss-empty">
                    <p className="discuss-empty-title">
                      {contacts.length === 0
                        ? "No followers or following yet"
                        : "Nobody in this group"}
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
                </header>

                <div className="discuss-messages">
                  {loadingMessages && <PageLoader label="Loading messages…" />}
                  {!loadingMessages && hasMore && (
                    <div className="discuss-more">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={loadOlder}
                        disabled={loadingMore}
                      >
                        {loadingMore ? "Loading…" : "Load older messages"}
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

                  {messages.map((message) => {
                    const mine = message.senderId === accountId;
                    return (
                      <div
                        key={message.id}
                        className={`discuss-bubble-row${mine ? " mine" : ""}`}
                      >
                        <div
                          className={`discuss-bubble${
                            mine ? " mine" : ""
                          }${message.failed ? " failed" : ""}`}
                        >
                          <p>{message.content}</p>
                          <span className="discuss-bubble-meta">
                            {message.pending
                              ? "Sending…"
                              : message.failed
                                ? "Not sent"
                                : formatTime(message.createdAt)}
                            {mine && !message.pending && !message.failed && (
                              <span className="discuss-read-mark">
                                {message.readAt ? " · Read" : " · Sent"}
                              </span>
                            )}
                          </span>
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
                  <textarea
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
                    disabled={!draft.trim()}
                    aria-label="Send message"
                  >
                    <Send size={16} aria-hidden="true" />
                  </button>
                </form>
              </>
            )}
          </section>
        </section>
      </main>
    </>
  );
}
