"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { ResponsiveTable } from "./ui";

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function UtilitiesIntegrationsWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const [properties, setProperties] = useState<any[]>([]);
  const [utilSummary, setUtilSummary] = useState<any>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [meters, setMeters] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [catalogue, setCatalogue] = useState<any[]>([]);
  const [apiClients, setApiClients] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [imports, setImports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const [meterModal, setMeterModal] = useState(false);
  const [meterForm, setMeterForm] = useState({ propertyId: "", meterCode: "", utilityCategory: "ELECTRICITY", unitOfMeasure: "kWh" });
  const [provModal, setProvModal] = useState(false);
  const [provForm, setProvForm] = useState({ name: "", category: "ELECTRICITY", supportContact: "" });
  const [accModal, setAccModal] = useState(false);
  const [accForm, setAccForm] = useState({ providerId: "", propertyId: "", accountName: "", consumerNumber: "", utilityCategory: "ELECTRICITY" });
  const [readingModal, setReadingModal] = useState(false);
  const [readingForm, setReadingForm] = useState({ meterId: "", readingValue: 0, isRollover: false });
  const [billModal, setBillModal] = useState(false);
  const [billForm, setBillForm] = useState({ accountId: "", consumptionQty: 100, issueDate: new Date().toISOString().slice(0, 10), dueDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10) });

  const [clientModal, setClientModal] = useState(false);
  const [clientForm, setClientForm] = useState({ name: "", scopes: "properties.read,utilities.read", rateLimitPerMin: 60 });

  const [whModal, setWhModal] = useState(false);
  const [whForm, setWhForm] = useState({ name: "", endpointUrl: "https://hooks.example.com/facility360", events: "document.approved,utility.bill.received" });

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [props, us, provs, accs, mtrs, bls, cat, clients, whs, dels, imps] = await Promise.all([
        apiRequest<any[]>("/properties", { token, tenantId }).catch(() => []),
        apiRequest<any>("/utilities/summary", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/utilities/providers", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/utilities/accounts", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/utilities/meters", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/utilities/bills", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/integrations/catalogue", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/integrations/api-clients", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/integrations/webhooks", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/integrations/webhook-deliveries", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/integrations/imports", { token, tenantId }).catch(() => []),
      ]);
      setProperties(props ?? []);
      setUtilSummary(us);
      setProviders(provs ?? []);
      setAccounts(accs ?? []);
      setMeters(mtrs ?? []);
      setBills(bls ?? []);
      setCatalogue(cat ?? []);
      setApiClients(clients ?? []);
      setWebhooks(whs ?? []);
      setDeliveries(dels ?? []);
      setImports(imps ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load utilities & integrations");
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setError(null);
    setStatusMessage(null);
    try {
      await fn();
      setStatusMessage(successText);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  if (loading) return <div className="card">Loading utilities &amp; integration hub...</div>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {error && <div className="card" style={{ borderColor: "#ef4444", color: "#b91c1c" }}>{error}</div>}
      {statusMessage && <div className="card" style={{ borderColor: "#10b981", color: "#047857" }}>{statusMessage}</div>}
      {revealedSecret && (
        <div className="card" style={{ borderColor: "#f59e0b", background: "#fffbeb" }}>
          <strong>One-Time Secret (copy now — will not be shown again):</strong> <code>{revealedSecret}</code>
        </div>
      )}

      {activeSection === "utilities" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
            <div className="card"><div className="text-muted">Utility Accounts</div><div style={{ fontSize: 24, fontWeight: 700 }}>{utilSummary?.accounts ?? accounts.length}</div></div>
            <div className="card"><div className="text-muted">Active Meters</div><div style={{ fontSize: 24, fontWeight: 700 }}>{utilSummary?.meters ?? meters.length}</div></div>
            <div className="card"><div className="text-muted">Bills Pending Approval</div><div style={{ fontSize: 24, fontWeight: 700 }}>{utilSummary?.billsAwaitingApproval ?? 0}</div></div>
            <div className="card"><div className="text-muted">Total Utility Spend</div><div style={{ fontSize: 24, fontWeight: 700 }}>₹{Number(utilSummary?.totalExpenditureInr ?? 0).toLocaleString()}</div></div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>Utility Meter Register ({meters.length}) · Providers ({providers.length}) · Accounts ({accounts.length})</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProvModal(true)}>+ Add Provider</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAccModal(true)}>+ Add Account</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReadingModal(true)}>+ Record Reading</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setMeterModal(true)}>+ Register Meter</button>
              </div>
            </div>
            <ResponsiveTable<any>
              rows={meters}
              rowKey={(r) => r.id}
              emptyMessage="No utility meters registered."
              columns={[
                { key: "code", label: "Meter Code", render: (r) => r.meterCode },
                { key: "cat", label: "Category", render: (r) => r.utilityCategory },
                { key: "type", label: "Type", render: (r) => r.meterType },
                { key: "last", label: "Last Reading", render: (r) => (r.lastReadingValue !== null ? `${r.lastReadingValue} ${r.unitOfMeasure}` : "—") },
                { key: "status", label: "Status", render: (r) => r.status },
              ]}
            />
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Utility Bills &amp; Phase 14 Finance Posting ({bills.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setBillModal(true)}>+ Create Bill</button>
            </div>
            <ResponsiveTable<any>
              rows={bills}
              rowKey={(r) => r.id}
              emptyMessage="No utility bills recorded yet."
              columns={[
                { key: "num", label: "Bill #", render: (r) => r.billNumber },
                { key: "acc", label: "Account", render: (r) => r.account?.accountName ?? r.accountId },
                { key: "qty", label: "Consumption", render: (r) => Number(r.consumptionQty) },
                { key: "amt", label: "Total (INR)", render: (r) => `₹${Number(r.totalAmountInr).toFixed(2)}` },
                { key: "ver", label: "Verification", render: (r) => r.verificationStatus },
                {
                  key: "actions",
                  label: "Finance",
                  render: (r) =>
                    !r.expenseId ? (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/utilities/bills/${r.id}/approve-expense`, { method: "POST", token, tenantId }).then(() => undefined), `Posted ${r.billNumber} to Phase 14 Expenses`)}>
                        Approve &amp; Post Expense
                      </button>
                    ) : (
                      <span>Linked Expense</span>
                    ),
                },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "integrations" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Integration Hub Catalogue ({catalogue.length})</h3>
            <ResponsiveTable<any>
              rows={catalogue}
              rowKey={(r) => r.providerKey}
              emptyMessage="No integration providers listed."
              columns={[
                { key: "name", label: "Provider", render: (r) => r.name },
                { key: "cat", label: "Category", render: (r) => r.category },
                { key: "status", label: "Status", render: (r) => r.connectionStatus },
              ]}
            />
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>API Clients &amp; Scoped Credentials ({apiClients.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setClientModal(true)}>+ New API Client</button>
            </div>
            <ResponsiveTable<any>
              rows={apiClients}
              rowKey={(r) => r.id}
              emptyMessage="No API clients registered."
              columns={[
                { key: "name", label: "Client Name", render: (r) => r.name },
                { key: "env", label: "Environment", render: (r) => r.environment },
                { key: "rate", label: "Rate Limit", render: (r) => `${r.rateLimitPerMin}/min` },
                { key: "keys", label: "Active Keys", render: (r) => (r.credentials ?? []).filter((c: any) => c.status === "ACTIVE").length },
                {
                  key: "actions",
                  label: "Credentials",
                  render: (r) => (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        void runAction(async () => {
                          const issued = await apiRequest<any>(`/integrations/api-clients/${r.id}/credentials`, { method: "POST", token, tenantId, body: {} });
                          setRevealedSecret(issued.apiKeyOnce);
                        }, `Issued new API key for ${r.name}`)
                      }
                    >
                      Issue Key
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "webhooks-io" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Outbound Webhook Subscriptions ({webhooks.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setWhModal(true)}>+ New Webhook</button>
            </div>
            <ResponsiveTable<any>
              rows={webhooks}
              rowKey={(r) => r.id}
              emptyMessage="No webhook subscriptions configured."
              columns={[
                { key: "name", label: "Name", render: (r) => r.name },
                { key: "url", label: "Endpoint", render: (r) => r.endpointUrl },
                { key: "hint", label: "Secret Hint", render: (r) => r.signingSecretHint },
                { key: "active", label: "Active", render: (r) => (r.isActive ? "Yes" : "No") },
              ]}
            />
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Webhook Deliveries ({deliveries.length}) · Import Batches ({imports.length})</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  void runAction(async () => {
                    const exp = await apiRequest<any>("/integrations/exports", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { exportType: "UTILITY_BILLS", fileFormat: "JSON" },
                    });
                    setStatusMessage(`Exported ${exp.job.rowCount} utility bill records (${exp.job.id})`);
                  }, "Export job completed")
                }
              >
                Export Utility Bills
              </button>
            </div>
            <ResponsiveTable<any>
              rows={deliveries}
              rowKey={(r) => r.id}
              emptyMessage="No webhook deliveries recorded."
              columns={[
                { key: "evt", label: "Event", render: (r) => r.eventType },
                { key: "status", label: "Status", render: (r) => r.status },
                { key: "att", label: "Attempts", render: (r) => r.attemptCount },
                { key: "summary", label: "Summary", render: (r) => r.responseSummary ?? "—" },
              ]}
            />
          </div>
        </>
      )}

      {meterModal && (
        <Modal title="Register Utility Meter" onClose={() => setMeterModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/utilities/meters", { method: "POST", token, tenantId, body: meterForm });
              setMeterModal(false);
            }, "Utility meter registered");
          }}>
            <select className="input" value={meterForm.propertyId} onChange={(e) => setMeterForm({ ...meterForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" placeholder="Meter Code (e.g. MTR-ELEC-01)" value={meterForm.meterCode} onChange={(e) => setMeterForm({ ...meterForm, meterCode: e.target.value })} required />
            <select className="input" value={meterForm.utilityCategory} onChange={(e) => setMeterForm({ ...meterForm, utilityCategory: e.target.value })}>
              <option value="ELECTRICITY">ELECTRICITY</option>
              <option value="WATER">WATER</option>
              <option value="NATURAL_GAS">NATURAL_GAS</option>
              <option value="SOLAR">SOLAR</option>
            </select>
            <input className="input" placeholder="Unit (kWh, KL, SCM)" value={meterForm.unitOfMeasure} onChange={(e) => setMeterForm({ ...meterForm, unitOfMeasure: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Register Meter</button>
          </form>
        </Modal>
      )}

      {clientModal && (
        <Modal title="Create API Client" onClose={() => setClientModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/integrations/api-clients", {
                method: "POST",
                token,
                tenantId,
                body: { name: clientForm.name, rateLimitPerMin: Number(clientForm.rateLimitPerMin), scopes: clientForm.scopes.split(",").map((s) => s.trim()).filter(Boolean) },
              });
              setClientModal(false);
            }, "API client created");
          }}>
            <input className="input" placeholder="Client Name" value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} required />
            <input className="input" placeholder="Scopes (comma-separated)" value={clientForm.scopes} onChange={(e) => setClientForm({ ...clientForm, scopes: e.target.value })} required />
            <input className="input" type="number" placeholder="Rate Limit / min" value={clientForm.rateLimitPerMin} onChange={(e) => setClientForm({ ...clientForm, rateLimitPerMin: Number(e.target.value) })} required />
            <button type="submit" className="btn btn-primary">Create Client</button>
          </form>
        </Modal>
      )}

      {whModal && (
        <Modal title="Create Webhook Subscription" onClose={() => setWhModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              const created = await apiRequest<any>("/integrations/webhooks", {
                method: "POST",
                token,
                tenantId,
                body: { name: whForm.name, endpointUrl: whForm.endpointUrl, events: whForm.events.split(",").map((s) => s.trim()).filter(Boolean) },
              });
              setRevealedSecret(created.signingSecretOnce);
              setWhModal(false);
            }, "Webhook subscription created");
          }}>
            <input className="input" placeholder="Subscription Name" value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} required />
            <input className="input" type="url" placeholder="HTTPS Endpoint URL" value={whForm.endpointUrl} onChange={(e) => setWhForm({ ...whForm, endpointUrl: e.target.value })} required />
            <input className="input" placeholder="Events (comma-separated)" value={whForm.events} onChange={(e) => setWhForm({ ...whForm, events: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Create Webhook</button>
          </form>
        </Modal>
      )}

      {provModal && (
        <Modal title="Add Utility Provider" onClose={() => setProvModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/utilities/providers", { method: "POST", token, tenantId, body: provForm });
              setProvModal(false);
            }, "Utility provider created");
          }}>
            <input className="input" placeholder="Provider Name (e.g. UPPCL)" value={provForm.name} onChange={(e) => setProvForm({ ...provForm, name: e.target.value })} required />
            <select className="input" value={provForm.category} onChange={(e) => setProvForm({ ...provForm, category: e.target.value })}>
              <option value="ELECTRICITY">ELECTRICITY</option>
              <option value="WATER">WATER</option>
              <option value="NATURAL_GAS">NATURAL_GAS</option>
              <option value="SOLAR">SOLAR</option>
            </select>
            <input className="input" placeholder="Support Contact" value={provForm.supportContact} onChange={(e) => setProvForm({ ...provForm, supportContact: e.target.value })} />
            <button type="submit" className="btn btn-primary">Save Provider</button>
          </form>
        </Modal>
      )}

      {accModal && (
        <Modal title="Add Utility Account" onClose={() => setAccModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/utilities/accounts", { method: "POST", token, tenantId, body: accForm });
              setAccModal(false);
            }, "Utility account created");
          }}>
            <select className="input" value={accForm.providerId} onChange={(e) => setAccForm({ ...accForm, providerId: e.target.value })} required>
              <option value="">Select Provider</option>
              {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="input" value={accForm.propertyId} onChange={(e) => setAccForm({ ...accForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" placeholder="Account Name" value={accForm.accountName} onChange={(e) => setAccForm({ ...accForm, accountName: e.target.value })} required />
            <input className="input" placeholder="Consumer Number" value={accForm.consumerNumber} onChange={(e) => setAccForm({ ...accForm, consumerNumber: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Account</button>
          </form>
        </Modal>
      )}

      {readingModal && (
        <Modal title="Record Meter Reading" onClose={() => setReadingModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest(`/utilities/meters/${readingForm.meterId}/readings`, {
                method: "POST",
                token,
                tenantId,
                body: { readingValue: Number(readingForm.readingValue), isRollover: readingForm.isRollover },
              });
              setReadingModal(false);
            }, "Meter reading recorded");
          }}>
            <select className="input" value={readingForm.meterId} onChange={(e) => setReadingForm({ ...readingForm, meterId: e.target.value })} required>
              <option value="">Select Meter</option>
              {meters.map((m) => <option key={m.id} value={m.id}>{m.meterCode} ({m.utilityCategory})</option>)}
            </select>
            <input className="input" type="number" step="0.001" placeholder="Reading Value" value={readingForm.readingValue} onChange={(e) => setReadingForm({ ...readingForm, readingValue: Number(e.target.value) })} required />
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={readingForm.isRollover} onChange={(e) => setReadingForm({ ...readingForm, isRollover: e.target.checked })} />
              <span>Meter rollover</span>
            </label>
            <button type="submit" className="btn btn-primary">Submit Reading</button>
          </form>
        </Modal>
      )}

      {billModal && (
        <Modal title="Create Utility Bill" onClose={() => setBillModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/utilities/bills", {
                method: "POST",
                token,
                tenantId,
                body: {
                  accountId: billForm.accountId,
                  consumptionQty: Number(billForm.consumptionQty),
                  billingPeriodStart: new Date(billForm.issueDate).toISOString(),
                  billingPeriodEnd: new Date(billForm.issueDate).toISOString(),
                  issueDate: new Date(billForm.issueDate).toISOString(),
                  dueDate: new Date(billForm.dueDate).toISOString(),
                },
              });
              setBillModal(false);
            }, "Utility bill created");
          }}>
            <select className="input" value={billForm.accountId} onChange={(e) => setBillForm({ ...billForm, accountId: e.target.value })} required>
              <option value="">Select Account</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.accountName} ({a.consumerNumber})</option>)}
            </select>
            <input className="input" type="number" step="0.01" placeholder="Consumption Qty" value={billForm.consumptionQty} onChange={(e) => setBillForm({ ...billForm, consumptionQty: Number(e.target.value) })} required />
            <input className="input" type="date" value={billForm.issueDate} onChange={(e) => setBillForm({ ...billForm, issueDate: e.target.value })} required />
            <input className="input" type="date" value={billForm.dueDate} onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Bill</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
