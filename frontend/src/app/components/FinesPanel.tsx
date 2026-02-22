import type { Fine } from "../types/domain";
import { apiRequest } from "../utils/api";

type FinesPanelProps = {
  fines: Fine[];
  onPaid: () => Promise<void>;
};

export function FinesPanel({ fines, onPaid }: FinesPanelProps) {
  const payFine = async (fineId: string) => {
    await apiRequest(`/fines/${fineId}/pay`, { method: "POST" });
    await onPaid();
  };

  return (
    <section className="card">
      <h3 style={{ marginTop: 0 }}>Fines</h3>
      <div className="list">
        {fines.length === 0 && <p className="kv">No fines found.</p>}
        {fines.map((fine) => (
          <div key={fine._id} className="card" style={{ padding: "0.7rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap" }}>
              <div>
                <strong>{fine.currency} {fine.amount}</strong>
                <p className="kv">Status: {fine.status}</p>
                <p className="kv">Mode: {fine.collectionMode || "online"}</p>
                <p className="kv">Due: {fine.dueDate ? new Date(fine.dueDate).toLocaleDateString() : "N/A"}</p>
                {fine.transactionRef && <p className="kv">Transaction: {fine.transactionRef}</p>}
              </div>
              {(fine.status === "pending" || fine.status === "overdue") && fine.collectionMode !== "manual" && (
                <button className="button button-primary" onClick={() => payFine(fine._id)} type="button">
                  Pay Fine
                </button>
              )}
              {fine.collectionMode === "manual" && fine.status !== "paid" && (
                <span className="badge badge-more-info">Manual Collection In Progress</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
