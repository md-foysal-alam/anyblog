import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ban } from "lucide-react";
import FollowButton from "../../../Components/FollowButton.jsx";
import { resetFollowRelationship } from "../../../Components/followRelationshipStore.js";
import SmartLoader from "../../../Components/SmartLoader.jsx";
import { userApi } from "../../../api/users.js";
import BlockUserModal from "./BlockUserModal.jsx";
import ModalShell from "./ModalShell.jsx";
import { getAvatarUrl } from "./helpers.js";

const TABS = [
  { value: "followers", label: "Followers" },
  { value: "following", label: "Following" }
];

const samePersonId = (first, second) =>
  first != null && second != null && String(first) === String(second);

const sameUsername = (first, second) => {
  const a = String(first ?? "").trim().toLowerCase();
  const b = String(second ?? "").trim().toLowerCase();
  return Boolean(a && b && a === b);
};

export default function ConnectionsModal({
  username,
  tab,
  account,
  token,
  onClose,
  onTabChange,
  onNeedAuth,
  onFollowingChange,
  onUserBlocked
}) {
  const [result, setResult] = useState({ key: "", users: [], error: "" });
  const [reloadKey, setReloadKey] = useState(0);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockError, setBlockError] = useState("");

  const requestKey = `${username ?? ""}:${tab}:${token ?? ""}:${reloadKey}`;
  const loading = result.key !== requestKey;
  const users = loading ? [] : result.users;
  const error = loading ? "" : result.error;
  const activeLabel = tab === "followers" ? "followers" : "following";

  const viewerId = account?.id ?? account?._id;
  const viewerUsername = account?.username;

  useEffect(() => {
    const onKey = (event) => {
      // The nested BlockUserModal owns Escape while it is open.
      if (event.key === "Escape" && !blockTarget) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, blockTarget]);

  useEffect(() => {
    let active = true;

    const fetchUsers =
      tab === "followers" ? userApi.getFollowers : userApi.getFollowing;

    fetchUsers(username, token)
      .then((response) => {
        if (!active) return;
        const data = response?.data ?? response;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.users)
            ? data.users
            : [];
        setResult({ key: requestKey, users: list, error: "" });
      })
      .catch((err) => {
        if (!active) return;
        setResult({
          key: requestKey,
          users: [],
          error: err?.message || `Couldn't load ${tab}. Try again.`
        });
      });

    return () => {
      active = false;
    };
  }, [username, tab, token, requestKey]);

  const closeBlockModal = useCallback(() => {
    if (blockBusy) return;
    setBlockTarget(null);
    setBlockError("");
  }, [blockBusy]);

  const requestBlock = (person) => {
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }
    if (!person?.id) return;

    setBlockError("");
    setBlockTarget(person);
  };

  const confirmBlock = async () => {
    const target = blockTarget;
    const targetId = target?.id;
    const targetUsername = target?.username || "";
    if (!targetId || !token || blockBusy) return;

    setBlockBusy(true);
    setBlockError("");

    try {
      await userApi.block(targetId, token);

      setResult((current) => {
        if (current.key !== requestKey) return current;
        return {
          ...current,
          users: current.users.filter(
            (person) =>
              !samePersonId(person?.id, targetId) &&
              !sameUsername(person?.username, targetUsername)
          )
        };
      });

      if (targetUsername) {
        resetFollowRelationship(account, targetUsername);
      }
      setBlockTarget(null);
      onUserBlocked?.(target);
    } catch (err) {
      setBlockError(err?.message || "Couldn't block this user. Try again.");
    } finally {
      setBlockBusy(false);
    }
  };

  return (
    <>
      <ModalShell onClose={onClose} size="modal-sm">
        <div className="modal-head connections-head">
          <div
            className="connections-tabs"
            role="tablist"
            aria-label="Profile connections"
          >
            {TABS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                className={`connections-tab ${tab === value ? "active" : ""}`}
                onClick={() => onTabChange?.(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="modal-body connections-body">
          {loading && (
            <SmartLoader
              variant="connections"
              label={`Loading ${activeLabel}…`}
            />
          )}

          {!loading && error && (
            <div className="connections-error" role="alert">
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

          {!loading && !error && users.length === 0 && (
            <p className="muted connections-state">
              {tab === "followers"
                ? "No followers yet."
                : "Not following anyone yet."}
            </p>
          )}

          {!loading && !error && users.length > 0 && (
            <ul className="connections-list">
              {users.map((person) => {
                const personUsername = person?.username || "";
                const displayName =
                  person?.displayName || personUsername || "Unknown user";
                const rowKey = String(person?.id ?? personUsername);
                const isSelf = Boolean(
                  account &&
                    (samePersonId(person?.id, viewerId) ||
                      sameUsername(personUsername, viewerUsername))
                );

                return (
                  <li key={rowKey} className="connection-row">
                    {personUsername ? (
                      <Link
                        to={`/user/${encodeURIComponent(personUsername)}`}
                        className="connection-link"
                        onClick={onClose}
                      >
                        <img
                          src={getAvatarUrl(person)}
                          alt=""
                          className="connection-avatar"
                          loading="lazy"
                        />
                        <span className="connection-info">
                          <span className="connection-name">{displayName}</span>
                          <span className="connection-handle">
                            @{personUsername}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <span className="connection-link">
                        <img
                          src={getAvatarUrl(person)}
                          alt=""
                          className="connection-avatar"
                          loading="lazy"
                        />
                        <span className="connection-info">
                          <span className="connection-name">{displayName}</span>
                        </span>
                      </span>
                    )}

                    <div className="connection-actions">
                      <FollowButton
                        userId={person?.id}
                        username={personUsername}
                        account={account}
                        token={token}
                        onNeedAuth={onNeedAuth}
                        onFollowingChange={onFollowingChange}
                        initialIsFollowing={Boolean(person?.isFollowing)}
                        className="connection-follow-btn"
                      />

                      {!isSelf && (
                        <button
                          type="button"
                          className="dash-icon-btn danger connection-block-btn"
                          onClick={() => requestBlock(person)}
                          disabled={!person?.id}
                          aria-label={`Block ${displayName}`}
                          title={
                            person?.id
                              ? `Block ${displayName}`
                              : "Block unavailable"
                          }
                        >
                          <Ban size={17} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </ModalShell>

      {blockTarget && (
        <BlockUserModal
          person={blockTarget}
          onClose={closeBlockModal}
          onConfirm={confirmBlock}
          busy={blockBusy}
          error={blockError}
        />
      )}
    </>
  );
}
