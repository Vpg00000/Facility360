"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";

function AccountStatusInner() {
  const params = useSearchParams();
  const state = params.get("state") ?? "session_expired";

  const copy: Record<string, { title: string; body: string; ctaHref: string; ctaLabel: string }> = {
    expired: {
      title: "Link Expired or Already Used",
      body: "Security tokens are single-use and time-limited. Request a fresh activation or password reset link to proceed.",
      ctaHref: "/forgot-password",
      ctaLabel: "Request New Reset Link",
    },
    suspended: {
      title: "Account Suspended or Disabled",
      body: "Your user account or active organisation workspace has been suspended. Contact your organisation administrator or Facility360 Support.",
      ctaHref: "/login",
      ctaLabel: "Return to Sign In",
    },
    locked: {
      title: "Temporary Sign-In Lock",
      body: "Multiple failed sign-in attempts triggered a 15-minute cooldown to protect your account. You may wait or reset your password now.",
      ctaHref: "/forgot-password",
      ctaLabel: "Reset Password",
    },
    session_expired: {
      title: "Session Expired or Revoked",
      body: "For your security, your session expired or was revoked from another device. Please sign in again to continue.",
      ctaHref: "/login",
      ctaLabel: "Sign In Again",
    },
  };

  const view = copy[state] ?? copy.session_expired;

  return (
    <main className="shell" style={{ justifyContent: "center", maxWidth: 480 }}>
      <Link href="/login" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Sign In
      </Link>
      <div className="card" style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <AlertTriangle size={20} color="var(--warning)" />
          <h2 style={{ margin: 0 }}>{view.title}</h2>
        </div>
        <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 18px" }}>{view.body}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href={view.ctaHref} className="btn btn-primary">{view.ctaLabel}</Link>
          <Link href="/activate-account" className="btn">Activate Account</Link>
        </div>
      </div>
    </main>
  );
}

export default function AccountStatusPage() {
  return (
    <Suspense fallback={<main className="shell">Loading status…</main>}>
      <AccountStatusInner />
    </Suspense>
  );
}
