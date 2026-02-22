import type { User } from "../types/domain";

type BrandHeaderProps = {
  user: User;
  subtitle: string;
  onLogout: () => void;
};

export function BrandHeader({ user, subtitle, onLogout }: BrandHeaderProps) {
  const department = user.authorityProfile?.departmentId;
  const departmentLabel =
    typeof department === "string" ? department : department?.code || "";

  return (
    <header className="topbar">
      <div className="brand-row">
        <img src="/logo.png" alt="PublicSentinel logo" className="brand-logo" />
        <div>
          <div className="brand-name">PublicSentinel</div>
          <div className="brand-subtitle">{subtitle}</div>
        </div>
      </div>

      <div className="button-row">
        <span>{user.name} ({user.role})</span>
        {departmentLabel && <span>Dept: {departmentLabel}</span>}
        <button className="button button-secondary" onClick={onLogout} type="button">
          Logout
        </button>
      </div>
    </header>
  );
}
