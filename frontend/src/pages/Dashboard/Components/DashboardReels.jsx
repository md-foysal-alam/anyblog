import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Clapperboard, Film, LoaderCircle, Plus } from "lucide-react";
import { reelsApi } from "../../../api/reels.js";
import ReelTile from "../../../Components/ReelTile.jsx";
import ModalShell from "./ModalShell.jsx";
import "../../Reels/Reels.css";

const ReelComposerModal = lazy(
  () => import("../../Reels/components/ReelComposerModal.jsx")
);
const ReelEditModal = lazy(
  () => import("../../Reels/components/ReelEditModal.jsx")
);

const PAGE_SIZE = 12;
const EMPTY_REELS = [];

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
  const [reelsState, setReelsState] = useState({
    key: null,
    reels: [],
    error: "",
    hasMore: false,
    nextCursor: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingReel, setEditingReel] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const requestIdRef = useRef(0);

  const requestKey = username
    ? `${username}\u0000${token || ""}\u0000${reloadKey}`
    : null;
  const isCurrentKey = requestKey !== null && reelsState.key === requestKey;
  const reels = isCurrentKey ? reelsState.reels : EMPTY_REELS;
  const loading = !isCurrentKey;
  const error = isCurrentKey ? reelsState.error : "";
  const hasMore = isCurrentKey ? reelsState.hasMore : false;
  const nextCursor = isCurrentKey ? reelsState.nextCursor : null;

  useEffect(() => {
    if (!username || !requestKey) return undefined;
    const requestId = ++requestIdRef.current;
    let cancelled = false;

    reelsApi
      .list(token, { username, limit: PAGE_SIZE, sort: "new" })
      .then((res) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        const data = res?.data ?? res;
        setReelsState({
          key: requestKey,
          reels: Array.isArray(data?.reels) ? data.reels : [],
          error: "",
          hasMore: Boolean(data?.hasMore),
          nextCursor: data?.nextCursor ?? null,
        });
      })
      .catch((err) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setReelsState({
          key: requestKey,
          reels: [],
          error: err?.message || "Couldn't load reels.",
          hasMore: false,
          nextCursor: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [username, token, reloadKey, requestKey]);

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
      setReelsState((current) => {
        if (current.key !== requestKey) return current;
        const seen = new Set(current.reels.map((item) => String(item.id)));
        return {
          ...current,
          reels: [
            ...current.reels,
            ...incoming.filter((item) => !seen.has(String(item.id))),
          ],
          hasMore: Boolean(data?.hasMore),
          nextCursor: data?.nextCursor ?? null,
        };
      });
    } catch (err) {
      onToast?.(err?.message || "Couldn't load more reels.");
    } finally {
      if (requestId === requestIdRef.current) setLoadingMore(false);
    }
  }, [loading, loadingMore, nextCursor, onToast, requestKey, token, username]);

  const openComposer = () => {
    if (!token) return;
    setComposerOpen(true);
  };

  const handleCreated = (reel) => {
    if (!reel?.id) return;
    setComposerOpen(false);
    setReelsState((current) =>
      current.key !== requestKey
        ? current
        : {
            ...current,
            reels: [
              reel,
              ...current.reels.filter(
                (item) => String(item.id) !== String(reel.id)
              ),
            ],
          }
    );
    onToast?.("Reel published. It's now on your dashboard.");
  };

  const handleUpdated = (updated) => {
    if (!updated?.id) return;
    setReelsState((current) =>
      current.key !== requestKey
        ? current
        : {
            ...current,
            reels: current.reels.map((item) =>
              String(item.id) === String(updated.id)
                ? { ...item, ...updated }
                : item
            ),
          }
    );
    setEditingReel(null);
    onToast?.("Reel updated.");
  };

  const requestDelete = (reel) => {
    setConfirmError("");
    setPendingConfirm(reel);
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
      await reelsApi.remove(pendingConfirm.id, token);
      setReelsState((current) =>
        current.key !== requestKey
          ? current
          : {
              ...current,
              reels: current.reels.filter(
                (item) => String(item.id) !== String(pendingConfirm.id)
              ),
            }
      );
      setEditingReel((current) =>
        current && String(current.id) === String(pendingConfirm.id)
          ? null
          : current
      );
      onToast?.("Reel deleted.");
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
  const confirmReel = pendingConfirm;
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
            <h3>Delete reel?</h3>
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
              {confirmCaption ? (
                <>
                  Reel <strong>&ldquo;{confirmCaption}&rdquo;</strong>
                </>
              ) : (
                "This reel"
              )}{" "}
              will be permanently deleted. This cannot be undone.
            </p>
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
              {confirmBusy ? "Deleting…" : "Delete reel"}
            </button>
          </div>
        </ModalShell>
      )}
    </section>
  );
}
