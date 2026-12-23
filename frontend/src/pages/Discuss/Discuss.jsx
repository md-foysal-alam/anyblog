import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { matchPath, useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import Header from "../../Components/Header.jsx";
import MediaLightbox from "../../Components/MediaLightbox.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { discussApi } from "../../api/discuss.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { SIDEBAR_TABS } from "./constants.js";
import { displayNameOf } from "./utils.js";
import useDiscussSocket from "./hooks/useDiscussSocket.js";
import useDiscussLists from "./hooks/useDiscussLists.js";
import useDiscussChat from "./hooks/useDiscussChat.js";
import useDiscussComposer from "./hooks/useDiscussComposer.js";
import useDiscussRealtime from "./hooks/useDiscussRealtime.js";
import ChatPanel from "./components/ChatPanel.jsx";
import DiscussSidebar from "./components/DiscussSidebar.jsx";
import GroupPanel from "./components/GroupPanel.jsx";
import ModalShell from "./components/ModalShell.jsx";
import GuestView from "./components/GuestView.jsx";
import NewGroupModal from "./components/NewGroupModal.jsx";
import "./Discuss.css";
import "./DiscussTelegram.css";

export default function Discuss({ active = true }) {
  usePageMeta({
    title: "Discuss",
    description:
      "Private real-time chat, group conversations, and voice messages on anyBlog.",
    path: "/discuss",
    noindex: true,
    enabled: active,
  });

  const { token, account, loading: authLoading } = useAuth();
  const accountId = account?.id ?? null;
  const navigate = useNavigate();
  const location = useLocation();
  const discussMatch = matchPath(
    { path: "/discuss/:conversationId" },
    location.pathname
  );
  const activeRouteConversationId =
    discussMatch?.params?.conversationId || null;
  // Explicit clicks on the Discuss nav icon request auto-opening the first
  // chat; that always wins over a previous list-only/back-to-list state.
  const autoOpenFirstChat = Boolean(location.state?.autoOpen);
  const listOnly = Boolean(location.state?.listOnly) && !autoOpenFirstChat;

  const [sidebarTab, setSidebarTab] = useState(SIDEBAR_TABS.CHATS);
  const [peopleFilter, setPeopleFilter] = useState("all");
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [groupPanelLoading, setGroupPanelLoading] = useState(false);
  const [groupPanelError, setGroupPanelError] = useState("");
  // Guards the /discuss route-sync effect from re-opening a chat while the
  // explicit "back to conversations" navigation is still committing.
  const closingConversationRef = useRef(false);

  /* ---------- Data + realtime hooks ---------- */
  const socket = useDiscussSocket({ token });
  const { wsStatus, onlineIds, sendSocket, onEventRef, onReconnectRef } = socket;

  const lists = useDiscussLists({ token, sendSocket, accountId });
  const chat = useDiscussChat({
    token,
    accountId,
    sendSocket,
    setConversations: lists.setConversations,
    markConversationRead: lists.markConversationRead,
  });
  const composer = useDiscussComposer({
    token,
    activeConversation: chat.activeConversation,
    sendSocket,
    setChatError: chat.setChatError,
  });

  useDiscussRealtime({
    accountId,
    active,
    lists,
    chat,
    onEventRef,
    onReconnectRef,
  });

  /* ---------- Destructured stable values ---------- */
  const {
    contacts,
    conversations,
    setContacts,
    setConversations,
    setListError,
    loadingConversations,
    loadingContacts,
    loadedToken,
    listError,
    loadConversations,
    markConversationRead,
  } = lists;

  const {
    activeConversation,
    setActiveConversation,
    setMessages,
    setHasMore,
    setNextCursor,
    setChatError,
    setReplyTarget,
    setReactionPickerId,
    setGroupDetails,
    setGroupPanelOpen,
    groupDetails,
    groupPanelOpen,
    reactionPickerId,
    replyTarget,
    activeConversationRef,
    refreshActiveMessages,
    prefetchMessages,
    openConversation,
    closeConversation,
    sendMessage,
    loadGroupDetails,
    invalidateGroupRequests,
  } = chat;

  const {
    draft,
    attachment,
    setDraft,
    setAttachment,
    setComposerEmojiOpen,
    composerEmojiOpen,
    notifyTyping,
    cancelRecording,
    resetForConversation,
    textareaRef,
  } = composer;

  /* ---------- Refresh when the tab becomes visible again ---------- */
  useEffect(() => {
    if (!token) return undefined;
    const handleVisible = () => {
      if (document.visibilityState !== "visible") return;
      loadConversations();
      if (active) refreshActiveMessages();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () =>
      document.removeEventListener("visibilitychange", handleVisible);
  }, [token, active, loadConversations, refreshActiveMessages]);

  /* ---------- Mark the open chat read when Discuss/tab becomes visible ---------- */
  useEffect(() => {
    if (!active || !token) return undefined;
    const markActiveIfVisible = () => {
      if (document.visibilityState === "hidden") return;
      const id = activeConversationRef.current?.id;
      if (id) markConversationRead(id);
    };
    // Returning to Discuss from another page should clear unread state for the
    // conversation that is already open in the background workspace.
    markActiveIfVisible();
    document.addEventListener("visibilitychange", markActiveIfVisible);
    return () =>
      document.removeEventListener("visibilitychange", markActiveIfVisible);
  }, [active, token, markConversationRead, activeConversationRef]);

  /* ---------- Pause transient UI when navigating away from Discuss ---------- */
  useEffect(() => {
    if (active) return;
    cancelRecording();
    setComposerEmojiOpen(false);
    setReactionPickerId(null);
    setLightboxImage(null);
    setCreateGroupOpen(false);
    setGroupPanelOpen(false);
  }, [
    active,
    cancelRecording,
    setComposerEmojiOpen,
    setReactionPickerId,
    setGroupPanelOpen,
  ]);

  /* ---------- Warm the most recent chat while Discuss is in the background ---------- */
  useEffect(() => {
    if (active || !token || activeConversation) return;
    const recentId = conversations[0]?.id;
    if (recentId) prefetchMessages(recentId);
  }, [active, token, activeConversation, conversations, prefetchMessages]);

  /* ---------- Dismiss reaction / emoji pickers ---------- */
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
  }, [
    reactionPickerId,
    setReactionPickerId,
    composerEmojiOpen,
    setComposerEmojiOpen,
  ]);

  /* ---------- Sidebar filtering ---------- */
  const searchQuery = sidebarSearch.trim().toLowerCase();

  const visibleConversations = useMemo(() => {
    if (!searchQuery) return conversations;
    return conversations.filter((conversation) => {
      const isGroup = conversation.type === "group";
      const user = conversation.otherUser;
      const haystack = isGroup
        ? `${conversation.name || ""}`.toLowerCase()
        : `${displayNameOf(user)} ${user?.username || ""}`.toLowerCase();
      if (haystack.includes(searchQuery)) return true;
      const last = conversation.lastMessage;
      if (!last || last.deletedAt) return false;
      const lastText = `${last.content || ""} ${
        isGroup && last.sender ? displayNameOf(last.sender) : ""
      }`;
      return lastText.toLowerCase().includes(searchQuery);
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

  /* ---------- Chat header metadata ---------- */
  const isGroupConversation = activeConversation?.type === "group";
  const activeGroupDetails =
    isGroupConversation && groupDetails?.id === activeConversation?.id
      ? groupDetails
      : null;
  const memberMap = useMemo(() => {
    const map = new Map();
    for (const member of activeGroupDetails?.members || []) {
      map.set(member.id, member);
    }
    return map;
  }, [activeGroupDetails]);
  const otherUser = activeConversation?.otherUser ?? null;
  const chatName = isGroupConversation
    ? activeGroupDetails?.name || activeConversation?.name || "Group"
    : displayNameOf(otherUser);
  const chatIconUrl = isGroupConversation
    ? activeGroupDetails?.iconUrl ?? activeConversation?.iconUrl ?? null
    : otherUser?.avatarUrl ?? null;
  const chatMemberCount = isGroupConversation
    ? activeGroupDetails?.memberCount ?? activeConversation?.memberCount ?? 0
    : 2;
  const canModerateGroup =
    isGroupConversation &&
    (activeGroupDetails?.myRole === "owner" ||
      activeGroupDetails?.myRole === "admin");

  const otherOnline = Boolean(
    !isGroupConversation && otherUser?.id && onlineIds.has(otherUser.id)
  );

  const chatInfo = useMemo(
    () => ({
      isGroupConversation,
      chatName,
      chatIconUrl,
      chatMemberCount,
      canModerateGroup,
      otherUser,
      memberMap,
    }),
    [
      isGroupConversation,
      chatName,
      chatIconUrl,
      chatMemberCount,
      canModerateGroup,
      otherUser,
      memberMap,
    ]
  );

  /* ---------- Conversation handlers ---------- */
  const activateConversation = useCallback(
    (conversation) => {
      resetForConversation();
      setLightboxImage(null);
      openConversation(conversation);
    },
    [resetForConversation, openConversation]
  );

  const handleOpenConversation = useCallback(
    (conversation) => {
      if (!conversation?.id) return;
      closingConversationRef.current = false;
      setListError("");
      // The route param is the single source of truth: navigate to the
      // conversation id and let the sync effect below open it. Opening it
      // here too used to race with that effect and immediately close it.
      if (conversation.id !== activeRouteConversationId) {
        navigate(`/discuss/${encodeURIComponent(conversation.id)}`);
      } else if (activeConversation?.id !== conversation.id) {
        activateConversation(conversation);
      }
    },
    [
      activateConversation,
      activeConversation?.id,
      activeRouteConversationId,
      navigate,
      setListError,
    ]
  );

  const handleCloseConversation = useCallback(() => {
    closingConversationRef.current = true;
    cancelRecording();
    closeConversation();
    setGroupPanelLoading(false);
    setGroupPanelError("");
    navigate("/discuss", { replace: true, state: { listOnly: true } });
  }, [cancelRecording, closeConversation, navigate]);

  const handleCloseGroupPanel = useCallback(() => {
    setGroupPanelOpen(false);
    setGroupPanelLoading(false);
    setGroupPanelError("");
  }, [setGroupPanelOpen]);

  const handleOpenGroupPanel = useCallback(async () => {
    if (!activeConversation?.id) return;
    setGroupPanelOpen(true);
    setGroupPanelError("");
    if (groupDetails?.id === activeConversation.id) return;

    // Group details may not have arrived yet (or a previous request failed),
    // so load them on demand before showing the panel.
    setGroupPanelLoading(true);
    const group = await loadGroupDetails(activeConversation.id);
    setGroupPanelLoading(false);
    if (!group) {
      setGroupPanelError("Couldn't load group details. Please try again.");
    }
  }, [activeConversation, groupDetails, loadGroupDetails, setGroupPanelOpen]);

  /* ---------- Keep the active chat in sync with /discuss/:conversationId ---------- */
  useEffect(() => {
    // While another page is open the keep-alive workspace must not react to
    // route changes; it resumes syncing as soon as Discuss is active again.
    if (!active) return;
    if (!token || loadingConversations || loadedToken !== token) return;

    if (closingConversationRef.current) {
      if (activeRouteConversationId) {
        // The "/discuss" navigation hasn't committed yet — never re-open the
        // chat the user just backed out of.
        return;
      }
      closingConversationRef.current = false;
    }

    if (activeRouteConversationId) {
      if (activeConversation?.id === activeRouteConversationId) return;
      const conversation = conversations.find(
        (entry) => entry.id === activeRouteConversationId
      );
      if (conversation) {
        closingConversationRef.current = false;
        activateConversation(conversation);
      } else {
        navigate("/discuss", { replace: true });
      }
      return;
    }

    // Opening Discuss (directly on /discuss or via the nav icon) always shows
    // the first (most recent) chat instead of an empty panel or an older chat.
    if (autoOpenFirstChat || !listOnly) {
      if (conversations.length > 0) {
        const firstConversation = conversations[0];
        closingConversationRef.current = false;
        navigate(`/discuss/${encodeURIComponent(firstConversation.id)}`, {
          replace: true,
          state: null,
        });
        return;
      }
      if (autoOpenFirstChat) return;
    }

    // Explicitly returning to the conversation list (back button / leaving a
    // group) must keep the user on /discuss without auto-opening a chat.
    if (listOnly) return;

    // Fallback when the list is empty but a chat is still warm in the workspace.
    if (activeConversation) {
      navigate(`/discuss/${encodeURIComponent(activeConversation.id)}`, {
        replace: true,
      });
    }
  }, [
    active,
    token,
    loadingConversations,
    loadedToken,
    activeRouteConversationId,
    activeConversation,
    autoOpenFirstChat,
    conversations,
    listOnly,
    activateConversation,
    navigate,
  ]);

  const handleStartConversation = useCallback(
    async (contact) => {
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
          : { ...conversation, lastMessage: null, unreadCount: 0 };
        setConversations((current) => [
          nextConversation,
          ...current.filter((entry) => entry.id !== conversation.id),
        ]);
        setSidebarTab(SIDEBAR_TABS.CHATS);
        handleOpenConversation(nextConversation);
      } catch (err) {
        setListError(err.message || "Couldn't start the conversation.");
      }
    },
    [
      token,
      setListError,
      setContacts,
      conversations,
      setConversations,
      handleOpenConversation,
    ]
  );

  const handleFindPeople = useCallback(() => {
    setSidebarTab(SIDEBAR_TABS.PEOPLE);
  }, []);

  const handleNewGroup = useCallback(() => {
    setCreateGroupOpen(true);
  }, []);

  const handleDeleteConversation = useCallback(async () => {
    const conversation = activeConversationRef.current;
    if (!conversation || conversation.type === "group" || !token) return;
    if (
      !window.confirm(
        "Delete this chat for both people? This cannot be undone."
      )
    ) {
      return;
    }
    setListError("");
    try {
      await discussApi.deleteConversation(conversation.id, token);
      setConversations((current) =>
        current.filter((entry) => entry.id !== conversation.id)
      );
      setContacts((current) =>
        current.map((contact) =>
          contact.conversationId === conversation.id
            ? { ...contact, conversationId: null }
            : contact
        )
      );
      invalidateGroupRequests();
      resetForConversation();
      closeConversation();
      navigate("/discuss", { replace: true });
    } catch (err) {
      setListError(err.message || "Couldn't delete the conversation.");
    }
  }, [
    token,
    activeConversationRef,
    setListError,
    setConversations,
    setContacts,
    invalidateGroupRequests,
    resetForConversation,
    closeConversation,
    navigate,
  ]);

  /* ---------- Message handlers ---------- */
  const handleReply = useCallback(
    (message) => {
      setReplyTarget(message);
      setReactionPickerId(null);
      textareaRef.current?.focus();
    },
    [setReplyTarget, setReactionPickerId, textareaRef]
  );

  const handleSend = useCallback(
    (event) => {
      event?.preventDefault?.();
      const content = draft.trim();
      const isUploading = attachment?.status === "uploading";
      const readyAttachment =
        attachment?.status === "ready" ? attachment : null;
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
      const mediaUrl = readyAttachment?.url ?? null;
      const mediaType = readyAttachment?.mediaType ?? null;
      const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      setDraft("");
      setAttachment(null);
      setReplyTarget(null);
      setComposerEmojiOpen(false);
      setChatError("");
      notifyTyping(false);

      sendMessage({
        conversationId,
        content,
        mediaUrl,
        mediaType,
        reply,
        clientId,
      });
    },
    [
      activeConversation,
      token,
      draft,
      attachment,
      replyTarget,
      setDraft,
      setAttachment,
      setReplyTarget,
      setComposerEmojiOpen,
      setChatError,
      notifyTyping,
      sendMessage,
    ]
  );

  /* ---------- Group handlers ---------- */
  const handleGroupCreated = useCallback(
    (conversation) => {
      setCreateGroupOpen(false);
      const nextConversation = {
        ...conversation,
        lastMessage: conversation.lastMessage ?? null,
        unreadCount: conversation.unreadCount ?? 0,
      };
      setConversations((current) => [
        nextConversation,
        ...current.filter((entry) => entry.id !== nextConversation.id),
      ]);
      setSidebarTab(SIDEBAR_TABS.CHATS);
      handleOpenConversation(nextConversation);
    },
    [setConversations, handleOpenConversation]
  );

  const handleGroupChanged = useCallback(
    async (conversationId) => {
      await loadGroupDetails(conversationId);
      await loadConversations();
    },
    [loadGroupDetails, loadConversations]
  );

  const handleGroupRemoved = useCallback(async () => {
    const removedId = activeConversationRef.current?.id ?? null;
    invalidateGroupRequests();
    setGroupPanelOpen(false);
    resetForConversation();
    setActiveConversation(null);
    setGroupDetails(null);
    setMessages([]);
    setHasMore(false);
    setNextCursor(null);
    if (removedId) {
      setConversations((current) =>
        current.filter((conversation) => conversation.id !== removedId)
      );
    }
    // Land on the next available chat (first in the list) instead of an empty
    // panel after leaving or deleting a group.
    navigate("/discuss", { replace: true, state: null });
    await loadConversations();
  }, [
    activeConversationRef,
    invalidateGroupRequests,
    setGroupPanelOpen,
    resetForConversation,
    setActiveConversation,
    setGroupDetails,
    setMessages,
    setHasMore,
    setNextCursor,
    setConversations,
    navigate,
    loadConversations,
  ]);

  /* ---------- Guards ---------- */
  if (authLoading) {
    return (
      <>
        <Header />
        <main className="discuss-guest-page">
          <PageLoader label="Loading Discuss…" />
        </main>
      </>
    );
  }

  if (!token) {
    return (
      <>
        <Header />
        <GuestView />
      </>
    );
  }

  return (
    <>
      <Header hideOnScroll={active} />
      <main className="discuss-main">
        <div className="discuss-workspace">
          <DiscussSidebar
            hasActiveChat={Boolean(activeConversation)}
            wsStatus={wsStatus}
            search={sidebarSearch}
            onSearchChange={setSidebarSearch}
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            onNewGroup={handleNewGroup}
            listError={listError}
            peopleFilter={peopleFilter}
            onPeopleFilterChange={setPeopleFilter}
            conversations={conversations}
            visibleConversations={visibleConversations}
            loadingConversations={loadingConversations}
            contacts={contacts}
            visibleContacts={visibleContacts}
            loadingContacts={loadingContacts}
            accountId={accountId}
            activeConversationId={activeConversation?.id ?? null}
            onOpenConversation={handleOpenConversation}
            onStartConversation={handleStartConversation}
            onFindPeople={handleFindPeople}
            onlineIds={onlineIds}
          />

          <ChatPanel
            chat={chat}
            composer={composer}
            chatInfo={chatInfo}
            accountId={accountId}
            wsStatus={wsStatus}
            contacts={contacts}
            otherOnline={otherOnline}
            initializing={
              !activeConversation &&
              !listOnly &&
              Boolean(token) &&
              (loadingConversations ||
                (conversations.length > 0 && loadedToken === token))
            }
            onStartConversation={handleStartConversation}
            onBack={handleCloseConversation}
            onSend={handleSend}
            onReply={handleReply}
            onOpenImage={setLightboxImage}
            onOpenGroup={handleOpenGroupPanel}
            onDeleteConversation={handleDeleteConversation}
          />
        </div>
      </main>

      {groupPanelOpen && isGroupConversation && (
        activeGroupDetails ? (
          <GroupPanel
            group={activeGroupDetails}
            accountId={accountId}
            token={token}
            contacts={contacts}
            onClose={handleCloseGroupPanel}
            onChanged={() =>
              activeConversationRef.current &&
              handleGroupChanged(activeConversationRef.current.id)
            }
            onRemoved={handleGroupRemoved}
          />
        ) : (
          <ModalShell
            label="Group details"
            className="discuss-group-panel"
            onClose={handleCloseGroupPanel}
          >
            <header className="discuss-modal-head">
              <h2>Group info</h2>
              <button
                type="button"
                className="discuss-modal-close"
                onClick={handleCloseGroupPanel}
                aria-label="Close group info"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            {groupPanelLoading ? (
              <p className="muted">Loading group…</p>
            ) : (
              <>
                <p className="alert alert-error" role="alert">
                  {groupPanelError || "Couldn't load group details."}
                </p>
                <div className="discuss-modal-footer">
                  <button
                    type="button"
                    className="discuss-mini-btn primary"
                    onClick={handleOpenGroupPanel}
                  >
                    Try again
                  </button>
                </div>
              </>
            )}
          </ModalShell>
        )
      )}

      {createGroupOpen && (
        <NewGroupModal
          contacts={contacts}
          token={token}
          onClose={() => setCreateGroupOpen(false)}
          onCreated={handleGroupCreated}
        />
      )}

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
