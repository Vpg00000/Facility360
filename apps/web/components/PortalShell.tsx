"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Moon, Sun, ShieldCheck, Building2 } from "lucide-react";
import { useSession } from "../lib/session";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export function PortalShell({
  portalTitle,
  navItems,
  activeTab,
  onTabChange,
  children,
}: {
  portalTitle: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { me, tenantId, switchTenant, theme, toggleTheme, logout } = useSession();

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div style={{ padding: "4px 10px 16px" }}>
          <Link href="/" className="brand">
            FACILITY<span>360</span>
          </Link>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
            {portalTitle}
          </div>
        </div>

        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activeTab === item.id ? "active" : ""}`}
            onClick={() => onTabChange(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div style={{ marginTop: "auto", paddingTop: 16, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 12, fontWeight: 600, padding: "0 8px" }}>
            {me?.user.fullName}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", padding: "2px 8px 10px" }}>
            {me?.roles.join(", ") || "Authenticated"}
          </div>
          <button type="button" className="nav-item" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {me?.user.isPlatformUser ? (
              <span className="badge badge-trial" style={{ gap: 6 }}>
                <ShieldCheck size={13} />
                Facility360 Platform Control
              </span>
            ) : me?.organisations && me.organisations.length > 0 ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Building2 size={16} color="var(--accent)" />
                <select
                  className="select"
                  style={{ width: "auto", padding: "6px 10px", fontSize: 13 }}
                  value={tenantId ?? me.organisations[0].id}
                  onChange={(e) => switchTenant(e.target.value)}
                  aria-label="Switch Organisation"
                >
                  {me.organisations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} ({org.status})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleTheme}
              title="Toggle Light / Dark Theme"
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
