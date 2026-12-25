import { useEffect, useState } from "react";
import { Search, Send, UserPlus } from "lucide-react";
import { groupsApi } from "../../../api/groups.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import GroupModalShell from "./GroupModalShell.jsx";

export default function GroupInviteModal({
  slug,
  groupName,
  token,
  onClose,
  onInvited,
}) {
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const requestKey = `${slug || ""}\u0000${query || ""}\u0000${token || ""}`;
  const [users, setUsers] = useState([]);
  const [requestState, setRequestState] = useState({
    key: null,
    loading: true,
    error: "",
  });
  const loading =
    requestState.key === requestKey ? requestState.loading : true;
  const error = requestState.key === requestKey ? requestState.error : "";
  const [selected, setSelected] = useState([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    const controller = new AbortController();
    groupsApi
      .invitable(slug, { q: query, token, signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        setUsers(Array.isArray(data?.users) ? data.users : []);
        setRequestState({ key: requestKey, loading: false, error: "" });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          loading: false,
          error: err?.message || "Couldn't load people.",
        });
        setUsers([]);
      });
    return () => controller.abort();
  }, [slug, query, token, requestKey]);

  const toggle = (id) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length >= 20
          ? current
          : [...current, id]
    );
  };

  const submit = async () => {
    if (sending || selected.length === 0) return;
    setSending(true);
    setRequestState((current) =>
      current.error ? { ...current, error: "" } : current
    );
    try {
      const res = await groupsApi.inviteMembers(slug, selected, token);
      const data = res?.data ?? res;
      onInvited?.(Number(data?.invitedCount) || 0);
    } catch (err) {
      setRequestState((current) => ({
        ...current,
        error: err?.message || "Couldn't send invitations.",
      }));
    } finally {
      setSending(false);
    }
  };

  return (
    <GroupModalShell title={`Invite people to ${groupName}`} onClose={onClose} busy={sending}>
      <div className="group-invite-modal">
        <label className="groups-search group-invite-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search people by name or username"
            aria-label="Search people to invite"
            disabled={sending}
          />
        </label>

        <p className="group-muted-note">
          {selected.length > 0
            ? `${selected.length} ${selected.length === 1 ? "person" : "people"} selected`
            : "Select up to 20 people to invite."}
        </p>

        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p className="group-muted-note">Loading people…</p>
        ) : users.length === 0 ? (
          <p className="group-muted-note">
            {query
              ? "No one matches that search."
              : "Everyone available has already been invited or joined."}
          </p>
        ) : (
          <ul className="group-invite-list">
            {users.map((user) => {
              const checked = selected.includes(user.id);
              const name = user.displayName || user.username;
              return (
                <li key={user.id}>
                  <label className={`group-invite-row ${checked ? "is-selected" : ""}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(user.id)}
                      disabled={sending}
                    />
                    <img
                      src={getAvatarUrl(user, 96)}
                      alt=""
                      className="group-avatar group-avatar-sm"
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="group-invite-identity">
                      <strong>{name}</strong>
                      <span className="group-member-handle">@{user.username}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <div className="group-form-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={sending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={submit}
            disabled={sending || selected.length === 0}
          >
            {selected.length === 0 ? (
              <UserPlus size={15} aria-hidden="true" />
            ) : (
              <Send size={15} aria-hidden="true" />
            )}
            {sending
              ? "Sending…"
              : `Send ${selected.length > 0 ? `(${selected.length})` : "invites"}`}
          </button>
        </div>
      </div>
    </GroupModalShell>
  );
}
