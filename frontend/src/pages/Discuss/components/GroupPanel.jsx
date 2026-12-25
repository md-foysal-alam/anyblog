import { useMemo, useRef, useState } from "react";
import {
  Camera,
  Crown,
  LogOut,
  Search,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { discussApi } from "../../../api/discuss.js";
import { uploadChatMedia } from "../../../api/media.js";
import { displayNameOf, initialsOf } from "../utils.js";
import Avatar from "./Avatar.jsx";
import ModalShell from "./ModalShell.jsx";

const ROLE_ORDER = { owner: 0, admin: 1, member: 2 };

export default function GroupPanel({
  group,
  accountId,
  token,
  contacts,
  onClose,
  onChanged,
  onRemoved,
}) {
  const resetKey = `${group?.id ?? ""}\u0000${group?.name ?? ""}`;
  const createPanelState = () => ({
    key: resetKey,
    nameDraft: group?.name || "",
    addSearch: "",
    memberSearch: "",
    busy: "",
    error: "",
  });
  const [panelState, setPanelState] = useState(createPanelState);
  const currentPanel =
    panelState.key === resetKey ? panelState : createPanelState();
  const { nameDraft, addSearch, memberSearch, busy, error } = currentPanel;
  const updatePanel = (patch) =>
    setPanelState((previous) => ({
      ...(previous.key === resetKey ? previous : createPanelState()),
      ...patch,
    }));
  const setNameDraft = (value) => updatePanel({ nameDraft: value });
  const setAddSearch = (value) => updatePanel({ addSearch: value });
  const setMemberSearch = (value) => updatePanel({ memberSearch: value });
  const setBusy = (value) => updatePanel({ busy: value });
  const setError = (value) => updatePanel({ error: value });
  const iconInputRef = useRef(null);

  const myRole = group?.myRole || "member";
  const canManage = myRole === "owner" || myRole === "admin";
  const isOwner = myRole === "owner";

  const members = useMemo(() => {
    const list = group?.members;
    return Array.isArray(list) ? list : [];
  }, [group?.members]);

  const memberIds = useMemo(
    () => new Set(members.map((member) => member.id)),
    [members]
  );

  const addableContacts = useMemo(
    () => (contacts || []).filter((contact) => !memberIds.has(contact.id)),
    [contacts, memberIds]
  );

  const visibleAddableContacts = useMemo(() => {
    const query = addSearch.trim().toLowerCase();
    if (!query) return addableContacts;
    return addableContacts.filter((contact) =>
      `${displayNameOf(contact)} ${contact.username || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [addableContacts, addSearch]);

  const visibleMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    const sortedMembers = [...members].sort((a, b) => {
      const roleDiff =
        (ROLE_ORDER[a.role] ?? 3) - (ROLE_ORDER[b.role] ?? 3);
      if (roleDiff !== 0) return roleDiff;
      return (
        new Date(a.joinedAt || 0).getTime() -
        new Date(b.joinedAt || 0).getTime()
      );
    });
    if (!query) return sortedMembers;
    return sortedMembers.filter((member) =>
      `${displayNameOf(member)} ${member.username || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [members, memberSearch]);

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

  const addMember = (userId) => {
    if (!userId) return;
    run(
      `add-${userId}`,
      async () => {
        await discussApi.addGroupMember(group.id, userId, token);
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
    if (!window.confirm(`Remove ${displayNameOf(member)} from the group?`)) {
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

  const memberCount = group.memberCount ?? members.length;

  return (
    <ModalShell
      as="section"
      label="Group details"
      className="discuss-group-panel"
      onClose={onClose}
    >
      <header className="discuss-modal-head">
        <h2>Group info</h2>
        <button
          type="button"
          className="discuss-modal-close"
          onClick={onClose}
          aria-label="Close group info"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="discuss-group-hero">
        <div className="discuss-group-avatar-wrap">
          <span className="discuss-group-icon-preview">
            {group.iconUrl ? (
              <img src={group.iconUrl} alt="" />
            ) : (
              initialsOf({ displayName: group.name })
            )}
          </span>
          {canManage && (
            <button
              type="button"
              className="discuss-group-icon-edit"
              onClick={() => iconInputRef.current?.click()}
              disabled={busy === "icon"}
              aria-label="Change group icon"
              title="Change group icon"
            >
              <Camera size={15} aria-hidden="true" />
            </button>
          )}
          <input
            ref={iconInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleIconSelect}
          />
        </div>

        {canManage ? (
          <div className="discuss-group-name-row">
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
          </div>
        ) : (
          <strong className="discuss-group-name-static">{group.name}</strong>
        )}

        <div className="discuss-group-meta">
          <span>{memberCount} members</span>
          <span className={`discuss-role-badge ${myRole}`}>
            {myRole === "owner" && <Crown size={12} aria-hidden="true" />}
            {myRole === "admin" && <Shield size={12} aria-hidden="true" />}
            {myRole === "owner" ? "Owner" : myRole === "admin" ? "Admin" : "Member"}
          </span>
        </div>

        {canManage && group.iconUrl && (
          <button
            type="button"
            className="discuss-group-remove-photo"
            onClick={removeIcon}
            disabled={busy === "icon"}
          >
            {busy === "icon" ? "Updating…" : "Remove photo"}
          </button>
        )}
      </div>

      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}

      {canManage && group.kind !== "paid_group" && (
        <section className="discuss-group-section">
          <div className="discuss-group-section-head">
            <strong>Add members</strong>
            <span className="muted">{addableContacts.length} available</span>
          </div>

          <div className="discuss-group-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={addSearch}
              onChange={(event) => setAddSearch(event.target.value)}
              placeholder="Search followers and following"
              aria-label="Search people to add"
            />
          </div>

          <div className="discuss-group-add-list">
            {visibleAddableContacts.length === 0 ? (
              <p className="muted discuss-group-empty">
                {addableContacts.length === 0
                  ? "Everyone in your followers and following is already here."
                  : "No people match your search."}
              </p>
            ) : (
              visibleAddableContacts.map((contact) => {
                const adding = busy === `add-${contact.id}`;
                return (
                  <div key={contact.id} className="discuss-group-add-item">
                    <Avatar user={contact} size="sm" />
                    <div className="discuss-group-member-info">
                      <strong>{displayNameOf(contact)}</strong>
                      <span className="muted">@{contact.username}</span>
                    </div>
                    <button
                      type="button"
                      className="discuss-mini-btn primary"
                      onClick={() => addMember(contact.id)}
                      disabled={Boolean(busy)}
                    >
                      <UserPlus size={13} aria-hidden="true" />
                      {adding ? "Adding…" : "Add"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      <section className="discuss-group-section">
        <div className="discuss-group-members-head">
          <strong>Members ({memberCount})</strong>
        </div>

        <div className="discuss-group-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            value={memberSearch}
            onChange={(event) => setMemberSearch(event.target.value)}
            placeholder="Search members"
            aria-label="Search group members"
          />
        </div>

        <div className="discuss-group-members">
          {visibleMembers.length === 0 ? (
            <p className="muted discuss-group-empty">No members match your search.</p>
          ) : (
            visibleMembers.map((member) => {
              const role = member.role || "member";
              const isSelf = member.id === accountId;
              const canRemove =
                !isSelf &&
                ((isOwner && role !== "owner") ||
                  (myRole === "admin" && role === "member"));
              const isMemberBusy =
                busy === `role-${member.id}` ||
                busy === `remove-${member.id}`;
              return (
                <div key={member.id} className="discuss-group-member">
                  <Avatar user={member} size="sm" />
                  <div className="discuss-group-member-info">
                    <strong>
                      {displayNameOf(member)}
                      {isSelf ? " (you)" : ""}
                    </strong>
                    <span className="muted">@{member.username}</span>
                  </div>
                  <span className={`discuss-role-badge ${role}`}>
                    {role === "owner" && <Crown size={12} aria-hidden="true" />}
                    {role === "admin" && <Shield size={12} aria-hidden="true" />}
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
                      <button
                        type="button"
                        className="discuss-mini-btn"
                        onClick={() => changeRole(member, "member")}
                        disabled={isMemberBusy}
                        title="Remove admin role"
                      >
                        Dismiss admin
                      </button>
                    )}
                    {isOwner && !isSelf && (role === "member" || role === "admin") && (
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
            })
          )}
        </div>
      </section>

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
    </ModalShell>
  );
}
