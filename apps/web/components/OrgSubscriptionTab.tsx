"use client";

import { useEffect, useState } from "react";
import { CreditCard, LifeBuoy, Palette, ShieldAlert, Zap } from "lucide-react";
import { apiRequest } from "../lib/api";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  basePriceInr: string | number;
  billingCycle: string;
  features: Array<{ featureKey: string; isEnabled: boolean; limitValue: number | null }>;
}

interface AddonItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  featureKey: string;
  limitBoost: number | null;
  monthlyPriceInr: string | number;
}

interface SubscriptionOverview {
  organisation: {
    id: string;
    name: string;
    slug: string;
    status: string;
    brandingJson: {
      logoText?: string;
      primaryColor?: string;
      customDomain?: string;
      supportEmail?: string;
      hideFacility360PoweredBy?: boolean;
    } | null;
  } | null;
  subscription: {
    id: string;
    status: string;
    currentPeriodEnd: string;
    plan: PlanItem;
  } | null;
  effectiveStatus: string | null;
  isExpiredReadOnly: boolean;
  addons: Array<{ id: string; quantity: number; addon: AddonItem }>;
  usage: {
    periodLabel: string;
    propertiesCount: number;
    membersCount: number;
    workOrdersCount: number;
    invoicesCount: number;
    supportTicketsCount: number;
  };
  entitlements: {
    mod_properties: { allowed: boolean; effectiveLimit: number | null; currentUsage: number };
    max_users: { allowed: boolean; effectiveLimit: number | null; currentUsage: number };
    mod_white_label: { allowed: boolean; isEnabled: boolean; reason?: string };
  };
  transactions: Array<{
    id: string;
    gatewayOrderId: string;
    amountInr: string | number;
    status: string;
    billingCycle: string;
    createdAt: string;
  }>;
}

interface TicketItem {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
}

