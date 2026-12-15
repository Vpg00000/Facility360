"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Building2, Megaphone, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { AccountSecurityPanel } from "../../components/AccountSecurityPanel";
import { PageLoader } from "../../components/ui";

interface NotifPrefs {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  pushEnabled: boolean;
}

interface CategoryPref {
  category: string;
  overridden: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  pushEnabled: boolean;
}

const CHANNEL_KEYS = ["inAppEnabled", "emailEnabled", "pushEnabled", "smsEnabled", "whatsappEnabled"] as const;
type ChannelKey = (typeof CHANNEL_KEYS)[number];

const CHANNEL_LABELS: Record<ChannelKey, string> = {
  inAppEnabled: "In-app",
  emailEnabled: "Email",
  pushEnabled: "Push",
  smsEnabled: "SMS",
  whatsappEnabled: "WhatsApp",
};

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: "General",
  COMPLAINT: "Complaints",
  WORK_ORDER: "Work orders",
  SLA: "SLA alerts",
  VISITOR: "Visitors",
  PAYMENT: "Payments",
  EVENT: "Events",
  EMERGENCY: "Emergency",
  STORAGE: "Storage",
};

const PREF_LABELS: Array<{ key: keyof NotifPrefs; label: string; hint: string }> = [
  { key: "inAppEnabled", label: "In-app notifications", hint: "Bell icon alerts inside the platform" },
  { key: "emailEnabled", label: "Email", hint: "Notifications delivered to your email address" },
  { key: "pushEnabled", label: "Push notifications", hint: "Mobile and desktop push where configured" },
  { key: "smsEnabled", label: "SMS", hint: "Text messages where the channel is configured" },
  { key: "whatsappEnabled", label: "WhatsApp", hint: "WhatsApp messages where the channel is configured" },
];

const BROADCAST_CATEGORIES = ["GENERAL", "COMPLAINT", "WORK_ORDER", "SLA", "VISITOR", "PAYMENT", "EVENT", "EMERGENCY"];

