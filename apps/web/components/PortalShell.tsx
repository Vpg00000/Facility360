"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Building2, CheckCheck, Languages, LogOut, Moon, Settings, ShieldCheck, Sun } from "lucide-react";
import { io, type Socket } from "socket.io-client";
import { apiRequest } from "../lib/api";
import { useToast } from "./Toast";
import { GlobalSearch } from "./SearchDialog";
import { formatIstDate } from "../lib/i18n";
import { useSession } from "../lib/session";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface NotificationRow {
  id: string;
  category: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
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
  const toast = useToast();
  const { token, me, tenantId, switchTenant, theme, toggleTheme, locale, setLocale, t, logout } =
    useSession();

  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    if (!token) return;
    try {
      const res = await apiRequest<{ items: NotificationRow[]; unreadCount: number }>(
        "/notifications",
        { token, tenantId }
      );
      setNotifications(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore background notification poll failures cleanly
    }
  };

  useEffect(() => {
    if (token) {
      void loadNotifications();
    }
  }, [token, tenantId]);

  // Realtime notifications via the realtime-gateway. Degrades silently —
  // REST remains the source of truth; the bell refreshes on open/focus.
  useEffect(() => {
    if (!token || !me?.user?.id) return;
    // Realtime URL is env-configured; localhost fallback is dev-only.
    const url =
      process.env.NEXT_PUBLIC_REALTIME_URL ??
      (process.env.NODE_ENV === "production" ? "" : "http://localhost:4100");
    if (!url) return;
    let socket: Socket | null = null;
    try {
      socket = io(url, {
        auth: { token, tenantId },
        transports: ["websocket"],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
      });
      const onEvent = (evt: { payload?: { title?: string } }) => {
        void loadNotifications();
        const title = evt?.payload?.title;
        toast.info(title ? `Notification: ${title}` : "You have a new notification.");
      };
      socket.on("notification:new", onEvent);
      socket.on("notification:broadcast", onEvent);
    } catch {
      socket = null;
    }
    return () => {
      socket?.removeAllListeners();
      socket?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, tenantId, me?.user?.id, toast]);

  const handleMarkAllRead = async () => {
    if (!token) return;
    await apiRequest("/notifications/read-all", { method: "POST", token, tenantId }).catch(
      () => undefined
    );
    await loadNotifications();
  };

  const handleMarkOneRead = async (id: string) => {
    if (!token) return;
    await apiRequest(`/notifications/${id}/read`, { method: "PATCH", token, tenantId }).catch(
      () => undefined
    );
    await loadNotifications();
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const activeOrg = me?.organisations?.find((o) => o.id === (tenantId ?? me.activeTenantId)) ?? null;
  const activeBranding = activeOrg?.brandingJson ?? null;

  useEffect(() => {
    const root = document.documentElement;
    if (activeBranding?.primaryColor && /^#[0-9A-Fa-f]{6}$/.test(activeBranding.primaryColor)) {
      root.style.setProperty("--accent", activeBranding.primaryColor);
    } else {
      root.style.removeProperty("--accent");
    }
    return () => {
      root.style.removeProperty("--accent");
    };
  }, [activeBranding?.primaryColor]);

  const handleSwitchTenant = async (nextTenantId: string) => {
    try {
      await switchTenant(nextTenantId);
      const targetOrg = me?.organisations?.find((o) => o.id === nextTenantId);
      toast.success(`Switched to ${targetOrg?.displayName || targetOrg?.name || "organisation"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch organisation");
    }
  };

  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="app-layout" onKeyDown={(e) => { if (e.key === "Escape") setDrawerOpen(false); }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div
        className={`sidebar-backdrop ${drawerOpen ? "open" : ""}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="Primary navigation"
        className={`sidebar ${drawerOpen ? "open" : ""}`}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button.nav-item")) setDrawerOpen(false);
        }}
      >
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="btn btn-sm mobile-close-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>
        <div style={{ padding: "4px 10px 16px" }}>
          <Link href="/" className="brand">
            FACILITY<span>360</span>
          </Link>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
            {activeBranding?.portalTitle || portalTitle}
          </div>
          {activeOrg && (
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
              {activeOrg.displayName || activeOrg.name}
            </div>
          )}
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
            {me?.roles.join(", ") || t("authenticated")}
          </div>
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("property:properties:read")) && (
            <Link href="/enterprise" className="nav-item">
              <span>Enterprise IFM</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("media:uploads:read") ||
            me?.permissions?.includes("docs:documents:read")) && (
            <Link href="/documents" className="nav-item">
              <span>Documents &amp; Contracts</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("property:properties:read") ||
            me?.permissions?.includes("utilities:operations:read")) && (
            <Link href="/utilities" className="nav-item">
              <span>Utilities &amp; Integrations</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("property:properties:read")) && (
            <Link href="/intelligence" className="nav-item">
              <span>BI, Search &amp; Automation</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("comm:notices:read")) && (
            <Link href="/community" className="nav-item">
              <span>Community Hub</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("fin:ledger:view_financial")) && (
            <Link href="/finance" className="nav-item">
              <span>Finance &amp; Accounting</span>
            </Link>
          )}
          {(me?.user.isPlatformUser ||
            me?.permissions?.includes("proc:orders:read") ||
            me?.permissions?.includes("inv:stock:read")) && (
            <Link href="/procurement" className="nav-item">
              <span>Procurement &amp; Inventory</span>
            </Link>
          )}
          <Link href="/settings" className="nav-item">
            <Settings size={15} />
            <span>Settings &amp; Security</span>
          </Link>
          <button type="button" className="nav-item" onClick={handleLogout}>
            <LogOut size={15} />
            <span>{t("signOut")}</span>
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {me?.user.isPlatformUser ? (
              <span className="badge badge-trial" style={{ gap: 6 }}>
                <ShieldCheck size={13} />
                {t("platformControl")}
              </span>
            ) : me?.organisations && me.organisations.length > 0 ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Building2 size={16} color="var(--accent)" />
                <select
                  className="select"
                  style={{ width: "auto", padding: "6px 10px", fontSize: 13 }}
                  value={tenantId ?? me.organisations[0].id}
                  onChange={(e) => {
                    void handleSwitchTenant(e.target.value);
                  }}
                  aria-label="Switch Organisation"
                >
                  {me.organisations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.displayName || org.name} ({org.status})
                    </option>
                  ))}
                </select>
                <Link href="/onboarding-status" className="btn btn-sm" title="Onboarding & KYC Status">
                  Status
                </Link>
              </div>
            ) : null}
          </div>

          <div className="topbar-actions" style={{ display: "flex", alignItems: "center", gap: 10, position: "relative" }}>
            <GlobalSearch token={token} tenantId={tenantId} roles={me?.roles ?? []} />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setBellOpen((o) => !o);
                if (!bellOpen) void loadNotifications();
              }}
              title={t("notifications")}
              aria-label={`${t("notifications")}${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              aria-expanded={bellOpen}
            >
              <Bell size={14} />
              <span>{unreadCount > 0 ? `(${unreadCount})` : ""}</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLocale(locale === "en-IN" ? "hi-IN" : "en-IN")}
              title="Switch Language (English / Hindi)"
              aria-label="Switch language"
            >
              <Languages size={14} />
              <span>{locale === "en-IN" ? "EN" : "हिं"}</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleTheme}
              title="Toggle Light / Dark Theme"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span className="topbar-btn-label">{theme === "dark" ? t("light") : t("dark")}</span>
            </button>

            {bellOpen && (
              <div
                className="card"
                style={{
                  position: "absolute",
                  top: "42px",
                  right: 0,
                  width: "min(340px, calc(100vw - 24px))",
                  maxHeight: "min(380px, 75dvh)",
                  overflowY: "auto",
                  zIndex: 50,
                  boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <strong style={{ fontSize: 13 }}>{t("notifications")}</strong>
                  {unreadCount > 0 && (
                    <button type="button" className="btn btn-sm" onClick={handleMarkAllRead}>
                      <CheckCheck size={12} /> {t("markAllRead")}
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("noNotifications")}</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: 8,
                          borderRadius: 8,
                          background: n.isRead ? "transparent" : "var(--bg)",
                          border: "1px solid var(--border)",
                          cursor: "pointer",
                        }}
                        onClick={() => {
                          if (!n.isRead) void handleMarkOneRead(n.id);
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                          <span className="badge">{n.category}</span>
                          <span style={{ color: "var(--text-muted)" }}>{formatIstDate(n.createdAt)}</span>
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{n.title}</div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{n.body}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="content">
          {activeOrg &&
            ["PENDING_VERIFICATION", "UNDER_REVIEW", "ACTION_REQUIRED", "SUSPENDED", "CLOSURE_REQUESTED", "EXPIRED"].includes(
              activeOrg.status
            ) && (
              <div
                className="error-box"
                style={{
                  marginBottom: 16,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <span>
                  <strong>Organisation status: {activeOrg.status.replace(/_/g, " ")}</strong> —{" "}
                  {activeOrg.status === "SUSPENDED" || activeOrg.status === "EXPIRED"
                    ? "Operational features are suspended until resolved or subscription is renewed."
                    : "Complete KYC document upload and await platform approval to unlock full operations."}
                </span>
                <Link href="/onboarding-status" className="btn btn-sm btn-primary">
                  Open Onboarding &amp; KYC Status
                </Link>
              </div>
            )}
          {children}
        </main>
      </div>
    </div>
  );
}
