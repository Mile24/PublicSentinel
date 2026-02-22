import { AdminDashboard } from "./components/AdminDashboard";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AuthorityDashboard } from "./components/AuthorityDashboard";
import { BrandHeader } from "./components/BrandHeader";
import { CitizenDashboard } from "./components/CitizenDashboard";
import { LoginPage } from "./components/LoginPage";

function AppContent() {
  const { user, isAuthenticated, isLoading, login, register, logout } = useAuth();

  if (isLoading) {
    return <main className="container"><p>Loading...</p></main>;
  }

  if (!isAuthenticated || !user) {
    return <LoginPage onLogin={login} onRegister={register} />;
  }

  const isAuthority = user.role === "authority";
  const isAdmin = user.role === "admin";
  const subtitle = isAdmin
    ? "Admin Governance Console"
    : isAuthority
      ? "Authority Operations Console"
      : "Citizen Reporting Console";

  return (
    <div className="app-shell">
      <BrandHeader
        user={user}
        subtitle={subtitle}
        onLogout={logout}
      />
      {isAdmin ? <AdminDashboard user={user} /> : isAuthority ? <AuthorityDashboard user={user} /> : <CitizenDashboard user={user} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
