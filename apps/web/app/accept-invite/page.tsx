"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, UserCheck } from "lucide-react";
import { acceptInvitationSchema } from "@facility360/validation";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

interface AcceptInvitationResponse {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; fullName: string };
  organisation: { id: string; name: string; slug: string };
  roleCode: string;
}

function AcceptInviteForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setSessionTokens } = useSession();

  const [token, setToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qToken = params.get("token");
    if (qToken) setToken(qToken);
  }, [params]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      token: token.trim(),
      fullName: fullName.trim() || undefined,
      password: password || undefined,
      consentAccepted: consentAccepted as true,
    };
    const parsed = acceptInvitationSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.errors.map((err) => err.message).join(" • "));
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<AcceptInvitationResponse>("/auth/accept-invitation", {
        method: "POST",
        body: parsed.data,
      });
      setSessionTokens(res.accessToken, res.refreshToken, res.organisation.id);
      if (["TECHNICIAN", "HOUSEKEEPING_STAFF", "SECURITY_GUARD", "SITE_SUPERVISOR", "STOREKEEPER"].includes(res.roleCode)) {
        router.push("/workforce");
      } else if (["PROPERTY_MANAGER", "FACILITY_MANAGER", "SOCIETY_ADMIN"].includes(res.roleCode)) {
        router.push("/property-admin");
      } else if (res.roleCode.startsWith("ORG_")) {
        router.push("/org-admin");
      } else {
        router.push("/portal");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invitation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ maxWidth: 500 }}>
      <Link href="/login" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Sign In
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Accept Organisation Invitation</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 20px" }}>
          Activate your invited membership. If you are new to FACILITY360, choose a password below.
        </p>

        {error && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <label className="label">Invitation Token</label>
            <input
              className="input"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste invitation token"
            />
          </div>
          <div>
            <label className="label">Full Name (Optional)</label>
            <input
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Confirm your full name"
            />
          </div>
          <div>
            <label className="label">Password (Required for new accounts; min 10 chars, mixed + digit)</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
            />
            I accept the Facility360 Terms of Service &amp; DPDP Privacy Notice.
          </label>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <UserCheck size={15} />
            {submitting ? "Activating Membership…" : "Accept Invitation & Sign In"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<main className="shell">Loading invitation…</main>}>
      <AcceptInviteForm />
    </Suspense>
  );
}
