import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Flag,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import Header from "../../Components/Header.jsx";
import { moderationApi } from "../../api/moderation.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import "./ModerationPage.css";

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "reviewing", label: "Reviewing" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
  { value: "", label: "All" },
];

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ModerationPage() {
  usePageMeta({
    title: "Moderation",
    description: "Review reports and moderate anyBlog content.",
    path: "/moderation",
    noindex: true,
  });

  const { account, token } = useAuth();
  const isStaff = account?.role === "moderator" || account?.role === "admin";

  const [statusFilter, setStatusFilter] = useState("open");
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadReports = useCallback(async () => {
    if (!token || !isStaff) return;
    setReportsLoading(true);
    setReportsError("");
    try {
      const data = await moderationApi.getReports(
        { status: statusFilter || undefined, limit: 50 },
        token
      );
      setReports(Array.isArray(data?.reports) ? data.reports : []);
    } catch (err) {
      setReportsError(err?.message || "Couldn't load reports.");
    } finally {
      setReportsLoading(false);
    }
  }, [token, isStaff, statusFilter]);

  const loadAuditLogs = useCallback(async () => {
    if (!token || !isStaff) return;
    setAuditLoading(true);
    setAuditError("");
    try {
      const data = await moderationApi.getAuditLogs({ limit: 30 }, token);
      setAuditLogs(Array.isArray(data?.logs) ? data.logs : []);
    } catch (err) {
      setAuditError(err?.message || "Couldn't load audit logs.");
    } finally {
      setAuditLoading(false);
    }
  }, [token, isStaff]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadReports();
    });
    return () => {
      active = false;
    };
  }, [loadReports]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAuditLogs();
    });
    return () => {
      active = false;
    };
  }, [loadAuditLogs]);

  const runAction = async (key, fn, successMessage) => {
    if (busyKey) return;
    setBusyKey(key);
    setActionError("");
    setNotice("");
    try {
      await fn();
      setNotice(successMessage);
      await Promise.all([loadReports(), loadAuditLogs()]);
    } catch (err) {
      setActionError(err?.message || "Moderation action failed.");
    } finally {
      setBusyKey("");
    }
  };

  const updateReportStatus = (report, status) =>
    runAction(
      `status:${report.id}:${status}`,
      () =>
        moderationApi.updateReport(
          report.id,
          {
            status,
            resolutionNote: reasonNote.trim() || null,
          },
          token
        ),
      `Report marked ${status}.`
    );

  const runModerationAction = (report, payload, label) =>
    runAction(
      `action:${report.id}:${payload.action}`,
      () =>
        moderationApi.applyAction(
          {
            ...payload,
            targetType: report.targetType,
            targetId: report.targetId,
            reportId: report.id,
            reason: reasonNote.trim() || undefined,
          },
          token
        ),
      label
    );

  if (!isStaff) {
    return (
      <>
        <Header />
        <main className="container moderation-page">
          <div className="moderation-card moderation-denied">
            <ShieldCheck size={28} aria-hidden="true" />
            <h1>Moderation access required</h1>
            <p className="muted">
              This area is only available to moderators and administrators.
            </p>
            <Link to="/settings" className="btn btn-ghost">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to settings
            </Link>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="container moderation-page">
        <div className="moderation-heading">
          <div>
            <p className="moderation-eyebrow">Trust &amp; safety</p>
            <h1>Moderation</h1>
            <p className="muted">
              Review reports, take action, and inspect the audit trail.
            </p>
          </div>
          <Link to="/settings" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} aria-hidden="true" />
            Settings
          </Link>
        </div>

        <section className="moderation-card">
          <div className="moderation-toolbar">
            <div className="moderation-toolbar-group">
              <label htmlFor="moderation-status-filter">Status</label>
              <select
                id="moderation-status-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="moderation-toolbar-group moderation-note-field">
              <label htmlFor="moderation-reason-note">
                Moderation note / reason
              </label>
              <input
                id="moderation-reason-note"
                value={reasonNote}
                onChange={(event) => setReasonNote(event.target.value)}
                placeholder="Used for resolutions and user suspensions"
                maxLength={1000}
              />
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                void loadReports();
                void loadAuditLogs();
              }}
              disabled={reportsLoading || auditLoading}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {notice && (
            <p className="global-settings-success moderation-notice" role="status">
              {notice}
            </p>
          )}
          {actionError && (
            <p className="global-settings-alert" role="alert">
              {actionError}
            </p>
          )}
          {reportsError && (
            <p className="global-settings-alert" role="alert">
              {reportsError}
            </p>
          )}

          {reportsLoading ? (
            <p className="muted moderation-empty">Loading reports…</p>
          ) : reports.length === 0 ? (
            <p className="muted moderation-empty">
              No {statusFilter || "matching"} reports.
            </p>
          ) : (
            <div className="moderation-report-list">
              {reports.map((report) => {
                const isUserTarget = report.targetType === "user";
                const isClosed =
                  report.status === "resolved" ||
                  report.status === "dismissed";
                const busy = busyKey.endsWith(`:${report.id}`) ||
                  busyKey.includes(`:${report.id}:`);
                return (
                  <article key={report.id} className="moderation-report">
                    <div className="moderation-report-head">
                      <div className="moderation-report-tags">
                        <span className="moderation-badge">
                          <Flag size={13} aria-hidden="true" />
                          {report.reason}
                        </span>
                        <span className="moderation-badge subtle">
                          {report.targetType}
                        </span>
                        <span
                          className={`moderation-status status-${report.status}`}
                        >
                          {report.status}
                        </span>
                      </div>
                      <span className="moderation-date">
                        {formatDate(report.createdAt)}
                      </span>
                    </div>

                    <div className="moderation-report-meta">
                      <span>
                        <strong>Target:</strong>{" "}
                        <code>{report.targetId}</code>
                      </span>
                      <span>
                        <strong>Reporter:</strong>{" "}
                        <code>{report.reporterId}</code>
                      </span>
                    </div>

                    {report.details && (
                      <p className="moderation-report-details">
                        {report.details}
                      </p>
                    )}
                    {report.resolutionNote && (
                      <p className="moderation-report-resolution">
                        <strong>Resolution:</strong> {report.resolutionNote}
                      </p>
                    )}

                    {!isClosed && (
                      <div className="moderation-report-actions">
                        {report.status === "open" && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() =>
                              updateReportStatus(report, "reviewing")
                            }
                          >
                            <ClipboardList size={14} aria-hidden="true" />
                            Start review
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() =>
                            updateReportStatus(report, "resolved")
                          }
                        >
                          <Check size={14} aria-hidden="true" />
                          Resolve
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() =>
                            updateReportStatus(report, "dismissed")
                          }
                        >
                          <X size={14} aria-hidden="true" />
                          Dismiss
                        </button>

                        {isUserTarget ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busy}
                              onClick={() =>
                                runModerationAction(
                                  report,
                                  { action: "suspend_user" },
                                  "User suspended."
                                )
                              }
                            >
                              <UserX size={14} aria-hidden="true" />
                              Suspend user
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() =>
                                runModerationAction(
                                  report,
                                  { action: "unsuspend_user" },
                                  "User unsuspended."
                                )
                              }
                            >
                              <UserCheck size={14} aria-hidden="true" />
                              Unsuspend
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={busy}
                            onClick={() =>
                              runModerationAction(
                                report,
                                { action: "remove_content" },
                                "Content removed."
                              )
                            }
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Remove content
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="moderation-card">
          <div className="moderation-section-title">
            <h2>Audit logs</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void loadAuditLogs()}
              disabled={auditLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
          </div>
          {auditError && (
            <p className="global-settings-alert" role="alert">
              {auditError}
            </p>
          )}
          {auditLoading ? (
            <p className="muted moderation-empty">Loading audit logs…</p>
          ) : auditLogs.length === 0 ? (
            <p className="muted moderation-empty">No audit logs yet.</p>
          ) : (
            <ul className="moderation-audit-list">
              {auditLogs.map((log) => (
                <li key={log.id} className="moderation-audit-row">
                  <span className="moderation-audit-action">{log.action}</span>
                  <span className="moderation-audit-entity">
                    {log.entityType}
                    {log.entityId ? ` · ${log.entityId}` : ""}
                  </span>
                  <span className="moderation-date">
                    {formatDate(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