export function OrgSubscriptionTab({
  token,
  tenantId,
  onNotice,
  onError,
}: {
  token: string;
  tenantId: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [addons, setAddons] = useState<AddonItem[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [pendingCheckout, setPendingCheckout] = useState<{
    orderId: string;
    amountInr: number;
    planName: string;
    devPreviewPaymentId?: string;
    devPreviewSignature?: string;
  } | null>(null);

  const [branding, setBranding] = useState({
    logoText: "UVG Facility Portal",
    primaryColor: "#0f766e",
    customDomain: "",
    supportEmail: "",
    hideFacility360PoweredBy: true,
  });

  const [ticketForm, setTicketForm] = useState({
    subject: "",
    category: "TECHNICAL" as const,
    priority: "MEDIUM" as const,
    description: "",
  });

  const loadAll = async () => {
    if (!token || !tenantId) return;
    const [ovRes, catalogRes, ticketRes] = await Promise.all([
      apiRequest<SubscriptionOverview>("/subscriptions/current", { token, tenantId }).catch(() => null),
      apiRequest<{ plans: PlanItem[]; addons: AddonItem[] }>("/subscriptions/plans").catch(() => ({
        plans: [],
        addons: [],
      })),
      apiRequest<TicketItem[]>("/support/tickets", { token, tenantId }).catch(() => []),
    ]);
    if (ovRes) {
      setOverview(ovRes);
      if (ovRes.organisation?.brandingJson) {
        const b = ovRes.organisation.brandingJson;
        setBranding({
          logoText: b.logoText ?? "UVG Facility Portal",
          primaryColor: b.primaryColor ?? "#0f766e",
          customDomain: b.customDomain ?? "",
          supportEmail: b.supportEmail ?? "",
          hideFacility360PoweredBy: b.hideFacility360PoweredBy ?? false,
        });
      }
    }
    setPlans(catalogRes.plans);
    setAddons(catalogRes.addons);
    setTickets(ticketRes);
  };

  useEffect(() => {
    void loadAll();
  }, [token, tenantId]);

  const startCheckout = async (plan: PlanItem) => {
    onError("");
    onNotice("");
    try {
      const res = await apiRequest<{
        razorpayOrder: { id: string };
        pricing: { totalInr: number };
        devPreviewPaymentId?: string;
        devPreviewSignature?: string;
      }>("/subscriptions/checkout", {
        method: "POST",
        token,
        tenantId,
        body: { planId: plan.id, billingCycle },
      });
      setPendingCheckout({
        orderId: res.razorpayOrder.id,
        amountInr: res.pricing.totalInr,
        planName: plan.name,
        devPreviewPaymentId: res.devPreviewPaymentId,
        devPreviewSignature: res.devPreviewSignature,
      });
      onNotice(`Razorpay order ${res.razorpayOrder.id} created (₹${res.pricing.totalInr.toLocaleString("en-IN")} incl. 18% GST).`);
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Checkout failed");
    }
  };

  const confirmPayment = async () => {
    if (!pendingCheckout?.devPreviewPaymentId || !pendingCheckout.devPreviewSignature) return;
    onError("");
    try {
      await apiRequest("/subscriptions/verify-payment", {
        method: "POST",
        token,
        tenantId,
        body: {
          gatewayOrderId: pendingCheckout.orderId,
          gatewayPaymentId: pendingCheckout.devPreviewPaymentId,
          gatewaySignature: pendingCheckout.devPreviewSignature,
        },
      });
      onNotice(`Payment verified and ${pendingCheckout.planName} subscription activated.`);
      setPendingCheckout(null);
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment verification failed");
    }
  };

  const handleActivateAddon = async (addonCode: string) => {
    onError("");
    try {
      await apiRequest("/subscriptions/addons", {
        method: "POST",
        token,
        tenantId,
        body: { addonCode, quantity: 1 },
      });
      onNotice(`Add-on ${addonCode} activated.`);
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Add-on activation failed");
    }
  };

  const handleSaveWhiteLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    onError("");
    try {
      await apiRequest("/subscriptions/white-label", {
        method: "PATCH",
        token,
        tenantId,
        body: {
          ...branding,
          customDomain: branding.customDomain || undefined,
          supportEmail: branding.supportEmail || undefined,
        },
      });
      onNotice("White-label branding saved.");
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save white-label branding");
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    onError("");
    try {
      await apiRequest("/support/tickets", {
        method: "POST",
        token,
        tenantId,
        body: ticketForm,
      });
      setTicketForm({ subject: "", category: "TECHNICAL", priority: "MEDIUM", description: "" });
      onNotice("Support ticket submitted to Facility360 Platform Desk.");
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to submit ticket");
    }
  };

  return (
    <>
      {overview?.isExpiredReadOnly && (
        <div className="error-box" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldAlert size={16} />
          Subscription status is <strong>{overview.effectiveStatus}</strong>. Existing data is preserved in read-only mode; renew below to restore writes.
        </div>
      )}

      {overview && (
        <div className="grid-kpi">
          <div className="card">
            <div className="label">Active Plan</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {overview.subscription?.plan?.name ?? "None"} ({overview.effectiveStatus})
            </div>
          </div>
          <div className="card">
            <div className="label">Properties Quota</div>
            <div className="kpi-value">
              {overview.usage.propertiesCount} / {overview.entitlements.mod_properties.effectiveLimit ?? "∞"}
            </div>
          </div>
          <div className="card">
            <div className="label">Team Users Quota</div>
            <div className="kpi-value">
              {overview.usage.membersCount} / {overview.entitlements.max_users.effectiveLimit ?? "∞"}
            </div>
          </div>
          <div className="card">
            <div className="label">Period Activity (WOs / Inv)</div>
            <div className="kpi-value">
              {overview.usage.workOrdersCount} / {overview.usage.invoicesCount}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}><CreditCard size={16} style={{ verticalAlign: "middle" }} /> SaaS Plans &amp; Razorpay Checkout</h3>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className={`btn btn-sm ${billingCycle === "MONTHLY" ? "btn-primary" : ""}`} onClick={() => setBillingCycle("MONTHLY")}>Monthly</button>
            <button type="button" className={`btn btn-sm ${billingCycle === "ANNUAL" ? "btn-primary" : ""}`} onClick={() => setBillingCycle("ANNUAL")}>Annual (-20%)</button>
          </div>
        </div>

        {pendingCheckout && (
          <div className="card" style={{ background: "var(--bg)", marginBottom: 16 }}>
            <strong>Pending Razorpay Checkout:</strong> {pendingCheckout.planName} — Order{" "}
            <span style={{ fontFamily: "monospace" }}>{pendingCheckout.orderId}</span> (₹{pendingCheckout.amountInr.toLocaleString("en-IN")})
            {pendingCheckout.devPreviewSignature && (
              <div style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={confirmPayment}>
                  Verify Sandbox Razorpay HMAC Signature &amp; Activate
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid-kpi">
          {plans.map((p) => (
            <div key={p.id} className="card" style={{ background: "var(--bg)" }}>
              <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>{p.code}</div>
              <h4 style={{ margin: "4px 0" }}>{p.name}</h4>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
                ₹{Number(p.basePriceInr).toLocaleString("en-IN")}/mo
              </div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => startCheckout(p)}>
                Select / Upgrade
              </button>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}><Zap size={16} style={{ verticalAlign: "middle" }} /> Plan Add-ons</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {addons.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                <div>
                  <strong>{a.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>₹{Number(a.monthlyPriceInr).toLocaleString("en-IN")}/mo</div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => handleActivateAddon(a.code)}>Activate</button>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}><Palette size={16} style={{ verticalAlign: "middle" }} /> White-Label Branding</h3>
          {!overview?.entitlements.mod_white_label.allowed && (
            <div style={{ fontSize: 12, color: "var(--accent)", marginBottom: 8 }}>
              Requires Enterprise plan or White-Label add-on ({overview?.entitlements.mod_white_label.reason}).
            </div>
          )}
          <form onSubmit={handleSaveWhiteLabel} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <input className="input" required placeholder="Portal Logo Text" value={branding.logoText} onChange={(e) => setBranding({ ...branding, logoText: e.target.value })} />
            <input className="input" required placeholder="#0f766e" value={branding.primaryColor} onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })} />
            <input className="input" placeholder="portal.clientdomain.com" value={branding.customDomain} onChange={(e) => setBranding({ ...branding, customDomain: e.target.value })} />
            <button type="submit" className="btn btn-sm btn-primary">Save White-Label Config</button>
          </form>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}><LifeBuoy size={16} style={{ verticalAlign: "middle" }} /> Facility360 Customer Support</h3>
        <form onSubmit={handleCreateTicket} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 14 }}>
          <input className="input" required placeholder="Issue subject" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} />
          <input className="input" required placeholder="Description" value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} />
          <button type="submit" className="btn btn-sm btn-primary">Raise Support Ticket</button>
        </form>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Ticket #</th><th>Subject</th><th>Priority</th><th>Status</th></tr></thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td style={{ fontFamily: "monospace" }}>{t.ticketNumber}</td>
                  <td>{t.subject}</td>
                  <td><span className="badge">{t.priority}</span></td>
                  <td><span className="badge badge-trial">{t.status}</span></td>
                </tr>
              ))}
              {tickets.length === 0 && <tr><td colSpan={4} style={{ color: "var(--text-muted)" }}>No support tickets yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
