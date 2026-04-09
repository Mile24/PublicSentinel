import { useEffect, useMemo, useState } from "react";
import type { Department, RoutingRule, User } from "../types/domain";
import { apiRequest } from "../utils/api";

type AdminAuthority = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  authorityProfile: {
    departmentId: Department | string | null;
    specializations: string[];
    capacityLimit: number;
    isAssignable: boolean;
  } | null;
  performance: {
    totalTasks: number;
    openTasks: number;
    completedTasks: number;
  };
};

type AdminDashboardProps = {
  user: User;
};

type ForecastEntry = { date: string; predicted: number };
type HistoricalEntry = { date: string; total: number;[key: string]: number | string };
type ForecastData = {
  historicalData: HistoricalEntry[];
  forecast: ForecastEntry[];
  trendSummary: string;
};

const specializationOptions = ["investigation", "manual_collection", "field_verification"];

export function AdminDashboard({ user }: AdminDashboardProps) {
  const [authorities, setAuthorities] = useState<AdminAuthority[]>([]);
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [accounts, setAccounts] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [activeAdminTab, setActiveAdminTab] = useState<"manage" | "forecast">("manage");
  const [forecastData, setForecastData] = useState<ForecastData | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState("");

  const [deptForm, setDeptForm] = useState({ name: "", code: "", slaHours: "48" });
  const [authorityForm, setAuthorityForm] = useState({
    name: "",
    email: "",
    password: "",
    departmentId: "",
    specializations: ["investigation"],
    capacityLimit: "10"
  });
  const [ruleForm, setRuleForm] = useState({
    name: "",
    taskType: "investigation",
    violationType: "*",
    departmentId: "",
    priority: "10"
  });

  const refresh = async () => {
    try {
      setError("");
      const [authRes, ruleRes, deptRes, accountRes] = await Promise.all([
        apiRequest<{ authorities: AdminAuthority[] }>("/admin/authorities"),
        apiRequest<{ rules: RoutingRule[] }>("/admin/routing-rules"),
        apiRequest<{ departments: Department[] }>("/admin/departments"),
        apiRequest<{ users: User[] }>("/admin/accounts")
      ]);
      setAuthorities(authRes.authorities || []);
      setRules(ruleRes.rules || []);
      setDepartments(deptRes.departments || []);
      setAccounts(accountRes.users || []);
    } catch (refreshError) {
      setError((refreshError as Error).message);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const authorityTaskSummary = useMemo(() => {
    return authorities.reduce(
      (acc, authority) => {
        acc.total += authority.performance.totalTasks;
        acc.open += authority.performance.openTasks;
        acc.completed += authority.performance.completedTasks;
        return acc;
      },
      { total: 0, open: 0, completed: 0 }
    );
  }, [authorities]);

  const createDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    await apiRequest("/admin/departments", {
      method: "POST",
      body: JSON.stringify({
        name: deptForm.name,
        code: deptForm.code,
        slaHours: Number.parseInt(deptForm.slaHours, 10)
      })
    });
    setDeptForm({ name: "", code: "", slaHours: "48" });
    await refresh();
  };

  const createAuthority = async (event: React.FormEvent) => {
    event.preventDefault();
    await apiRequest("/admin/authorities", {
      method: "POST",
      body: JSON.stringify({
        name: authorityForm.name,
        email: authorityForm.email,
        password: authorityForm.password,
        departmentId: authorityForm.departmentId || null,
        specializations: authorityForm.specializations,
        capacityLimit: Number.parseInt(authorityForm.capacityLimit, 10)
      })
    });
    setAuthorityForm({
      name: "",
      email: "",
      password: "",
      departmentId: "",
      specializations: ["investigation"],
      capacityLimit: "10"
    });
    await refresh();
  };

  const createRule = async (event: React.FormEvent) => {
    event.preventDefault();
    await apiRequest("/admin/routing-rules", {
      method: "POST",
      body: JSON.stringify({
        name: ruleForm.name,
        taskType: ruleForm.taskType,
        violationType: ruleForm.violationType,
        departmentId: ruleForm.departmentId,
        priority: Number.parseInt(ruleForm.priority, 10)
      })
    });
    setRuleForm({
      name: "",
      taskType: "investigation",
      violationType: "*",
      departmentId: "",
      priority: "10"
    });
    await refresh();
  };

  const toggleSpecialization = (value: string) => {
    setAuthorityForm((current) => {
      const hasItem = current.specializations.includes(value);
      return {
        ...current,
        specializations: hasItem
          ? current.specializations.filter((entry) => entry !== value)
          : [...current.specializations, value]
      };
    });
  };

  const loadForecast = async () => {
    setForecastLoading(true);
    setForecastError("");
    try {
      const result = await apiRequest<ForecastData>("/admin/forecast");
      setForecastData(result);
    } catch (err) {
      setForecastError((err as Error).message);
    } finally {
      setForecastLoading(false);
    }
  };

  return (
    <main className="container">
      <section className="grid grid-3">
        <article className="metric">
          <div className="metric-title">Admin Account</div>
          <div className="metric-value">{user.name}</div>
          <div className="kv">{user.email}</div>
        </article>
        <article className="metric">
          <div className="metric-title">Authorities</div>
          <div className="metric-value">{authorities.length}</div>
          <div className="kv">Open tasks: {authorityTaskSummary.open}</div>
        </article>
        <article className="metric">
          <div className="metric-title">Departments</div>
          <div className="metric-value">{departments.length}</div>
          <div className="kv">Routing rules: {rules.length}</div>
        </article>
      </section>

      {error && <p className="message message-error">{error}</p>}

      {/* Admin top-level tab bar */}
      <div className="tab-row" style={{ marginTop: "1rem" }}>
        <button
          className={`button tab-button ${activeAdminTab === "manage" ? "active" : ""}`}
          type="button"
          onClick={() => setActiveAdminTab("manage")}
        >Management</button>
        <button
          className={`button tab-button ${activeAdminTab === "forecast" ? "active" : ""}`}
          type="button"
          onClick={() => { setActiveAdminTab("forecast"); if (!forecastData && !forecastLoading) loadForecast(); }}
        > Forecasting</button>
      </div>

      {activeAdminTab === "forecast" && (
        <section className="card glass-panel" style={{ marginTop: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "1rem" }}>
            <h3 style={{ margin: 0 }}>Crime Report Forecasting</h3>
            <button
              type="button"
              className="button button-secondary"
              style={{ fontSize: "0.8rem" }}
              disabled={forecastLoading}
              onClick={loadForecast}
            >{forecastLoading ? "Loading…" : "🔄 Refresh"}</button>
          </div>

          {forecastLoading && (
            <p className="kv" style={{ textAlign: "center", padding: "2rem" }}>
              ⏳ Running AI forecast model… this may take a few seconds.
            </p>
          )}

          {forecastError && !forecastLoading && (
            <p className="message message-error">{forecastError}</p>
          )}

          {forecastData && !forecastLoading && (() => {
            const last14 = forecastData.historicalData.slice(-14);
            const maxTotal = Math.max(...last14.map((d) => d.total || 0), 1);
            return (
              <>
                {/* AI Trend Summary */}
                {forecastData.trendSummary && (
                  <div style={{
                    background: "rgba(99,179,237,0.08)", border: "1px solid rgba(99,179,237,0.25)",
                    borderRadius: "8px", padding: "0.85rem 1rem", marginBottom: "1.4rem", lineHeight: 1.6
                  }}>
                    <strong> AI Trend Analysis</strong>
                    <p className="kv" style={{ margin: "0.4rem 0 0" }}>{forecastData.trendSummary}</p>
                  </div>
                )}

                {/* Historical bar chart */}
                <h4 style={{ margin: "0 0 0.6rem" }}>Historical — Last 14 Days</h4>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "120px", marginBottom: "1.4rem" }}>
                  {last14.map((d) => (
                    <div key={d.date} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }}>
                      <span style={{ fontSize: "0.65rem", color: "var(--color-text-muted, #888)" }}>{d.total}</span>
                      <div
                        title={`${d.date}: ${d.total} reports`}
                        style={{
                          width: "100%",
                          height: `${Math.max(4, Math.round(((d.total || 0) / maxTotal) * 90))}px`,
                          background: "linear-gradient(180deg, #63b3ed, #3182ce)",
                          borderRadius: "3px 3px 0 0",
                          minHeight: "4px"
                        }}
                      />
                      <span style={{ fontSize: "0.6rem", color: "var(--color-text-muted, #888)", transform: "rotate(-40deg)", transformOrigin: "top center", whiteSpace: "nowrap", marginTop: "4px" }}>
                        {d.date.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* 7-day forecast table */}
                <h4 style={{ margin: "0 0 0.6rem" }}>7-Day AI Forecast</h4>
                <div className="list">
                  {forecastData.forecast.map((f, idx) => (
                    <article key={f.date} className="card" style={{ padding: "0.55rem 0.85rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: idx === 0 ? 700 : 400 }}>{f.date}</span>
                      <span style={{
                        background: "linear-gradient(90deg, #63b3ed22, #3182ce33)",
                        borderRadius: "4px", padding: "2px 10px", fontWeight: 600,
                        color: f.predicted > (forecastData.historicalData.slice(-7).reduce((s, d) => s + d.total, 0) / 7) * 1.2 ? "#fc8181" : "#68d391"
                      }}>
                        {f.predicted} reports
                      </span>
                    </article>
                  ))}
                </div>
              </>
            );
          })()}
        </section>
      )}

      {activeAdminTab === "manage" && (
        <>
          <section className="grid grid-2" style={{ marginTop: "1rem" }}>
            <article className="card glass-panel">
              <h3 style={{ marginTop: 0 }}>Create Department</h3>
              <form onSubmit={createDepartment}>
                <label>
                  Name
                  <input
                    required
                    value={deptForm.name}
                    onChange={(event) => setDeptForm((current) => ({ ...current, name: event.target.value }))}
                  />
                </label>
                <label>
                  Code
                  <input
                    required
                    value={deptForm.code}
                    onChange={(event) => setDeptForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))}
                  />
                </label>
                <label>
                  SLA Hours
                  <input
                    type="number"
                    min={1}
                    value={deptForm.slaHours}
                    onChange={(event) => setDeptForm((current) => ({ ...current, slaHours: event.target.value }))}
                  />
                </label>
                <div className="button-row" style={{ marginTop: "1rem" }}>
                  <button className="button button-primary" type="submit">
                    Add Department
                  </button>
                </div>
              </form>
            </article>

            <article className="card glass-panel">
              <h3 style={{ marginTop: 0 }}>Create Authority Account</h3>
              <form onSubmit={createAuthority}>
                <label>
                  Name
                  <input
                    required
                    value={authorityForm.name}
                    onChange={(event) => setAuthorityForm((current) => ({ ...current, name: event.target.value }))}
                  />
                </label>
                <label>
                  Email
                  <input
                    required
                    type="email"
                    value={authorityForm.email}
                    onChange={(event) => setAuthorityForm((current) => ({ ...current, email: event.target.value }))}
                  />
                </label>
                <label>
                  Password
                  <input
                    required
                    type="password"
                    value={authorityForm.password}
                    onChange={(event) => setAuthorityForm((current) => ({ ...current, password: event.target.value }))}
                  />
                </label>
                <label>
                  Department
                  <select
                    value={authorityForm.departmentId}
                    onChange={(event) => setAuthorityForm((current) => ({ ...current, departmentId: event.target.value }))}
                  >
                    <option value="">Select department</option>
                    {departments.map((department) => (
                      <option key={department._id} value={department._id}>
                        {department.name} ({department.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Capacity Limit
                  <input
                    type="number"
                    min={1}
                    value={authorityForm.capacityLimit}
                    onChange={(event) =>
                      setAuthorityForm((current) => ({ ...current, capacityLimit: event.target.value }))
                    }
                  />
                </label>
                <label>
                  Specializations
                  <div className="chip-row" style={{ marginTop: "0.45rem" }}>
                    {specializationOptions.map((specialization) => (
                      <button
                        key={specialization}
                        className={`button chip-button ${authorityForm.specializations.includes(specialization) ? "active" : ""}`}
                        type="button"
                        onClick={() => toggleSpecialization(specialization)}
                      >
                        {specialization}
                      </button>
                    ))}
                  </div>
                </label>
                <div className="button-row" style={{ marginTop: "1rem" }}>
                  <button className="button button-primary" type="submit">
                    Create Authority
                  </button>
                </div>
              </form>
            </article>
          </section>

          <section className="grid grid-2" style={{ marginTop: "1rem" }}>
            <article className="card glass-panel">
              <h3 style={{ marginTop: 0 }}>Routing Rules</h3>
              <form onSubmit={createRule}>
                <label>
                  Name
                  <input
                    value={ruleForm.name}
                    onChange={(event) => setRuleForm((current) => ({ ...current, name: event.target.value }))}
                  />
                </label>
                <label>
                  Task Type
                  <select
                    value={ruleForm.taskType}
                    onChange={(event) => setRuleForm((current) => ({ ...current, taskType: event.target.value }))}
                  >
                    <option value="investigation">investigation</option>
                    <option value="manual_collection">manual_collection</option>
                    <option value="field_verification">field_verification</option>
                  </select>
                </label>
                <label>
                  Violation Type
                  <input
                    value={ruleForm.violationType}
                    onChange={(event) => setRuleForm((current) => ({ ...current, violationType: event.target.value }))}
                  />
                </label>
                <label>
                  Department
                  <select
                    value={ruleForm.departmentId}
                    onChange={(event) => setRuleForm((current) => ({ ...current, departmentId: event.target.value }))}
                    required
                  >
                    <option value="">Select department</option>
                    {departments.map((department) => (
                      <option key={department._id} value={department._id}>
                        {department.name} ({department.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Priority
                  <input
                    type="number"
                    min={0}
                    value={ruleForm.priority}
                    onChange={(event) => setRuleForm((current) => ({ ...current, priority: event.target.value }))}
                  />
                </label>
                <div className="button-row" style={{ marginTop: "1rem" }}>
                  <button className="button button-primary" type="submit">
                    Save Rule
                  </button>
                </div>
              </form>

              <div className="list" style={{ marginTop: "1rem" }}>
                {rules.map((rule) => (
                  <article key={rule._id} className="card" style={{ padding: "0.7rem" }}>
                    <strong>{rule.taskType}</strong>
                    <p className="kv">Violation: {rule.violationType}</p>
                    <p className="kv">
                      Department: {typeof rule.departmentId === "string" ? rule.departmentId : rule.departmentId.name}
                    </p>
                  </article>
                ))}
              </div>
            </article>

            <article className="card glass-panel">
              <h3 style={{ marginTop: 0 }}>Authority Performance</h3>
              <div className="list">
                {authorities.length === 0 && <p className="kv">No authorities found.</p>}
                {authorities.map((authority) => (
                  <article key={authority.id} className="card" style={{ padding: "0.7rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                      <strong>{authority.name}</strong>
                      <span>{authority.performance.completedTasks} closed</span>
                    </div>
                    <p className="kv">{authority.email}</p>
                    <p className="kv">Open: {authority.performance.openTasks} | Total: {authority.performance.totalTasks}</p>
                  </article>
                ))}
              </div>
            </article>
          </section>

          <section className="card glass-panel" style={{ marginTop: "1rem" }}>
            <h3 style={{ marginTop: 0 }}>All Accounts</h3>
            <div className="list">
              {accounts.map((account) => (
                <article key={account.id} className="card" style={{ padding: "0.7rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                    <strong>{account.name}</strong>
                    <span>{account.role}</span>
                  </div>
                  <p className="kv">{account.email}</p>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