export default function SettingsPage() {
  const router = useRouter();
  const { token, tenantId, me, loading, refreshMe } = useSession();

  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [catPrefs, setCatPrefs] = useState<CategoryPref[]>([]);
  const [catMsg, setCatMsg] = useState<string | null>(null);

  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [bcast, setBcast] = useState({ propertyId: "", roleCodes: "", channel: "IN_APP", category: "GENERAL", title: "", body: "" });
  const [bcastBusy, setBcastBusy] = useState(false);
  const [bcastMsg, setBcastMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [mfaEnabled, setMfaEnabled] = useState<boolean | null>(null);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUrl: string; qr: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [disableCode, setDisableCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [regenCode, setRegenCode] = useState("");

  const canBroadcast = Boolean(me?.permissions.includes("comm:notices:manage") || me?.user.isPlatformUser);

  useEffect(() => {
    if (!loading && !token) router.push("/login");
  }, [loading, token, router]);

  useEffect(() => {
    if (!token || !tenantId) return;
    void apiRequest<NotifPrefs>("/notifications/preferences", { token, tenantId })
      .then(setPrefs)
      .catch(() => setPrefsMsg({ ok: false, text: "Could not load notification preferences." }));
    void apiRequest<{ categories: CategoryPref[] }>("/notifications/preferences/categories", { token, tenantId })
      .then((res) => setCatPrefs(res.categories))
      .catch(() => undefined);
    if (canBroadcast) {
      void apiRequest<Array<{ id: string; name: string }>>("/properties", { token, tenantId })
        .then(setProperties)
        .catch(() => undefined);
    }
  }, [token, tenantId, canBroadcast]);

  useEffect(() => {
    setMfaEnabled(me?.user.mfaEnabled ?? null);
  }, [me]);

  const savePrefs = async () => {
    if (!prefs || !token || !tenantId) return;
    setSavingPrefs(true);
    setPrefsMsg(null);
    try {
      await apiRequest("/notifications/preferences", { method: "PUT", token, tenantId, body: prefs });
      setPrefsMsg({ ok: true, text: "Notification preferences saved." });
    } catch (e) {
      setPrefsMsg({ ok: false, text: e instanceof Error ? e.message : "Failed to save preferences" });
    } finally {
      setSavingPrefs(false);
    }
  };

  const updateCategoryPref = async (category: string, key: ChannelKey, value: boolean) => {
    if (!token || !tenantId) return;
    setCatMsg(null);
    // Optimistic update, rolled back on failure. Send the full channel set —
    // stored rows are complete overrides, not sparse patches.
    const prev = catPrefs;
    const next = catPrefs.map((c) =>
      c.category === category ? { ...c, [key]: value, overridden: true } : c
    );
    setCatPrefs(next);
    const row = next.find((c) => c.category === category)!;
    try {
      await apiRequest("/notifications/preferences/categories", {
        method: "PUT",
        token,
        tenantId,
        body: {
          category,
          inAppEnabled: row.inAppEnabled,
          emailEnabled: row.emailEnabled,
          smsEnabled: row.smsEnabled,
          whatsappEnabled: row.whatsappEnabled,
          pushEnabled: row.pushEnabled,
        },
      });
    } catch (e) {
      setCatPrefs(prev);
      setCatMsg(e instanceof Error ? e.message : "Failed to save category preference");
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBcastBusy(true);
    setBcastMsg(null);
    try {
      const res = await apiRequest<{ recipientCount: number; skippedByPreference: number }>(
        "/notifications/broadcast",
        {
          method: "POST",
          token,
          tenantId,
          body: {
            ...(bcast.propertyId ? { propertyId: bcast.propertyId } : {}),
            ...(bcast.roleCodes.trim()
              ? { roleCodes: bcast.roleCodes.split(",").map((r) => r.trim()).filter(Boolean) }
              : {}),
            channel: bcast.channel,
            category: bcast.category,
            title: bcast.title,
            body: bcast.body,
          },
        }
      );
      setBcastMsg({
        ok: true,
        text: `Broadcast delivered to ${res.recipientCount} recipient${res.recipientCount === 1 ? "" : "s"}${res.skippedByPreference ? ` (${res.skippedByPreference} skipped by preferences)` : ""}.`,
      });
      setBcast({ propertyId: "", roleCodes: "", channel: "IN_APP", category: "GENERAL", title: "", body: "" });
    } catch (err) {
      setBcastMsg({ ok: false, text: err instanceof Error ? err.message : "Broadcast failed" });
    } finally {
      setBcastBusy(false);
    }
  };

  const startMfaSetup = async () => {
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const res = await apiRequest<{ secret: string; otpauthUrl: string }>("/auth/mfa/setup", {
        method: "POST",
        token,
      });
      const qr = await QRCode.toDataURL(res.otpauthUrl, { width: 180, margin: 1 });
      setMfaSetup({ ...res, qr });
      setMfaCode("");
    } catch (e) {
      setMfaMsg({ ok: false, text: e instanceof Error ? e.message : "MFA setup failed" });
    } finally {
      setMfaBusy(false);
    }
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const res = await apiRequest<{ mfaEnabled: boolean; recoveryCodes: string[] }>("/auth/mfa/enable", {
        method: "POST",
        token,
        body: { code: mfaCode.trim() },
      });
      setMfaEnabled(true);
      setRecoveryCodes(res.recoveryCodes);
      setMfaSetup(null);
      setMfaCode("");
      setMfaMsg({ ok: true, text: "Multi-factor authentication enabled. Save your recovery codes — they are shown only once." });
      await refreshMe();
    } catch (err) {
      setMfaMsg({ ok: false, text: err instanceof Error ? err.message : "Invalid code" });
    } finally {
      setMfaBusy(false);
    }
  };

  const regenerateRecoveryCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      const res = await apiRequest<{ recoveryCodes: string[] }>("/auth/mfa/recovery-codes", {
        method: "POST",
        token,
        body: { code: regenCode.trim() },
      });
      setRecoveryCodes(res.recoveryCodes);
      setRegenCode("");
      setMfaMsg({ ok: true, text: "New recovery codes generated — previous codes are now invalid." });
    } catch (err) {
      setMfaMsg({ ok: false, text: err instanceof Error ? err.message : "Invalid code" });
    } finally {
      setMfaBusy(false);
    }
  };

  const disableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaMsg(null);
    try {
      await apiRequest("/auth/mfa/disable", { method: "POST", token, body: { code: disableCode.trim() } });
      setMfaEnabled(false);
      setDisableCode("");
      setMfaMsg({ ok: true, text: "Multi-factor authentication disabled." });
    } catch (err) {
      setMfaMsg({ ok: false, text: err instanceof Error ? err.message : "Invalid code" });
    } finally {
      setMfaBusy(false);
    }
  };

  if (loading || !me) {
    return <PageLoader label="Loading settings…" />;
  }

  return (
    <main className="shell" style={{ maxWidth: 860 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div className="brand">FACILITY<span>360</span></div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (typeof window !== "undefined" && window.history.length > 1) {
              window.history.back();
            } else {
              window.location.href = "/portal";
            }
          }}
        >
          ← Back to Dashboard
        </button>
      </div>
      <p className="eyebrow">ACCOUNT &amp; PREFERENCES</p>
      <h1 className="hero-title" style={{ fontSize: "clamp(28px, 5vw, 44px)" }}>Settings</h1>

      <BirthdaySettingsCard token={token} tenantId={tenantId} />

      {/* Notification preferences */}
      <section className="card" style={{ marginTop: 24 }}>
        <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Bell size={16} /> Notification Preferences</h3>
        {prefs ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {PREF_LABELS.map(({ key, label, hint }) => (
                <label key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 8, cursor: "pointer" }}>
                  <span>
                    <span style={{ fontSize: 14, fontWeight: 600, display: "block" }}>{label}</span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{hint}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                    style={{ width: 18, height: 18, accentColor: "var(--accent)" }}
                  />
                </label>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14 }}>
              <button type="button" className="btn btn-primary" disabled={savingPrefs} onClick={() => void savePrefs()}>
                {savingPrefs ? "Saving…" : "Save Preferences"}
              </button>
              {prefsMsg && <span style={{ fontSize: 13, color: prefsMsg.ok ? "var(--success)" : "var(--danger)" }}>{prefsMsg.text}</span>}
            </div>
          </>
        ) : (
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading preferences…</div>
        )}
      </section>

      {/* Per-category notification preferences */}
      <section className="card" style={{ marginTop: 20 }}>
        <h3 style={{ marginTop: 0 }}><Bell size={16} style={{ verticalAlign: "-2px", marginRight: 6 }} />Preferences by Category</h3>
        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: -6 }}>
          Override the channel defaults above for specific notification categories. Emergency alerts always respect the in-app toggle.
        </p>
        {catPrefs.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--text-muted)", fontSize: 12 }}>
                  <th style={{ padding: "6px 8px" }}>Category</th>
                  {CHANNEL_KEYS.map((k) => <th key={k} style={{ padding: "6px 8px", textAlign: "center" }}>{CHANNEL_LABELS[k]}</th>)}
                </tr>
              </thead>
              <tbody>
                {catPrefs.map((c) => (
                  <tr key={c.category} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: "8px", fontWeight: 600 }}>
                      {CATEGORY_LABELS[c.category] ?? c.category}
                      {c.overridden && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--accent)" }}>custom</span>}
                    </td>
                    {CHANNEL_KEYS.map((k) => (
                      <td key={k} style={{ padding: "8px", textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={c[k]}
                          onChange={(e) => void updateCategoryPref(c.category, k, e.target.checked)}
                          style={{ width: 16, height: 16, accentColor: "var(--accent)" }}
                          aria-label={`${CATEGORY_LABELS[c.category] ?? c.category} ${CHANNEL_LABELS[k]}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {catMsg && <div style={{ marginTop: 8, fontSize: 13, color: "var(--danger)" }}>{catMsg}</div>}
          </div>
        ) : (
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading category preferences…</div>
        )}
      </section>

      {/* Admin broadcast */}
      {canBroadcast && (
        <section className="card" style={{ marginTop: 20 }}>
          <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><Megaphone size={16} /> Broadcast Notification</h3>
          <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: -6 }}>
            Sends an in-app notification to organisation members{bcast.propertyId ? " with access to the selected property" : " across the whole organisation"}. Optionally restrict to role codes (comma-separated, e.g. RESIDENT,MAINTENANCE_MANAGER). Emergency broadcasts require the emergency category.
          </p>
          <form onSubmit={sendBroadcast} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <select className="select" value={bcast.propertyId} onChange={(e) => setBcast({ ...bcast, propertyId: e.target.value })}>
                <option value="">All organisation members</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input
                className="input"
                placeholder="Role codes (optional, comma-separated)"
                value={bcast.roleCodes}
                onChange={(e) => setBcast({ ...bcast, roleCodes: e.target.value })}
              />
              <select className="select" value={bcast.channel} onChange={(e) => setBcast({ ...bcast, channel: e.target.value })}>
                <option value="IN_APP">In-app</option>
                <option value="EMAIL">Email</option>
                <option value="PUSH">Push</option>
              </select>
              <select className="select" value={bcast.category} onChange={(e) => setBcast({ ...bcast, category: e.target.value })}>
                {BROADCAST_CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
              </select>
            </div>
            <input className="input" placeholder="Title" required minLength={2} maxLength={160} value={bcast.title} onChange={(e) => setBcast({ ...bcast, title: e.target.value })} />
            <textarea className="input" rows={3} placeholder="Message body" required minLength={2} maxLength={1000} value={bcast.body} onChange={(e) => setBcast({ ...bcast, body: e.target.value })} />
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button type="submit" className="btn btn-primary" disabled={bcastBusy}>
                {bcastBusy ? "Sending…" : "Send Broadcast"}
              </button>
              {bcastMsg && <span style={{ fontSize: 13, color: bcastMsg.ok ? "var(--success)" : "var(--danger)" }}>{bcastMsg.text}</span>}
            </div>
          </form>
        </section>
      )}

      {/* Security / MFA */}
      <section className="card" style={{ marginTop: 20 }}>
        <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}><ShieldCheck size={16} /> Security — Two-Factor Authentication</h3>
        <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 12 }}>
          Status: {mfaEnabled === null ? "…" : mfaEnabled ? "Enabled" : "Disabled"}
        </div>

        {mfaMsg && <div className={mfaMsg.ok ? "success-box" : "error-box"} style={{ marginBottom: 12 }}>{mfaMsg.text}</div>}

        {mfaEnabled === false && !mfaSetup && (
          <button type="button" className="btn btn-primary" disabled={mfaBusy} onClick={() => void startMfaSetup()}>
            {mfaBusy ? "Preparing…" : "Set Up Authenticator App"}
          </button>
        )}

        {mfaSetup && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ fontSize: 13 }}>
              1. Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.), or enter the key manually:
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mfaSetup.qr} alt="MFA QR code" width={180} height={180} style={{ borderRadius: 8, background: "#fff", padding: 8, alignSelf: "flex-start" }} />
            <div style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "monospace", wordBreak: "break-all" }}>{mfaSetup.secret}</div>
            <div style={{ fontSize: 13 }}>2. Enter the 6-digit code from the app to finish setup:</div>
            <form onSubmit={confirmMfa} style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                className="input"
                style={{ maxWidth: 160, letterSpacing: 4, textAlign: "center" }}
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="000000"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
              />
              <button type="submit" className="btn btn-primary" disabled={mfaBusy || mfaCode.length !== 6}>
                {mfaBusy ? "Verifying…" : "Enable MFA"}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setMfaSetup(null)}>Cancel</button>
            </form>
          </div>
        )}

        {recoveryCodes && (
          <div style={{ marginTop: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--surface-2, rgba(0,0,0,0.03))" }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              Recovery codes — store these somewhere safe. Each can be used once if you lose your authenticator.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 6, fontFamily: "monospace", fontSize: 13 }}>
              {recoveryCodes.map((c) => <div key={c}>{c}</div>)}
            </div>
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: 10 }}
              onClick={() => {
                void navigator.clipboard?.writeText(recoveryCodes.join("\n"));
              }}
            >
              Copy codes
            </button>
          </div>
        )}

        {mfaEnabled === true && (
          <div style={{ marginTop: 16, maxWidth: 480 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Regenerate recovery codes</div>
            <form onSubmit={regenerateRecoveryCodes} style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                className="input"
                style={{ letterSpacing: 4, textAlign: "center" }}
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="Current code"
                required
                value={regenCode}
                onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, ""))}
              />
              <button type="submit" className="btn btn-sm" disabled={mfaBusy || regenCode.length !== 6}>
                {mfaBusy ? "Verifying…" : "Regenerate"}
              </button>
            </form>
            <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-muted)" }}>
              Requires a valid authenticator code. All previous recovery codes are invalidated.
            </div>
          </div>
        )}

        {mfaEnabled === true && (
          <form onSubmit={disableMfa} style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 420, marginTop: 16 }}>
            <div style={{ fontSize: 13 }}>Enter a current authenticator code to disable two-factor authentication:</div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                className="input"
                style={{ letterSpacing: 4, textAlign: "center" }}
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="000000"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))}
              />
              <button type="submit" className="btn btn-danger" disabled={mfaBusy || disableCode.length !== 6}>
                {mfaBusy ? "Verifying…" : "Disable MFA"}
              </button>
            </div>
          </form>
        )}

        <div style={{ marginTop: 14, fontSize: 12, color: "var(--text-muted)", display: "flex", gap: 6, alignItems: "center" }}>
          <Building2 size={13} /> Recovery codes are single-use. If you lose both your authenticator and all recovery codes, contact your organisation administrator.
        </div>
      </section>

      <AccountSecurityPanel />
    </main>
  );
}

function BirthdaySettingsCard({ token, tenantId }: { token: string | null; tenantId: string | null }) {
  const [dob, setDob] = useState("");
  const [share, setShare] = useState(true);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!token || !tenantId) return;
    let active = true;
    void apiRequest<{
      dateOfBirth?: string | null;
      showBirthdayOnFeed?: boolean;
      birthdayConsentAt?: string | null;
    }>("/community/feed/birthday/profile", { token, tenantId })
      .then((res) => {
        if (!active || !res) return;
        setShare(res.showBirthdayOnFeed ?? true);
        if (res.dateOfBirth && res.dateOfBirth !== "[private]") {
          setDob(String(res.dateOfBirth).slice(0, 10));
        }
        if (res.birthdayConsentAt) setConsent(true);
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => { active = false; };
  }, [token, tenantId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setMsg(null);
    if (share && !consent) {
      setMsg({ ok: false, text: "Please accept DPDP privacy consent before sharing your birthday." });
      return;
    }
    setBusy(true);
    try {
      await apiRequest("/community/feed/birthday/profile", {
        method: "POST",
        token,
        tenantId,
        body: {
          ...(dob ? { dateOfBirth: dob } : {}),
          showBirthdayOnFeed: share,
          birthdayConsentAccepted: consent,
        },
      });
      setMsg({
        ok: true,
        text: share
          ? "Saved! Your neighbours and colleagues will be notified on your birthday."
          : "Saved! Your birthday is kept private.",
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to save birthday profile" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" style={{ marginTop: 24 }}>
      <h3 style={{ marginTop: 0 }}>Community Profile — Birthday Celebrations</h3>
      <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: -6 }}>
        Add your Date of Birth and opt in to let your property&apos;s community feed celebrate your birthday and notify members. Only your birthday day &amp; month are shared; your birth year stays hidden.
      </p>
      <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="grid-2">
          <div>
            <label className="label">Date of Birth</label>
            <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} disabled={!loaded} />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", paddingBottom: 8 }}>
              <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
              Share my birthday on Community Feed &amp; notify property
            </label>
          </div>
        </div>
        {share && (
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-muted)", cursor: "pointer" }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I consent under DPDP privacy controls to share my birthday greeting in my property&apos;s feed.
          </label>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save Birthday Settings"}
          </button>
          {msg && <span style={{ fontSize: 13, color: msg.ok ? "var(--success)" : "var(--danger)" }}>{msg.text}</span>}
        </div>
      </form>
    </section>
  );
}
