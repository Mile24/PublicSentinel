import { useEffect, useMemo, useState } from "react";
import type { CaseTask, Report, User } from "../types/domain";
import { statusLabel, taskStatusLabel } from "../types/domain";
import { apiRequest } from "../utils/api";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { AuthorityChatbot } from "./AuthorityChatbot";

/* ── Image lightbox helper ─────────────────────────────────────────── */
function ImageLightbox({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 9999, padding: "1rem"
      }}
      onClick={onClose}
    >
      <div style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          style={{
            position: "absolute", top: "-2rem", right: 0,
            background: "transparent", border: "none", color: "#fff",
            fontSize: "1.5rem", cursor: "pointer", lineHeight: 1
          }}
        >✕</button>
        <img
          src={url}
          alt="Report evidence"
          style={{ maxWidth: "90vw", maxHeight: "85vh", borderRadius: "8px", objectFit: "contain" }}
        />
      </div>
    </div>
  );
}

type AuthorityDashboardProps = {
  user: User;
};

type TabKey = "review" | "investigation" | "manual" | "my";

const defaultCommentByStatus: Record<string, string> = {
  accepted: "Verified by authority",
  rejected: "Insufficient evidence",
  more_info: "Need additional evidence"
};

const taskNextStatusOptions = ["open", "in_progress", "waiting_external", "completed", "cancelled"] as const;

const toDepartmentId = (user: User): string => {
  const department = user.authorityProfile?.departmentId;
  if (!department) {
    return "";
  }
  if (typeof department === "string") {
    return department;
  }
  return department._id;
};

