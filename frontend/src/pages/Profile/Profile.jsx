import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Droplet, ImagePlus, Phone, Users } from "lucide-react";
import { buildProfilePath } from "../../api/postUrl.js";
import { BLOOD_GROUPS } from "../../api/users.js";
import {
  isReservedUsername,
  RESERVED_USERNAME_MESSAGE,
} from "../../utils/username.js";
import { SOCIAL_LINKS } from "../Dashboard/Components/constants.js";
import {
  AVATAR_IMAGE_MAX_DIMENSION,
  COVER_IMAGE_ASPECT_RATIO,
  COVER_IMAGE_MAX_DIMENSION,
  cropImageFile,
  getCropTransformStyle,
  resizeImageFile,
} from "../../api/media.js";
import { request } from "../../api/base.js";
import { useAuth } from "../../context/AuthContext.jsx";
import Header from "../../Components/Header.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import "./Profile.css";

const ImageCropper = lazy(() => import("../../Components/ImageCropper.jsx"));

const SOCIAL_PLACEHOLDERS = {
  websiteUrl: "https://yourwebsite.com",
  twitterUrl: "https://x.com/username",
  facebookUrl: "https://facebook.com/username",
  githubUrl: "https://github.com/username",
  linkedinUrl: "https://linkedin.com/in/username",
};

const SOCIAL_FIELDS = SOCIAL_LINKS.map((field) => ({
  ...field,
  placeholder: SOCIAL_PLACEHOLDERS[field.key],
}));

const BIO_MAX = 280;
const USERNAME_RE = /^[a-z0-9_][a-zA-Z0-9_]{2,29}$/;
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;
const PHONE_ALLOWED_RE = /^[+()\d\s.-]{6,24}$/;
const isUrlLike = (value) => value === "" || URL_RE.test(value.trim());
const isPhoneLike = (value) => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (!PHONE_ALLOWED_RE.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "").length;
  return digits >= 6 && digits <= 15;
};

