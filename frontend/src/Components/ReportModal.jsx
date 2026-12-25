import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Flag, X } from "lucide-react";
import { moderationApi } from "../api/moderation.js";
import { useAuth } from "../context/AuthContext.jsx";
import "./ReportModal.css";

const REASONS = [
  { value: "spam", label: "Spam or misleading" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate speech" },
  { value: "nudity", label: "Nudity or sexual content" },
  { value: "violence", label: "Violence or dangerous content" },
  { value: "misinformation", label: "Misinformation" },
  { value: "impersonation", label: "Impersonation" },
  { value: "other", label: "Something else" },
];

export default function ReportModal({
  targetType,
  targetId,
  targetLabel = "",
  onClose,
}) {
  const { token } = useAuth();
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !submitting) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, submitting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const closeFromBackdrop = (event) => {
    if (event.target === event.currentTarget && !submitting) onClose?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!token || !targetType || !targetId || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await moderationApi.createReport(
        { targetType, targetId, reason, details: details.trim() },
        token
      );
      setSubmitted(true);
    } catch (err) {
      setError(err?.message || "Couldn't submit report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="report-modal-overlay" onMouseDown={closeFromBackdrop}>
      <div
        className="report-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
      >
        <div className="report-modal-head">
          <div className="report-modal-title-wrap">
            <span className="report-modal-icon" aria-hidden="true">
              <Flag size={17} />
            </span>
            <div>
              <h3 id="report-modal-title">
                {submitted ? "Report submitted" : "Report content"}
              </h3>
              <p className="report-modal-sub">
                {submitted
                  ? "Thanks — our moderation team will review it."
                  : targetLabel || `Report this ${String(targetType || "content")}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="report-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close report dialog"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="report-modal-body">
            <p className="report-modal-text">
              We received your report. You can close this dialog now.
            </p>
            <div className="report-modal-foot">
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <form className="report-modal-body" onSubmit={handleSubmit}>
            {error && (
              <p className="report-modal-error" role="alert">
                {error}
              </p>
            )}

            <fieldset className="report-modal-reasons">
              <legend>Why are you reporting this?</legend>
              <div className="report-modal-reason-list">
                {REASONS.map((item) => (
                  <label
                    key={item.value}
                    className={`report-modal-reason${
                      reason === item.value ? " selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={item.value}
                      checked={reason === item.value}
                      onChange={(event) => setReason(event.target.value)}
                      disabled={submitting}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="report-modal-details">
              <span className="report-modal-label">
                Additional details (optional)
              </span>
              <textarea
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="Tell us what happened…"
                disabled={submitting}
              />
            </label>

            <div className="report-modal-foot">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !token}
              >
                <Flag size={15} aria-hidden="true" />
                {submitting ? "Submitting…" : "Submit report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
