"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Building2, ShieldCheck } from "lucide-react";
import { apiRequest } from "../lib/api";

export default function Home() {
  const [apiState, setApiState] = useState<"checking" | "connected" | "offline">("checking");

  useEffect(() => {
    apiRequest<{ status: string; database: string }>("/health")
      .then((res) => setApiState(res.status === "ok" ? "connected" : "offline"))
      .catch(() => setApiState("offline"));
  }, []);

  return (
    <main className="shell">
      <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div className="brand">
          FACILITY<span>360</span>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/login" className="btn">
            Sign In
          </Link>
          <Link href="/register" className="btn btn-primary">
            Register Organisation
          </Link>
        </div>
      </div>

      <p className="eyebrow">ENTERPRISE PROPERTY &amp; INTEGRATED FACILITY MANAGEMENT SAAS</p>
      <h1 className="hero-title">
        One Platform.
        <br />
        Every Property.
      </h1>
      <p className="intro">
        Multi-tenant SaaS ecosystem for Residential Societies, Corporate Workplaces, Industrial Sites, and Facility Management Organisations.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 28 }}>
        <Link href="/login" className="btn btn-primary">
          Launch Workspace <ArrowRight size={16} />
        </Link>
        <Link href="/register" className="btn">
          <Building2 size={16} /> Onboard New Organisation
        </Link>
      </div>

      <div className="status">
        <span
          className="dot"
          style={{
            background:
              apiState === "connected"
                ? "var(--success)"
                : apiState === "offline"
                ? "var(--danger)"
                : "var(--warning)",
          }}
        />
        <ShieldCheck size={14} />
        {apiState === "connected" && "API & PostgreSQL RLS Engine Connected"}
        {apiState === "checking" && "Checking API & Database status..."}
        {apiState === "offline" && "API Offline — Start API server on port 4000"}
      </div>

      <footer style={{ marginTop: "auto", paddingTop: 72, color: "var(--text-muted)", fontSize: 12 }}>
        Facility360 Technologies Private Limited &bull; One Platform. Every Property. Complete Facility Management.
      </footer>
    </main>
  );
}