export function AuthorityDashboard({ user }: AuthorityDashboardProps) {
  const [reports, setReports] = useState<Report[]>([]);
  const [priorityReports, setPriorityReports] = useState<Report[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<TabKey>("review");
  const [investigationTasks, setInvestigationTasks] = useState<CaseTask[]>([]);
  const [manualTasks, setManualTasks] = useState<CaseTask[]>([]);
  const [myTasks, setMyTasks] = useState<CaseTask[]>([]);
  const [busyTaskId, setBusyTaskId] = useState("");
  const [error, setError] = useState("");
  const [viewImageUrl, setViewImageUrl] = useState<string | null>(null);

  const getReportImageUrl = (report: Report): string | null => {
    if (report.mediaURLs && report.mediaURLs.length > 0) return `/uploads/${report.mediaURLs[0].split("/").pop()}`;
    if (report.mediaURL) return `/uploads/${report.mediaURL.split("/").pop()}`;
    return null;
  };

  const departmentId = toDepartmentId(user);

  const refreshReports = async () => {
    const query = statusFilter === "all" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
    const [allRes, priorityRes] = await Promise.all([
      apiRequest<{ reports: Report[] }>(`/authority/reports${query}`),
      apiRequest<{ reports: Report[] }>("/authority/reports/priority")
    ]);
    setReports(allRes.reports || []);
    setPriorityReports(priorityRes.reports || []);
  };

  const refreshTasks = async () => {
    const myTaskRes = await apiRequest<{ tasks: CaseTask[] }>("/authority/tasks/my");
    setMyTasks(myTaskRes.tasks || []);

    if (!departmentId) {
      setInvestigationTasks([]);
      setManualTasks([]);
      return;
    }

    const [investigationRes, manualRes] = await Promise.all([
      apiRequest<{ tasks: CaseTask[] }>(`/authority/tasks/department/${departmentId}?taskType=investigation`),
      apiRequest<{ tasks: CaseTask[] }>(`/authority/tasks/department/${departmentId}?taskType=manual_collection`)
    ]);

    setInvestigationTasks(investigationRes.tasks || []);
    setManualTasks(manualRes.tasks || []);
  };

  const refresh = async () => {
    try {
      setError("");
      await Promise.all([refreshReports(), refreshTasks()]);
    } catch (refreshError) {
      setError((refreshError as Error).message);
    }
  };

  useEffect(() => {
    refresh();
  }, [statusFilter]);

  const counts = useMemo(() => {
    return {
      pending: reports.filter((report) => report.status === "pending").length,
      accepted: reports.filter((report) => report.status === "accepted").length,
      rejected: reports.filter((report) => report.status === "rejected").length,
      moreInfo: reports.filter((report) => report.status === "more_info").length
    };
  }, [reports]);

  const review = async (
    reportId: string,
    status: "accepted" | "rejected" | "more_info",
    options: Record<string, unknown> = {}
  ) => {
    await apiRequest(`/authority/reports/${reportId}/status`, {
      method: "PUT",
      body: JSON.stringify({
        status,
        comment: defaultCommentByStatus[status],
        ...options
      })
    });
    await refresh();
  };

  const createTask = async (reportId: string, taskType: "investigation" | "manual_collection") => {
    await apiRequest(`/cases/${reportId}/tasks`, {
      method: "POST",
      body: JSON.stringify({
        taskType,
        departmentId: departmentId || undefined,
        priority: taskType === "manual_collection" ? "high" : "medium"
      })
    });
    await refreshTasks();
  };

  const startManualCollection = async (fineId: string) => {
    await apiRequest(`/fines/${fineId}/manual-collect`, {
      method: "POST",
      body: JSON.stringify({
        departmentId: departmentId || undefined,
        reason: "Started from authority dashboard"
      })
    });
    await refresh();
  };

  const changeTaskStatus = async (taskId: string, nextStatus: string) => {
    setBusyTaskId(taskId);
    try {
      await apiRequest(`/tasks/${taskId}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          closureNote: nextStatus === "completed" ? "Closed from authority dashboard" : ""
        })
      });
      await refreshTasks();
    } finally {
      setBusyTaskId("");
    }
  };

  const renderTaskList = (tasks: CaseTask[], emptyMessage: string) => (
    <div className="list">
      {tasks.length === 0 && <p className="kv">{emptyMessage}</p>}
      {tasks.map((task) => (
        <article key={task._id} className="card glass-panel" style={{ padding: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
            <strong>{task.taskType}</strong>
            <span className="badge badge-more-info">{taskStatusLabel(task.status)}</span>
          </div>
          <p className="kv">Priority: {task.priority}</p>
          <p className="kv">
            Case:{" "}
            {typeof task.caseId === "string"
              ? task.caseId
              : `${task.caseId.violationType} - ${task.caseId.description}`}
          </p>
          <p className="kv">
            Assignee:{" "}
            {typeof task.assignedTo === "string"
              ? task.assignedTo
              : task.assignedTo?.name || "Unassigned"}
          </p>
          <p className="kv">
            Due: {task.dueAt ? new Date(task.dueAt).toLocaleString() : "Not set"}
          </p>
          <div className="button-row" style={{ marginTop: "0.6rem" }}>
            {taskNextStatusOptions.map((status) => (
              <button
                key={`${task._id}-${status}`}
                type="button"
                className={`button button-secondary ${task.status === status ? "active" : ""}`}
                disabled={busyTaskId === task._id || task.status === status}
                onClick={() => changeTaskStatus(task._id, status)}
              >
                {status}
              </button>
            ))}
          </div>
        </article>
      ))}
    </div>
  );

  return (
    <main className="container">
      <section className="grid grid-3">
        <article className="metric glass-panel">
          <div className="metric-title">Pending</div>
          <div className="metric-value">{counts.pending}</div>
        </article>
        <article className="metric glass-panel">
          <div className="metric-title">Accepted</div>
          <div className="metric-value">{counts.accepted}</div>
        </article>
        <article className="metric glass-panel">
          <div className="metric-title">Rejected</div>
          <div className="metric-value">{counts.rejected}</div>
        </article>
      </section>

      <section className="card glass-panel" style={{ marginTop: "1rem" }}>
        <div className="button-row">
          <button className={`button tab-button ${statusFilter === "all" ? "active" : ""}`} onClick={() => setStatusFilter("all")} type="button">All</button>
          <button className={`button tab-button ${statusFilter === "pending" ? "active" : ""}`} onClick={() => setStatusFilter("pending")} type="button">Pending</button>
          <button className={`button tab-button ${statusFilter === "accepted" ? "active" : ""}`} onClick={() => setStatusFilter("accepted")} type="button">Accepted</button>
          <button className={`button tab-button ${statusFilter === "rejected" ? "active" : ""}`} onClick={() => setStatusFilter("rejected")} type="button">Rejected</button>
          <button className={`button tab-button ${statusFilter === "more_info" ? "active" : ""}`} onClick={() => setStatusFilter("more_info")} type="button">In Review</button>
        </div>
      </section>

      <section className="tab-row">
        <button className={`button tab-button ${activeTab === "review" ? "active" : ""}`} type="button" onClick={() => setActiveTab("review")}>
          Review Reports
        </button>
        <button className={`button tab-button ${activeTab === "investigation" ? "active" : ""}`} type="button" onClick={() => setActiveTab("investigation")}>
          Investigation Queue
        </button>
        <button className={`button tab-button ${activeTab === "manual" ? "active" : ""}`} type="button" onClick={() => setActiveTab("manual")}>
          Manual Collection Queue
        </button>
        <button className={`button tab-button ${activeTab === "my" ? "active" : ""}`} type="button" onClick={() => setActiveTab("my")}>
          My Assigned Tasks
        </button>
      </section>

      {error && <p className="message message-error">{error}</p>}

      {activeTab === "review" && (
        <>
          <section className="card glass-panel">
            <h3 style={{ marginTop: 0 }}>Priority Queue</h3>
            <div className="list">
              {priorityReports.length === 0 && <p className="kv">No priority reports.</p>}
              {priorityReports.slice(0, 5).map((report) => (
                <article key={`priority-${report._id}`} className="card" style={{ padding: "0.7rem" }}>
                  <strong>{report.violationType}</strong>
                  <p className="kv">{report.description}</p>
                  <p className="kv">Reported: {new Date(report.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                  <p className="kv">AI confidence: {report.aiConfidenceScore}</p>
                  {getReportImageUrl(report) && (
                    <button
                      type="button"
                      className="button button-secondary"
                      style={{ marginTop: "0.5rem", fontSize: "0.78rem", padding: "0.25rem 0.6rem" }}
                      onClick={() => setViewImageUrl(getReportImageUrl(report))}
                    >
                      🖼 View Image
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>

          <section className="card glass-panel">
            <h3 style={{ marginTop: 0 }}>Review Reports</h3>
            <div className="list">
              {reports.length === 0 && <p className="kv">No reports in this filter.</p>}
              {reports.map((report) => (
                <article key={report._id} className="card" style={{ padding: "0.7rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                    <strong>{report.violationType}</strong>
                    <span className={`badge badge-${report.status.replace("_", "-")}`}>{statusLabel(report.status)}</span>
                  </div>
                  <p className="kv">{report.description}</p>
                  <p className="kv">Reported: {new Date(report.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                  <p className="kv">AI confidence: {report.aiConfidenceScore}</p>
                  <p className="kv">Location: {report.location.lat}, {report.location.lng}</p>
                  {report.authorityComment && <p className="kv">Comment: {report.authorityComment}</p>}
                  {report.fine && (
                    <p className="kv">
                      Fine: {report.fine.status} ({report.fine.collectionMode || "online"})
                    </p>
                  )}
                  {getReportImageUrl(report) && (
                    <button
                      type="button"
                      className="button button-secondary"
                      style={{ marginTop: "0.5rem", fontSize: "0.78rem", padding: "0.25rem 0.6rem" }}
                      onClick={() => setViewImageUrl(getReportImageUrl(report))}
                    >
                      🖼 View Image
                    </button>
                  )}

                  <div className="button-row" style={{ marginTop: "0.7rem" }}>
                    <button className="button button-success" type="button" onClick={() => review(report._id, "accepted")}>Approve</button>
                    <button className="button button-danger" type="button" onClick={() => review(report._id, "rejected")}>Reject</button>
                    <button className="button button-info" type="button" onClick={() => review(report._id, "more_info")}>Need More Info</button>
                    <button className="button button-secondary" type="button" onClick={() => createTask(report._id, "investigation")}>
                      Forward Investigation
                    </button>
                    <button className="button button-secondary" type="button" onClick={() => createTask(report._id, "manual_collection")}>
                      Create Manual Collection Task
                    </button>
                    {report.fine && report.fine.status !== "paid" && (
                      <button
                        className="button button-secondary"
                        type="button"
                        onClick={() => startManualCollection(report.fine!._id)}
                      >
                        Start Fine Collection
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section style={{ marginTop: "1rem" }}>
            <AnalyticsPanel reports={reports} title="Authority" />
          </section>
        </>
      )}

      {activeTab === "investigation" && (
        <section className="card glass-panel">
          <h3 style={{ marginTop: 0 }}>Investigation Queue</h3>
          {renderTaskList(investigationTasks, "No investigation tasks in this department.")}
        </section>
      )}

      {activeTab === "manual" && (
        <section className="card glass-panel">
          <h3 style={{ marginTop: 0 }}>Manual Collection Queue</h3>
          {renderTaskList(manualTasks, "No manual collection tasks in this department.")}
        </section>
      )}

      {activeTab === "my" && (
        <section className="card glass-panel">
          <h3 style={{ marginTop: 0 }}>My Assigned Tasks</h3>
          {renderTaskList(myTasks, "No tasks assigned to you.")}
        </section>
      )}

      {/* Floating ops assistant chatbot */}
      <AuthorityChatbot user={user} />

      {/* Image lightbox */}
      {viewImageUrl && (
        <ImageLightbox url={viewImageUrl} onClose={() => setViewImageUrl(null)} />
      )}
    </main>
  );
}
