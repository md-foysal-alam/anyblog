import { useEffect, useState } from "react";
import {
  Accessibility,
  Ban,
  Link2,
  LogOut,
  Moon,
  RotateCcw,
  Sun,
  UserCheck,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../../Components/Header.jsx";
import { request } from "../../api/base.js";
import { userApi } from "../../api/users.js";
import { useAuth } from "../../context/AuthContext.jsx";
import useGlobalSettings from "../../context/useGlobalSettings.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { SOCIAL_LINKS } from "../Dashboard/Components/constants.js";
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

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;
const isUrlLike = (value) => value === "" || URL_RE.test(String(value).trim());

const getBlockedAvatarUrl = (person) =>
  person?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    person?.displayName || person?.username || "user"
  )}&background=af6a51&color=fff`;

const fontSizes = [
  { value: "17px", label: "Small", sample: "A-" },
  { value: "19px", label: "Default", sample: "A" },
  { value: "22px", label: "Large", sample: "A+" },
];

export default function SettingsPage() {
  usePageMeta({
    title: "Settings",
    description:
      "Manage your anyBlog appearance, reading preferences, accessibility, and account settings.",
    path: "/settings",
    noindex: true,
  });

  const { account, refreshAccount, signOut, token } = useAuth();
  const { settings, updateSettings, resetSettings, persistenceError } =
    useGlobalSettings();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [socialForm, setSocialForm] = useState(() => ({
    websiteUrl: account?.websiteUrl || "",
    twitterUrl: account?.twitterUrl || "",
    facebookUrl: account?.facebookUrl || "",
    githubUrl: account?.githubUrl || "",
    linkedinUrl: account?.linkedinUrl || "",
  }));
  const [socialSaving, setSocialSaving] = useState(false);
  const [socialError, setSocialError] = useState("");
  const [socialSuccess, setSocialSuccess] = useState("");
  const [blockedState, setBlockedState] = useState({
    key: "",
    users: [],
    error: ""
  });
  const [blockedReloadKey, setBlockedReloadKey] = useState(0);
  const [unblockingId, setUnblockingId] = useState("");
  const blockedKey = token ? `${token}:${blockedReloadKey}` : "";
  const blockedLoading = Boolean(token) && blockedState.key !== blockedKey;
  const blockedUsers = blockedLoading ? [] : blockedState.users;
  const blockedError = blockedLoading ? "" : blockedState.error;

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
            error?.message || "Couldn't load blocked accounts. Try again."
        });
      });

    return () => {
      active = false;
    };
  }, [token, blockedReloadKey]);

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
        )
      }));
    } catch (error) {
      setBlockedState((state) => ({
        ...state,
        error:
          error?.message || "Couldn't unblock this account. Try again."
      }));
    } finally {
      setUnblockingId("");
    }
  };

  const handleSocialChange = (key) => (event) => {
    setSocialSuccess("");
    setSocialError("");
    setSocialForm((current) => ({ ...current, [key]: event.target.value }));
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

  return (
    <>
      <Header />
      <main className="container global-settings-page">
        <div className="global-settings-heading">
          <div>
            <p className="global-settings-eyebrow">Make AnyBlog yours</p>
            <h1>Settings</h1>
            <p className="muted">
              Customize how the site looks and how you read posts.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={resetSettings}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Reset defaults
          </button>
        </div>

        {persistenceError && (
          <p className="global-settings-alert" role="status">
            {persistenceError}
          </p>
        )}

        <section
          className="global-settings-card"
          aria-labelledby="appearance-heading"
        >
          <div className="global-settings-section-heading">
            <div>
              <span className="global-settings-icon" aria-hidden="true">
                {settings.theme === "dark" ? (
                  <Moon size={18} />
                ) : (
                  <Sun size={18} />
                )}
              </span>
            </div>
            <div>
              <h2 id="appearance-heading">Appearance</h2>
              <p className="muted">Choose a theme for the whole site.</p>
            </div>
          </div>

          <div className="global-settings-options">
            {[
              { value: "dark", label: "Dark", icon: Moon },
              { value: "light", label: "Light", icon: Sun },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                className={`global-settings-choice ${
                  settings.theme === value ? "selected" : ""
                }`}
                onClick={() => updateSettings({ theme: value })}
                aria-pressed={settings.theme === value}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        <section
          className="global-settings-card"
          aria-labelledby="reading-heading"
        >
          <div className="global-settings-section-heading">
            <div>
              <span className="global-settings-icon" aria-hidden="true">
                Aa
              </span>
            </div>
            <div>
              <h2 id="reading-heading">Reading preferences</h2>
              <p className="muted">
                These choices apply to posts and stay in sync with the reader
                controls.
              </p>
            </div>
          </div>

          <div className="global-settings-field">
            <h3>Text size</h3>
            <div className="global-settings-options">
              {fontSizes.map(({ value, label, sample }) => (
                <button
                  key={value}
                  type="button"
                  className={`global-settings-choice ${
                    settings.readerFontSize === value ? "selected" : ""
                  }`}
                  onClick={() => updateSettings({ readerFontSize: value })}
                  aria-pressed={settings.readerFontSize === value}
                >
                  <span className="global-settings-sample">{sample}</span>
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="global-settings-field">
            <h3>Font style</h3>
            <div className="global-settings-options">
              {[
                { value: "serif", label: "Serif", family: "var(--font-serif)" },
                { value: "sans", label: "Sans", family: "var(--font-sans)" },
              ].map(({ value, label, family }) => (
                <button
                  key={value}
                  type="button"
                  className={`global-settings-choice ${
                    settings.readerFontFamily === value ? "selected" : ""
                  }`}
                  onClick={() =>
                    updateSettings({ readerFontFamily: value })
                  }
                  style={{ fontFamily: family }}
                  aria-pressed={settings.readerFontFamily === value}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section
          className="global-settings-card"
          aria-labelledby="accessibility-heading"
        >
          <div className="global-settings-section-heading">
            <div>
              <span className="global-settings-icon" aria-hidden="true">
                <Accessibility size={19} />
              </span>
            </div>
            <div>
              <h2 id="accessibility-heading">Accessibility</h2>
              <p className="muted">
                Limit interface animations and transitions.
              </p>
            </div>
          </div>
          <label className="global-settings-toggle">
            <span>
              <strong>Reduce motion</strong>
              <span className="muted">
                Use less animation throughout AnyBlog.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(event) =>
                updateSettings({ reduceMotion: event.target.checked })
              }
            />
          </label>
        </section>

        <section
          className="global-settings-card"
          aria-labelledby="social-links-heading"
        >
          <div className="global-settings-section-heading">
            <div>
              <span className="global-settings-icon" aria-hidden="true">
                <Link2 size={18} />
              </span>
            </div>
            <div>
              <h2 id="social-links-heading">Social links</h2>
              <p className="muted">
                Add your X (Twitter), Facebook, website, GitHub, and LinkedIn
                profiles. These appear on your public profile.
              </p>
            </div>
          </div>

          <form className="global-settings-social-form" onSubmit={handleSocialSave}>
            <div className="global-settings-social-grid">
              {SOCIAL_FIELDS.map((field) => {
                const Icon = field.Icon;
                return (
                  <div key={field.key} className="global-settings-field">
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

            <div className="global-settings-social-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={socialSaving || !token}
              >
                {socialSaving ? "Saving…" : "Save social links"}
              </button>
            </div>
          </form>
        </section>

        <section
          className="global-settings-card"
          aria-labelledby="blocked-heading"
        >
          <div className="global-settings-section-heading">
            <div>
              <span className="global-settings-icon" aria-hidden="true">
                <Ban size={18} />
              </span>
            </div>
            <div>
              <h2 id="blocked-heading">Blocked users</h2>
              <p className="muted">
                Stories from blocked people stay out of your feed. Unblock
                anyone here to see their stories again.
              </p>
            </div>
          </div>

          {blockedError && (
            <p className="global-settings-alert" role="alert">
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
            <p className="muted global-settings-note">
              Loading blocked accounts…
            </p>
          ) : blockedUsers.length === 0 ? (
            <p className="muted global-settings-note">
              You haven't blocked anyone.
            </p>
          ) : (
            <ul className="blocked-users-list">
              {blockedUsers.map((person) => {
                const id = String(
                  person?.id ?? person?.userId ?? person?.username ?? ""
                );
                const username = person?.username || "";
                const displayName =
                  person?.displayName || username || "Unknown user";
                const busy = unblockingId === id;

                return (
                  <li key={id} className="blocked-user-row">
                    {username ? (
                      <Link
                        to={`/user/${encodeURIComponent(username)}`}
                        className="blocked-user-link"
                      >
                        <img
                          src={getBlockedAvatarUrl(person)}
                          alt=""
                          className="blocked-user-avatar"
                          loading="lazy"
                        />
                        <span className="blocked-user-info">
                          <span className="blocked-user-name">
                            {displayName}
                          </span>
                          <span className="blocked-user-handle">
                            @{username}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <span className="blocked-user-link">
                        <img
                          src={getBlockedAvatarUrl(person)}
                          alt=""
                          className="blocked-user-avatar"
                          loading="lazy"
                        />
                        <span className="blocked-user-info">
                          <span className="blocked-user-name">
                            {displayName}
                          </span>
                        </span>
                      </span>
                    )}

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm blocked-user-unblock"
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
        </section>

        <section
          className="global-settings-card global-settings-account"
          aria-labelledby="account-settings-heading"
        >
          <div>
            <h2 id="account-settings-heading">Account</h2>
            <p className="muted">
              Sign out of AnyBlog on this device.
            </p>
          </div>
          <div>
            {signOutError && (
              <p className="global-settings-alert" role="alert">
                {signOutError}
              </p>
            )}
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={16} aria-hidden="true" />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
