import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Crown,
  LogOut,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { discussApi } from "../../api/discuss.js";
import { uploadChatMedia } from "../../api/media.js";

const displayNameOf = (user) =>
  user?.displayName || user?.username || "Unknown user";

const initialsOf = (user) => {
  const name = displayNameOf(user).trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

function MemberAvatar({ member }) {
  return (
    <span className="discuss-avatar discuss-avatar-sm" aria-hidden="true">
      {member?.avatarUrl ? (
        <img src={member.avatarUrl} alt="" loading="lazy" />
      ) : (
        initialsOf(member)
      )}
    </span>
  );
}

export default function GroupPanel({
  group,
  accountId,
  token,
  contacts,
  onClose,
  onChanged,
  onRemoved,
}) {
  const [nameDraft, setNameDraft] = useState(group?.name || "");
  const [addUserId, setAddUserId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const iconInputRef = useRef(null);

  useEffect(() => {
    setNameDraft(group?.name || "");
    setAddUserId("");
    setError("");
    setBusy("");
  }, [group?.id, group?.name]);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const myRole = group?.myRole || "member";
  const canManage = myRole === "owner" || myRole === "admin";
  const isOwner = myRole === "owner";

  const memberIds = useMemo(
    () => new Set((group?.members || []).map((member) => member.id)),
    [group?.members]
  );

  const addableContacts = useMemo(
    () =>
      (contacts || []).filter((contact) => !memberIds.has(contact.id)),
    [contacts, memberIds]
  );

  if (!group) return null;

  const run = async (key, action, errorMessage) => {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err?.message || errorMessage);
    } finally {
      setBusy("");
    }
  };

  const saveName = () => {
    const nextName = nameDraft.trim();
    if (!nextName) {
      setError("Group name is required.");
      return;
    }
    if (nextName === group.name) return;
    run(
      "name",
      async () => {
        await discussApi.updateGroup(group.id, { name: nextName }, token);
        await onChanged?.();
      },
      "Couldn't update the group name."
    );
  };

  const handleIconSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Group icon must be an image.");
      return;
    }
    run(
      "icon",
      async () => {
        const url = await uploadChatMedia(file, token, {
          mediaType: "image",
        });
        await discussApi.updateGroup(group.id, { iconUrl: url }, token);
        await onChanged?.();
      },
      "Couldn't update the group icon."
    );
  };

  const removeIcon = () =>
    run(
      "icon",
      async () => {
        await discussApi.updateGroup(group.id, { iconUrl: null }, token);
        await onChanged?.();
      },
      "Couldn't remove the group icon."
    );

  const addMember = () => {
    if (!addUserId) return;
    run(
      "add",
      async () => {
        await discussApi.addGroupMember(group.id, addUserId, token);
        setAddUserId("");
        await onChanged?.();
      },
      "Couldn't add this member."
    );
  };

  const changeRole = (member, role) => {
    if (
      role === "owner" &&
      !window.confirm(
        `Transfer group ownership to ${displayNameOf(member)}? You will become an admin.`
      )
    ) {
      return;
    }
    run(
      `role-${member.id}`,
      async () => {
        await discussApi.updateGroupMember(group.id, member.id, role, token);
        await onChanged?.();
      },
      "Couldn't update this member's role."
    );
  };

  const removeMember = (member) => {
    if (
      !window.confirm(`Remove ${displayNameOf(member)} from the group?`)
    ) {
      return;
    }
    run(
      `remove-${member.id}`,
      async () => {
        await discussApi.removeGroupMember(group.id, member.id, token);
        await onChanged?.();
      },
      "Couldn't remove this member."
    );
  };

  const leaveGroup = () => {
    if (!window.confirm("Leave this group?")) return;
    run(
      "leave",
      async () => {
        await discussApi.leaveGroup(group.id, token);
        await onRemoved?.();
      },
      "Couldn't leave the group."
    );
  };

  const deleteGroup = () => {
    if (
      !window.confirm(
        "Delete this group for everyone? Messages and media will be removed."
      )
    ) {
      return;
    }
    run(
      "delete",
      async () => {
        await discussApi.deleteGroup(group.id, token);
        await onRemoved?.();
      },
      "Couldn't delete the group."
    );
  };

  return (
    <div
      className="discuss-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="discuss-modal discuss-group-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Group details"
      >
        <header className="discuss-modal-head">
          <h2>Group info</h2>
          <button
            type="button"
            className="discuss-composer-icon-btn"
            onClick={onClose}
            aria-label="Close group info"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="discuss-group-hero">
          <span className="discuss-group-icon-preview">
            {group.iconUrl ? (
              <img src={group.iconUrl} alt="" />
            ) : (
              initialsOf({ displayName: group.name })
            )}
          </span>
          {canManage && (
            <div className="discuss-group-icon-actions">
              <input
                ref={iconInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleIconSelect}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => iconInputRef.current?.click()}
                disabled={busy === "icon"}
              >
                <Camera size={14} aria-hidden="true" />
                {busy === "icon" ? "Uploading…" : "Change icon"}
              </button>
              {group.iconUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={removeIcon}
                  disabled={busy === "icon"}
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </div>

        {error && <p className="alert alert-error">{error}</p>}

        <div className="discuss-group-name-row">
          {canManage ? (
            <>
              <input
                type="text"
                className="discuss-group-name-input"
                value={nameDraft}
                maxLength={80}
                onChange={(event) => setNameDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveName();
                  }
                }}
                aria-label="Group name"
              />
              <button
                type="button"
                className="discuss-mini-btn primary"
                onClick={saveName}
                disabled={busy === "name" || nameDraft.trim() === group.name}
              >
                {busy === "name" ? "Saving…" : "Save"}
              </button>
            </>
          ) : (
            <strong className="discuss-group-name-static">
              {group.name}
            </strong>
          )}
        </div>

        <div className="discuss-group-members-head">
          <strong>Members ({group.memberCount})</strong>
        </div>

        {canManage && (
          <div className="discuss-group-add">
            <select
              value={addUserId}
              onChange={(event) => setAddUserId(event.target.value)}
              aria-label="Choose someone to add"
            >
              <option value="">Add from followers/following…</option>
              {addableContacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {displayNameOf(contact)} (@{contact.username})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="discuss-mini-btn primary"
              onClick={addMember}
              disabled={!addUserId || busy === "add"}
            >
              <UserPlus size={14} aria-hidden="true" />
              {busy === "add" ? "Adding…" : "Add"}
            </button>
          </div>
        )}

        <div className="discuss-group-members">
          {(group.members || []).map((member) => {
            const role = member.role || "member";
            const isSelf = member.id === accountId;
            const targetRole = role;
            const canRemove =
              !isSelf &&
              ((isOwner && targetRole !== "owner") ||
                (myRole === "admin" && targetRole === "member"));
            const isMemberBusy = busy === `role-${member.id}` ||
              busy === `remove-${member.id}`;
            return (
              <div key={member.id} className="discuss-group-member">
                <MemberAvatar member={member} />
                <div className="discuss-group-member-info">
                  <strong>
                    {displayNameOf(member)}
                    {isSelf ? " (you)" : ""}
                  </strong>
                  <span className="muted">@{member.username}</span>
                </div>
                <span className={`discuss-role-badge ${role}`}>
                  {role === "owner" && (
                    <Crown size={12} aria-hidden="true" />
                  )}
                  {role === "admin" && (
                    <Shield size={12} aria-hidden="true" />
                  )}
                  {role}
                </span>
                <div className="discuss-group-member-actions">
                  {isOwner && !isSelf && role === "member" && (
                    <button
                      type="button"
                      className="discuss-mini-btn"
                      onClick={() => changeRole(member, "admin")}
                      disabled={isMemberBusy}
                      title="Make admin"
                    >
                      Make admin
                    </button>
                  )}
                  {isOwner && !isSelf && role === "admin" && (
                    <>
                      <button
                        type="button"
                        className="discuss-mini-btn"
                        onClick={() => changeRole(member, "member")}
                        disabled={isMemberBusy}
                        title="Remove admin role"
                      >
                        Dismiss admin
                      </button>
                      <button
                        type="button"
                        className="discuss-mini-btn"
                        onClick={() => changeRole(member, "owner")}
                        disabled={isMemberBusy}
                        title="Transfer ownership"
                      >
                        <Crown size={12} aria-hidden="true" />
                        Transfer
                      </button>
                    </>
                  )}
                  {isOwner && !isSelf && role === "member" && (
                    <button
                      type="button"
                      className="discuss-mini-btn"
                      onClick={() => changeRole(member, "owner")}
                      disabled={isMemberBusy}
                      title="Transfer ownership"
                    >
                      <Crown size={12} aria-hidden="true" />
                      Transfer
                    </button>
                  )}
                  {canRemove && (
                    <button
                      type="button"
                      className="discuss-mini-btn danger"
                      onClick={() => removeMember(member)}
                      disabled={isMemberBusy}
                      title="Remove from group"
                    >
                      <UserMinus size={13} aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <footer className="discuss-group-footer">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={leaveGroup}
            disabled={busy === "leave" || busy === "delete"}
          >
            <LogOut size={14} aria-hidden="true" />
            {busy === "leave" ? "Leaving…" : "Leave group"}
          </button>
          {isOwner && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={deleteGroup}
              disabled={busy === "delete" || busy === "leave"}
            >
              <Trash2 size={14} aria-hidden="true" />
              {busy === "delete" ? "Deleting…" : "Delete group"}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
