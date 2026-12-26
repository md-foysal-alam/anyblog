import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/auth.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import PasswordField from "./PasswordField.jsx";
import AuthLayout from "./AuthLayout.jsx";
import {
  isReservedUsername,
  RESERVED_USERNAME_MESSAGE,
} from "../../utils/username.js";
import "./Auth.css";

export default function Signup() {
  usePageMeta({
    title: "Create your account",
    description:
      "Join anyBlog to write stories, publish them, and share your public profile.",
    path: "/signup",
    noindex: true,
  });

  const [form, setForm] = useState({ email: "", username: "", password: "", displayName: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setUsername = (e) => {
    const value = e.target.value;
    const username = value ? value.charAt(0).toLowerCase() + value.slice(1) : value;
    setForm((f) => ({ ...f, username }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (isReservedUsername(form.username)) {
      setError(RESERVED_USERNAME_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      await api.signup({
        email: form.email.trim(),
        username: form.username.trim(),
        password: form.password,
        displayName: form.displayName.trim() || null,
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthLayout tagline="You're one step away from joining the anyBlog community. Verify your email to get started.">
        <div className="card auth-card auth-success-card">
          <div className="auth-success-icon" aria-hidden="true">✓</div>
          <span className="auth-eyebrow">YOU'RE ALMOST THERE</span>
          <h1>Account created</h1>
          <p className="muted">
            We sent a verification link to <strong>{form.email}</strong>. Open it to verify your email, then sign in.
          </p>
          <Link to="/signin" className="btn btn-primary block">Go to Sign in</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout tagline="Create your account and start sharing stories with the anyBlog community. Build your profile and publish what you're learning.">
      <form onSubmit={submit} className="card auth-card">
          <div className="auth-heading">
            <span className="auth-eyebrow">JOIN THE COMMUNITY</span>
            <h1>Create your account</h1>
            <p className="muted">Build your profile and share what you're learning.</p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <div className="auth-form">
            <label htmlFor="signup-email">Email</label>
            <input
              id="signup-email"
              type="email"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              placeholder="you@example.com"
              required
            />

            <label htmlFor="signup-username">Username</label>
            <input
              id="signup-username"
              type="text"
              value={form.username}
              onChange={setUsername}
              autoComplete="username"
              pattern="[a-z0-9_][a-zA-Z0-9_]{2,29}"
              title="3-30 letters, numbers, or underscore (first letter lowercase)"
              placeholder="your_username"
              required
            />
            <small className="muted auth-field-hint">3-30 chars: letters, numbers, _ (first letter lowercase)</small>

            <label htmlFor="signup-display-name">Display name <span className="muted">(optional)</span></label>
            <input
              id="signup-display-name"
              type="text"
              value={form.displayName}
              onChange={set("displayName")}
              autoComplete="name"
              placeholder="Your display name"
            />

            <label htmlFor="signup-password">Password</label>
            <PasswordField
              id="signup-password"
              value={form.password}
              onChange={set("password")}
              autoComplete="new-password"
              minLength={8}
              placeholder="At least 8 characters"
              required
            />
            <small className="muted auth-field-hint">At least 8 characters</small>

            <button type="submit" className="btn btn-primary block auth-submit" disabled={loading}>
              {loading ? "Creating account…" : "Create account"}
            </button>
          </div>

          <p className="muted center-text auth-bottom-note">
            Already have an account? <Link to="/signin">Sign in</Link>
          </p>
      </form>
    </AuthLayout>
  );
}
