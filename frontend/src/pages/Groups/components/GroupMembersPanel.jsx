import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Ban,
  Check,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { groupsApi } from "../../../api/groups.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import { ROLE_LABEL, formatRelativeTime } from "../utils.js";

const MANAGER_ROLES = ["owner", "admin", "moderator"];

export default function GroupMembersPanel({
  slug,
  group,
  token,
  onGroupUpdate,
}) {
  const viewerRole = group.myRole;
  const isManager =
    group.membershipStatus === "active" && MANAGER_ROLES.includes(viewerRole);
  const isOwner = viewerRole === "owner";
  const isAdmin = isOwner || viewerRole === "admin";

  const [tab, setTab] = useState("active");
  const [members, setMembers] = useState([]);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const requestKey = `${slug || ""}\u0000${tab}\u0000${token || ""}\u0000${reloadKey}\u0000${debouncedSearch}`;
  const [requestState, setRequestState] = useState({
    key: null,
    loading: true,
    error: "",
  });
  const loading =
    requestState.key === requestKey ? requestState.loading : true;
  const error = requestState.key === requestKey ? requestState.error : "";

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const selectTab = (nextTab) => {
    if (nextTab === tab) return;
    setSearch("");
    setDebouncedSearch("");
    setTab(nextTab);
  };

  useEffect(() => {
    const controller = new AbortController();
    groupsApi
      .members(slug, {
        status: tab,
        q: debouncedSearch || undefined,
        token,
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        setMembers(Array.isArray(data?.members) ? data.members : []);
        setRequestState({ key: requestKey, loading: false, error: "" });
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === "AbortError") return;
        setRequestState({
          key: requestKey,
          loading: false,
          error: err?.message || "Couldn't load members.",
        });
        setMembers([]);
      });
    return () => controller.abort();
  }, [slug, tab, token, reloadKey, debouncedSearch, requestKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const applyGroup = (res) => {
    const nextGroup = res?.data?.group ?? res?.group;
    if (nextGroup) onGroupUpdate?.(nextGroup);
  };

  const handleApprove = async (memberId) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.approveMember(slug, memberId, token);
      applyGroup(res);
      setMembers((current) => current.filter((item) => item.id !== memberId));
    } catch (err) {
      setActionError(err?.message || "Couldn't approve this request.");
    } finally {
      setBusyId("");
    }
  };

  const handleReject = async (memberId) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.rejectMember(slug, memberId, token);
      applyGroup(res);
      setMembers((current) => current.filter((item) => item.id !== memberId));
    } catch (err) {
      setActionError(err?.message || "Couldn't reject this request.");
    } finally {
      setBusyId("");
    }
  };

  const handleRoleChange = async (memberId, role) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.updateMemberRole(slug, memberId, role, token);
      applyGroup(res);
      setMembers((current) =>
        current.map((item) => (item.id === memberId ? { ...item, role } : item))
      );
    } catch (err) {
      setActionError(err?.message || "Couldn't update this member's role.");
    } finally {
      setBusyId("");
    }
  };

  const handleRemove = async (memberId) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.removeMember(slug, memberId, token);
      applyGroup(res);
      setMembers((current) => current.filter((item) => item.id !== memberId));
    } catch (err) {
      setActionError(err?.message || "Couldn't remove this member.");
    } finally {
      setBusyId("");
    }
  };

  const handleBan = async (memberId) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.banMember(slug, memberId, token);
      applyGroup(res);
      setMembers((current) => current.filter((item) => item.id !== memberId));
    } catch (err) {
      setActionError(err?.message || "Couldn't ban this member.");
    } finally {
      setBusyId("");
    }
  };

  const handleUnban = async (memberId) => {
    if (busyId) return;
    setBusyId(memberId);
    setActionError("");
    try {
      const res = await groupsApi.unbanMember(slug, memberId, token);
      applyGroup(res);
      setMembers((current) => current.filter((item) => item.id !== memberId));
    } catch (err) {
      setActionError(err?.message || "Couldn't unban this member.");
    } finally {
      setBusyId("");
    }
  };

  const canRemove = (member) => {
    if (!isManager || member.role === "owner") return false;
    if (isOwner) return true;
    if (isAdmin) return member.role !== "admin";
    return member.role === "member";
  };

  const roleOptionsFor = (member) => {
    if (!isAdmin || member.role === "owner") return [];
    const options = ["member", "moderator"];
    if (isOwner) options.push("admin");
    return options;
  };

  return (
    <div className="group-members-panel">
      {isManager && (
        <div className="group-subtabs" role="tablist" aria-label="Member lists">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "active"}
            className={`group-subtab ${tab === "active" ? "active" : ""}`}
            onClick={() => selectTab("active")}
          >
            Members ({group.memberCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pending"}
            className={`group-subtab ${tab === "pending" ? "active" : ""}`}
            onClick={() => selectTab("pending")}
          >
            Join requests ({group.pendingRequestCount ?? 0})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "banned"}
            className={`group-subtab ${tab === "banned" ? "active" : ""}`}
            onClick={() => selectTab("banned")}
          >
            Banned
          </button>
        </div>
      )}

      <div className="group-members-toolbar">
        <div className="group-members-heading">
          <h3>
            {tab === "active"
              ? "Group members"
              : tab === "pending"
                ? "Join requests"
                : "Banned users"}
          </h3>
          <span>
            {loading
              ? "Loading…"
              : `${members.length} ${
                  members.length === 1 ? "user" : "users"
                }`}
          </span>
        </div>
        <label className="group-member-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search members by name or @username"
            aria-label="Search members"
          />
        </label>
      </div>

      {actionError && (
        <p className="alert alert-error" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <p className="group-muted-note">Loading members…</p>
      ) : error ? (
        <div className="group-error-row">
          <p className="alert alert-error">{error}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>
            Try again
          </button>
        </div>
      ) : members.length === 0 ? (
        <p className="group-muted-note">
          {debouncedSearch
            ? "No members match your search."
            : tab === "pending"
              ? "No pending join requests."
              : tab === "banned"
                ? "No banned members."
                : "No members to show yet."}
        </p>
      ) : (
        <ul
          className={`group-member-list${
            isManager ? "" : " is-directory"
          }`}
        >
          {members.map((member) => {
            const name = member.displayName || member.username;
            const busy = busyId === member.id;
            const roleOptions = roleOptionsFor(member);
            return (
              <li key={member.id} className="group-member-row">
                <Link
                  to={`/user/${encodeURIComponent(member.username)}`}
                  className="group-member-identity"
                >
                  <img
                    src={getAvatarUrl(member, 128)}
                    alt=""
                    className="group-avatar"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="group-member-copy">
                    <span className="group-member-name">{name}</span>
                    <span className="group-member-handle">@{member.username}</span>
                  </span>
                </Link>

                <div className="group-member-actions">
                  {tab === "pending" ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleApprove(member.id)}
                        disabled={busy}
                      >
                        <Check size={14} aria-hidden="true" />
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleReject(member.id)}
                        disabled={busy}
                      >
                        <UserX size={14} aria-hidden="true" />
                        Reject
                      </button>
                    </>
                  ) : tab === "banned" ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleUnban(member.id)}
                      disabled={busy}
                    >
                      <UserCheck size={14} aria-hidden="true" />
                      Unban
                    </button>
                  ) : (
                    <>
                      <span
                        className={`group-role-badge role-${member.role}`}
                        title={`Member since ${formatRelativeTime(member.joinedAt)}`}
                      >
                        {member.role !== "member" && (
                          <Shield size={12} aria-hidden="true" />
                        )}
                        {ROLE_LABEL[member.role] || member.role}
                      </span>
                      {roleOptions.length > 0 && (
                        <select
                          className="group-role-select"
                          value={member.role}
                          onChange={(event) =>
                            handleRoleChange(member.id, event.target.value)
                          }
                          disabled={busy}
                          aria-label={`Change ${name}'s role`}
                        >
                          {roleOptions.map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABEL[role]}
                            </option>
                          ))}
                        </select>
                      )}
                      {canRemove(member) && (
                        <>
                          <button
                            type="button"
                            className="group-icon-btn group-icon-btn-sm"
                            onClick={() => handleRemove(member.id)}
                            disabled={busy}
                            aria-label={`Remove ${name}`}
                            title="Remove from group"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="group-icon-btn group-icon-btn-sm"
                            onClick={() => handleBan(member.id)}
                            disabled={busy}
                            aria-label={`Ban ${name}`}
                            title="Ban from group"
                          >
                            <Ban size={15} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
