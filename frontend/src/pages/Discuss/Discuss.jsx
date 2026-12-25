import { useCallback, useEffect, useMemo, useState } from "react";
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
import MeetingModal from "./components/MeetingModal.jsx";
import MeetingInviteToast from "./components/MeetingInviteToast.jsx";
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

  const [sidebarTab, setSidebarTab] = useState(SIDEBAR_TABS.CHATS);
  const [peopleFilter, setPeopleFilter] = useState("all");
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [groupPanelLoading, setGroupPanelLoading] = useState(false);
  const [groupPanelError, setGroupPanelError] = useState("");
  const [meetingModal, setMeetingModal] = useState(null);
  const [incomingMeeting, setIncomingMeeting] = useState(null);
  const [meetingBusy, setMeetingBusy] = useState(false);

  const handleMeetingStarted = useCallback(
    (meeting) => {
      if (!meeting || !meeting.url) return;
      if (meeting.startedBy === accountId) return;
      setIncomingMeeting(meeting);
    },
    [accountId]
  );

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
    activeRouteConversationId,
    lists,
    chat,
    onMeetingStarted: handleMeetingStarted,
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
    // Only a conversation selected in the URL is actually on screen. This
    // prevents a chat kept warm in the background workspace from being marked
    // read when the user lands on the /discuss placeholder instead.
    if (!active || !token || !activeRouteConversationId) return undefined;

    const markActiveIfVisible = () => {
      if (document.visibilityState === "hidden") return;
      const id = activeConversationRef.current?.id;
      if (id && id === activeRouteConversationId) {
        markConversationRead(id);
      }
    };

    markActiveIfVisible();
    document.addEventListener("visibilitychange", markActiveIfVisible);
    return () =>
      document.removeEventListener("visibilitychange", markActiveIfVisible);
  }, [
    active,
    token,
    activeRouteConversationId,
    markConversationRead,
    activeConversationRef,
  ]);

  /* ---------- Pause transient UI when navigating away from Discuss ---------- */
  useEffect(() => {
    if (active) return;
    const pauseTransientUi = async () => {
      await Promise.resolve();
      cancelRecording();
      setComposerEmojiOpen(false);
      setReactionPickerId(null);
      setLightboxImage(null);
      setCreateGroupOpen(false);
      setGroupPanelOpen(false);
    };
    pauseTransientUi();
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
    cancelRecording();
    closeConversation();
    setGroupPanelLoading(false);
    setGroupPanelError("");
    navigate("/discuss", { replace: true });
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
    let cancelled = false;
    const syncRouteConversation = async () => {
      await Promise.resolve();
      if (cancelled) return;
      // While another page is open the keep-alive workspace must not react to
      // route changes; it resumes syncing as soon as Discuss is active again.
      if (!active) return;
      if (!token || loadingConversations || loadedToken !== token) return;

      if (activeRouteConversationId) {
        if (activeConversation?.id === activeRouteConversationId) return;
        const conversation = conversations.find(
          (entry) => entry.id === activeRouteConversationId
        );
        if (conversation) {
          activateConversation(conversation);
        } else {
          navigate("/discuss", { replace: true });
        }
        return;
      }

      // "/discuss" is the no-selection state: show the placeholder panel and
      // clear any conversation kept warm in the background workspace.
      if (activeConversation) {
        closeConversation();
      }
    };
    syncRouteConversation();
    return () => {
      cancelled = true;
    };
  }, [
    active,
    token,
    loadingConversations,
    loadedToken,
    activeRouteConversationId,
    activeConversation,
    conversations,
    activateConversation,
    closeConversation,
    navigate,
  ]);

  /* ---------- Close the active chat with Escape ---------- */
  useEffect(() => {
    if (!active || !token) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Dialogs, the media lightbox and pickers own Escape while they are open.
      if (createGroupOpen || groupPanelOpen || lightboxImage) return;
      if (reactionPickerId || composerEmojiOpen) return;
      if (!activeConversationRef.current) return;
      event.preventDefault();
      handleCloseConversation();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    active,
    token,
    createGroupOpen,
    groupPanelOpen,
    lightboxImage,
    reactionPickerId,
    composerEmojiOpen,
    activeConversationRef,
    handleCloseConversation,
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

  const handleStartMeeting = useCallback(async () => {
    const conversation = activeConversationRef.current;
    if (!conversation || !token || meetingBusy) return;
    setMeetingBusy(true);
    setChatError("");
    try {
      const data = await discussApi.startMeeting(conversation.id, token);
      const meeting = data?.meeting;
      if (!meeting) throw new Error("Couldn't start the meeting.");
      setIncomingMeeting((current) =>
        current?.conversationId === conversation.id ? null : current
      );
      setMeetingModal(meeting);
      refreshActiveMessages();
    } catch (err) {
      setChatError(err.message || "Couldn't start the meeting.");
    } finally {
      setMeetingBusy(false);
    }
  }, [
    token,
    meetingBusy,
    setChatError,
    refreshActiveMessages,
    activeConversationRef,
  ]);

  const handleJoinIncomingMeeting = useCallback(() => {
    const url = incomingMeeting?.url;
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    setIncomingMeeting(null);
  }, [incomingMeeting]);

  const handleOpenIncomingMeetingChat = useCallback(() => {
    const conversationId = incomingMeeting?.conversationId;
    setIncomingMeeting(null);
    if (!conversationId) return;
    const conversation = conversations.find(
      (entry) => entry.id === conversationId
    );
    if (conversation) {
      handleOpenConversation(conversation);
    } else {
      loadConversations();
    }
  }, [incomingMeeting, conversations, handleOpenConversation, loadConversations]);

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
    // Return to the no-selection placeholder after leaving or deleting a group.
    navigate("/discuss", { replace: true });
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

  /* ---------- Incoming meeting metadata ---------- */
  const incomingMeetingConversation = incomingMeeting
    ? conversations.find(
        (entry) => entry.id === incomingMeeting.conversationId
      )
    : null;
  const incomingMeetingStarterName = (() => {
    if (!incomingMeeting) return "";
    if (incomingMeeting.startedBy === accountId) return "You";
    const member = activeGroupDetails?.members?.find(
      (entry) => entry.id === incomingMeeting.startedBy
    );
    if (member) return displayNameOf(member);
    if (
      incomingMeetingConversation?.otherUser?.id === incomingMeeting.startedBy
    ) {
      return displayNameOf(incomingMeetingConversation.otherUser);
    }
    return "Someone";
  })();
  const incomingMeetingConversationName = incomingMeetingConversation
    ? incomingMeetingConversation.type === "group"
      ? incomingMeetingConversation.name || "Group"
      : displayNameOf(incomingMeetingConversation.otherUser)
    : "";

  const meetingConversation = meetingModal
    ? conversations.find((entry) => entry.id === meetingModal.conversationId)
    : null;
  const meetingChatName =
    activeConversation && activeConversation.id === meetingModal?.conversationId
      ? chatName
      : meetingConversation?.type === "group"
        ? meetingConversation.name || "Group"
        : meetingConversation?.otherUser
          ? displayNameOf(meetingConversation.otherUser)
          : "";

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
            onStartConversation={handleStartConversation}
            onBack={handleCloseConversation}
            onSend={handleSend}
            onReply={handleReply}
            onOpenImage={setLightboxImage}
            onOpenGroup={handleOpenGroupPanel}
            onDeleteConversation={handleDeleteConversation}
            onStartMeeting={handleStartMeeting}
            meetingBusy={meetingBusy}
          />

          {incomingMeeting && (
            <MeetingInviteToast
              meeting={incomingMeeting}
              starterName={incomingMeetingStarterName}
              conversationName={incomingMeetingConversationName}
              isCurrentConversation={
                incomingMeeting.conversationId === activeConversation?.id
              }
              onJoin={handleJoinIncomingMeeting}
              onOpenConversation={handleOpenIncomingMeetingChat}
              onDismiss={() => setIncomingMeeting(null)}
            />
          )}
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

      {meetingModal && (
        <MeetingModal
          meeting={meetingModal}
          chatName={meetingChatName}
          onClose={() => setMeetingModal(null)}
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
