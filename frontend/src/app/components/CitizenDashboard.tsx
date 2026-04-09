import { useEffect, useMemo, useState } from "react";
import type { Fine, LeaderboardEntry, Report, Reward, User } from "../types/domain";
import { statusLabel, trustTier } from "../types/domain";
import { apiRequest } from "../utils/api";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { CitizenChatbot } from "./CitizenChatbot";
import { FinesPanel } from "./FinesPanel";
import { ReportForm } from "./ReportForm";
import { RewardsPanel } from "./RewardsPanel";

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
        onClick={(e) => e.stopPropagation()}>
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

type CitizenDashboardProps = {
  user: User;
};

export function CitizenDashboard({ user }: CitizenDashboardProps) {
  const [reports, setReports] = useState<Report[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [fines, setFines] = useState<Fine[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [activeTab, setActiveTab] = useState<"reports" | "rewards" | "fines" | "analytics">("reports");
  const [error, setError] = useState("");
  const [viewImageUrl, setViewImageUrl] = useState<string | null>(null);

  const getReportImageUrl = (report: Report): string | null => {
    if (report.mediaURLs && report.mediaURLs.length > 0) return `/uploads/${report.mediaURLs[0].split("/").pop()}`;
    if (report.mediaURL) return `/uploads/${report.mediaURL.split("/").pop()}`;
    return null;
  };

  const refreshAll = async () => {
    try {
      setError("");
      const [reportRes, rewardRes, fineRes, boardRes] = await Promise.all([
        apiRequest<{ reports: Report[] }>("/reports/my-reports"),
        apiRequest<Reward[]>("/rewards/my-rewards"),
        apiRequest<{ fines: Fine[] }>("/fines/my-fines"),
        apiRequest<{ leaderboard: LeaderboardEntry[] }>("/rewards/leaderboard")
      ]);

      setReports(reportRes.reports || []);
      setRewards(rewardRes || []);
      setFines(fineRes.fines || []);
      setLeaderboard(boardRes.leaderboard || []);
    } catch (refreshError) {
      setError((refreshError as Error).message);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const acceptedCount = useMemo(
    () => reports.filter((report) => report.status === "accepted").length,
    [reports]
  );

  return (
    <main className="container">
      <section className="grid grid-3">
        <article className="metric">
          <div className="metric-title">Trust Score</div>
          <div className="metric-value">{user.trustScore}</div>
          <div className="kv">Tier: {trustTier(user.trustScore)}</div>
        </article>
        <article className="metric">
          <div className="metric-title">Reward Points</div>
          <div className="metric-value">{user.rewardPoints}</div>
        </article>
        <article className="metric">
          <div className="metric-title">Accepted Reports</div>
          <div className="metric-value">{acceptedCount}</div>
        </article>
      </section>

      <div className="tab-row">
        <button className={`button tab-button ${activeTab === "reports" ? "active" : ""}`} onClick={() => setActiveTab("reports")} type="button">Reports</button>
        <button className={`button tab-button ${activeTab === "rewards" ? "active" : ""}`} onClick={() => setActiveTab("rewards")} type="button">Rewards</button>
        <button className={`button tab-button ${activeTab === "fines" ? "active" : ""}`} onClick={() => setActiveTab("fines")} type="button">Fines</button>
        <button className={`button tab-button ${activeTab === "analytics" ? "active" : ""}`} onClick={() => setActiveTab("analytics")} type="button">Analytics</button>
      </div>

      {error && <p className="message message-error">{error}</p>}

      {activeTab === "reports" && (
        <>
          <ReportForm onCreated={refreshAll} />
          <section className="card">
            <h3 style={{ marginTop: 0 }}>My Reports</h3>
            <div className="list">
              {reports.length === 0 && <p className="kv">No reports submitted yet.</p>}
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
        </>
      )}

      {activeTab === "rewards" && <RewardsPanel user={user} rewards={rewards} leaderboard={leaderboard} />}
      {activeTab === "fines" && <FinesPanel fines={fines} onPaid={refreshAll} />}
      {activeTab === "analytics" && <AnalyticsPanel reports={reports} title="Citizen" />}

      {/* Floating legal assistant chatbot */}
      <CitizenChatbot user={user} />

      {/* Image lightbox */}
      {viewImageUrl && (
        <ImageLightbox url={viewImageUrl} onClose={() => setViewImageUrl(null)} />
      )}
    </main>
  );
}
