"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { apiRequest } from "../../lib/api";

function VerifyEmailInner() {
  const params = useSearchParams();
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">("idle");
  const [message, setMessage] = useState<string>("");

  const runVerify = async (rawToken: string) => {
    setStatus("verifying");
    try {
      const res = await apiRequest<{ email: string }>("/auth/email-verification/complete", {
        method: "POST",
        body: { token: rawToken.trim() },
      });
      setStatus("verified");
      setMessage(`Email ${res.email} has been verified cleanly.`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Email verification failed.");
    }
  };

  useEffect(() => {
    const q = params.get("token");
    if (q) {
      setToken(q);
      void runVerify(q);
    }
  }, [params]);

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 480 }}>
      <Link href="/login" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Sign In
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Email Verification</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 18px" }}>
          Confirm ownership of your email address for FACILITY360 alerts and recovery.
        </p>

        {status === "verified" && <div className="success-box" style={{ marginBottom: 14 }}>{message}</div>}
        {status === "error" && <div className="error-box" style={{ marginBottom: 14 }}>{message}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runVerify(token);
          }}
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <input
            className="input"
            placeholder="Paste verification token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={status === "verifying"}>
            <MailCheck size={15} /> {status === "verifying" ? "Verifying…" : "Verify Email"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<main className="shell">Verifying email…</main>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
