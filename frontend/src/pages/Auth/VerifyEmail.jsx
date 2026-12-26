import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api } from "../../api/auth.js";
import PageLoader from "../../Components/PageLoader.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import AuthLayout from "./AuthLayout.jsx";
import "./Auth.css";

export default function VerifyEmail() {
  usePageMeta({
    title: "Verify email",
    description: "Verify your email address to activate your anyBlog account.",
    path: "/verify-email",
    noindex: true,
  });

  const [searchParams] = useSearchParams();
  const { token: paramToken } = useParams();
  const token = paramToken || searchParams.get("token");

  // Result of the request, tagged with the token it belongs to.
  const [result, setResult] = useState(null); // { token, ok, message }

  // StrictMode runs effects twice in dev, and the token is single-use.
  const requestedFor = useRef(null);

  useEffect(() => {
    if (!token || requestedFor.current === token) return;
    requestedFor.current = token;

    // Remove the single-use token from the visible URL/history once captured.
    if (typeof window !== "undefined" && searchParams.has("token")) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    api
      .verifyEmail(token)
      .then(() =>
        setResult({
          token,
          ok: true,
          message: "Your email has been verified successfully!",
        }),
      )
      .catch((err) =>
        setResult({
          token,
          ok: false,
          message: err.message || "Invalid or expired verification link.",
        }),
      );
  }, [token, searchParams]);

  // Derived during render (no setState needed for the "missing token" case).
  let status = "loading";
  let message = "";
  if (!token) {
    status = "error";
    message = "Missing verification token.";
  } else if (result?.token === token) {
    status = result.ok ? "success" : "error";
    message = result.message;
  }

  return (
    <AuthLayout tagline="Verify your email to activate your anyBlog account. One quick click and you're ready to start.">
      <div className="card auth-card auth-result-card center-text">
          {status === "loading" && (
            <>
              <span className="auth-eyebrow">EMAIL VERIFICATION</span>
              <PageLoader label="Verifying your email…" />
            </>
          )}

          {status === "success" && (
            <>
              <div className="auth-result-icon success" aria-hidden="true">
                ✓
              </div>
              <span className="auth-eyebrow">ALL SET</span>
              <h1>Email verified!</h1>
              <p className="muted auth-result-message">{message}</p>
              <Link to="/signin" className="btn btn-primary block">
                Sign in to your account
              </Link>
            </>
          )}

          {status === "error" && (
            <>
              <div className="auth-result-icon error" aria-hidden="true">
                !
              </div>
              <span className="auth-eyebrow">PLEASE TRY AGAIN</span>
              <h1>Verification failed</h1>
              <div className="alert alert-error auth-result-message">
                {message}
              </div>
              <Link to="/signin" className="btn btn-ghost block">
                Back to sign in
              </Link>
            </>
          )}
      </div>
    </AuthLayout>
  );
}
