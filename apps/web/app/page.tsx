"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  FileCheck2,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { apiRequest } from "../lib/api";

const CAPABILITIES = [
  {
    icon: Building2,
    title: "Multi-Tenant Properties & Societies",
    desc: "Manage independent homes, residential societies, offices, hotels, hospitals, factories, and warehouses under strict PostgreSQL RLS isolation.",
  },
  {
    icon: Wrench,
    title: "CMMS, Assets & Preventive Maintenance",
    desc: "Work orders, technician dispatch, SLA tracking, equipment register, warranty/AMC alerts, and QR/RFID asset lifecycle.",
  },
  {
    icon: Users,
    title: "Workforce, Security & Community",
    desc: "Attendance, shift rosters, visitor gate passes, guard patrols, SOS alerts, community announcements, events, and amenity bookings.",
  },
  {
    icon: BarChart3,
    title: "Double-Entry Finance & Utilities",
    desc: "Invoicing, verified Razorpay/bank collections, expenses, chart of accounts, utility meter registers, slab tariffs, and shared cost allocation.",
  },
  {
    icon: FileCheck2,
    title: "Document Control, CLM & eSign",
    desc: "Versioned document repository, legal holds, contract lifecycle, clause library, digital signature webhooks, and Integration Hub.",
  },
  {
    icon: ShieldCheck,
    title: "BI Analytics, Search & Automation",
    desc: "Permission-aware universal search, multilingual notifications (EN/HI), custom report builder, and approval-gated workflow automation.",
  },
];

export default function Home() {
  const [apiState, setApiState] = useState<"checking" | "connected" | "offline">("checking");

  useEffect(() => {
    apiRequest<{ status: string; database: string }>("/health")
      .then((res) => setApiState(res.status === "ok" ? "connected" : "offline"))
      .catch(() => setApiState("offline"));
  }, []);

  return (
    <main className="shell">
      <header style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div className="brand">
          FACILITY<span>360</span>
        </div>
        <nav aria-label="Primary actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/login" className="btn">
            Sign In
          </Link>
          <Link href="/register" className="btn btn-primary">
            Register Organisation
          </Link>
        </nav>
      </header>

      <p className="eyebrow">ENTERPRISE PROPERTY &amp; INTEGRATED FACILITY MANAGEMENT SAAS</p>
      <h1 className="hero-title">
        One Platform.
        <br />
        Every Property.
      </h1>
      <p className="intro">
        Multi-tenant SaaS ecosystem for Residential Societies, Corporate Workplaces, Industrial Sites, and Integrated Facility Management Organisations.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 28 }}>
        <Link href="/login" className="btn btn-primary">
          Launch Workspace <ArrowRight size={16} />
        </Link>
        <Link href="/register" className="btn">
          <Building2 size={16} /> Onboard New Organisation
        </Link>
      </div>

      <div className="status" role="status" aria-live="polite">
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

      <section
        aria-label="Platform capabilities"
        style={{
          width: "100%",
          marginTop: 52,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
        }}
      >
        {CAPABILITIES.map((cap) => {
          const Icon = cap.icon;
          return (
            <article key={cap.title} className="card" style={{ display: "grid", gap: 8, alignContent: "start" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Icon size={18} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{cap.title}</h2>
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: "var(--text-muted)" }}>{cap.desc}</p>
            </article>
          );
        })}
      </section>

      <footer style={{ marginTop: "auto", paddingTop: 56, color: "var(--text-muted)", fontSize: 12 }}>
        Facility360 Technologies Private Limited &bull; One Platform. Every Property. Complete Facility Management.
      </footer>
    </main>
  );
}
