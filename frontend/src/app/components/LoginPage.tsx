import { useState } from "react";

type LoginPageProps = {
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (name: string, email: string, password: string) => Promise<void>;
};

export function LoginPage({ onLogin, onRegister }: LoginPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (mode === "login") {
        await onLogin(email, password);
      } else {
        await onRegister(name, email, password);
      }
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-brand card">
        <img src="/logo.png" alt="PublicSentinel logo" className="auth-logo" />
        <h1 style={{ marginBottom: "0.2rem" }}>PublicSentinel</h1>
        <p style={{ marginTop: 0, color: "var(--ps-text-muted)" }}>
          Citizen reporting and authority review platform
        </p>
      </section>

      <section className="card">
        <div className="tab-row" style={{ marginTop: 0 }}>
          <button
            type="button"
            className={`button tab-button ${mode === "login" ? "active" : ""}`}
            onClick={() => setMode("login")}
          >
            Login
          </button>
          <button
            type="button"
            className={`button tab-button ${mode === "register" ? "active" : ""}`}
            onClick={() => setMode("register")}
          >
            Register
          </button>
        </div>

        <form onSubmit={submit}>
          {mode === "register" && (
            <label>
              Full Name
              <input value={name} onChange={(event) => setName(event.target.value)} required />
            </label>
          )}

          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>

          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>

          <div className="button-row" style={{ marginTop: "1rem" }}>
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? "Please wait..." : mode === "login" ? "Sign In" : "Create account"}
            </button>
          </div>

          {error && <p className="message message-error">{error}</p>}
        </form>
      </section>
    </main>
  );
}

