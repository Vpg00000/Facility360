"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, ArrowLeft } from "lucide-react";
import { apiRequest, ApiClientError } from "../../lib/api";
import { useSession } from "../../lib/session";

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    isPlatformUser: boolean;
  };
  organisations: Array<{ id: string; name: string; slug: string }>;
}

const DEMO_ACCOUNTS = [
  { label: "Platform Super Admin", email: "superadmin@facility360.in" },
  { label: "UVG Org Owner", email: "owner@uvg.example" },
  { label: "UVG Property Manager", email: "pm@uvg.example" },
  { label: "UVG Site Supervisor", email: "supervisor@uvg.example" },
  { label: "UVG Technician", email: "tech@uvg.example" },
  { label: "UVG Housekeeping", email: "hk@uvg.example" },
  { label: "UVG Security Guard", email: "guard@uvg.example" },
  { label: "UVG Resident (Owner)", email: "resident@uvg.example" },
  { label: "UVG Family Member", email: "family@uvg.example" },
  { label: "UVG Office Employee", email: "employee@uvg.example" },
  { label: "UVG Office Admin", email: "officeadmin@uvg.example" },
  { label: "UVG Finance Manager", email: "finance@uvg.example" },
  { label: "UVG Procurement Manager", email: "procurement@uvg.example" },
  { label: "Horizon Owner (Tenant 2)", email: "owner@horizon.example" },
];

export default function LoginPage() {
  const router = useRouter();
  const { setSessionTokens } = useSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: {
          email,
          password,
          ...(mfaCode.trim() ? { mfaCode: mfaCode.trim() } : {}),
        },
      });

      const defaultTenantId = res.organisations[0]?.id ?? null;
      setSessionTokens(res.accessToken, res.refreshToken, defaultTenantId);

      if (res.user.isPlatformUser) {
        router.push("/super-admin");
        return;
      }

      const me = await apiRequest<{ roles: string[] }>("/auth/me", {
        token: res.accessToken,
        tenantId: defaultTenantId,
      });

      if (
        me.roles.some((r) =>
          [
            "ORG_OWNER",
            "ORG_DIRECTOR",
            "ORG_GM",
            "ORG_OPS_MANAGER",
            "ORG_FINANCE_MANAGER",
            "ORG_PROCUREMENT_MANAGER",
            "ORG_CONTRACT_MANAGER",
          ].includes(r)
        )
      ) {
        router.push("/org-admin");
      } else if (
        me.roles.some((r) => ["PROPERTY_MANAGER", "FACILITY_MANAGER", "SOCIETY_ADMIN"].includes(r))
      ) {
        router.push("/property-admin");
      } else if (
        me.roles.some((r) =>
          ["TECHNICIAN", "HOUSEKEEPING_STAFF", "SECURITY_GUARD", "SITE_SUPERVISOR", "STOREKEEPER"].includes(r)
        )
      ) {
        router.push("/workforce");
      } else {
        router.push("/portal");
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "MFA_REQUIRED") {
        setNeedsMfa(true);
        setError("Enter your 6-digit authenticator MFA code.");
      } else {
        setError(err instanceof Error ? err.message : "Sign in failed");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 520 }}>
      <Link href="/" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Sign in to your account</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 20px" }}>
          Server-verified multi-tenant access with PostgreSQL RLS isolation.
        </p>

        {error && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label className="label" htmlFor="email">
              Work or Resident Email
            </label>
            <input
              id="email"
              type="email"
              required
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@organisation.com"
            />
          </div>

          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </div>

          {needsMfa && (
            <div>
              <label className="label" htmlFor="mfaCode">
                MFA 6-Digit Code
              </label>
              <input
                id="mfaCode"
                type="text"
                maxLength={6}
                className="input"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Lock size={15} />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 8 }}>
            SEEDED DEMO PERSONAS (DEV ENVIRONMENT)
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword("Facility360@Demo!");
                }}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 16, fontSize: 13, color: "var(--text-muted)" }}>
          New company or society?{" "}
          <Link href="/register" style={{ color: "var(--accent)", fontWeight: 600 }}>
            Register your organisation
          </Link>
        </div>
      </div>
    </main>
  );
}
