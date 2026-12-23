import { useEffect, useRef, useState } from "react";
import { ImagePlus, Lock, Globe2, Trash2 } from "lucide-react";
import { groupsApi } from "../../../api/groups.js";
import { uploadGroupCover } from "../../../api/media.js";
import { getGroupCoverUrl, GROUP_CATEGORIES } from "../utils.js";
import GroupModalShell from "./GroupModalShell.jsx";

const MAX_COVER_BYTES = 8 * 1024 * 1024;

export default function GroupFormModal({
  mode = "create",
  group = null,
  token,
  onClose,
  onSaved,
}) {
  const editing = mode === "edit" && Boolean(group);
  const [name, setName] = useState(group?.name || "");
  const [description, setDescription] = useState(group?.description || "");
  const [privacy, setPrivacy] = useState(group?.privacy || "public");
  const [category, setCategory] = useState(group?.category || "general");
  const [rules, setRules] = useState(group?.rules || "");
  const [requirePostApproval, setRequirePostApproval] = useState(
    Boolean(group?.requirePostApproval)
  );
  const [allowMemberPosts, setAllowMemberPosts] = useState(
    group?.allowMemberPosts !== false
  );
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState(
    group?.coverUrl ? getGroupCoverUrl(group.coverUrl, 1200) : ""
  );
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const objectUrlRef = useRef(null);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    []
  );

  const pickCover = (file) => {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for the cover.");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setError("Cover image must be under 8 MB.");
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    setCoverFile(file);
    setCoverPreview(objectUrl);
    setCoverRemoved(false);
  };

  const removeCover = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setCoverFile(null);
    setCoverPreview("");
    setCoverRemoved(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setError("");

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Group name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      let coverUrl = coverRemoved ? null : group?.coverUrl || null;
      if (coverFile) {
        setUploadProgress(0);
        coverUrl = await uploadGroupCover(coverFile, token, {
          onProgress: (value) => setUploadProgress(value),
        });
      }

      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        privacy,
        coverUrl,
        category,
        rules: rules.trim() || null,
        requirePostApproval,
        allowMemberPosts,
      };

      const res = editing
        ? await groupsApi.update(group.slug, payload, token)
        : await groupsApi.create(payload, token);
      const savedGroup = res?.data?.group ?? res?.group;
      onSaved?.(savedGroup);
    } catch (err) {
      setError(err?.message || "Couldn't save this group. Please try again.");
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  return (
    <GroupModalShell
      title={editing ? "Edit group" : "Create a group"}
      onClose={onClose}
      busy={saving}
    >
      <form className="group-form" onSubmit={submit}>
        <div className="group-form-cover">
          {coverPreview ? (
            <img src={coverPreview} alt="Group cover preview" />
          ) : (
            <div className="group-form-cover-placeholder">
              <ImagePlus size={26} aria-hidden="true" />
              <span>Add a cover photo (optional)</span>
            </div>
          )}
          <div className="group-form-cover-actions">
            <label className="btn btn-ghost btn-sm" htmlFor="group-cover-input">
              <ImagePlus size={15} aria-hidden="true" />
              {coverPreview ? "Change cover" : "Upload cover"}
            </label>
            <input
              id="group-cover-input"
              type="file"
              accept="image/*"
              hidden
              disabled={saving}
              onChange={(event) => pickCover(event.target.files?.[0])}
            />
            {coverPreview && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={removeCover}
                disabled={saving}
              >
                <Trash2 size={15} aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
          {uploadProgress !== null && (
            <p className="group-form-hint" role="status">
              Uploading cover… {Math.round(uploadProgress * 100)}%
            </p>
          )}
        </div>

        <div className="group-form-field">
          <label htmlFor="group-name">Group name</label>
          <input
            id="group-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. React Developers"
            maxLength={80}
            required
            disabled={saving}
          />
        </div>

        <div className="group-form-field">
          <label htmlFor="group-description">Description</label>
          <textarea
            id="group-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this group about?"
            rows={3}
            maxLength={1000}
            disabled={saving}
          />
        </div>

        <div className="group-form-field">
          <label htmlFor="group-category">Category</label>
          <select
            id="group-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            disabled={saving}
          >
            {GROUP_CATEGORIES.filter((item) => item.value !== "all").map(
              (item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              )
            )}
          </select>
        </div>

        <div className="group-form-field">
          <label htmlFor="group-rules">Group rules (optional)</label>
          <textarea
            id="group-rules"
            value={rules}
            onChange={(event) => setRules(event.target.value)}
            placeholder="List a few simple rules members should follow…"
            rows={4}
            maxLength={3000}
            disabled={saving}
          />
        </div>

        <fieldset className="group-form-field group-form-privacy">
          <legend>Privacy</legend>
          <div className="group-form-privacy-options">
            <label
              className={`group-form-radio ${
                privacy === "public" ? "selected" : ""
              }`}
            >
              <input
                type="radio"
                name="group-privacy"
                value="public"
                checked={privacy === "public"}
                onChange={() => setPrivacy("public")}
                disabled={saving}
              />
              <Globe2 size={17} aria-hidden="true" />
              <span>
                <strong>Public</strong>
                <small>Anyone can see the group and its posts.</small>
              </span>
            </label>
            <label
              className={`group-form-radio ${
                privacy === "private" ? "selected" : ""
              }`}
            >
              <input
                type="radio"
                name="group-privacy"
                value="private"
                checked={privacy === "private"}
                onChange={() => setPrivacy("private")}
                disabled={saving}
              />
              <Lock size={17} aria-hidden="true" />
              <span>
                <strong>Private</strong>
                <small>Only members can see posts. New members need approval.</small>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="group-form-toggles">
          <label className="group-form-toggle">
            <input
              type="checkbox"
              checked={allowMemberPosts}
              onChange={(event) => setAllowMemberPosts(event.target.checked)}
              disabled={saving}
            />
            <span>
              <strong>Allow members to create posts</strong>
              <small>
                Turn off to make this an announcement-only group where admins post.
              </small>
            </span>
          </label>
          <label className="group-form-toggle">
            <input
              type="checkbox"
              checked={requirePostApproval}
              onChange={(event) => setRequirePostApproval(event.target.checked)}
              disabled={saving}
            />
            <span>
              <strong>Require admin approval for new posts</strong>
              <small>
                Member posts wait in a queue until an admin approves them.
              </small>
            </span>
          </label>
        </div>

        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}

        <div className="group-form-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving
              ? uploadProgress !== null
                ? "Uploading…"
                : "Saving…"
              : editing
                ? "Save changes"
                : "Create group"}
          </button>
        </div>
      </form>
    </GroupModalShell>
  );
}
