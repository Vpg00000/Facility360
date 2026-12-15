"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, KeyRound } from "lucide-react";
import { apiRequest } from "../../lib/api";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devActionUrl, setDevActionUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setDevActionUrl(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        message: string;
        deliveryStatus?: string;
        devActionUrl?: string;
      }>("/auth/forgot-password", {
        method: "POST",
        body: { identifier: identifier.trim() },
      });
      setMessage(
        res.deliveryStatus === "SKIPPED_UNCONFIGURED"
          ? `${res.message} (SMTP provider is unconfigured in this dev environment.)`
          : res.message
      );
      if (res.devActionUrl) setDevActionUrl(res.devActionUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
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
        <h2 style={{ margin: "6px 0 4px" }}>Reset your password</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 18px" }}>
          Enter your registered email address or mobile number to request a time-limited reset link.
        </p>

        {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}
        {message && (
          <div className="success-box" style={{ marginBottom: 14 }}>
            <div>{message}</div>
            {devActionUrl && (
              <div style={{ marginTop: 8, fontSize: 12 }}>
                Dev preview link:{" "}
                <a href={devActionUrl} style={{ textDecoration: "underline" }}>
                  Open Reset Password Page
                </a>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label className="label" htmlFor="identifier">Registered Email or Phone</label>
            <input
              id="identifier"
              className="input"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@company.com or +919820012345"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <KeyRound size={15} /> {submitting ? "Requesting…" : "Send Reset Instructions"}
          </button>
        </form>
      </div>
    </main>
  );
}
