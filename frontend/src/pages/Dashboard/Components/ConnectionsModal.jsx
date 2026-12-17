import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FollowButton from "../../../Components/FollowButton.jsx";
import { userApi } from "../../../api/users.js";
import ModalShell from "./ModalShell.jsx";
import { getAvatarUrl } from "./helpers.js";

const TABS = [
  { value: "followers", label: "Followers" },
  { value: "following", label: "Following" }
];

export default function ConnectionsModal({
  username,
  tab,
  account,
  token,
  onClose,
  onTabChange,
  onNeedAuth,
  onFollowingChange
}) {
  const [result, setResult] = useState({ key: "", users: [], error: "" });
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${username ?? ""}:${tab}:${token ?? ""}:${reloadKey}`;
  const loading = result.key !== requestKey;
  const users = loading ? [] : result.users;
  const error = loading ? "" : result.error;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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

  const activeLabel = tab === "followers" ? "followers" : "following";

  return (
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
          <p className="muted connections-state">
            Loading {activeLabel}…
          </p>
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
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalShell>
  );
}
