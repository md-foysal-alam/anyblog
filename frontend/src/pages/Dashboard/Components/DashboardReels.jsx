import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Clapperboard,
  Eye,
  Film,
  Globe,
  Heart,
  LoaderCircle,
  Lock,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { reelsApi } from "../../../api/reels.js";
import {
  getOptimizedImageUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";
import ModalShell from "./ModalShell.jsx";
import "../../Reels/Reels.css";

const ReelComposerModal = lazy(
  () => import("../../Reels/components/ReelComposerModal.jsx")
);
const ReelEditModal = lazy(
  () => import("../../Reels/components/ReelEditModal.jsx")
);

const PAGE_SIZE = 12;

const VISIBILITY = {
  public: { label: "Public", Icon: Globe },
  followers: { label: "Followers", Icon: Users },
  private: { label: "Only me", Icon: Lock },
};

const formatCount = (value) => {
  const count = Number(value) || 0;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
};

function ReelTile({ reel, isOwner, onEdit, onDelete }) {
  const [imageFailed, setImageFailed] = useState(false);
  const poster = reel.thumbnailUrl
    ? getOptimizedImageUrl(reel.thumbnailUrl, 480)
    : getVideoPosterUrl(reel.videoUrl, 480);
  const visibility = VISIBILITY[reel.visibility] || VISIBILITY.public;
  const VisibilityIcon = visibility.Icon;
  const caption = reel.caption?.trim();

  return (
    <article className="dash-reel-card">
      <div className="dash-reel-thumb">
        <Link
          to={`/reels/${encodeURIComponent(reel.id)}`}
          className="dash-reel-thumb-link"
          aria-label={
            caption ? `Watch reel: ${caption}` : "Watch this reel"
          }
        >
          {poster && !imageFailed ? (
            <img
              src={poster}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <video
              src={getPlayableVideoUrl(reel.videoUrl, 480)}
              muted
              playsInline
              preload="metadata"
            />
          )}
          <span className="dash-reel-shade" aria-hidden="true" />
          <span className="dash-reel-play" aria-hidden="true">
            <Play size={18} fill="currentColor" />
          </span>
          {isOwner && (
            <span className="dash-reel-visibility">
              <VisibilityIcon size={12} aria-hidden="true" />
              {visibility.label}
            </span>
          )}
          <span className="dash-reel-views">
            <Eye size={13} aria-hidden="true" />
            {formatCount(reel.viewCount)}
          </span>
        </Link>

        {isOwner && (
          <div className="dash-reel-tools">
            <button
              type="button"
              className="dash-reel-tool"
              onClick={() => onEdit(reel)}
              aria-label="Edit reel"
              title="Edit reel"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className="dash-reel-tool danger"
              onClick={() => onDelete(reel)}
              aria-label="Delete reel"
              title="Delete reel"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="dash-reel-body">
        <Link
          to={`/reels/${encodeURIComponent(reel.id)}`}
          className="dash-reel-caption"
          title={caption || "Watch reel"}
        >
          {caption || "Watch reel"}
        </Link>
        <div className="dash-reel-meta">
          <span title={`${reel.reactionCount ?? 0} likes`}>
            <Heart size={13} aria-hidden="true" />
            {formatCount(reel.reactionCount)}
          </span>
          <span title={`${reel.commentCount ?? 0} comments`}>
            <MessageCircle size={13} aria-hidden="true" />
            {formatCount(reel.commentCount)}
          </span>
        </div>
      </div>
    </article>
  );
}

function ReelsSkeleton() {
  return (
    <div className="dash-reels-grid" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="dash-reel-skeleton">
          <span className="dash-reel-skeleton-thumb" />
          <span className="dash-reel-skeleton-line" />
          <span className="dash-reel-skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

export default function DashboardReels({
  username,
  token,
  isOwner,
  onToast,
  onSummaryChange,
}) {
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingReel, setEditingReel] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!username) return undefined;
    const requestId = ++requestIdRef.current;
    let cancelled = false;

    setLoading(true);
    setError("");
    setReels([]);
    setHasMore(false);
    setNextCursor(null);

    reelsApi
      .list(token, { username, limit: PAGE_SIZE, sort: "new" })
      .then((res) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        const data = res?.data ?? res;
        setReels(Array.isArray(data?.reels) ? data.reels : []);
        setHasMore(Boolean(data?.hasMore));
        setNextCursor(data?.nextCursor ?? null);
      })
      .catch((err) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setError(err?.message || "Couldn't load reels.");
      })
      .finally(() => {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [username, token, reloadKey]);

  useEffect(() => {
    if (loading) return;
    onSummaryChange?.({ count: reels.length, hasMore });
  }, [reels, hasMore, loading, onSummaryChange]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore || loading) return;
    const requestId = requestIdRef.current;
    setLoadingMore(true);
    try {
      const res = await reelsApi.list(token, {
        username,
        limit: PAGE_SIZE,
        sort: "new",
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
      onToast?.(err?.message || "Couldn't load more reels.");
    } finally {
      if (requestId === requestIdRef.current) setLoadingMore(false);
    }
  }, [loading, loadingMore, nextCursor, onToast, token, username]);

  const openComposer = () => {
    if (!token) return;
    setComposerOpen(true);
  };

  const handleCreated = (reel) => {
    if (!reel?.id) return;
    setComposerOpen(false);
    setReels((current) => [
      reel,
      ...current.filter((item) => String(item.id) !== String(reel.id)),
    ]);
    onToast?.("Reel published. It's now on your dashboard.");
  };

  const handleUpdated = (updated) => {
    if (!updated?.id) return;
    setReels((current) =>
      current.map((item) =>
        String(item.id) === String(updated.id) ? { ...item, ...updated } : item
      )
    );
    setEditingReel(null);
    onToast?.("Reel updated.");
  };

  const requestDelete = (reel) => {
    setConfirmError("");
    setPendingConfirm({ mode: "single", reel });
  };

  const requestRemoveAll = () => {
    setConfirmError("");
    setPendingConfirm({ mode: "all" });
  };

  const closeConfirm = () => {
    if (confirmBusy) return;
    setPendingConfirm(null);
    setConfirmError("");
  };

  const handleConfirm = async () => {
    if (!pendingConfirm || confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError("");
    try {
      if (pendingConfirm.mode === "all") {
        const res = await reelsApi.removeAll(token);
        const data = res?.data ?? res;
        const deleted = Number(data?.deleted);
        setReels([]);
        setHasMore(false);
        setNextCursor(null);
        setEditingReel(null);
        onToast?.(
          Number.isFinite(deleted) && deleted > 0
            ? `Removed ${deleted} ${deleted === 1 ? "reel" : "reels"}.`
            : "All reels removed."
        );
      } else {
        const target = pendingConfirm.reel;
        await reelsApi.remove(target.id, token);
        setReels((current) =>
          current.filter((item) => String(item.id) !== String(target.id))
        );
        setEditingReel((current) =>
          current && String(current.id) === String(target.id) ? null : current
        );
        onToast?.("Reel deleted.");
      }
      setPendingConfirm(null);
    } catch (err) {
      setConfirmError(err?.message || "Couldn't remove the reel. Try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const countLabel = loading
    ? "Loading…"
    : `${reels.length}${hasMore ? "+" : ""} ${
        reels.length === 1 && !hasMore ? "reel" : "reels"
      }`;
  const confirmIsAll = pendingConfirm?.mode === "all";
  const confirmReel = pendingConfirm?.reel;
  const confirmCaption = confirmReel?.caption?.trim();

  return (
    <section className="dash-reels" aria-labelledby="dash-reels-title">
      <div className="dash-reels-head">
        <div className="dash-reels-heading">
          <div className="dash-reels-title-row">
            <h2 id="dash-reels-title">
              <Clapperboard size={19} aria-hidden="true" />
              {isOwner ? "Your reels" : "Reels"}
            </h2>
            {!loading && !error && (
              <span className="dash-reels-count">{countLabel}</span>
            )}
          </div>
          <p className="dash-reels-sub">
            {isOwner
              ? "Short videos on your profile. Upload a new reel or reuse a video from your posts."
              : `Short videos shared by @${username}.`}
          </p>
        </div>

        {isOwner && (
          <div className="dash-reels-actions">
            {reels.length > 0 && !error && (
              <button
                type="button"
                className="dash-reels-remove-all"
                onClick={requestRemoveAll}
                disabled={confirmBusy}
              >
                <Trash2 size={15} aria-hidden="true" />
                Remove everything
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm dash-reels-upload"
              onClick={openComposer}
            >
              <Plus size={16} aria-hidden="true" />
              Upload reel
            </button>
          </div>
        )}
      </div>

      {loading && <ReelsSkeleton />}

      {!loading && error && (
        <div className="dash-reels-empty" role="alert">
          <span className="dash-reels-empty-icon is-error">
            <Film size={24} aria-hidden="true" />
          </span>
          <h3>Couldn't load reels</h3>
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && reels.length === 0 && (
        <div className="dash-reels-empty">
          <span className="dash-reels-empty-icon">
            <Clapperboard size={26} aria-hidden="true" />
          </span>
          <h3>{isOwner ? "Share your first reel" : "No reels yet"}</h3>
          <p>
            {isOwner
              ? "Upload a short video from your device or pick one from your posts. It will show up here on your dashboard."
              : `@${username} hasn't shared any reels yet.`}
          </p>
          {isOwner && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openComposer}
            >
              <Plus size={16} aria-hidden="true" />
              Upload your first reel
            </button>
          )}
        </div>
      )}

      {!loading && !error && reels.length > 0 && (
        <>
          <div className="dash-reels-grid">
            {reels.map((reel) => (
              <ReelTile
                key={reel.id}
                reel={reel}
                isOwner={isOwner}
                onEdit={(target) => setEditingReel(target)}
                onDelete={requestDelete}
              />
            ))}
          </div>

          {hasMore && (
            <div className="dash-reels-more">
              <button
                type="button"
                className="dash-reels-more-btn"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <LoaderCircle className="spin" size={16} aria-hidden="true" />
                ) : (
                  <Film size={16} aria-hidden="true" />
                )}
                {loadingMore ? "Loading reels…" : "Show more reels"}
              </button>
            </div>
          )}
        </>
      )}

      {composerOpen && (
        <Suspense fallback={null}>
          <ReelComposerModal
            open={composerOpen}
            token={token}
            onClose={() => setComposerOpen(false)}
            onCreated={handleCreated}
          />
        </Suspense>
      )}

      {editingReel && (
        <Suspense fallback={null}>
          <ReelEditModal
            reel={editingReel}
            open={Boolean(editingReel)}
            token={token}
            onClose={() => setEditingReel(null)}
            onUpdated={handleUpdated}
          />
        </Suspense>
      )}

      {pendingConfirm && (
        <ModalShell onClose={closeConfirm} size="modal-sm">
          <div className="modal-head">
            <h3>{confirmIsAll ? "Remove everything?" : "Delete reel?"}</h3>
            <button
              type="button"
              className="modal-close"
              onClick={closeConfirm}
              disabled={confirmBusy}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <div className="modal-body">
            {confirmError && (
              <div className="alert alert-error" role="alert">
                {confirmError}
              </div>
            )}
            <p className="modal-text">
              {confirmIsAll ? (
                <>
                  This permanently removes{" "}
                  <strong>
                    {hasMore
                      ? "all of your reels"
                      : `all ${reels.length} ${
                          reels.length === 1 ? "reel" : "reels"
                        }`}
                  </strong>{" "}
                  from your dashboard and the reels feed. Likes, comments and
                  saves on them are deleted too. This cannot be undone.
                </>
              ) : (
                <>
                  {confirmCaption ? (
                    <>
                      Reel <strong>&ldquo;{confirmCaption}&rdquo;</strong>
                    </>
                  ) : (
                    "This reel"
                  )}{" "}
                  will be permanently deleted. This cannot be undone.
                </>
              )}
            </p>
            {confirmIsAll && (
              <p className="dash-reel-confirm-note">
                Videos reused from your posts stay on those posts. Videos you
                uploaded only for reels are removed from your media library.
              </p>
            )}
          </div>
          <div className="modal-foot">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeConfirm}
              disabled={confirmBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirm}
              disabled={confirmBusy}
            >
              {confirmBusy
                ? "Removing…"
                : confirmIsAll
                  ? "Remove everything"
                  : "Delete reel"}
            </button>
          </div>
        </ModalShell>
      )}
    </section>
  );
}
