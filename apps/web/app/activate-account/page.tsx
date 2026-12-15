"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, MailCheck, UserCheck } from "lucide-react";
import { apiRequest } from "../../lib/api";

function ActivateAccountForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<{ email: string; fullName: string | null } | null>(null);
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [resendEmail, setResendEmail] = useState("");
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = params.get("token");
    if (!q) return;
    setToken(q);
    apiRequest<{ email: string; fullName: string | null }>(
      `/auth/activation/validate?token=${encodeURIComponent(q)}`
    )
      .then((res) => {
        setInfo(res);
        if (res.fullName) setFullName(res.fullName);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Activation token invalid or expired.");
      });
  }, [params]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/auth/activation/complete", {
        method: "POST",
        body: {
          token: token.trim(),
          password,
          fullName: fullName.trim() || undefined,
          consentAccepted,
        },
      });
      router.push("/login?reason=activated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendMsg(null);
    try {
      const res = await apiRequest<{ message: string; devActionUrl?: string }>(
        "/auth/activation/request",
        { method: "POST", body: { email: resendEmail.trim() } }
      );
      setResendMsg(
        res.devActionUrl
          ? `${res.message} Dev link: ${res.devActionUrl}`
          : res.message
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resend failed");
    }
  };

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 500 }}>
      <Link href="/login" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Sign In
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Activate Your Account</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 18px" }}>
          Set your own password to activate your FACILITY360 workforce or resident account.
        </p>

        {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}
        {resendMsg && <div className="success-box" style={{ marginBottom: 14 }}>{resendMsg}</div>}

        <form onSubmit={handleActivate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <label className="label">Activation Token</label>
            <input
              className="input"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste token from activation link"
            />
            {info && (
              <div style={{ fontSize: 12, color: "var(--accent)", marginTop: 4 }}>
                Activating account for <strong>{info.email}</strong>
              </div>
            )}
          </div>
          <div>
            <label className="label">Full Name</label>
            <input
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Confirm your full name"
            />
          </div>
          <div>
            <label className="label">Create Password or Passphrase (10+ chars)</label>
            <input
              className="input"
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Confirm Password</label>
            <input
              className="input"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
            <UserCheck size={15} /> {submitting ? "Activating…" : "Activate Account"}
          </button>
        </form>

        <form onSubmit={handleResend} style={{ marginTop: 20, paddingTop: 14, borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600 }}>Expired link or never received activation email?</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              type="email"
              placeholder="Enter your work or resident email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-sm">
              <MailCheck size={13} /> Resend
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function ActivateAccountPage() {
  return (
    <Suspense fallback={<main className="shell">Loading account activation…</main>}>
      <ActivateAccountForm />
    </Suspense>
  );
}
