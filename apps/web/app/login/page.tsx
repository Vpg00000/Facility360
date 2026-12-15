"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Building2, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { apiRequest, ApiClientError } from "../../lib/api";
import { resolvePostLoginRoute } from "../../lib/auth-routing";
import { useSession } from "../../lib/session";

interface LoginResponse {
  accessToken: string;
  activeTenantId?: string | null;
  user: {
    id: string;
    email: string;
    fullName: string;
    isPlatformUser: boolean;
  };
  organisations: Array<{ id: string; name: string; slug: string; status: string }>;
}

export default function LoginPage() {
  const router = useRouter();
  const { setSessionTokens } = useSession();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Two-step MFA challenge state
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  // Multi-organisation selector after login
  const [pendingAuth, setPendingAuth] = useState<LoginResponse | null>(null);
  const [tenantBranding, setTenantBranding] = useState<{ name: string; portalTitle?: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    if (reason === "session_expired") setBanner("Your session expired or was signed out. Please sign in again.");
    else if (reason === "activated") setBanner("Account activated! Sign in with your new password.");
    else if (reason === "password_reset") setBanner("Password updated cleanly. Sign in with your new password.");

    void apiRequest<{
      mode: string;
      organisation: { name: string; displayName?: string | null; branding?: { portalTitle?: string } } | null;
    }>("/auth/tenant-context")
      .then((res) => {
        if (res.mode === "TENANT_HOST" && res.organisation) {
          setTenantBranding({
            name: res.organisation.displayName || res.organisation.name,
            portalTitle: res.organisation.branding?.portalTitle,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  const enterOrganisation = async (loginData: LoginResponse, targetTenantId: string | null) => {
    let activeToken = loginData.accessToken;
    if (targetTenantId && targetTenantId !== loginData.activeTenantId && loginData.organisations.length > 1) {
      const switched = await apiRequest<{ accessToken: string; activeTenantId: string }>(
        "/auth/switch-organisation",
        {
          method: "POST",
          token: loginData.accessToken,
          body: { tenantId: targetTenantId },
        }
      );
      activeToken = switched.accessToken;
      targetTenantId = switched.activeTenantId;
    }

    setSessionTokens(activeToken, null, targetTenantId);

    if (loginData.user.isPlatformUser) {
      router.push(resolvePostLoginRoute({ isPlatformUser: true }));
      return;
    }

    const me = await apiRequest<{ roles: string[] }>("/auth/me", {
      token: activeToken,
      tenantId: targetTenantId,
    });
    router.push(resolvePostLoginRoute({ isPlatformUser: false, roles: me.roles }));
  };

  const handleLoginSuccess = async (res: LoginResponse) => {
    if (res.user.isPlatformUser) {
      await enterOrganisation(res, null);
      return;
    }
    if (res.activeTenantId) {
      await enterOrganisation(res, res.activeTenantId);
      return;
    }
    if (res.organisations.length > 1) {
      setPendingAuth(res);
      return;
    }
    await enterOrganisation(res, res.organisations[0]?.id ?? null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: {
          identifier: identifier.trim(),
          password,
        },
      });
      await handleLoginSuccess(res);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "MFA_REQUIRED") {
        const details = err.details as { challengeToken?: string } | undefined;
        if (details?.challengeToken) {
          setChallengeToken(details.challengeToken);
          setError(null);
        } else {
          setError("Enter your authenticator code to complete sign-in.");
        }
      } else {
        setError(err instanceof Error ? err.message : "Sign in failed");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<LoginResponse>("/auth/mfa/challenge", {
        method: "POST",
        body: { challengeToken, code: mfaCode.trim() },
      });
      await handleLoginSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 480 }}>
      <Link href="/" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>
          {tenantBranding ? tenantBranding.portalTitle || tenantBranding.name : "Sign in to your account"}
        </h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 18px" }}>
          {tenantBranding
            ? `Tenant workspace sign-in for ${tenantBranding.name}.`
            : "One Platform. Every Property. Complete Facility Management."}
        </p>

        {banner && <div className="success-box" style={{ marginBottom: 14 }}>{banner}</div>}
        {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}

        {pendingAuth ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Select an organisation workspace for {pendingAuth.user.fullName}:
            </div>
            {pendingAuth.organisations.map((org) => (
              <button
                key={org.id}
                type="button"
                className="card"
                style={{ textAlign: "left", padding: 12, cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                onClick={() => void enterOrganisation(pendingAuth, org.id)}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Building2 size={16} color="var(--accent)" />
                  <strong>{org.name}</strong>
                </span>
                <span className="badge badge-trial">{org.status}</span>
              </button>
            ))}
          </div>
        ) : challengeToken ? (
          <form onSubmit={handleMfaSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              Enter the 6-digit code from your authenticator app or an unused recovery code (`XXXX-XXXX-XXXX`).
            </div>
            <div>
              <label className="label" htmlFor="mfaCode">Authenticator or Recovery Code</label>
              <input
                id="mfaCode"
                className="input"
                required
                autoFocus
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456 or A1B2-C3D4-E5F6"
              />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setChallengeToken(null);
                  setMfaCode("");
                  setError(null);
                }}
              >
                Back
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submitting}>
                <ShieldCheck size={15} /> {submitting ? "Verifying…" : "Verify & Sign In"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label className="label" htmlFor="identifier">Email or Phone Number</label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                required
                className="input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@organisation.com or +919820012345"
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label className="label" htmlFor="password">Password</label>
                <Link href="/forgot-password" style={{ fontSize: 12, color: "var(--accent)" }}>
                  Forgot password?
                </Link>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="input"
                  style={{ paddingRight: 40 }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Lock size={15} />
              {submitting ? "Signing in…" : "Sign In"}
            </button>
          </form>
        )}

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 6, fontSize: 13, color: "var(--text-muted)" }}>
          <div>
            Received an employee or resident welcome link?{" "}
            <Link href="/activate-account" style={{ color: "var(--accent)", fontWeight: 600 }}>
              Activate your account
            </Link>
          </div>
          <div>
            New company or society?{" "}
            <Link href="/register" style={{ color: "var(--accent)", fontWeight: 600 }}>
              Register your organisation
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
