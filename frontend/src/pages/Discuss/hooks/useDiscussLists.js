import { useCallback, useEffect, useRef, useState } from "react";
import { discussApi } from "../../../api/discuss.js";

/**
 * Loads and owns the sidebar data: conversations and contacts, plus the
 * unread badge count shared with the bottom navigation.
 *
 * Data is bootstrapped in a single request, kept in memory for the lifetime
 * of the tab, and mirrored into sessionStorage so a full reload paints the
 * last known lists instantly while fresh data arrives in the background.
 */
const memoryCache = new Map();
const STORAGE_PREFIX = "anyblog:discuss-cache:v1:";

const storageKey = (accountId) => `${STORAGE_PREFIX}${accountId}`;

const readStoredCache = (accountId) => {
  if (!accountId) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(accountId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      conversations: Array.isArray(parsed.conversations)
        ? parsed.conversations
        : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
    };
  } catch {
    return null;
  }
};

const writeStoredCache = (accountId, entry) => {
  if (!accountId) return;
  try {
    window.sessionStorage.setItem(storageKey(accountId), JSON.stringify(entry));
  } catch {
    /* storage may be full or disabled; in-memory cache still works */
  }
};

export default function useDiscussLists({ token, sendSocket, accountId }) {
  const initialMemory = token ? memoryCache.get(token) : null;
  const [contacts, setContacts] = useState(initialMemory?.contacts ?? []);
  const [conversations, setConversations] = useState(
    initialMemory?.conversations ?? []
  );
  const [loadingConversations, setLoadingConversations] = useState(
    !initialMemory
  );
  const [loadingContacts, setLoadingContacts] = useState(!initialMemory);
  const [listError, setListError] = useState("");
  const [loadedToken, setLoadedToken] = useState(initialMemory ? token : null);

  const conversationsRef = useRef(initialMemory?.conversations ?? []);
  const contactsRef = useRef(initialMemory?.contacts ?? []);
  const hasLoadedConversationsRef = useRef(Boolean(initialMemory));
  const previousTokenRef = useRef(null);
  const accountIdRef = useRef(accountId ?? null);

  useEffect(() => {
    accountIdRef.current = accountId ?? null;
  }, [accountId]);

  const persistCache = useCallback(
    (nextConversations, nextContacts) => {
      if (!token) return;
      memoryCache.set(token, {
        conversations: nextConversations,
        contacts: nextContacts,
      });
      writeStoredCache(accountIdRef.current, {
        conversations: nextConversations,
        contacts: nextContacts,
      });
    },
    [token]
  );

  const applyCachedLists = useCallback(
    (cachedConversations, cachedContacts, cachedToken) => {
      const nextConversations = Array.isArray(cachedConversations)
        ? cachedConversations
        : [];
      const nextContacts = Array.isArray(cachedContacts) ? cachedContacts : [];
      conversationsRef.current = nextConversations;
      contactsRef.current = nextContacts;
      hasLoadedConversationsRef.current = true;
      setConversations(nextConversations);
      setContacts(nextContacts);
      setLoadedToken(cachedToken);
      setListError("");
      setLoadingConversations(false);
      setLoadingContacts(false);
    },
    []
  );

  const loadContacts = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getContacts(token, signal);
        const next = Array.isArray(data?.contacts) ? data.contacts : [];
        contactsRef.current = next;
        setContacts(next);
        persistCache(conversationsRef.current, next);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setListError(err.message || "Couldn't load your followers.");
      }
    },
    [token, persistCache]
  );

  const loadConversations = useCallback(
    async (signal) => {
      if (!token) return;
      try {
        const data = await discussApi.getConversations(token, signal);
        const next = Array.isArray(data?.conversations)
          ? data.conversations
          : [];
        conversationsRef.current = next;
        hasLoadedConversationsRef.current = true;
        setConversations(next);
        setLoadedToken(token);
        // Keep contacts fresh on every conversation reload so a follow/unfollow
        // made elsewhere in the app is reflected in Discuss without a reload.
        await loadContacts(signal);
        persistCache(next, contactsRef.current);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setListError(err.message || "Couldn't load conversations.");
      }
    },
    [token, persistCache, loadContacts]
  );

  // Reset / hydrate when the signed-in session changes.
  useEffect(() => {
    const syncSession = async () => {
      await Promise.resolve();
      if (!token) {
        previousTokenRef.current = null;
        hasLoadedConversationsRef.current = false;
        conversationsRef.current = [];
        contactsRef.current = [];
        setConversations([]);
        setContacts([]);
        setLoadedToken(null);
        setListError("");
        setLoadingConversations(false);
        setLoadingContacts(false);
        return;
      }

      if (previousTokenRef.current === token) return;
      previousTokenRef.current = token;

      const memory = memoryCache.get(token);
      if (memory) {
        applyCachedLists(memory.conversations, memory.contacts, token);
        return;
      }

      const stored = readStoredCache(accountIdRef.current);
      if (stored) {
        memoryCache.set(token, stored);
        applyCachedLists(stored.conversations, stored.contacts, token);
        return;
      }

      hasLoadedConversationsRef.current = false;
      conversationsRef.current = [];
      contactsRef.current = [];
      setConversations([]);
      setContacts([]);
      setLoadedToken(null);
      setListError("");
      setLoadingConversations(true);
      setLoadingContacts(true);
    };

    syncSession();
  }, [token, applyCachedLists]);

  // If the account id arrives after the token (auth bootstrap), hydrate the
  // sessionStorage snapshot once so the first paint is still instant.
  useEffect(() => {
    const hydrate = async () => {
      await Promise.resolve();
      if (!token || !accountId) return;
      if (hasLoadedConversationsRef.current) return;
      const stored = readStoredCache(accountId);
      if (!stored) return;
      memoryCache.set(token, stored);
      applyCachedLists(stored.conversations, stored.contacts, token);
    };

    hydrate();
  }, [token, accountId, applyCachedLists]);

  // One-shot bootstrap fetch for both lists.
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const data = await discussApi.getBootstrap(token, controller.signal);
        if (cancelled) return;
        const nextConversations = Array.isArray(data?.conversations)
          ? data.conversations
          : [];
        const nextContacts = Array.isArray(data?.contacts) ? data.contacts : [];
        conversationsRef.current = nextConversations;
        contactsRef.current = nextContacts;
        hasLoadedConversationsRef.current = true;
        setConversations(nextConversations);
        setContacts(nextContacts);
        setLoadedToken(token);
        setListError("");
        persistCache(nextConversations, nextContacts);
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (!cancelled) {
          setListError(err.message || "Couldn't load conversations.");
        }
      } finally {
        if (!cancelled) {
          setLoadingConversations(false);
          setLoadingContacts(false);
        }
      }
    };

    bootstrap();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [token, persistCache]);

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

  const markConversationRead = useCallback(
    (conversationId) => {
      if (!token || !conversationId) return;
      // Never mark a chat as seen while the browser tab is in the background;
      // the visibility listener will mark it once the user returns.
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }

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
