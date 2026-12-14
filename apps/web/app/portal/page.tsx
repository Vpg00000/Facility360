"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Home, ShieldAlert } from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

const NAV: NavItem[] = [
  { id: "home", label: "My Home / Workplace", icon: <Home size={16} /> },
  { id: "properties", label: "My Properties", icon: <Building2 size={16} /> },
];

export default function OccupantPortalPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("home");
  const [properties, setProperties] = useState<
    Array<{ id: string; name: string; code: string; category: string; city: string; state: string }>
  >([]);

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (token && tenantId) {
      apiRequest<typeof properties>("/properties", { token, tenantId })
        .then(setProperties)
        .catch(() => setProperties([]));
    }
  }, [loading, token, tenantId]);

  if (loading || !me) {
    return <main className="shell">Loading Occupant Portal...</main>;
  }

  const isOffice = me.roles.includes("OFFICE_EMPLOYEE") || me.roles.includes("OFFICE_ADMIN");

  return (
    <PortalShell
      portalTitle={isOffice ? "Workplace & Employee Portal" : "Resident & Community Portal"}
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ margin: "0 0 4px" }}>Welcome, {me.user.fullName}</h2>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Adaptive {isOffice ? "Office Employee" : "Residential"} Workspace &bull; Role:{" "}
            {me.roles.join(", ")}
          </div>
        </div>
        <span className="badge badge-danger" style={{ gap: 6 }}>
          <ShieldAlert size={13} /> Emergency SOS (Phase 2)
        </span>
      </div>

      <div className="grid-kpi">
        <div className="card">
          <div className="kpi-label">Authorised Properties</div>
          <div className="kpi-value">{properties.length}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Portal Mode</div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            {isOffice ? "Corporate Workplace" : "Residential Community"}
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>My Permitted Properties</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Property</th>
                <th>Type</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {properties.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{p.code}</div>
                  </td>
                  <td>
                    <span className="badge">{p.category}</span>
                  </td>
                  <td>
                    {p.city}, {p.state}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PortalShell>
  );
}
