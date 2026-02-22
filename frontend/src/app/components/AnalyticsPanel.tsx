import type { Report } from "../types/domain";

type AnalyticsPanelProps = {
  reports: Report[];
  title: string;
};

const statusKeys = ["pending", "accepted", "rejected", "more_info"] as const;

export function AnalyticsPanel({ reports, title }: AnalyticsPanelProps) {
  const total = reports.length || 1;

  const statusSummary = statusKeys.map((status) => {
    const count = reports.filter((report) => report.status === status).length;
    return {
      status,
      count,
      percent: Math.round((count / total) * 100)
    };
  });

  const byViolation = reports.reduce<Record<string, number>>((acc, report) => {
    acc[report.violationType] = (acc[report.violationType] || 0) + 1;
    return acc;
  }, {});

  return (
    <section className="grid grid-2">
      <article className="card">
        <h3 style={{ marginTop: 0 }}>{title} - Status Breakdown</h3>
        <div className="list">
          {statusSummary.map((item) => (
            <div key={item.status}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <strong>{item.status}</strong>
                <span>{item.count}</span>
              </div>
              <div className="bar">
                <div className="bar-fill" style={{ width: `${item.percent}%` }} />
              </div>
            </div>
          ))}
        </div>
      </article>

      <article className="card">
        <h3 style={{ marginTop: 0 }}>{title} - Violation Types</h3>
        <div className="list">
          {Object.keys(byViolation).length === 0 && <p className="kv">No reports yet.</p>}
          {Object.entries(byViolation)
            .sort((a, b) => b[1] - a[1])
            .map(([type, count]) => (
              <div key={type} className="card" style={{ padding: "0.7rem" }}>
                <strong>{type}</strong>
                <p className="kv">Count: {count}</p>
              </div>
            ))}
        </div>
      </article>
    </section>
  );
}
