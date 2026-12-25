import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Film,
  LoaderCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import { reelsApi } from "../../api/reels.js";
import ReelCard from "./components/ReelCard.jsx";
import ReportModal from "../../Components/ReportModal.jsx";
import ReelCommentsDrawer from "./components/ReelCommentsDrawer.jsx";
import ReelComposerModal from "./components/ReelComposerModal.jsx";
import ReelEditModal from "./components/ReelEditModal.jsx";
import { prefersReducedMotion } from "./reelUtils.js";
import "./Reels.css";

const PAGE_SIZE = 6;

const SORTS = [
  { value: "for you", label: "For you" },
  { value: "following", label: "Following" },
  { value: "new", label: "New" },
  { value: "top", label: "Top" },
];

export default function Reels() {
  const { account, token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { reelId: deepLinkReelId } = useParams();

  usePageMeta({
    title: "Reels",
    description: "Watch and share short videos on anyBlog Reels.",
    path: "/reels",
  });

  const [sort, setSort] = useState("for you");
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [activeId, setActiveId] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingReel, setEditingReel] = useState(null);
  const [commentReel, setCommentReel] = useState(null);
  const [reportReel, setReportReel] = useState(null);
  const [toast, setToast] = useState(null);

  const scrollRef = useRef(null);
  const requestIdRef = useRef(0);
  const viewedIdsRef = useRef(new Set());
  const busyRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const deepLinkHandledRef = useRef("");
  const activeIdRef = useRef("");

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const goToAdjacent = useCallback((direction) => {
    const root = scrollRef.current;
    if (!root) return;
    const cards = Array.from(root.querySelectorAll(".reel-card"));
    if (!cards.length) return;
    const currentIndex = cards.findIndex(
      (card) => card.dataset.reelId === String(activeIdRef.current)
    );
    const baseIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = Math.min(
      cards.length - 1,
      Math.max(0, baseIndex + direction)
    );
    if (nextIndex === baseIndex) return;
    const target = cards[nextIndex];
    const rootRect = root.getBoundingClientRect();
    const targetTop =
      target.getBoundingClientRect().top - rootRect.top + root.scrollTop;
    root.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  const showToast = useCallback((message) => {
    setToast({ message, id: Date.now() });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimerRef.current);
    },
    []
  );

  const needAuth = useCallback(() => {
    navigate("/signin", {
      state: { from: `${location.pathname}${location.search}` },
    });
  }, [location.pathname, location.search, navigate]);

  const updateReelInList = useCallback((reelId, patch) => {
    setReels((current) =>
      current.map((item) =>
        String(item.id) === String(reelId) ? { ...item, ...patch } : item
      )
    );
    setCommentReel((current) =>
      current && String(current.id) === String(reelId)
        ? { ...current, ...patch }
        : current
    );
  }, []);

  const loadFirstPage = useCallback(
    async (sortValue, targetId = "") => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      setError("");
      try {
        const res = await reelsApi.list(token, {
          limit: PAGE_SIZE,
          sort: sortValue,
        });
        if (requestId !== requestIdRef.current) return;
        const data = res?.data ?? res;
        let list = Array.isArray(data?.reels) ? data.reels : [];

        if (targetId && !list.some((item) => String(item.id) === String(targetId))) {
          try {
            const single = await reelsApi.get(targetId, token);
            const reel = single?.data?.reel ?? single?.reel;
            if (reel?.id) list = [reel, ...list];
          } catch {
            /* deep-linked reel may be private or deleted */
          }
        }

        setReels(list);
        setHasMore(Boolean(data?.hasMore));
        setNextCursor(data?.nextCursor ?? null);
        const targetFound =
          Boolean(targetId) &&
          list.some((item) => String(item.id) === String(targetId));
        deepLinkHandledRef.current = targetFound ? String(targetId) : "";
        setActiveId(
          targetFound
            ? String(targetId)
            : list[0]?.id
              ? String(list[0].id)
              : ""
        );
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setReels([]);
        setError(err?.message || "Couldn't load reels.");
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    deepLinkHandledRef.current = "";
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFirstPage(sort, deepLinkReelId || "");
    });
    return () => {
      active = false;
    };
    // deepLinkReelId is intentionally only read when the sort/token changes;
    // navigating between active reels must not reload the whole feed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, token, loadFirstPage]);

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || !hasMore || !nextCursor) return;
    const requestId = requestIdRef.current;
    setLoadingMore(true);
    try {
      const res = await reelsApi.list(token, {
        limit: PAGE_SIZE,
        sort,
        cursor: nextCursor,
      });
      if (requestId !== requestIdRef.current) return;
      const data = res?.data ?? res;
      const incoming = Array.isArray(data?.reels) ? data.reels : [];
      setReels((current) => {
        const seen = new Set(current.map((item) => String(item.id)));
        return [
          ...current,
          ...incoming.filter((item) => !seen.has(String(item.id))),
        ];
      });
      setHasMore(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
    } catch (err) {
      showToast(err?.message || "Couldn't load more reels.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loading, loadingMore, nextCursor, showToast, sort, token]);

  // Smooth one-gesture navigation for mouse wheels on desktop.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return undefined;
    let delta = 0;
    let lastNav = 0;
    let resetTimer = null;

    const onWheel = (event) => {
      if (event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      event.preventDefault();
      const now = performance.now();
      if (now - lastNav < 620) {
        delta = 0;
        return;
      }
      delta += event.deltaY;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        delta = 0;
      }, 160);
      if (Math.abs(delta) >= 24) {
        goToAdjacent(delta > 0 ? 1 : -1);
        delta = 0;
        lastNav = now;
      }
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      root.removeEventListener("wheel", onWheel);
      window.clearTimeout(resetTimer);
    };
  }, [goToAdjacent]);

  // Arrow / Page keys step through reels when no dialog is open.
  useEffect(() => {
    const onKey = (event) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        composerOpen ||
        editingReel ||
        commentReel
      ) {
        return;
      }
      const target = event.target;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      let direction = 0;
      if (event.key === "ArrowDown" || event.key === "PageDown") direction = 1;
      else if (event.key === "ArrowUp" || event.key === "PageUp") direction = -1;
      if (!direction) return;
      event.preventDefault();
      goToAdjacent(direction);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commentReel, composerOpen, editingReel, goToAdjacent]);

  // Observe which reel fills the viewport so only it plays. Updates are
  // debounced slightly so smooth scrolling doesn't start/stop videos mid-flight.
  const reelIdKey = reels.map((item) => String(item.id)).join(",");
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || reels.length === 0 || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    let settleTimer = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const nextId = visible?.target?.dataset?.reelId;
        if (!nextId) return;
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => setActiveId(nextId), 110);
      },
      { root, threshold: [0.5, 0.75, 0.95] }
    );
    root.querySelectorAll(".reel-card").forEach((node) => observer.observe(node));
    return () => {
      window.clearTimeout(settleTimer);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelIdKey]);

  // Deep link / newly created reel: scroll it into view once it renders.
  useEffect(() => {
    if (loading) return;
    const targetId = deepLinkHandledRef.current;
    if (!targetId) return;
    const root = scrollRef.current;
    const node = document.getElementById(`reel-${targetId}`);
    if (!root || !node) return;
    const rootRect = root.getBoundingClientRect();
    root.scrollTo({
      top: node.getBoundingClientRect().top - rootRect.top + root.scrollTop,
      behavior: "auto",
    });
    deepLinkHandledRef.current = "";
  }, [reels, loading]);

  // Auto-load the next page a little before the viewer reaches the end.
  useEffect(() => {
    if (!activeId || !reels.length || !hasMore) return undefined;
    const index = reels.findIndex((item) => String(item.id) === String(activeId));
    if (index < 0 || index < reels.length - 2) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadMore();
    });
    return () => {
      active = false;
    };
  }, [activeId, hasMore, loadMore, reels]);

  const reactToReel = async (reel) => {
    if (!account || !token) {
      needAuth();
      return;
    }
    const key = `react:${reel.id}`;
    if (busyRef.current.has(key)) return;
    busyRef.current.add(key);
    const nextLiked = !reel.likedByMe;
    const nextCount = Math.max(
      0,
      (Number(reel.reactionCount) || 0) + (nextLiked ? 1 : -1)
    );
    updateReelInList(reel.id, {
      likedByMe: nextLiked,
      reactionCount: nextCount,
    });
    try {
      const res = await reelsApi.react(reel.id, token);
      const data = res?.data ?? res;
      updateReelInList(reel.id, {
        likedByMe: Boolean(data?.liked),
        reactionCount: Number(data?.reactionCount) || 0,
      });
    } catch (err) {
      updateReelInList(reel.id, {
        likedByMe: Boolean(reel.likedByMe),
        reactionCount: Number(reel.reactionCount) || 0,
      });
      showToast(err?.message || "Couldn't update your like.");
    } finally {
      busyRef.current.delete(key);
    }
  };

  const saveReel = async (reel) => {
    if (!account || !token) {
      needAuth();
      return;
    }
    const key = `save:${reel.id}`;
    if (busyRef.current.has(key)) return;
    busyRef.current.add(key);
    const nextSaved = !reel.savedByMe;
    updateReelInList(reel.id, { savedByMe: nextSaved });
    try {
      const res = await reelsApi.save(reel.id, token);
      const data = res?.data ?? res;
      updateReelInList(reel.id, { savedByMe: Boolean(data?.saved) });
      showToast(data?.saved ? "Reel saved" : "Removed from saved");
    } catch (err) {
      updateReelInList(reel.id, { savedByMe: Boolean(reel.savedByMe) });
      showToast(err?.message || "Couldn't update saved reels.");
    } finally {
      busyRef.current.delete(key);
    }
  };

  const recordView = useCallback(
    async (reelId) => {
      const id = String(reelId);
      if (viewedIdsRef.current.has(id)) return;
      viewedIdsRef.current.add(id);
      try {
        const res = await reelsApi.view(id, token);
        const data = res?.data ?? res;
        if (Number.isFinite(Number(data?.viewCount))) {
          updateReelInList(id, { viewCount: Number(data.viewCount) });
        }
      } catch {
        viewedIdsRef.current.delete(id);
      }
    },
    [token, updateReelInList]
  );

  const copyLink = async (reel) => {
    const url = `${window.location.origin}/reels/${reel.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Reel link copied");
    } catch {
      showToast("Couldn't copy the link.");
    }
  };

  const shareReel = async (reel) => {
    const url = `${window.location.origin}/reels/${reel.id}`;
    const title = reel.caption?.trim() || `Reel by ${reel.author?.username || "anyBlog"}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: reel.caption || "", url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast("Reel link copied");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        showToast("Reel link copied");
      } catch {
        showToast("Couldn't share this reel.");
        return;
      }
    }

    try {
      const res = await reelsApi.share(reel.id, token);
      const data = res?.data ?? res;
      if (Number.isFinite(Number(data?.shareCount))) {
        updateReelInList(reel.id, { shareCount: Number(data.shareCount) });
      }
    } catch {
      /* share already succeeded in the OS / clipboard */
    }
  };

  const deleteReel = async (reel) => {
    if (!account || !token) {
      needAuth();
      return;
    }
    if (!window.confirm("Delete this reel? This cannot be undone.")) return;
    try {
      await reelsApi.remove(reel.id, token);
      setReels((current) =>
        current.filter((item) => String(item.id) !== String(reel.id))
      );
      setEditingReel((current) =>
        current && String(current.id) === String(reel.id) ? null : current
      );
      setCommentReel((current) =>
        current && String(current.id) === String(reel.id) ? null : current
      );
      showToast("Reel deleted");
    } catch (err) {
      showToast(err?.message || "Couldn't delete this reel.");
    }
  };

  const handleCreated = (reel) => {
    setComposerOpen(false);
    deepLinkHandledRef.current = String(reel.id);
    setReels((current) => [
      reel,
      ...current.filter((item) => String(item.id) !== String(reel.id)),
    ]);
    setActiveId(String(reel.id));
    showToast("Reel published");
  };

  const handleUpdated = (updated) => {
    if (!updated?.id) return;
    updateReelInList(updated.id, updated);
    setEditingReel(null);
    showToast("Reel updated");
  };

  const handleCommentCountChange = (delta) => {
    if (!commentReel?.id) return;
    const currentCount = Number(commentReel.commentCount) || 0;
    updateReelInList(commentReel.id, {
      commentCount: Math.max(0, currentCount + delta),
    });
  };

  const activeIndex = reels.findIndex(
    (item) => String(item.id) === String(activeId)
  );

  const handleFollowingChange = (authorId, following) => {
    setReels((current) =>
      current.map((item) =>
        String(item.authorId) === String(authorId)
          ? { ...item, isFollowing: Boolean(following) }
          : item
      )
    );
  };

  return (
    <main className="reels-page">
      <header className="reels-header">
        <div className="reels-header-left">
          <button
            type="button"
            className="reel-top-btn"
            onClick={() => {
              if (window.history.length > 1) navigate(-1);
              else navigate("/");
            }}
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft size={20} />
          </button>
          <span className="reels-brand">
            <Film size={20} aria-hidden="true" />
            Reels
          </span>
        </div>

        <nav className="reels-sort-tabs" aria-label="Reels feed">
          {SORTS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={sort === item.value ? "active" : ""}
              onClick={() => setSort(item.value)}
              aria-pressed={sort === item.value}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="reels-header-right">
          <button
            type="button"
            className="reel-top-btn"
            onClick={() => loadFirstPage(sort, "")}
            aria-label="Refresh reels"
            title="Refresh"
          >
            <RefreshCw size={18} />
          </button>
          <button
            type="button"
            className="reel-top-btn primary"
            onClick={() => {
              if (!account || !token) needAuth();
              else setComposerOpen(true);
            }}
          >
            <Plus size={18} />
            <span>Create</span>
          </button>
        </div>
      </header>

      <div className="reels-scroller" ref={scrollRef}>
        {loading && reels.length === 0 && (
          <div className="reels-state">
            <LoaderCircle className="spin" size={30} />
            <p>Loading reels…</p>
          </div>
        )}

        {!loading && error && reels.length === 0 && (
          <div className="reels-state">
            <p className="reel-state-title">Couldn't load reels</p>
            <p>{error}</p>
            <button
              type="button"
              className="reel-small-btn primary"
              onClick={() => loadFirstPage(sort, deepLinkReelId || "")}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && reels.length === 0 && (
          <div className="reels-state">
            <Film size={42} />
            <p className="reel-state-title">
              {sort === "following"
                ? account
                  ? "No reels from people you follow yet"
                  : "Sign in to see reels from people you follow"
                : "No reels yet"}
            </p>
            <p>
              {sort === "following" && !account
                ? "Follow creators to build your following reels feed."
                : "Upload a video from your posts, or record a new one, to publish the first reel."}
            </p>
            {sort === "following" && !account ? (
              <button
                type="button"
                className="reel-small-btn primary"
                onClick={needAuth}
              >
                Sign in
              </button>
            ) : (
              <button
                type="button"
                className="reel-small-btn primary"
                onClick={() => {
                  if (!account || !token) needAuth();
                  else setComposerOpen(true);
                }}
              >
                <Plus size={16} />
                Create reel
              </button>
            )}
          </div>
        )}

        {reels.map((reel, index) => (
          <ReelCard
            key={`${reel.id}:${reel.videoUrl || ""}`}
            reel={reel}
            active={String(activeId) === String(reel.id)}
            near={activeIndex >= 0 && Math.abs(index - activeIndex) <= 1}
            account={account}
            token={token}
            onNeedAuth={needAuth}
            onReact={reactToReel}
            onSave={saveReel}
            onShare={shareReel}
            onCopyLink={copyLink}
            onOpenComments={(target) => setCommentReel(target)}
            onEdit={(target) => setEditingReel(target)}
            onDelete={deleteReel}
            onView={recordView}
            onFollowingChange={handleFollowingChange}
            onReport={(target) => {
              if (!account || !token) {
                needAuth();
                return;
              }
              setReportReel(target);
            }}
          />
        ))}

        {loadingMore && (
          <div className="reels-loading-more" role="status">
            <LoaderCircle className="spin" size={20} />
            Loading more reels…
          </div>
        )}
      </div>

      {commentReel && (
        <ReelCommentsDrawer
          key={`${commentReel.id}:${token || ""}`}
          reel={commentReel}
          open
          account={account}
          token={token}
          onClose={() => setCommentReel(null)}
          onNeedAuth={needAuth}
          onCountChange={handleCommentCountChange}
          onToast={showToast}
        />
      )}

      {composerOpen && (
        <ReelComposerModal
          open
          token={token}
          onClose={() => setComposerOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {editingReel && (
        <ReelEditModal
          key={editingReel.id}
          reel={editingReel}
          open
          token={token}
          onClose={() => setEditingReel(null)}
          onUpdated={handleUpdated}
        />
      )}

      {reportReel && (
        <ReportModal
          targetType="reel"
          targetId={reportReel.id}
          targetLabel={`Report reel by @${reportReel.author?.username || "user"}`}
          onClose={() => setReportReel(null)}
        />
      )}

      {toast && (
        <div className="reel-toast" role="status">
          {toast.message}
        </div>
      )}
    </main>
  );
}
