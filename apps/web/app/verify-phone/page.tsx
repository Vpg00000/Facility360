"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, PhoneCall, ShieldCheck } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PageLoader } from "../../components/ui";

export default function VerifyPhonePage() {
  const router = useRouter();
  const { token, me, loading, refreshMe } = useSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentInfo, setSentInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    if (me?.user.phone && !phone) setPhone(me.user.phone);
  }, [loading, token, me?.user.phone]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSentInfo(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        phone: string;
        deliveryStatus: string;
        devPreviewCode?: string;
      }>("/auth/phone-verification/start", {
        method: "POST",
        token,
        body: { phone: phone.trim() },
      });
      setSentInfo(
        res.deliveryStatus === "QUEUED"
          ? `OTP dispatched to ${res.phone}.`
          : `SMS gateway not configured in dev. Verification OTP: ${res.devPreviewCode}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue phone OTP");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setBusy(true);
    try {
      await apiRequest("/auth/phone-verification/verify", {
        method: "POST",
        token,
        body: { phone: phone.trim(), code: code.trim() },
      });
      await refreshMe();
      setSentInfo("Phone number verified cleanly.");
      setCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !me) return <PageLoader label="Loading phone verification…" />;

  return (
    <main className="shell" style={{ maxWidth: 480 }}>
      <Link href="/settings" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back to Settings &amp; Security
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <h2 style={{ marginTop: 0 }}>Phone Verification</h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Current status:{" "}
          {me.user.phoneVerified ? (
            <span className="badge badge-active">Verified ({me.user.phone})</span>
          ) : (
            <span className="badge badge-trial">Not Verified</span>
          )}
        </p>

        {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
        {sentInfo && <div className="success-box" style={{ marginBottom: 12 }}>{sentInfo}</div>}

        <form onSubmit={handleSendOtp} style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
          <label className="label">Mobile Number (E.164 format)</label>
          <input
            className="input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919820012345"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <PhoneCall size={14} /> {busy ? "Sending…" : "Send 6-Digit SMS OTP"}
          </button>
        </form>

        <form onSubmit={handleVerifyOtp} style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
          <label className="label">Enter 6-Digit OTP</label>
          <input
            className="input"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            required
          />
          <button type="submit" className="btn" disabled={busy || code.length !== 6}>
            <ShieldCheck size={14} /> Verify OTP
          </button>
        </form>
      </div>
    </main>
  );
}