export default function Profile() {
  usePageMeta({
    title: "Edit profile",
    description: "Update your anyBlog profile, avatar, bio, and social links.",
    path: "/profile",
    noindex: true,
  });

  const { account, token, refreshAccount } = useAuth();
  const nav = useNavigate();

  const [form, setForm] = useState({
    username: account?.username || "",
    displayName: account?.displayName || "",
    bio: account?.bio || "",
    currentCity: account?.currentCity || "",
    hometown: account?.hometown || "",
    workplace: account?.workplace || "",
    education: account?.education || "",
    relationshipStatus: account?.relationshipStatus || "",
    birthday: account?.birthday || "",
    gender: account?.gender || "",
    languages: account?.languages || "",
    interests: account?.interests || "",
    phoneNumber: account?.phoneNumber || "",
    bloodGroup: account?.bloodGroup || "",
    websiteUrl: account?.websiteUrl || "",
    twitterUrl: account?.twitterUrl || "",
    facebookUrl: account?.facebookUrl || "",
    githubUrl: account?.githubUrl || "",
    linkedinUrl: account?.linkedinUrl || "",
  });
  const [showPhoneOnProfile, setShowPhoneOnProfile] = useState(
    account?.showPhoneOnProfile === true
  );
  const [showGroupsOnProfile, setShowGroupsOnProfile] = useState(
    account?.showGroupsOnProfile !== false
  );
  const [showPersonalDetailsOnProfile, setShowPersonalDetailsOnProfile] = useState(
    account?.showPersonalDetailsOnProfile === true
  );

  const [avatar, setAvatar] = useState(null);
  const [preview, setPreview] = useState(null);
  const [avatarCrop, setAvatarCrop] = useState(null);
  const [isAvatarCropOpen, setIsAvatarCropOpen] = useState(false);

  const [cover, setCover] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [coverCrop, setCoverCrop] = useState(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [isCoverCropOpen, setIsCoverCropOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState({});

  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const previewUrlRef = useRef(null);
  const coverPreviewUrlRef = useRef(null);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (coverPreviewUrlRef.current) {
        URL.revokeObjectURL(coverPreviewUrlRef.current);
      }
    },
    []
  );

  const previewAvatar =
    preview ||
    account?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(form.username || account?.username || "U")}&background=af6a51&color=fff`;
  const previewCover =
    coverPreview || (!removeCover ? account?.coverUrl : "") || "";
  const avatarObjectPosition = avatarCrop
    ? `${avatarCrop.x}% ${avatarCrop.y}%`
    : "50% 50%";
  const avatarCropStyle = {
    objectPosition: avatarObjectPosition,
    ...getCropTransformStyle({
      zoom: avatarCrop?.zoom ?? 1,
      rotation: avatarCrop?.rotation ?? 0,
      aspectRatio: 1,
      origin: avatarObjectPosition,
    }),
  };
  const coverObjectPosition = coverCrop
    ? `${coverCrop.x}% ${coverCrop.y}%`
    : "50% 50%";
  const coverCropStyle = {
    objectPosition: coverObjectPosition,
    ...getCropTransformStyle({
      zoom: coverCrop?.zoom ?? 1,
      rotation: coverCrop?.rotation ?? 0,
      aspectRatio: COVER_IMAGE_ASPECT_RATIO,
      origin: coverObjectPosition,
    }),
  };

  /* ---------------- dirty detection ---------------- */
  const dirty = useMemo(
    () =>
      avatar !== null ||
      cover !== null ||
      removeCover ||
      form.username !== (account?.username || "") ||
      form.displayName !== (account?.displayName || "") ||
      form.bio !== (account?.bio || "") ||
      ["currentCity", "hometown", "workplace", "education", "relationshipStatus", "birthday", "gender", "languages", "interests"].some((key) => form[key] !== (account?.[key] || "")) ||
      form.phoneNumber !== (account?.phoneNumber || "") ||
      showPhoneOnProfile !== (account?.showPhoneOnProfile === true) ||
      form.bloodGroup !== (account?.bloodGroup || "") ||
      form.websiteUrl !== (account?.websiteUrl || "") ||
      form.twitterUrl !== (account?.twitterUrl || "") ||
      form.facebookUrl !== (account?.facebookUrl || "") ||
      form.githubUrl !== (account?.githubUrl || "") ||
      form.linkedinUrl !== (account?.linkedinUrl || "") ||
      showGroupsOnProfile !== (account?.showGroupsOnProfile !== false) ||
      showPersonalDetailsOnProfile !== (account?.showPersonalDetailsOnProfile === true),
    [form, avatar, cover, removeCover, account, showPhoneOnProfile, showGroupsOnProfile, showPersonalDetailsOnProfile]
  );

  /* ---------------- validation ---------------- */
  const urlErrors = useMemo(() => {
    const nextErrors = {};
    for (const field of SOCIAL_FIELDS) {
      if (!isUrlLike(form[field.key])) {
        nextErrors[field.key] = "Must start with http:// or https://";
      }
    }
    return nextErrors;
  }, [form]);
  const phoneError = useMemo(
    () =>
      isPhoneLike(form.phoneNumber)
        ? ""
        : "Enter a valid mobile number (6–15 digits).",
    [form.phoneNumber]
  );
  const usernameError = useMemo(() => {
    const value = form.username.trim();
    if (isReservedUsername(value)) {
      return RESERVED_USERNAME_MESSAGE;
    }
    if (!USERNAME_RE.test(value)) {
      return "3-30 chars: letters, numbers, underscore (first letter lowercase)";
    }
    return "";
  }, [form.username]);
  const hasErrors =
    Object.keys(urlErrors).length > 0 ||
    Boolean(usernameError) ||
    Boolean(phoneError);

  /* ---------------- handlers ---------------- */
  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  const blur = (key) => () =>
    setTouched((current) => ({ ...current, [key]: true }));

  const onAvatarPick = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please pick an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Avatar must be under 5 MB.");
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setError("");
    setAvatar(file);
    setPreview(url);
    setAvatarCrop(null);
  };

  const clearAvatar = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreview(null);
    setAvatar(null);
    setAvatarCrop(null);
    setIsAvatarCropOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onCoverPick = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please pick an image file for your cover photo.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Cover photo must be under 5 MB.");
      return;
    }
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    coverPreviewUrlRef.current = url;
    setError("");
    setCover(file);
    setCoverPreview(url);
    setCoverCrop(null);
    setRemoveCover(false);
  };

  const clearNewCover = () => {
    if (coverPreviewUrlRef.current) {
      URL.revokeObjectURL(coverPreviewUrlRef.current);
    }
    coverPreviewUrlRef.current = null;
    setCoverPreview(null);
    setCover(null);
    setCoverCrop(null);
    setIsCoverCropOpen(false);
    if (coverInputRef.current) coverInputRef.current.value = "";
  };

  const handleRemoveCover = () => {
    clearNewCover();
    setRemoveCover(Boolean(account?.coverUrl));
  };

  const submit = useCallback(async (event) => {
    if (event) event.preventDefault();
    if (loading || hasErrors) return;

    setError("");
    setLoading(true);
    try {
      const fd = new FormData();
      const username = form.username.trim();
      if (username !== (account?.username || "")) {
        fd.append("username", username);
      }
      fd.append("displayName", form.displayName);
      fd.append("bio", form.bio);
      for (const key of ["currentCity", "hometown", "workplace", "education", "relationshipStatus", "birthday", "gender", "languages", "interests"]) {
        fd.append(key, form[key]);
      }
      fd.append("showPersonalDetailsOnProfile", String(showPersonalDetailsOnProfile));
      fd.append("phoneNumber", form.phoneNumber.trim());
      fd.append("showPhoneOnProfile", String(showPhoneOnProfile));
      fd.append("bloodGroup", form.bloodGroup);
      fd.append("websiteUrl", form.websiteUrl);
      fd.append("twitterUrl", form.twitterUrl);
      fd.append("facebookUrl", form.facebookUrl);
      fd.append("githubUrl", form.githubUrl);
      fd.append("linkedinUrl", form.linkedinUrl);
      fd.append("showGroupsOnProfile", String(showGroupsOnProfile));
      if (avatar) {
        fd.append(
          "avatar",
          avatarCrop
            ? await cropImageFile(avatar, {
                aspectRatio: 1,
                position: avatarCrop,
                zoom: avatarCrop.zoom ?? 1,
                rotation: avatarCrop.rotation ?? 0,
                maxDimension: AVATAR_IMAGE_MAX_DIMENSION,
              })
            : await resizeImageFile(avatar, AVATAR_IMAGE_MAX_DIMENSION)
        );
      }
      if (cover) {
        fd.append(
          "cover",
          coverCrop
            ? await cropImageFile(cover, {
                aspectRatio: COVER_IMAGE_ASPECT_RATIO,
                position: coverCrop,
                zoom: coverCrop.zoom ?? 1,
                rotation: coverCrop.rotation ?? 0,
                maxDimension: COVER_IMAGE_MAX_DIMENSION,
              })
            : await resizeImageFile(cover, COVER_IMAGE_MAX_DIMENSION)
        );
      } else if (removeCover) {
        fd.append("removeCover", "true");
      }

      await request("/profile", { method: "PUT", body: fd, token });

      await refreshAccount();
      nav("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [loading, hasErrors, form, avatar, avatarCrop, cover, coverCrop, removeCover, showPhoneOnProfile, showGroupsOnProfile, showPersonalDetailsOnProfile, token, refreshAccount, nav, account]);

  /* ---------------- ⌘/Ctrl + S ---------------- */
  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        setTouched((current) => ({
          ...current,
          username: true,
          phoneNumber: true,
          ...Object.fromEntries(SOCIAL_FIELDS.map((field) => [field.key, true])),
        }));
        if (hasErrors) return;
        submit(event);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [hasErrors, submit]);

  /* ---------------- unsaved-changes guard ---------------- */
  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return (
    <>
      <Header>
        {account?.username ? (
          <Link
            to={buildProfilePath(account.username)}
            className="header-account-label"
          >
            @{account.username}
          </Link>
        ) : (
          <span className="header-account-label">@{account?.username}</span>
        )}
        <button
          className="btn btn-ghost btn-sm"
          type="button"
          onClick={() => nav("/dashboard")}
          disabled={loading}
        >
          Cancel
        </button>
      </Header>

      <main className="profile-container profile-page">
        <form onSubmit={submit} className="profile-card">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="profile-section profile-page-heading">
            <span className="profile-eyebrow">YOUR ACCOUNT</span>
            <h1>Edit your profile</h1>
            <p className="muted">Update how you appear across the anyBlog community.</p>
          </div>

          {/* ---------- cover photo ---------- */}
          <div className="profile-cover-block">
            <div className="profile-cover-head">
              <div>
                <div className="profile-avatar-label">Cover photo</div>
                <p className="muted">
                  Banner shown at the top of your profile · JPG, PNG, WebP or GIF · max 5 MB.
                </p>
              </div>
              <div className="profile-avatar-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={loading}
                >
                  <ImagePlus size={15} aria-hidden="true" />
                  {previewCover ? "Change cover" : "Upload cover"}
                </button>
                {cover && (
                  <button
                    type="button"
                    className="profile-avatar-adjust"
                    onClick={() => setIsCoverCropOpen(true)}
                    disabled={
                      loading ||
                      ["image/gif", "image/svg+xml"].includes(
                        cover.type.toLowerCase()
                      )
                    }
                  >
                    Adjust crop
                  </button>
                )}
                {previewCover && (
                  <button
                    type="button"
                    className="profile-avatar-remove"
                    onClick={cover ? clearNewCover : handleRemoveCover}
                    disabled={loading}
                  >
                    {cover ? "Undo" : "Remove cover"}
                  </button>
                )}
              </div>
            </div>
            <input
              id="cover-upload"
              ref={coverInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => onCoverPick(event.target.files?.[0])}
            />
            <button
              type="button"
              className={`profile-cover-preview${previewCover ? " has-image" : ""}`}
              onClick={() => coverInputRef.current?.click()}
              disabled={loading}
              aria-label="Choose profile cover photo"
            >
              {previewCover ? (
                <img
                  src={previewCover}
                  alt="Cover preview"
                  style={cover ? coverCropStyle : undefined}
                />
              ) : (
                <span className="profile-cover-empty">
                  <ImagePlus size={20} aria-hidden="true" />
                  <span>Add a wide banner photo for your profile</span>
                </span>
              )}
            </button>
          </div>

          {/* ---------- avatar ---------- */}
          <div className="profile-avatar-row">
            <label
              className="profile-avatar-btn"
              htmlFor="avatar-upload"
              title="Change profile picture"
            >
              <img
                src={previewAvatar}
                alt="Avatar preview"
                className="profile-avatar-img"
                style={avatarCropStyle}
              />
              <span className="profile-avatar-overlay">Change</span>
            </label>
            <input
              id="avatar-upload"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => onAvatarPick(event.target.files?.[0])}
            />

            <div className="profile-avatar-meta">
              <div className="profile-avatar-label">Profile picture</div>
              <p className="muted">
                JPG, PNG, WebP or GIF · max 5 MB. Large photos are resized before saving.
              </p>
              {avatar && (
                <div className="profile-avatar-actions">
                  <button
                    type="button"
                    className="profile-avatar-adjust"
                    onClick={() => setIsAvatarCropOpen(true)}
                    disabled={
                      loading ||
                      ["image/gif", "image/svg+xml"].includes(
                        avatar.type.toLowerCase()
                      )
                    }
                    title={
                      ["image/gif", "image/svg+xml"].includes(
                        avatar.type.toLowerCase()
                      )
                        ? "Animated GIF and SVG images cannot be cropped"
                        : undefined
                    }
                  >
                    Adjust crop
                  </button>
                  <button
                    type="button"
                    className="profile-avatar-remove"
                    onClick={clearAvatar}
                    disabled={loading}
                  >
                    Remove new photo
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ---------- username ---------- */}
          <div className={`profile-field ${touched.username && usernameError ? "has-error" : ""}`}>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              value={form.username}
              onChange={(event) => {
                const value = event.target.value;
                const username = value
                  ? value.charAt(0).toLowerCase() + value.slice(1)
                  : value;
                setForm((current) => ({
                  ...current,
                  username,
                }));
              }}
              onBlur={blur("username")}
              placeholder="your_username"
              autoComplete="username"
              pattern="[a-z0-9_][a-zA-Z0-9_]{2,29}"
              title="3-30 letters, numbers, or underscore (first letter lowercase)"
              maxLength={30}
              required
            />
            <small className="muted profile-field-hint">
              3-30 chars: letters, numbers, _ (first letter lowercase)
            </small>
            {touched.username && usernameError && (
              <span className="profile-field-error">{usernameError}</span>
            )}
          </div>

          {/* ---------- display name ---------- */}
          <div className="profile-field">
            <label htmlFor="displayName">Display name</label>
            <input
              id="displayName"
              value={form.displayName}
              onChange={set("displayName")}
              placeholder="Your name"
              maxLength={64}
            />
          </div>

          {/* ---------- bio ---------- */}
          <div className="profile-field">
            <label htmlFor="bio">Bio</label>
            <textarea
              id="bio"
              value={form.bio}
              onChange={set("bio")}
              placeholder="Tell readers a little about yourself…"
              rows={3}
              maxLength={BIO_MAX}
            />
            <div className={`profile-char ${form.bio.length > BIO_MAX * 0.9 ? "warn" : ""}`}>
              {form.bio.length} / {BIO_MAX}
            </div>
          </div>

          <div className="profile-section-head">
            <h3>Personal details</h3>
            <p className="muted">Add the details people commonly share on a social profile. Hidden from others by default.</p>
          </div>
          <div className="profile-personal-grid">
            <div className="profile-field"><label htmlFor="currentCity">Lives in</label><input id="currentCity" value={form.currentCity} onChange={set("currentCity")} placeholder="Current city" maxLength={120} /></div>
            <div className="profile-field"><label htmlFor="hometown">Hometown</label><input id="hometown" value={form.hometown} onChange={set("hometown")} placeholder="Where you grew up" maxLength={120} /></div>
            <div className="profile-field"><label htmlFor="workplace">Work</label><input id="workplace" value={form.workplace} onChange={set("workplace")} placeholder="Company or role" maxLength={160} /></div>
            <div className="profile-field"><label htmlFor="education">Education</label><input id="education" value={form.education} onChange={set("education")} placeholder="School, college, or university" maxLength={200} /></div>
            <div className="profile-field"><label htmlFor="relationshipStatus">Relationship status</label><select id="relationshipStatus" value={form.relationshipStatus} onChange={set("relationshipStatus")}><option value="">Not specified</option><option>Single</option><option>In a relationship</option><option>Engaged</option><option>Married</option><option>It's complicated</option><option>Prefer not to say</option></select></div>
            <div className="profile-field"><label htmlFor="birthday">Birthday</label><input id="birthday" type="date" value={form.birthday} onChange={set("birthday")} /></div>
            <div className="profile-field"><label htmlFor="gender">Gender</label><input id="gender" value={form.gender} onChange={set("gender")} placeholder="Optional" maxLength={80} /></div>
            <div className="profile-field"><label htmlFor="languages">Languages</label><input id="languages" value={form.languages} onChange={set("languages")} placeholder="e.g. English, বাংলা" maxLength={300} /></div>
            <div className="profile-field profile-personal-wide"><label htmlFor="interests">Interests</label><textarea id="interests" value={form.interests} onChange={set("interests")} placeholder="Topics, hobbies, or things you enjoy" rows={2} maxLength={500} /></div>
          </div>
          <label className="profile-toggle-row profile-personal-visibility" htmlFor="showPersonalDetailsOnProfile">
            <input id="showPersonalDetailsOnProfile" type="checkbox" checked={showPersonalDetailsOnProfile} onChange={(event) => setShowPersonalDetailsOnProfile(event.target.checked)} />
            <span>Show these personal details publicly on my About profile.</span>
          </label>

          {/* ---------- mobile number ---------- */}
          <div className={`profile-field ${touched.phoneNumber && phoneError ? "has-error" : ""}`}>
            <label htmlFor="phoneNumber">
              <Phone
                className="profile-field-icon"
                size={16}
                aria-hidden="true"
              />
              Mobile number
            </label>
            <input
              id="phoneNumber"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={form.phoneNumber}
              onChange={set("phoneNumber")}
              onBlur={blur("phoneNumber")}
              placeholder="+880 1700-000000"
              maxLength={24}
            />
            {touched.phoneNumber && phoneError ? (
              <span className="profile-field-error">{phoneError}</span>
            ) : (
              <small className="muted profile-field-hint">
                Private by default — only you can see it unless you enable sharing below.
              </small>
            )}
            <label className="profile-toggle-row" htmlFor="showPhoneOnProfile">
              <input
                id="showPhoneOnProfile"
                type="checkbox"
                checked={showPhoneOnProfile}
                onChange={(event) =>
                  setShowPhoneOnProfile(event.target.checked)
                }
              />
              <span>
                Share my mobile number on my profile and with my connections in Find Blood.
              </span>
            </label>
          </div>

          {/* ---------- blood group ---------- */}
          <div className="profile-field">
            <label htmlFor="bloodGroup">
              <Droplet
                className="profile-field-icon"
                size={16}
                aria-hidden="true"
              />
              Blood group
            </label>
            <select
              id="bloodGroup"
              value={form.bloodGroup}
              onChange={set("bloodGroup")}
            >
              <option value="">Prefer not to say</option>
              {BLOOD_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
            <small className="muted profile-field-hint">
              Optional — shown on your public profile.
            </small>
          </div>

          {/* ---------- groups visibility ---------- */}
          <div className="profile-field profile-groups-visibility">
            <label htmlFor="showGroupsOnProfile">
              <Users
                className="profile-field-icon"
                size={16}
                aria-hidden="true"
              />
              Groups on profile
            </label>
            <label className="profile-toggle-row" htmlFor="showGroupsOnProfile">
              <input
                id="showGroupsOnProfile"
                type="checkbox"
                checked={showGroupsOnProfile}
                onChange={(event) =>
                  setShowGroupsOnProfile(event.target.checked)
                }
              />
              <span>
                Show my group icons on my profile page so anyone can see the
                groups I joined.
              </span>
            </label>
            <small className="muted profile-field-hint">
              Turn this off to hide your group icons from other people. You will
              still see them on your own profile.
            </small>
          </div>

          {/* ---------- socials ---------- */}
          <div className="profile-section-head profile-social-heading">
            <h3>Social links</h3>
            <p className="muted">Optional — shown on your dashboard.</p>
          </div>

          <div className="profile-social-grid">
            {SOCIAL_FIELDS.map((field) => {
              const showErr = touched[field.key] && urlErrors[field.key];
              const Icon = field.Icon;
              return (
                <div key={field.key} className={`profile-field ${showErr ? "has-error" : ""}`}>
                  <label htmlFor={field.key}>
                    <Icon
                      className="profile-field-icon"
                      size={16}
                      aria-hidden="true"
                    />
                    {field.label}
                  </label>
                  <input
                    id={field.key}
                    value={form[field.key]}
                    onChange={set(field.key)}
                    onBlur={blur(field.key)}
                    placeholder={field.placeholder}
                    inputMode="url"
                  />
                  {showErr && <span className="profile-field-error">{urlErrors[field.key]}</span>}
                </div>
              );
            })}
          </div>

          {/* ---------- actions ---------- */}
          <div className="profile-actions">
            <button
              type="submit"
              className="btn btn-primary profile-save"
              disabled={loading || hasErrors || !dirty}
            >
              {loading ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => nav("/dashboard")}
              disabled={loading}
            >
              Cancel
            </button>
            {dirty && <span className="profile-dirty-hint">Unsaved changes</span>}
          </div>
        </form>

        {/* ---------- live preview ---------- */}
        <aside className="profile-preview profile-preview-aside">
          <div className="profile-preview-label">LIVE PREVIEW</div>
          <div className="profile-preview-card has-cover">
            <div className="profile-preview-cover" aria-hidden="true">
              {previewCover && (
                <img
                  src={previewCover}
                  alt=""
                  style={cover ? coverCropStyle : undefined}
                />
              )}
            </div>
            <img
              src={previewAvatar}
              alt="Avatar"
              className="profile-preview-avatar"
              style={avatarCropStyle}
            />
            <div className="profile-preview-name">
              {form.displayName || form.username || account?.username}
            </div>
            <div className="profile-preview-handle">@{form.username || account?.username}</div>

            {form.bio && <p className="profile-preview-bio">"{form.bio}"</p>}

            {form.bloodGroup && (
              <div className="profile-preview-blood">
                <Droplet size={14} aria-hidden="true" />
                <span>Blood group: {form.bloodGroup}</span>
              </div>
            )}

            {form.phoneNumber.trim() && isPhoneLike(form.phoneNumber) && showPhoneOnProfile && (
              <div className="profile-preview-phone">
                <Phone size={13} aria-hidden="true" />
                <span>{form.phoneNumber.trim()}</span>
              </div>
            )}

            {SOCIAL_FIELDS.some((field) => form[field.key].trim() && isUrlLike(form[field.key])) && (
              <div className="profile-preview-socials">
                {SOCIAL_FIELDS
                  .filter((field) => form[field.key].trim() && isUrlLike(form[field.key]))
                  .map(({ Icon, key, label }) => (
                    <span key={key} className="profile-preview-social" title={label}>
                      <Icon size={16} aria-hidden="true" />
                    </span>
                  ))}
              </div>
            )}
            <div className="profile-preview-footnote">This is how readers will see you.</div>
          </div>
        </aside>
      </main>
      {avatar && isAvatarCropOpen && preview && (
        <Suspense fallback={null}>
          <ImageCropper
            src={preview}
            title="Crop profile photo"
            aspectRatio={1}
            initialPosition={avatarCrop || { x: 50, y: 50 }}
            onSave={(position) => {
              setAvatarCrop(position);
              setIsAvatarCropOpen(false);
            }}
            onCancel={() => setIsAvatarCropOpen(false)}
          />
        </Suspense>
      )}
      {cover && isCoverCropOpen && coverPreview && (
        <Suspense fallback={null}>
          <ImageCropper
            src={coverPreview}
            title="Crop cover photo"
            aspectRatio={COVER_IMAGE_ASPECT_RATIO}
            initialPosition={coverCrop || { x: 50, y: 50 }}
            onSave={(position) => {
              setCoverCrop(position);
              setIsCoverCropOpen(false);
            }}
            onCancel={() => setIsCoverCropOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
