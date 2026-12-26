import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import PasswordField from "./PasswordField.jsx";
import AuthLayout from "./AuthLayout.jsx";
import "./Auth.css";

export default function Signin() {
  usePageMeta({
    title: "Sign in",
    description: "Sign in to your anyBlog account to read, write, and share stories.",
    path: "/signin",
    noindex: true,
  });

  const location = useLocation();
  const { signIn } = useAuth();

  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(location.state?.message || "");
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Redirect after login is handled by <GuestRoute> in App.jsx.

  const requestCode = async () => {
    const res = await api.signin({ identifier, password });
    setMaskedEmail(res.data.maskedEmail);
    setIdentifier(res.data.identifier);
    setCountdown(60);
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      await requestCode();
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      await requestCode();
      setOtp("");
      setInfo("A new code has been sent.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitOtp = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await api.verifySigninOtp({ identifier, otp });
      signIn(res.data.token, res.data.account);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthLayout tagline="Connect with friends and the world around you on anyBlog. Read stories, share ideas, and join the conversation.">
      <div className="card auth-card">
          <div className="auth-heading">
            <span className="auth-eyebrow">WELCOME TO ANYBLOG</span>
            <h1>{step === 1 ? "Welcome back" : "Enter your code"}</h1>
            <p className="muted">
              {step === 1
                ? "Sign in to continue reading and sharing stories."
                : "One more step to securely access your account."}
            </p>
          </div>

          {step === 2 && (
            <p className="muted auth-instruction">
              We sent a code to <strong>{maskedEmail}</strong>.{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => { setStep(1); setOtp(""); setPassword(""); }}
              >
                Change
              </button>
            </p>
          )}

          {info && <div className="alert alert-success">{info}</div>}
          {error && <div className="alert alert-error">{error}</div>}

          {step === 1 ? (
            <form onSubmit={submitPassword} className="stack auth-form">
              <label htmlFor="signin-identifier">Email or Username</label>
              <input
                id="signin-identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com"
                autoComplete="username"
                autoFocus
                required
              />
              <label htmlFor="signin-password">Password</label>
              <PasswordField
                id="signin-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button type="submit" className="btn btn-primary block" disabled={loading}>
                {loading ? "Checking…" : "Continue"}
              </button>
              <Link to="/forgot-password" className="auth-forgot-link">
                Forgot password?
              </Link>
              <div className="auth-divider" />
              <Link to="/signup" className="auth-secondary-btn">
                Create new account
              </Link>
            </form>
          ) : (
            <form onSubmit={submitOtp} className="stack auth-form">
              <label htmlFor="signin-otp">6-digit code</label>
              <input
                id="signin-otp"
                className="otp-input"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="······"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
              />
              <button
                type="submit"
                className="btn btn-primary block"
                disabled={loading || otp.length !== 6}
              >
                {loading ? "Verifying…" : "Sign in"}
              </button>
              <div className="auth-footer">
                {countdown > 0 ? (
                  <span className="muted">Resend code in {countdown}s</span>
                ) : (
                  <button type="button" className="link-btn" onClick={resend} disabled={loading}>
                    Didn't get it? Resend code
                  </button>
                )}
              </div>
            </form>
          )}
      </div>
    </AuthLayout>
  );
}
