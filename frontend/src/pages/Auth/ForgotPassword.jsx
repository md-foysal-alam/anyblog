import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/auth.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import PasswordField from "./PasswordField.jsx";
import AuthLayout from "./AuthLayout.jsx";
import "./Auth.css";

export default function ForgotPassword() {
  usePageMeta({
    title: "Reset password",
    description: "Recover access to your anyBlog account with a verification code.",
    path: "/forgot-password",
    noindex: true,
  });

  const nav = useNavigate();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const submitRequest = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.requestPasswordReset(email);
      setStep(2);
      setSuccess("If that email exists, a code was sent.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.resetPassword({ email, otp, newPassword });
      nav("/signin", {
        replace: true,
        state: { message: "Password reset successfully. Please sign in." },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout tagline="Recover access to your anyBlog account quickly and securely. We'll send a verification code to your email.">
      <div className="card auth-card">
          <div className="auth-heading">
            <span className="auth-eyebrow">ACCOUNT RECOVERY</span>
            <h1>{step === 1 ? "Reset password" : "Enter new password"}</h1>
            <p className="muted">
              {step === 1
                ? "We'll help you get back into your anyBlog account."
                : "Enter the verification code and choose a new password."}
            </p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          {step === 1 ? (
            <form onSubmit={submitRequest} className="stack auth-form">
              <p className="muted auth-instruction">
                Enter your email and we'll send you a 6-digit code.
              </p>
              <label htmlFor="reset-email">Email address</label>
              <input
                id="reset-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                required
              />
              <button type="submit" className="btn btn-primary block" disabled={loading}>
                {loading ? "Sending…" : "Send reset code"}
              </button>
              <div className="auth-footer">
                <Link to="/signin">Back to sign in</Link>
              </div>
            </form>
          ) : (
            <form onSubmit={submitReset} className="stack auth-form">
              <label htmlFor="reset-otp">6-digit code</label>
              <input
                id="reset-otp"
                className="otp-input"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="······"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
              />
              <label htmlFor="new-password">New password</label>
              <PasswordField
                id="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <button
                type="submit"
                className="btn btn-primary block"
                disabled={loading || otp.length !== 6 || newPassword.length < 8}
              >
                {loading ? "Resetting…" : "Reset password"}
              </button>
            </form>
          )}
      </div>
    </AuthLayout>
  );
}
