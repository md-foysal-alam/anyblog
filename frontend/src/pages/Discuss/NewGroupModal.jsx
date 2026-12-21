import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, X } from "lucide-react";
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

export default function NewGroupModal({ contacts, token, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [iconUrl, setIconUrl] = useState("");
  const [iconPreview, setIconPreview] = useState("");
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const iconInputRef = useRef(null);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(
    () => () => {
      if (iconPreview) URL.revokeObjectURL(iconPreview);
    },
    [iconPreview]
  );

  const visibleContacts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return contacts || [];
    return (contacts || []).filter((contact) =>
      `${displayNameOf(contact)} ${contact.username || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [contacts, search]);

  const toggleContact = (id) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id]
    );
  };

  const handleIconSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !token) return;
    if (!file.type.startsWith("image/")) {
      setError("Group icon must be an image.");
      return;
    }
    if (iconPreview) URL.revokeObjectURL(iconPreview);
    const preview = URL.createObjectURL(file);
    setIconPreview(preview);
    setIconUrl("");
    setUploadingIcon(true);
    setError("");
    try {
      const url = await uploadChatMedia(file, token, { mediaType: "image" });
      setIconUrl(url);
    } catch (err) {
      setIconUrl("");
      setError(err?.message || "Couldn't upload the group icon.");
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleCreate = async (event) => {
    event?.preventDefault?.();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Group name is required.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Choose at least one person to add.");
      return;
    }
    if (submitting || uploadingIcon) return;
    setSubmitting(true);
    setError("");
    try {
      const data = await discussApi.createGroup(
        trimmed,
        selectedIds,
        iconUrl || null,
        token
      );
      const conversation = data?.conversation;
      if (!conversation) throw new Error("Couldn't create the group.");
      onCreated?.(conversation);
    } catch (err) {
      setError(err?.message || "Couldn't create the group.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="discuss-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="discuss-modal discuss-new-group"
        role="dialog"
        aria-modal="true"
        aria-label="New group"
        onSubmit={handleCreate}
      >
        <header className="discuss-modal-head">
          <h2>New group</h2>
          <button
            type="button"
            className="discuss-composer-icon-btn"
            onClick={onClose}
            aria-label="Close new group"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="discuss-new-group-head">
          <button
            type="button"
            className="discuss-group-icon-preview discuss-group-icon-pick"
            onClick={() => iconInputRef.current?.click()}
            aria-label="Choose group icon"
          >
            {iconPreview ? (
              <img src={iconPreview} alt="" />
            ) : name.trim() ? (
              initialsOf({ displayName: name })
            ) : (
              <Camera size={22} aria-hidden="true" />
            )}
            <span className="discuss-group-icon-overlay">
              <Camera size={14} aria-hidden="true" />
            </span>
          </button>
          <input
            ref={iconInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={handleIconSelect}
          />
          <div className="discuss-new-group-name">
            <label htmlFor="discuss-group-name">Group name</label>
            <input
              id="discuss-group-name"
              type="text"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="Weekend crew"
              autoFocus
            />
            {uploadingIcon && (
              <span className="muted discuss-group-uploading">
                Uploading group icon…
              </span>
            )}
          </div>
        </div>

        {error && <p className="alert alert-error">{error}</p>}

        <div className="discuss-new-group-members-head">
          <strong>Add members</strong>
          <span className="muted">{selectedIds.length} selected</span>
        </div>

        <input
          type="search"
          className="discuss-search-input discuss-new-group-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search followers and following"
          aria-label="Search people to add"
        />

        <div className="discuss-new-group-list">
          {visibleContacts.length === 0 ? (
            <p className="muted discuss-new-group-empty">
              {(contacts || []).length === 0
                ? "Follow people or gain followers to create a group."
                : "No people match your search."}
            </p>
          ) : (
            visibleContacts.map((contact) => {
              const selected = selectedIds.includes(contact.id);
              return (
                <button
                  key={contact.id}
                  type="button"
                  className={`discuss-new-group-person${
                    selected ? " selected" : ""
                  }`}
                  onClick={() => toggleContact(contact.id)}
                  aria-pressed={selected}
                >
                  <span className="discuss-avatar discuss-avatar-sm" aria-hidden="true">
                    {contact.avatarUrl ? (
                      <img src={contact.avatarUrl} alt="" loading="lazy" />
                    ) : (
                      initialsOf(contact)
                    )}
                  </span>
                  <span className="discuss-new-group-person-body">
                    <strong>{displayNameOf(contact)}</strong>
                    <span className="muted">@{contact.username}</span>
                  </span>
                  <span className="discuss-new-group-check" aria-hidden="true">
                    {selected && <Check size={14} />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <footer className="discuss-modal-footer">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={
              submitting ||
              uploadingIcon ||
              !name.trim() ||
              selectedIds.length === 0
            }
          >
            {submitting ? "Creating…" : "Create group"}
          </button>
        </footer>
      </form>
    </div>
  );
}
