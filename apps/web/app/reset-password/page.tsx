"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound } from "lucide-react";
import { apiRequest } from "../../lib/api";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState("");
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = params.get("token");
    if (!q) {
      setTokenValid(false);
      return;
    }
    setToken(q);
    apiRequest(`/auth/reset-password/validate?token=${encodeURIComponent(q)}`)
      .then(() => setTokenValid(true))
      .catch((err) => {
        setTokenValid(false);
        setError(err instanceof Error ? err.message : "Reset token is invalid or expired.");
      });
  }, [params]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: { token: token.trim(), newPassword },
      });
      router.push("/login?reason=password_reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 480 }}>
      <Link href="/login" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Sign In
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Set a new password</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 18px" }}>
          Use at least 10 characters. Passphrases are encouraged and password managers are supported.
        </p>

        {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}

        {tokenValid === false ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              This password reset link is missing, expired, or has already been consumed.
            </div>
            <Link href="/forgot-password" className="btn btn-primary">
              Request a New Reset Link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label className="label" htmlFor="newPwd">New Password or Passphrase (10–128 chars)</label>
              <div style={{ position: "relative" }}>
                <input
                  id="newPwd"
                  type={showPwd ? "text" : "password"}
                  required
                  minLength={10}
                  maxLength={128}
                  className="input"
                  style={{ paddingRight: 40 }}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  aria-label={showPwd ? "Hide password" : "Show password"}
                  style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="label" htmlFor="confirmPwd">Confirm Password</label>
              <input
                id="confirmPwd"
                type={showPwd ? "text" : "password"}
                required
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting || tokenValid === null}>
              <KeyRound size={15} /> {submitting ? "Updating Password…" : "Reset Password & Revoke Old Sessions"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="shell">Validating reset link…</main>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
