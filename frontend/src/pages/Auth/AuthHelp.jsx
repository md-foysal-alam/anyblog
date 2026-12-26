import { useEffect, useRef, useState } from "react";
import { HelpCircle, X } from "lucide-react";

/**
 * Small help toggle shown on every auth card. Opens a short guide that matches
 * anyBlog's real sign in, sign up, and password/resend flows.
 */
export default function AuthHelp() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className="auth-help" ref={rootRef}>
      <button
        type="button"
        className="auth-help-toggle"
        aria-label={open ? "Close account help" : "Open account help"}
        aria-expanded={open}
        aria-controls="auth-help-panel"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? (
          <X size={16} aria-hidden="true" />
        ) : (
          <HelpCircle size={16} aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          className="auth-help-panel"
          id="auth-help-panel"
          role="dialog"
          aria-label="How anyBlog accounts work"
        >
          <h2>Account help</h2>

          <div className="auth-help-section">
            <h3>Sign in</h3>
            <p>
              Enter your email or username and your password, then continue. We
              email a 6-digit code to your account email — enter that code to
              finish signing in.
            </p>
          </div>

          <div className="auth-help-section">
            <h3>Create account</h3>
            <p>
              Open the sign up page and fill in your email, username, and
              password (display name is optional). After creating the account,
              open the verification link we email you, then sign in.
            </p>
          </div>

          <div className="auth-help-section">
            <h3>Forgot password / resend code</h3>
            <p>
              On the sign in page, choose “Forgot password?” and enter your
              email to get a 6-digit reset code. If a sign-in code didn’t
              arrive, wait for the countdown to finish and click “Resend code”.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
