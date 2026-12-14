"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Layers, LayoutDashboard } from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

const NAV: NavItem[] = [
  { id: "dashboard", label: "Property Dashboard", icon: <LayoutDashboard size={16} /> },
  { id: "structure", label: "Buildings & Units", icon: <Building2 size={16} /> },
];

export default function PropertyAdminPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");
  const [dashboard, setDashboard] = useState<{
    kpis: {
      totalProperties: number;
      totalBuildings: number;
      totalUnits: number;
      occupiedUnits: number;
      vacantUnits: number;
    };
  } | null>(null);
  const [properties, setProperties] = useState<
    Array<{ id: string; name: string; code: string; category: string; city: string; state: string }>
  >([]);
  const [tree, setTree] = useState<{
    id: string;
    name: string;
    buildings: Array<{
      id: string;
      name: string;
      floors: Array<{ id: string; label: string; units: Array<{ id: string; unitNumber: string; occupancyStatus: string }> }>;
    }>;
  } | null>(null);

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (token && tenantId) {
      void Promise.all([
        apiRequest<typeof dashboard>("/properties/dashboard", { token, tenantId }),
        apiRequest<typeof properties>("/properties", { token, tenantId }),
      ]).then(([d, p]) => {
        setDashboard(d);
        setProperties(p);
        if (p[0]) {
          void apiRequest<typeof tree>(`/properties/${p[0].id}`, { token, tenantId }).then(setTree);
        }
      });
    }
  }, [loading, token, tenantId]);

  if (loading || !me) {
    return <main className="shell">Loading Property Manager Portal...</main>;
  }

  return (
    <PortalShell
      portalTitle="Property Admin Portal"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {tab === "dashboard" && (
        <>
          <h2 style={{ margin: 0 }}>Assigned Properties Overview</h2>
          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Assigned Properties</div>
              <div className="kpi-value">{dashboard?.kpis.totalProperties ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Buildings</div>
              <div className="kpi-value">{dashboard?.kpis.totalBuildings ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Occupied Units</div>
              <div className="kpi-value">{dashboard?.kpis.occupiedUnits ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Vacant Units</div>
              <div className="kpi-value">{dashboard?.kpis.vacantUnits ?? 0}</div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Assigned Scope</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn"
                  onClick={() => {
                    setTab("structure");
                    if (token && tenantId) {
                      void apiRequest<typeof tree>(`/properties/${p.id}`, { token, tenantId }).then(setTree);
                    }
                  }}
                >
                  <Layers size={14} /> {p.name} ({p.code})
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === "structure" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tree?.name ?? "Property Structure"}</h2>
          {tree?.buildings.map((b) => (
            <div key={b.id} style={{ marginBottom: 14 }}>
              <strong>{b.name}</strong>
              {b.floors.map((fl) => (
                <div key={fl.id} style={{ paddingLeft: 14, marginTop: 6 }}>
                  <div style={{ fontSize: 13 }}>{fl.label}</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    {fl.units.map((u) => (
                      <span key={u.id} className="badge badge-trial">
                        {u.unitNumber} ({u.occupancyStatus})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
