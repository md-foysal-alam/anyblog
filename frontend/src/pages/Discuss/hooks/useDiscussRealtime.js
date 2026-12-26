import { useCallback, useEffect, useRef } from "react";

/**
 * Translates inbound real-time frames into state updates on the lists and
 * chat hooks. Assigns the handlers onto the socket hook's refs so the socket
 * lifecycle stays independent of render identity.
 */
export default function useDiscussRealtime({
  accountId,
  active = true,
  activeRouteConversationId = null,
  lists,
  chat,
  onMeetingStarted,
  onEventRef,
  onReconnectRef,
}) {
  const {
    conversationsRef,
    setConversations,
    loadConversations,
    markConversationRead,
  } = lists;
  const {
    activeConversationRef,
    setActiveConversation,
    setGroupDetails,
    setGroupPanelOpen,
    setMessages,
    setHasMore,
    setNextCursor,
    setChatError,
    setTypingUserId,
    invalidateGroupRequests,
    applyReactionMessage,
    loadGroupDetails,
    setEditingId,
    setReplyTarget,
    setActiveMenuId,
    setReactionPickerId,
    stickToBottomRef,
    refreshActiveMessages,
    markSendResolved,
  } = chat;

  const typingResetRef = useRef(null);
  const groupReceiptReloadRef = useRef(null);
  const discussVisibleRef = useRef(active);
  const activeRouteConversationIdRef = useRef(activeRouteConversationId);

  useEffect(() => {
    discussVisibleRef.current = active;
  }, [active]);

  useEffect(() => {
    activeRouteConversationIdRef.current = activeRouteConversationId;
  }, [activeRouteConversationId]);

  useEffect(
    () => () => {
      if (typingResetRef.current) clearTimeout(typingResetRef.current);
      if (groupReceiptReloadRef.current) {
        clearTimeout(groupReceiptReloadRef.current);
      }
    },
    []
  );

  const handleReconnect = useCallback(() => {
    loadConversations();
    refreshActiveMessages();
  }, [loadConversations, refreshActiveMessages]);

  const handleSocketEvent = useCallback(
    (payload) => {
      const { type, data } = payload ?? {};
      if (type === "room:access_revoked") {
        const roomId = payload?.roomId || data?.roomId;
        if (roomId && activeConversationRef.current?.id === roomId) {
          invalidateGroupRequests();
          setActiveConversation(null);
          setGroupDetails(null);
          setGroupPanelOpen(false);
          setActiveMenuId(null);
          setReactionPickerId(null);
          setMessages([]);
          setHasMore(false);
          setNextCursor(null);
          setChatError("Your access to this group room was revoked.");
        }
        loadConversations();
        return;
      }
      if (!type) return;

      if (type === "message:new" && data) {
        // A server echo confirms the optimistic message; cancel REST recovery.
        if (data.clientId) markSendResolved(data.clientId);
        const activeId = activeConversationRef.current?.id ?? null;
        const isActive = data.conversationId === activeId;
        // The workspace stays mounted while other pages are open, so only
        // treat a conversation as read when Discuss is actually on screen
        // and the browser tab is visible.
        const pageVisible =
          typeof document === "undefined" ||
          document.visibilityState !== "hidden";
        const isViewing =
          isActive &&
          discussVisibleRef.current &&
          pageVisible &&
          activeRouteConversationIdRef.current === data.conversationId;
        // If the reader has scrolled up to older history, a new message is
        // unseen: keep it unread and let the "New messages" pill handle the
        // catch-up instead of silently clearing the badge.
        const isReading = isViewing && stickToBottomRef.current !== false;
        const isMine = data.senderId === accountId;

        const knownConversation = conversationsRef.current.some(
          (conversation) => conversation.id === data.conversationId
        );
        if (!knownConversation) {
          loadConversations();
        } else {
          setConversations((current) => {
            const existing = current.find(
              (conversation) => conversation.id === data.conversationId
            );
            if (!existing) return current;

            const updated = {
              ...existing,
              lastMessage: data,
              lastMessageAt: data.createdAt,
              unreadCount:
                data.senderId === accountId || isReading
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
        }

        if (isActive) {
          setMessages((current) => {
            const pendingIndex = data.clientId
              ? current.findIndex(
                  (message) => message.clientId === data.clientId
                )
              : -1;
            if (pendingIndex !== -1) {
              const next = [...current];
              next[pendingIndex] = {
                ...current[pendingIndex],
                ...data,
                pending: false,
                failed: false,
              };
              return next;
            }
            if (current.some((message) => message.id === data.id)) {
              return current;
            }
            return [...current, data];
          });

          if (isViewing && !isMine) {
            setTypingUserId((current) =>
              current === data.senderId ? null : current
            );
          }
          if (isReading && !isMine) {
            markConversationRead(data.conversationId);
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
          setActiveMenuId((current) =>
            current === data.id ? null : current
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

        const targetConversation = conversationsRef.current.find(
          (conversation) => conversation.id === data.conversationId
        );

        // Group receipts are per-member cursors: refresh the active group's
        // newest page so seenByCount/readByAll recalculate after a read.
        // Their conversation summaries intentionally do not use readAt.
        const isGroupRead =
          targetConversation?.type === "group" ||
          (activeConversationRef.current?.type === "group" &&
            activeConversationRef.current?.id === data.conversationId);
        if (isGroupRead) {
          if (activeConversationRef.current?.id === data.conversationId) {
            refreshActiveMessages();
          }
          // When our group message is still moving towards "seen", reload the
          // sidebar summaries (coalesced) so the list tick can update.
          const last = targetConversation?.lastMessage;
          const readCursorMs = Date.parse(data.readAt ?? "");
          const lastCreatedMs = Date.parse(last?.createdAt ?? "");
          if (
            targetConversation?.type === "group" &&
            last?.senderId === accountId &&
            !last.readByAll &&
            Number.isFinite(readCursorMs) &&
            Number.isFinite(lastCreatedMs) &&
            readCursorMs >= lastCreatedMs
          ) {
            if (groupReceiptReloadRef.current) {
              clearTimeout(groupReceiptReloadRef.current);
            }
            groupReceiptReloadRef.current = setTimeout(() => {
              groupReceiptReloadRef.current = null;
              loadConversations();
            }, 600);
          }
          return;
        }

        const readAtMs = Date.parse(data.readAt ?? "");
        if (!Number.isFinite(readAtMs)) return;
        const wasReadByCursor = (createdAt) => {
          const createdAtMs = Date.parse(createdAt ?? "");
          return Number.isFinite(createdAtMs) && createdAtMs <= readAtMs;
        };

        setConversations((current) =>
          current.map((conversation) => {
            if (conversation.id !== data.conversationId) return conversation;
            const last = conversation.lastMessage;
            if (
              last?.senderId === accountId &&
              !last.readAt &&
              wasReadByCursor(last.createdAt)
            ) {
              return {
                ...conversation,
                lastMessage: {
                  ...last,
                  readAt: data.readAt,
                  deliveredAt: last.deliveredAt ?? data.readAt,
                },
              };
            }
            return conversation;
          })
        );

        if (activeConversationRef.current?.id === data.conversationId) {
          setMessages((current) =>
            current.map((message) =>
              message.senderId === accountId &&
              !message.readAt &&
              wasReadByCursor(message.createdAt)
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

      if (
        type === "conversation:new" ||
        type === "conversation:updated" ||
        type === "conversation:removed"
      ) {
        const conversationId = data?.conversationId;
        const active = activeConversationRef.current;

        if (type === "conversation:removed") {
          if (conversationId) {
            setConversations((current) =>
              current.filter((conversation) => conversation.id !== conversationId)
            );
          }
          if (conversationId && active?.id === conversationId) {
            invalidateGroupRequests();
            setActiveConversation(null);
            setGroupDetails(null);
            setGroupPanelOpen(false);
            setActiveMenuId(null);
            setReactionPickerId(null);
            setMessages([]);
            setHasMore(false);
            setNextCursor(null);
            setChatError("");
          }
          loadConversations();
          return;
        }

        loadConversations();
        if (
          type === "conversation:updated" &&
          conversationId &&
          active?.id === conversationId &&
          active?.type === "group"
        ) {
          loadGroupDetails(conversationId);
        }
        return;
      }

      if (type === "typing" && data) {
        if (data.userId === accountId) return;
        if (!discussVisibleRef.current) return;
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "hidden"
        ) {
          return;
        }
        if (activeConversationRef.current?.id !== data.conversationId) return;

        if (data.isTyping) {
          setTypingUserId(data.userId);
          if (typingResetRef.current) clearTimeout(typingResetRef.current);
          typingResetRef.current = setTimeout(
            () => setTypingUserId(null),
            4000
          );
        } else {
          setTypingUserId((current) =>
            current === data.userId ? null : current
          );
        }
        return;
      }

      if (type === "meeting:started" && data) {
        onMeetingStarted?.(data);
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
        // Edit/delete/reaction are applied optimistically before the socket
        // answers; if the server rejects them, reload the real message state.
        const isMutationRejection =
          payload.event === "message:edit" ||
          payload.event === "message:delete" ||
          payload.event === "message:react";
        if (
          isMutationRejection &&
          payload.conversationId &&
          activeConversationRef.current?.id === payload.conversationId
        ) {
          refreshActiveMessages();
        }
        if (payload.clientId) {
          // The server rejected this send; don't let REST recovery retry it.
          markSendResolved(payload.clientId);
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
      conversationsRef,
      setConversations,
      loadConversations,
      markConversationRead,
      activeConversationRef,
      setActiveConversation,
      setGroupDetails,
      setGroupPanelOpen,
      setMessages,
      setHasMore,
      setNextCursor,
      setChatError,
      setTypingUserId,
      invalidateGroupRequests,
      applyReactionMessage,
      loadGroupDetails,
      setEditingId,
      setReplyTarget,
      setActiveMenuId,
      setReactionPickerId,
      stickToBottomRef,
      refreshActiveMessages,
      markSendResolved,
      onMeetingStarted,
    ]
  );

  useEffect(() => {
    onEventRef.current = handleSocketEvent;
  }, [handleSocketEvent, onEventRef]);

  useEffect(() => {
    onReconnectRef.current = handleReconnect;
  }, [handleReconnect, onReconnectRef]);
}
