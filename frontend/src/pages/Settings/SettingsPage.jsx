import { useEffect, useRef, useState } from "react";
import {
  Accessibility,
  Ban,
  BookOpen,
  Check,
  ChevronRight,
  Link2,
  LogOut,
  MonitorSmartphone,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  UserRound,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../../Components/Header.jsx";
import { request } from "../../api/base.js";
import { authApi } from "../../api/auth.js";
import { userApi } from "../../api/users.js";
import { useAuth } from "../../context/AuthContext.jsx";
import useGlobalSettings from "../../context/useGlobalSettings.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { getAvatarUrl } from "../../utils/avatar.js";
import { SOCIAL_LINKS } from "../Dashboard/Components/constants.js";
import DeleteAccountModal from "./components/DeleteAccountModal.jsx";
import "./SettingsPage.css";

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

const EMPTY_SOCIAL_FORM = {
  websiteUrl: "",
  twitterUrl: "",
  facebookUrl: "",
  githubUrl: "",
  linkedinUrl: "",
};

const getAccountSocialForm = (account) => ({
  websiteUrl: account?.websiteUrl || "",
  twitterUrl: account?.twitterUrl || "",
  facebookUrl: account?.facebookUrl || "",
  githubUrl: account?.githubUrl || "",
  linkedinUrl: account?.linkedinUrl || "",
});

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;
const isUrlLike = (value) => value === "" || URL_RE.test(String(value).trim());

const formatAccountDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const getBlockedAvatarUrl = (person) =>
  person?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    person?.displayName || person?.username || "user"
  )}&background=af6a51&color=fff`;

const fontSizes = [
  { value: "17px", label: "Small", sample: "A-", sampleSize: "13px" },
  { value: "19px", label: "Default", sample: "A", sampleSize: "15px" },
  { value: "22px", label: "Large", sample: "A+", sampleSize: "18px" },
];

const THEME_OPTIONS = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
];

const FONT_FAMILIES = [
  { value: "serif", label: "Serif", family: "var(--font-serif)" },
  { value: "sans", label: "Sans", family: "var(--font-sans)" },
];

const NAV_GROUPS = [
  {
    label: "Preferences",
    items: [
      { id: "appearance", label: "Appearance", icon: Palette },
      { id: "reading", label: "Reading preferences", icon: BookOpen },
      { id: "accessibility", label: "Accessibility", icon: Accessibility },
    ],
  },
  {
    label: "Privacy",
    items: [
      { id: "social", label: "Social links", icon: Link2 },
      { id: "blocked", label: "Blocked users", icon: Ban },
    ],
  },
  {
    label: "Security",
    items: [
      { id: "sessions", label: "Active sessions", icon: MonitorSmartphone },
      { id: "account", label: "Account", icon: UserRound },
    ],
  },
];

const SECTION_IDS = [
  "appearance",
  "reading",
  "accessibility",
  "social",
  "blocked",
  "sessions",
  "account",
];

export default function SettingsPage() {
  usePageMeta({
    title: "Settings",
    description:
      "Manage your anyBlog appearance, reading preferences, privacy, and account settings.",
    path: "/settings",
    noindex: true,
  });

  const { account, refreshAccount, signOut, token } = useAuth();
  const { settings, updateSettings, resetSettings, persistenceError } =
    useGlobalSettings();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const contentRef = useRef(null);

  const tabParam = searchParams.get("tab");
  const activeSection = SECTION_IDS.includes(tabParam)
    ? tabParam
    : "appearance";

  const selectSection = (id) => {
    if (id === activeSection) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", id);
    setSearchParams(next, { replace: true });
    contentRef.current?.scrollIntoView({
      block: "start",
      behavior: settings.reduceMotion ? "auto" : "smooth",
    });
  };

  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const socialFormKey = account?.id ? String(account.id) : "";
  const [socialDraft, setSocialDraft] = useState({
    key: "",
    values: EMPTY_SOCIAL_FORM,
  });
  const socialForm =
    socialDraft.key === socialFormKey
      ? socialDraft.values
      : getAccountSocialForm(account);
  const [socialSaving, setSocialSaving] = useState(false);
  const [socialError, setSocialError] = useState("");
  const [socialSuccess, setSocialSuccess] = useState("");
  const [blockedState, setBlockedState] = useState({
    key: "",
    users: [],
    error: "",
  });
  const [blockedReloadKey, setBlockedReloadKey] = useState(0);
  const [unblockingId, setUnblockingId] = useState("");
  const blockedKey = token ? `${token}:${blockedReloadKey}` : "";
  const blockedLoading = Boolean(token) && blockedState.key !== blockedKey;
  const blockedUsers = blockedLoading ? [] : blockedState.users;
  const blockedError = blockedLoading ? "" : blockedState.error;
  const [sessionsState, setSessionsState] = useState({
    key: "",
    sessions: [],
    error: "",
  });
  const [sessionsReloadKey, setSessionsReloadKey] = useState(0);
  const [revokingSessionId, setRevokingSessionId] = useState("");
  const [revokingOthers, setRevokingOthers] = useState(false);
  const sessionsKey = token ? `${token}:${sessionsReloadKey}` : "";
  const sessionsLoading = Boolean(token) && sessionsState.key !== sessionsKey;
  const sessions = sessionsLoading ? [] : sessionsState.sessions;
  const sessionsError = sessionsLoading ? "" : sessionsState.error;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const isStaff =
    account?.role === "moderator" || account?.role === "admin";

  useEffect(() => {
    if (!token) return undefined;

    let active = true;
    const requestKey = `${token}:${blockedReloadKey}`;

    userApi
      .getBlocked(token)
      .then((res) => {
        if (!active) return;
        const data = res?.data ?? res;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.users)
            ? data.users
            : [];
        setBlockedState({ key: requestKey, users: list, error: "" });
      })
      .catch((error) => {
        if (!active) return;
        setBlockedState({
          key: requestKey,
          users: [],
          error:
            error?.message || "Couldn't load blocked accounts. Try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [token, blockedReloadKey]);

  useEffect(() => {
    if (!token) return undefined;

    let active = true;
    const requestKey = `${token}:${sessionsReloadKey}`;

    authApi
      .getSessions(token)
      .then((res) => {
        if (!active) return;
        const data = res?.data ?? res;
        const list = Array.isArray(data?.sessions)
          ? data.sessions
          : Array.isArray(data)
            ? data
            : [];
        setSessionsState({ key: requestKey, sessions: list, error: "" });
      })
      .catch((error) => {
        if (!active) return;
        setSessionsState({
          key: requestKey,
          sessions: [],
          error: error?.message || "Couldn't load active sessions.",
        });
      });

    return () => {
      active = false;
    };
  }, [token, sessionsReloadKey]);

  const handleUnblock = async (person) => {
    const id = String(person?.id ?? person?.userId ?? "");
    if (!id || !token || unblockingId) return;

    setUnblockingId(id);
    setBlockedState((state) => ({ ...state, error: "" }));

    try {
      await userApi.unblock(id, token);
      setBlockedState((state) => ({
        ...state,
        users: state.users.filter(
          (item) => String(item?.id ?? item?.userId ?? "") !== id
        ),
      }));
    } catch (error) {
      setBlockedState((state) => ({
        ...state,
        error:
          error?.message || "Couldn't unblock this account. Try again.",
      }));
    } finally {
      setUnblockingId("");
    }
  };

  const handleSocialChange = (key) => (event) => {
    setSocialSuccess("");
    setSocialError("");
    const value = event.target.value;
    setSocialDraft((current) => {
      const base =
        current.key === socialFormKey
          ? current.values
          : getAccountSocialForm(account);
      return { key: socialFormKey, values: { ...base, [key]: value } };
    });
  };

  const handleSocialSave = async (event) => {
    event.preventDefault();
    if (!token || socialSaving) return;
    setSocialError("");
    setSocialSuccess("");

    const invalid = SOCIAL_FIELDS.find(
      (field) => !isUrlLike(socialForm[field.key])
    );
    if (invalid) {
      setSocialError(
        `${invalid.label} must be a full URL starting with http:// or https://`
      );
      return;
    }

    setSocialSaving(true);
    try {
      const payload = Object.fromEntries(
        SOCIAL_FIELDS.map((field) => [field.key, socialForm[field.key].trim()])
      );
      await request("/profile", { method: "PUT", body: payload, token });
      await refreshAccount();
      setSocialDraft({ key: socialFormKey, values: payload });
      setSocialSuccess("Social links saved.");
    } catch (error) {
      setSocialError(error?.message || "Couldn't save social links. Try again.");
    } finally {
      setSocialSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");

    try {
      await signOut();
      navigate("/signin", { replace: true });
    } catch (error) {
      setSignOutError(error?.message || "Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  };

  const handleRevokeSession = async (session) => {
    const id = String(session?.id ?? "");
    if (!id || !token || revokingSessionId) return;
    setRevokingSessionId(id);
    setSessionsState((state) => ({ ...state, error: "" }));
    try {
      await authApi.revokeSession(id, token);
      if (session.current) {
        await signOut();
        navigate("/signin", { replace: true });
        return;
      }
      setSessionsState((state) => ({
        ...state,
        sessions: state.sessions.filter((item) => String(item.id) !== id),
      }));
    } catch (error) {
      setSessionsState((state) => ({
        ...state,
        error: error?.message || "Couldn't revoke that session.",
      }));
    } finally {
      setRevokingSessionId("");
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!token || revokingOthers) return;
    setRevokingOthers(true);
    setSessionsState((state) => ({ ...state, error: "" }));
    try {
      await authApi.revokeSessions(token, true);
      setSessionsState((state) => ({
        ...state,
        sessions: state.sessions.filter((session) => session.current),
      }));
    } catch (error) {
      setSessionsState((state) => ({
        ...state,
        error: error?.message || "Couldn't sign out other sessions.",
      }));
    } finally {
      setRevokingOthers(false);
    }
  };

  const handleDeleteAccount = async (password) => {
    if (!token || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await authApi.deleteAccount(password, token);
      await signOut();
      navigate("/", { replace: true });
    } catch (error) {
      setDeleteError(error?.message || "Couldn't delete your account.");
      setDeleteBusy(false);
    }
  };

  const displayName = account?.displayName || account?.username || "Your account";
  const handle = account?.username ? `@${account.username}` : account?.email || "";

  return (
    <>
      <Header />
      <main className="container settings-page">
        <div className="settings-heading">
          <div>
            <h1>Settings</h1>
            <p className="muted">
              Manage your preferences, privacy, and account.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={resetSettings}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Reset defaults
          </button>
        </div>

        <div className="settings-layout">
          <aside className="settings-sidebar" aria-label="Settings navigation">
            <div className="settings-nav-card">
              <div className="settings-profile">
                {account ? (
                  <img
                    className="settings-profile-avatar"
                    src={getAvatarUrl(account, 96)}
                    alt=""
                  />
                ) : (
                  <span
                    className="settings-profile-avatar settings-profile-avatar-fallback"
                    aria-hidden="true"
                  >
                    <UserRound size={20} />
                  </span>
                )}
                <div className="settings-profile-copy">
                  <strong>{displayName}</strong>
                  {handle && <span className="muted">{handle}</span>}
                </div>
              </div>

              <nav className="settings-nav">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label} className="settings-nav-group">
                    <p className="settings-nav-label">{group.label}</p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`settings-nav-item ${
                            active ? "is-active" : ""
                          }`}
                          onClick={() => selectSection(item.id)}
                          aria-current={active ? "page" : undefined}
                        >
                          <span className="settings-nav-icon" aria-hidden="true">
                            <Icon size={17} />
                          </span>
                          <span className="settings-nav-text">{item.label}</span>
                          {active && (
                            <ChevronRight
                              size={15}
                              className="settings-nav-chevron"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}

                {isStaff && (
                  <div className="settings-nav-group">
                    <p className="settings-nav-label">Staff</p>
                    <Link to="/moderation" className="settings-nav-item">
                      <span className="settings-nav-icon" aria-hidden="true">
                        <ShieldCheck size={17} />
                      </span>
                      <span className="settings-nav-text">Moderation</span>
                      <ChevronRight
                        size={15}
                        className="settings-nav-chevron"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                )}
              </nav>
            </div>
          </aside>

          <div className="settings-content" ref={contentRef}>
            {persistenceError && (
              <p
                className="global-settings-alert settings-banner"
                role="status"
              >
                {persistenceError}
              </p>
            )}

            {activeSection === "appearance" && (
              <section
                className="settings-panel"
                aria-labelledby="appearance-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="appearance-heading">Appearance</h2>
                  <p className="muted">
                    Choose how anyBlog looks for you.
                  </p>
                </div>
                <div className="settings-panel-body">
                  <div className="settings-row settings-row-stack">
                    <div className="settings-row-copy">
                      <h3>Theme</h3>
                      <p className="muted">
                        Switch between dark and light mode for the whole site.
                      </p>
                    </div>
                    <div
                      className="theme-grid"
                      role="radiogroup"
                      aria-label="Theme"
                    >
                      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
                        const selected = settings.theme === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`theme-option ${
                              selected ? "is-selected" : ""
                            }`}
                            onClick={() => updateSettings({ theme: value })}
                          >
                            <span
                              className={`theme-preview theme-preview-${value}`}
                              aria-hidden="true"
                            >
                              <span className="theme-preview-top" />
                              <span className="theme-preview-body">
                                <span className="theme-preview-rail" />
                                <span className="theme-preview-main">
                                  <span className="theme-preview-line" />
                                  <span className="theme-preview-line is-short" />
                                  <span className="theme-preview-blocks">
                                    <span className="theme-preview-block" />
                                    <span className="theme-preview-block" />
                                  </span>
                                </span>
                              </span>
                            </span>
                            <span className="theme-option-label">
                              <span className="theme-radio" aria-hidden="true">
                                {selected && <Check size={11} />}
                              </span>
                              <Icon size={15} aria-hidden="true" />
                              <span>{label}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeSection === "reading" && (
              <section
                className="settings-panel"
                aria-labelledby="reading-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="reading-heading">Reading preferences</h2>
                  <p className="muted">
                    These choices apply to posts and stay in sync with the
                    reader controls.
                  </p>
                </div>
                <div className="settings-panel-body">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <h3>Text size</h3>
                      <p className="muted">
                        Adjust how large post text appears while reading.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <div
                        className="settings-segmented"
                        role="radiogroup"
                        aria-label="Text size"
                      >
                        {fontSizes.map(({ value, label, sample, sampleSize }) => {
                          const selected = settings.readerFontSize === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`settings-segment ${
                                selected ? "is-active" : ""
                              }`}
                              onClick={() =>
                                updateSettings({ readerFontSize: value })
                              }
                            >
                              <span
                                className="settings-segment-sample"
                                style={{ fontSize: sampleSize }}
                                aria-hidden="true"
                              >
                                {sample}
                              </span>
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <h3>Font style</h3>
                      <p className="muted">
                        Choose a serif or sans-serif typeface for posts.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <div
                        className="settings-segmented"
                        role="radiogroup"
                        aria-label="Font style"
                      >
                        {FONT_FAMILIES.map(({ value, label, family }) => {
                          const selected = settings.readerFontFamily === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`settings-segment ${
                                selected ? "is-active" : ""
                              }`}
                              style={{ fontFamily: family }}
                              onClick={() =>
                                updateSettings({ readerFontFamily: value })
                              }
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="reading-preview">
                    <span className="reading-preview-label">Preview</span>
                    <p
                      style={{
                        fontSize: settings.readerFontSize,
                        fontFamily:
                          settings.readerFontFamily === "sans"
                            ? "var(--font-sans)"
                            : "var(--font-serif)",
                      }}
                    >
                      A good story stays with you long after the last line.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {activeSection === "accessibility" && (
              <section
                className="settings-panel"
                aria-labelledby="accessibility-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="accessibility-heading">Accessibility</h2>
                  <p className="muted">
                    Control motion and comfort options across the site.
                  </p>
                </div>
                <div className="settings-panel-body">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <h3>Reduce motion</h3>
                      <p className="muted">
                        Minimize animations and transitions throughout anyBlog.
                      </p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={settings.reduceMotion}
                        onChange={(event) =>
                          updateSettings({
                            reduceMotion: event.target.checked,
                          })
                        }
                        aria-label="Reduce motion"
                      />
                      <span
                        className="settings-switch-track"
                        aria-hidden="true"
                      />
                    </label>
                  </div>
                </div>
              </section>
            )}

            {activeSection === "social" && (
              <section
                className="settings-panel"
                aria-labelledby="social-links-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="social-links-heading">Social links</h2>
                  <p className="muted">
                    Add your website and social profiles. These appear on your
                    public profile.
                  </p>
                </div>
                <form className="settings-social-form" onSubmit={handleSocialSave}>
                  <div className="settings-panel-body">
                    <div className="settings-social-grid">
                      {SOCIAL_FIELDS.map((field) => {
                        const Icon = field.Icon;
                        return (
                          <div key={field.key} className="settings-social-field">
                            <label htmlFor={`settings-${field.key}`}>
                              <Icon size={15} aria-hidden="true" />
                              {field.label}
                            </label>
                            <input
                              id={`settings-${field.key}`}
                              type="url"
                              inputMode="url"
                              value={socialForm[field.key]}
                              onChange={handleSocialChange(field.key)}
                              placeholder={field.placeholder}
                              autoComplete="url"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="settings-panel-foot">
                    <div className="settings-panel-message">
                      {socialError && (
                        <p className="global-settings-alert" role="alert">
                          {socialError}
                        </p>
                      )}
                      {socialSuccess && (
                        <p className="global-settings-success" role="status">
                          {socialSuccess}
                        </p>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={socialSaving || !token}
                    >
                      {socialSaving ? "Saving…" : "Save changes"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {activeSection === "blocked" && (
              <section
                className="settings-panel"
                aria-labelledby="blocked-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="blocked-heading">Blocked users</h2>
                  <p className="muted">
                    People you've blocked can't interact with you, and their
                    stories stay out of your feed.
                  </p>
                </div>
                <div className="settings-panel-body">
                  {blockedError && (
                    <p
                      className="global-settings-alert settings-inline-alert"
                      role="alert"
                    >
                      {blockedError}{" "}
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setBlockedReloadKey((value) => value + 1)}
                      >
                        Try again
                      </button>
                    </p>
                  )}

                  {blockedLoading ? (
                    <div className="settings-empty">
                      <span
                        className="settings-spinner"
                        aria-hidden="true"
                      />
                      <p className="muted">Loading blocked accounts…</p>
                    </div>
                  ) : blockedUsers.length === 0 ? (
                    <div className="settings-empty">
                      <span className="settings-empty-icon" aria-hidden="true">
                        <Ban size={20} />
                      </span>
                      <div>
                        <strong>No blocked accounts</strong>
                        <p className="muted">
                          People you block will show up here.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <ul className="settings-list">
                      {blockedUsers.map((person) => {
                        const id = String(
                          person?.id ??
                            person?.userId ??
                            person?.username ??
                            ""
                        );
                        const username = person?.username || "";
                        const name =
                          person?.displayName || username || "Unknown user";
                        const busy = unblockingId === id;

                        return (
                          <li key={id} className="settings-list-row">
                            {username ? (
                              <Link
                                to={`/user/${encodeURIComponent(username)}`}
                                className="settings-user-link"
                              >
                                <img
                                  src={getBlockedAvatarUrl(person)}
                                  alt=""
                                  className="settings-user-avatar"
                                  loading="lazy"
                                />
                                <span className="settings-user-copy">
                                  <strong className="settings-user-name">
                                    {name}
                                  </strong>
                                  <span className="settings-user-handle muted">
                                    @{username}
                                  </span>
                                </span>
                              </Link>
                            ) : (
                              <span className="settings-user-link">
                                <img
                                  src={getBlockedAvatarUrl(person)}
                                  alt=""
                                  className="settings-user-avatar"
                                  loading="lazy"
                                />
                                <span className="settings-user-copy">
                                  <strong className="settings-user-name">
                                    {name}
                                  </strong>
                                </span>
                              </span>
                            )}

                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleUnblock(person)}
                              disabled={Boolean(unblockingId)}
                            >
                              <UserCheck size={15} aria-hidden="true" />
                              {busy ? "Unblocking…" : "Unblock"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </section>
            )}

            {activeSection === "sessions" && (
              <section
                className="settings-panel"
                aria-labelledby="sessions-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="sessions-heading">Active sessions</h2>
                  <p className="muted">
                    Devices currently signed in to your account. Revoke any
                    session you don't recognize.
                  </p>
                </div>
                <div className="settings-panel-body">
                  {sessionsError && (
                    <p
                      className="global-settings-alert settings-inline-alert"
                      role="alert"
                    >
                      {sessionsError}{" "}
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() =>
                          setSessionsReloadKey((value) => value + 1)
                        }
                      >
                        Try again
                      </button>
                    </p>
                  )}

                  {sessionsLoading ? (
                    <div className="settings-empty">
                      <span
                        className="settings-spinner"
                        aria-hidden="true"
                      />
                      <p className="muted">Loading active sessions…</p>
                    </div>
                  ) : sessions.length === 0 ? (
                    <div className="settings-empty">
                      <span className="settings-empty-icon" aria-hidden="true">
                        <MonitorSmartphone size={20} />
                      </span>
                      <div>
                        <strong>No active sessions found</strong>
                        <p className="muted">
                          Sessions will appear here when you're signed in.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <ul className="settings-list">
                      {sessions.map((session) => {
                        const id = String(session.id);
                        const busy = revokingSessionId === id;
                        return (
                          <li key={id} className="settings-list-row">
                            <span
                              className="settings-row-icon"
                              aria-hidden="true"
                            >
                              <MonitorSmartphone size={18} />
                            </span>
                            <div className="settings-session-copy">
                              <div className="settings-session-agent">
                                <strong>
                                  {session.userAgent || "Unknown device"}
                                </strong>
                                {session.current && (
                                  <span className="settings-badge">
                                    This device
                                  </span>
                                )}
                              </div>
                              <span className="settings-session-meta muted">
                                {session.ipAddress
                                  ? `${session.ipAddress} · `
                                  : ""}
                                Signed in {formatAccountDate(session.createdAt)}
                                {session.expiresAt
                                  ? ` · Expires ${formatAccountDate(
                                      session.expiresAt
                                    )}`
                                  : ""}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleRevokeSession(session)}
                              disabled={Boolean(revokingSessionId)}
                            >
                              {busy
                                ? "Revoking…"
                                : session.current
                                  ? "Sign out"
                                  : "Revoke"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                {!sessionsLoading && sessions.length > 1 && (
                  <div className="settings-panel-foot settings-panel-foot-plain">
                    <p className="muted">
                      Signed in somewhere you don't recognize? Sign out all
                      other devices.
                    </p>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleRevokeOtherSessions}
                      disabled={Boolean(revokingSessionId) || revokingOthers}
                    >
                      <LogOut size={15} aria-hidden="true" />
                      {revokingOthers
                        ? "Signing out…"
                        : "Sign out other sessions"}
                    </button>
                  </div>
                )}
              </section>
            )}

            {activeSection === "account" && (
              <section
                className="settings-panel"
                aria-labelledby="account-settings-heading"
              >
                <div className="settings-panel-head">
                  <h2 id="account-settings-heading">Account</h2>
                  <p className="muted">
                    Manage your session and account status.
                  </p>
                </div>
                <div className="settings-panel-body">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <h3>Sign out</h3>
                      <p className="muted">
                        Sign out of anyBlog on this device.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={handleSignOut}
                        disabled={signingOut}
                      >
                        <LogOut size={15} aria-hidden="true" />
                        {signingOut ? "Signing out…" : "Sign out"}
                      </button>
                    </div>
                  </div>
                  {signOutError && (
                    <p className="global-settings-alert" role="alert">
                      {signOutError}
                    </p>
                  )}

                  <div className="settings-row settings-row-danger">
                    <div className="settings-row-copy">
                      <h3>Delete account</h3>
                      <p className="muted">
                        Permanently delete your account and all of its content.
                        This can't be undone.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteOpen(true);
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Delete account
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </main>

      {deleteOpen && (
        <DeleteAccountModal
          onClose={() => {
            if (!deleteBusy) setDeleteOpen(false);
          }}
          onConfirm={handleDeleteAccount}
          busy={deleteBusy}
          error={deleteError}
        />
      )}
    </>
  );
}
