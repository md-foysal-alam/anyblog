import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef
} from "react";
import { api } from "../api/auth.js";
import { logger } from "../utils/logger.js";

const AuthContext = createContext(null);
const TOKEN_KEY = "anyblog_token";
const EMPTY_STATS = { totalPosts: 0, publishedPosts: 0, draftPosts: 0 };

const readStoredToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken);
  const [account, setAccount] = useState(null);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [myPosts, setMyPosts] = useState([]);
  // Guests don't need an account request, so don't block them on a splash.
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()));
  const [loadError, setLoadError] = useState(null);
  const requestIdRef = useRef(0);

  const clearSession = useCallback(() => {
    requestIdRef.current += 1;
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Ignore storage failures; the in-memory session is still cleared.
    }
    setToken(null);
    setAccount(null);
    setStats(EMPTY_STATS);
    setMyPosts([]);
    setLoadError(null);
  }, []);

  const loadUser = useCallback(async (authToken) => {
    if (!authToken) return null;

    const requestId = ++requestIdRef.current;
    try {
      const res = await api.me(authToken);
      if (requestId !== requestIdRef.current) return null;

      setAccount(res.data.account);
      setStats(res.data.stats);
      setMyPosts(res.data.posts);
      setLoadError(null);
      return res.data;
    } catch (err) {
      if (requestId !== requestIdRef.current) return null;

      logger.error("Auth load failed:", err.message);
      if (err.status === 401) {
        clearSession();
      } else {
        setLoadError(err.message || "Couldn't load your account.");
      }
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setAccount(null);
      setStats(EMPTY_STATS);
      setMyPosts([]);
      setLoadError(null);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    loadUser(token).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [token, loadUser]);

  const signIn = useCallback((newToken, accountData) => {
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
    } catch {
      // The session still works for this tab if storage is unavailable.
    }
    setToken(newToken);
    if (accountData) setAccount(accountData);
  }, []);

  const signOut = useCallback(async () => {
    try {
      if (token) await api.logout(token);
    } catch {
      /* ignore */
    }
    clearSession();
  }, [token, clearSession]);

  const refreshAccount = useCallback(
    () => (token ? loadUser(token) : Promise.resolve(null)),
    [loadUser, token]
  );

  const value = useMemo(
    () => ({
      token,
      account,
      stats,
      myPosts,
      loading,
      loadError,
      signIn,
      signOut,
      refreshAccount
    }),
    [
      token,
      account,
      stats,
      myPosts,
      loading,
      loadError,
      signIn,
      signOut,
      refreshAccount
    ]
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
