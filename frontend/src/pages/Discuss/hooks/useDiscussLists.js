import { useCallback, useEffect, useRef, useState } from "react";
import { discussApi } from "../../../api/discuss.js";

/**
 * Loads and owns the sidebar data: conversations and contacts, plus the
 * unread badge count shared with the bottom navigation.
 */
export default function useDiscussLists({ token, sendSocket }) {
  const [contacts, setContacts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [listError, setListError] = useState("");
  const [loadedToken, setLoadedToken] = useState(null);

  const conversationsRef = useRef([]);
  const hasLoadedConversationsRef = useRef(false);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const loadConversations = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getConversations(token, signal);
        const next = Array.isArray(data?.conversations)
          ? data.conversations
          : [];
        conversationsRef.current = next;
        setConversations(next);
        setLoadedToken(token);
        hasLoadedConversationsRef.current = true;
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
    if (!hasLoadedConversationsRef.current) return;
    const count = conversations.reduce(
      (sum, conversation) => sum + (Number(conversation.unreadCount) || 0),
      0
    );
    window.dispatchEvent(
      new CustomEvent("anyblog:discuss-unread", { detail: { count } })
    );
  }, [conversations]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();

    // Clear the previous account's lists so another signed-in user never sees
    // stale conversations while the fresh page is loading.
    hasLoadedConversationsRef.current = false;
    conversationsRef.current = [];
    setConversations([]);
    setContacts([]);
    setLoadedToken(null);
    setListError("");
    setLoadingConversations(true);
    setLoadingContacts(true);

    loadConversations(controller.signal).finally(() => {
      if (!controller.signal.aborted) setLoadingConversations(false);
    });
    loadContacts(controller.signal).finally(() => {
      if (!controller.signal.aborted) setLoadingContacts(false);
    });
    return () => controller.abort();
  }, [token, loadContacts, loadConversations]);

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
      conversationsRef.current = conversationsRef.current.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, unreadCount: 0 }
          : conversation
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

  return {
    contacts,
    setContacts,
    conversations,
    setConversations,
    conversationsRef,
    loadingConversations,
    loadingContacts,
    loadedToken,
    listError,
    setListError,
    loadConversations,
    loadContacts,
    markConversationRead,
  };
}
