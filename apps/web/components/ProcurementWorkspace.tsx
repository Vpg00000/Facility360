"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { useToast } from "./Toast";
import { ResponsiveTable } from "./ui";

function StatusBadge({ status }: { status: string }) {
  return <span className="badge">{status}</span>;
}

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
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
        padding: 16,
      }}
    >
      <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface ProcurementDashboard {
  summary: {
    pendingRequisitions: number;
    openRfqs: number;
    openPurchaseOrders: number;
    inTransitTransfers: number;
    quarantineBatches: number;
    openStocktakes: number;
    reorderAlertCount: number;
    operationalValuationInr: number;
    operationalEstimateOnly: boolean;
  };
  reorderAlerts: Array<{
    itemId: string;
    sku: string;
    name: string;
    storeId: string;
    storeName: string;
    onHand: number;
    reserved: number;
    available: number;
    reorderLevel: number;
    uom: string;
  }>;
}

export function ProcurementWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId, me } = useSession();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const [dashboard, setDashboard] = useState<ProcurementDashboard | null>(null);
  const [vendors, setVendors] = useState<any[]>([]);
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [rfqs, setRfqs] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [stocktakes, setStocktakes] = useState<any[]>([]);

  // Modals (no window.prompt!)
  const [vendorModal, setVendorModal] = useState(false);
  const [reqModal, setReqModal] = useState(false);
  const [rfqModal, setRfqModal] = useState(false);
  const [comparisonModal, setComparisonModal] = useState<any | null>(null);
  const [grnModal, setGrnModal] = useState<any | null>(null);
  const [bankModal, setBankModal] = useState<{ vendor: any; accounts: any[] } | null>(null);
  const [transferModal, setTransferModal] = useState(false);

  // Forms
  const [vendorForm, setVendorForm] = useState({
    name: "",
    category: "FACILITY_SUPPLIES",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    gstin: "",
  });
  const [reqForm, setReqForm] = useState({
    purpose: "",
    category: "INVENTORY_PURCHASE",
    priority: "MEDIUM",
    description: "",
    requestedQty: 1,
    estUnitCostInr: 100,
    itemId: "",
  });
  const [rfqForm, setRfqForm] = useState({
    title: "",
    closingDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    vendorId: "",
    description: "",
    quantity: 1,
    itemId: "",
  });
  const [awardVendorId, setAwardVendorId] = useState("");
  const [awardRationale, setAwardRationale] = useState("");
  const [awardStoreId, setAwardStoreId] = useState("");
  const [grnForm, setGrnForm] = useState({
    deliveryNoteRef: "",
    acceptedQty: 1,
    rejectedQty: 0,
    batchNumber: "",
    notes: "",
  });
  const [transferForm, setTransferForm] = useState({
    sourceStoreId: "",
    destinationStoreId: "",
    itemId: "",
    requestedQty: 1,
    notes: "",
  });
  const [evalModal, setEvalModal] = useState<any | null>(null);
  const [evalForm, setEvalForm] = useState({
    periodLabel: "2026-Q4",
    qualityRating: 5,
    priceRating: 4,
    deliveryRating: 5,
    serviceRating: 5,
    observations: "",
  });
  const [amendModal, setAmendModal] = useState<any | null>(null);
  const [amendForm, setAmendForm] = useState({ reason: "", paymentTerms: "NET_30" });
  const [reserveModal, setReserveModal] = useState(false);
  const [reserveForm, setReserveForm] = useState({ storeId: "", itemId: "", quantity: 1 });
  const [stocktakeStoreId, setStocktakeStoreId] = useState("");

  const canBankRead =
    me?.permissions?.includes("proc:vendors:bank:read") || me?.user.isPlatformUser;

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [dash, vnds, reqs, rfqList, poList, whList, stList, itemList, balList, resList, trfList, stkList] =
        await Promise.all([
          apiRequest<ProcurementDashboard>("/procurement/dashboard", { token, tenantId }).catch(() => null),
          apiRequest<any[]>("/procurement/vendors/directory", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/requisitions", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/rfqs", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/purchase-orders", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/warehouses", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/stores", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/items", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/stock-balances", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/reservations", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/transfers", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/stocktakes", { token, tenantId }).catch(() => []),
        ]);
      setDashboard(dash);
      setVendors(vnds);
      setRequisitions(reqs);
      setRfqs(rfqList);
      setPos(poList);
      setWarehouses(whList);
      setStores(stList);
      setItems(itemList);
      setBalances(balList);
      setReservations(resList);
      setTransfers(trfList);
      setStocktakes(stkList);
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    try {
      await fn();
      toast.success(successMessage);
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Operation failed");
    }
  };

  if (activeSection === "dashboard") {
    const s = dashboard?.summary;
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Pending Requisitions</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s?.pendingRequisitions ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Open RFQs</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s?.openRfqs ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Open Purchase Orders</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s?.openPurchaseOrders ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>In-Transit Transfers</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s?.inTransitTransfers ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Quarantine Batches</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s?.quarantineBatches ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Operational Stock Value (Est.)</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>
              ₹{Number(s?.operationalValuationInr ?? 0).toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Reorder Alerts ({dashboard?.reorderAlerts.length ?? 0})</h3>
            <button type="button" className="btn btn-sm" onClick={() => void loadAll()} disabled={loading}>
              Refresh
            </button>
          </div>
          <ResponsiveTable
            rows={dashboard?.reorderAlerts ?? []}
            rowKey={(r) => `${r.storeId}-${r.itemId}`}
            emptyMessage="All stocked items are above reorder levels."
            columns={[
              { key: "sku", label: "SKU", render: (r) => <code>{r.sku}</code> },
              { key: "name", label: "Item", primary: true, render: (r) => r.name },
              { key: "store", label: "Store", render: (r) => r.storeName },
              { key: "onHand", label: "On Hand", render: (r) => `${r.onHand} ${r.uom}` },
              { key: "reserved", label: "Reserved", render: (r) => r.reserved },
              { key: "available", label: "Available", render: (r) => <strong>{r.available}</strong> },
              { key: "reorder", label: "Reorder Level", render: (r) => r.reorderLevel },
            ]}
          />
        </div>
      </div>
    );
  }

  if (activeSection === "vendors") {
    return (
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Vendor Master & Onboarding</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setVendorModal(true)}>
            + Register Vendor
          </button>
        </div>
        <ResponsiveTable<any>
          rows={vendors}
          rowKey={(v) => v.id}
          emptyMessage="No vendors registered yet."
          columns={[
            { key: "code", label: "Code", render: (v) => <code>{v.vendorCode ?? "—"}</code> },
            { key: "name", label: "Vendor", primary: true, render: (v) => v.name },
            { key: "cat", label: "Category", render: (v) => v.category },
            { key: "status", label: "Verification", render: (v) => <StatusBadge status={v.verificationStatus} /> },
            { key: "contact", label: "Contact", render: (v) => `${v.contactName} (${v.contactEmail})` },
            {
              key: "actions",
              label: "Actions",
              render: (v) => (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {v.verificationStatus !== "APPROVED" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/procurement/vendors/${v.id}/verification`, {
                              method: "PATCH",
                              token,
                              tenantId,
                              body: { status: "APPROVED" },
                            }).then(() => undefined),
                          `Approved vendor ${v.name}`
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {canBankRead && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        try {
                          const accounts = await apiRequest<any[]>(
                            `/procurement/vendors/${v.id}/bank-accounts`,
                            { token, tenantId }
                          );
                          setBankModal({ vendor: v, accounts });
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Failed to load bank accounts");
                        }
                      }}
                    >
                      Bank Accounts
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEvalModal(v)}
                  >
                    Evaluate
                  </button>
                </div>
              ),
            },
          ]}
        />

        {vendorModal && (
          <Modal title="Register Vendor" onClose={() => setVendorModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/procurement/vendors/register", {
                    method: "POST",
                    token,
                    tenantId,
                    body: vendorForm,
                  });
                  setVendorModal(false);
                }, "Vendor registered");
              }}
            >
              <input className="input" placeholder="Vendor Name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} required />
              <input className="input" placeholder="Category (e.g. ELECTRICAL, HVAC)" value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} required />
              <input className="input" placeholder="Contact Name" value={vendorForm.contactName} onChange={(e) => setVendorForm({ ...vendorForm, contactName: e.target.value })} required />
              <input className="input" type="email" placeholder="Contact Email" value={vendorForm.contactEmail} onChange={(e) => setVendorForm({ ...vendorForm, contactEmail: e.target.value })} required />
              <input className="input" placeholder="GSTIN / Tax ID (optional)" value={vendorForm.gstin} onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value })} />
              <button type="submit" className="btn btn-primary">Submit Registration</button>
            </form>
          </Modal>
        )}

        {bankModal && (
          <Modal title={`Masked Bank Accounts — ${bankModal.vendor.name}`} onClose={() => setBankModal(null)}>
            {bankModal.accounts.length === 0 ? (
              <p>No bank accounts recorded for this vendor.</p>
            ) : (
              bankModal.accounts.map((acc) => (
                <div key={acc.id} className="card" style={{ marginBottom: 8 }}>
                  <strong>{acc.bankName}</strong> — {acc.accountNumberMasked}
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Holder: {acc.accountHolderName} · IFSC: {acc.ifscCode ?? "—"} · {acc.verificationStatus}
                  </div>
                </div>
              ))
            )}
          </Modal>
        )}

        {evalModal && (
          <Modal title={`Evaluate Vendor — ${evalModal.name}`} onClose={() => setEvalModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/procurement/vendors/${evalModal.id}/evaluations`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: evalForm,
                  });
                  setEvalModal(null);
                }, `Evaluation saved for ${evalModal.name}`);
              }}
            >
              <input className="input" placeholder="Period (e.g. 2026-Q4)" value={evalForm.periodLabel} onChange={(e) => setEvalForm({ ...evalForm, periodLabel: e.target.value })} required />
              <input className="input" type="number" min={1} max={5} placeholder="Quality (1-5)" value={evalForm.qualityRating} onChange={(e) => setEvalForm({ ...evalForm, qualityRating: Number(e.target.value) })} required />
              <input className="input" type="number" min={1} max={5} placeholder="Price (1-5)" value={evalForm.priceRating} onChange={(e) => setEvalForm({ ...evalForm, priceRating: Number(e.target.value) })} required />
              <input className="input" type="number" min={1} max={5} placeholder="Delivery (1-5)" value={evalForm.deliveryRating} onChange={(e) => setEvalForm({ ...evalForm, deliveryRating: Number(e.target.value) })} required />
              <input className="input" type="number" min={1} max={5} placeholder="Service (1-5)" value={evalForm.serviceRating} onChange={(e) => setEvalForm({ ...evalForm, serviceRating: Number(e.target.value) })} required />
              <input className="input" placeholder="Observations" value={evalForm.observations} onChange={(e) => setEvalForm({ ...evalForm, observations: e.target.value })} />
              <button type="submit" className="btn btn-primary">Submit Evaluation</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "sourcing") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Purchase Requisitions</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setReqModal(true)}>
              + New Requisition
            </button>
          </div>
          <ResponsiveTable<any>
            rows={requisitions}
            rowKey={(r) => r.id}
            emptyMessage="No purchase requisitions yet."
            columns={[
              { key: "num", label: "Req #", render: (r) => <code>{r.reqNumber}</code> },
              { key: "purpose", label: "Purpose", primary: true, render: (r) => r.purpose },
              { key: "est", label: "Est. Total", render: (r) => `₹${Number(r.estimatedTotalInr).toLocaleString("en-IN")}` },
              { key: "budget", label: "Budget", render: (r) => <StatusBadge status={r.budgetCheckStatus} /> },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
              {
                key: "act",
                label: "Actions",
                render: (r) =>
                  ["SUBMITTED", "PENDING_APPROVAL"].includes(r.status) ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/procurement/requisitions/${r.id}/transition`, {
                              method: "POST",
                              token,
                              tenantId,
                              body: { action: "APPROVE" },
                            }).then(() => undefined),
                          `Approved ${r.reqNumber}`
                        )
                      }
                    >
                      Approve
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>RFQs & Quotation Comparison</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setRfqModal(true)}>
              + Create RFQ
            </button>
          </div>
          <ResponsiveTable<any>
            rows={rfqs}
            rowKey={(r) => r.id}
            emptyMessage="No RFQs created yet."
            columns={[
              { key: "num", label: "RFQ #", render: (r) => <code>{r.rfqNumber}</code> },
              { key: "title", label: "Title", primary: true, render: (r) => r.title },
              { key: "quotes", label: "Quotations", render: (r) => r.quotations?.length ?? 0 },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
              {
                key: "cmp",
                label: "Compare & Award",
                render: (r) => (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      try {
                        const cmp = await apiRequest<any>(`/procurement/rfqs/${r.id}/comparison`, { token, tenantId });
                        setComparisonModal(cmp);
                        setAwardVendorId(cmp.comparison?.[0]?.vendorId ?? "");
                        setAwardStoreId(stores[0]?.id ?? "");
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Failed to load comparison");
                      }
                    }}
                  >
                    Compare ({r.quotations?.length ?? 0})
                  </button>
                ),
              },
            ]}
          />
        </div>

        {reqModal && (
          <Modal title="New Purchase Requisition" onClose={() => setReqModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/procurement/requisitions", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      purpose: reqForm.purpose,
                      category: reqForm.category,
                      priority: reqForm.priority,
                      submitImmediately: true,
                      lines: [
                        {
                          itemId: reqForm.itemId || undefined,
                          description: reqForm.description,
                          requestedQty: Number(reqForm.requestedQty),
                          estUnitCostInr: Number(reqForm.estUnitCostInr),
                        },
                      ],
                    },
                  });
                  setReqModal(false);
                }, "Requisition submitted");
              }}
            >
              <input className="input" placeholder="Purpose" value={reqForm.purpose} onChange={(e) => setReqForm({ ...reqForm, purpose: e.target.value })} required />
              <select className="input" value={reqForm.itemId} onChange={(e) => setReqForm({ ...reqForm, itemId: e.target.value })}>
                <option value="">Optional Catalogue Item</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                ))}
              </select>
              <input className="input" placeholder="Line Description" value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} required />
              <input className="input" type="number" min={1} placeholder="Quantity" value={reqForm.requestedQty} onChange={(e) => setReqForm({ ...reqForm, requestedQty: Number(e.target.value) })} required />
              <input className="input" type="number" min={0} placeholder="Est. Unit Cost (INR)" value={reqForm.estUnitCostInr} onChange={(e) => setReqForm({ ...reqForm, estUnitCostInr: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Submit Requisition</button>
            </form>
          </Modal>
        )}

        {rfqModal && (
          <Modal title="Create RFQ" onClose={() => setRfqModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/procurement/rfqs", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      title: rfqForm.title,
                      closingDate: rfqForm.closingDate,
                      vendorIds: [rfqForm.vendorId],
                      publishImmediately: true,
                      lines: [
                        {
                          itemId: rfqForm.itemId || undefined,
                          description: rfqForm.description,
                          quantity: Number(rfqForm.quantity),
                        },
                      ],
                    },
                  });
                  setRfqModal(false);
                }, "RFQ published");
              }}
            >
              <input className="input" placeholder="RFQ Title" value={rfqForm.title} onChange={(e) => setRfqForm({ ...rfqForm, title: e.target.value })} required />
              <input className="input" type="date" value={rfqForm.closingDate} onChange={(e) => setRfqForm({ ...rfqForm, closingDate: e.target.value })} required />
              <select className="input" value={rfqForm.vendorId} onChange={(e) => setRfqForm({ ...rfqForm, vendorId: e.target.value })} required>
                <option value="">Select Vendor to Invite</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} ({v.verificationStatus})</option>
                ))}
              </select>
              <select className="input" value={rfqForm.itemId} onChange={(e) => setRfqForm({ ...rfqForm, itemId: e.target.value })}>
                <option value="">Optional Catalogue Item</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                ))}
              </select>
              <input className="input" placeholder="Line Description" value={rfqForm.description} onChange={(e) => setRfqForm({ ...rfqForm, description: e.target.value })} required />
              <input className="input" type="number" min={1} placeholder="Quantity" value={rfqForm.quantity} onChange={(e) => setRfqForm({ ...rfqForm, quantity: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Publish RFQ</button>
            </form>
          </Modal>
        )}

        {comparisonModal && (
          <Modal title={`Quotation Comparison — ${comparisonModal.rfqNumber}`} onClose={() => setComparisonModal(null)}>
            <ResponsiveTable<any>
              rows={comparisonModal.comparison ?? []}
              rowKey={(c: any) => c.quotationId}
              emptyMessage="No vendor quotations submitted yet."
              columns={[
                { key: "rank", label: "Rank", render: (c: any) => `#${c.rankByLandedCost}` },
                { key: "vendor", label: "Vendor", primary: true, render: (c: any) => c.vendorName },
                { key: "landed", label: "Landed Cost", render: (c: any) => `₹${c.landedTotalInr.toLocaleString("en-IN")}` },
                { key: "delivery", label: "Delivery", render: (c: any) => `${c.deliveryDays ?? "—"} days` },
                { key: "rating", label: "Rating", render: (c: any) => c.vendorRating ?? "N/A" },
              ]}
            />
            {comparisonModal.status !== "AWARDED" && (comparisonModal.comparison?.length ?? 0) > 0 && (
              <form
                style={{ display: "grid", gap: 8, marginTop: 12 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest(`/procurement/rfqs/${comparisonModal.rfqId}/award`, {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        vendorId: awardVendorId,
                        rationale: awardRationale,
                        storeId: awardStoreId || undefined,
                        createPo: Boolean(awardStoreId),
                      },
                    });
                    setComparisonModal(null);
                  }, "Supplier awarded");
                }}
              >
                <select className="input" value={awardVendorId} onChange={(e) => setAwardVendorId(e.target.value)} required>
                  {comparisonModal.comparison.map((c: any) => (
                    <option key={c.vendorId} value={c.vendorId}>{c.vendorName} (₹{c.landedTotalInr})</option>
                  ))}
                </select>
                <input className="input" placeholder="Commercial & Technical Award Rationale" value={awardRationale} onChange={(e) => setAwardRationale(e.target.value)} required />
                <button type="submit" className="btn btn-primary">Award Supplier</button>
              </form>
            )}
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "orders") {
    return (
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Purchase Orders & Goods Receipt (GRN)</h3>
        <ResponsiveTable<any>
          rows={pos}
          rowKey={(po) => po.id}
          emptyMessage="No purchase orders yet."
          columns={[
            { key: "po", label: "PO #", render: (po) => <code>{po.poNumber}</code> },
            { key: "vendor", label: "Vendor", primary: true, render: (po) => po.vendor?.name ?? "—" },
            { key: "total", label: "Total", render: (po) => `₹${Number(po.totalInr).toLocaleString("en-IN")}` },
            { key: "status", label: "Status", render: (po) => <StatusBadge status={po.status} /> },
            {
              key: "act",
              label: "Actions",
              render: (po) => (
                <div style={{ display: "flex", gap: 6 }}>
                  {po.status === "DRAFT" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/procurement/purchase-orders/${po.id}/approve`, {
                              method: "POST",
                              token,
                              tenantId,
                            }).then(() => undefined),
                          `Approved ${po.poNumber}`
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {po.status === "APPROVED" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/procurement/purchase-orders/${po.id}/dispatch`, {
                              method: "POST",
                              token,
                              tenantId,
                            }).then(() => undefined),
                          `Dispatched ${po.poNumber} to vendor`
                        )
                      }
                    >
                      Dispatch
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setAmendModal(po);
                      setAmendForm({ reason: "", paymentTerms: po.paymentTerms ?? "NET_30" });
                    }}
                  >
                    Amend
                  </button>
                  {["APPROVED", "SENT_TO_VENDOR", "PARTIALLY_RECEIVED"].includes(po.status) && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setGrnModal(po);
                        setGrnForm({
                          deliveryNoteRef: "",
                          acceptedQty: Number(po.items?.[0]?.quantity ?? 1),
                          rejectedQty: 0,
                          batchNumber: "",
                          notes: "",
                        });
                      }}
                    >
                      Record GRN
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />

        {amendModal && (
          <Modal title={`Amend PO — ${amendModal.poNumber}`} onClose={() => setAmendModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/procurement/purchase-orders/${amendModal.id}/amend`, {
                    method: "PATCH",
                    token,
                    tenantId,
                    body: amendForm,
                  });
                  setAmendModal(null);
                }, `Amended ${amendModal.poNumber}`);
              }}
            >
              <input className="input" placeholder="Amendment Reason" value={amendForm.reason} onChange={(e) => setAmendForm({ ...amendForm, reason: e.target.value })} required />
              <input className="input" placeholder="Payment Terms" value={amendForm.paymentTerms} onChange={(e) => setAmendForm({ ...amendForm, paymentTerms: e.target.value })} />
              <button type="submit" className="btn btn-primary">Record Amendment</button>
            </form>
          </Modal>
        )}

        {grnModal && (
          <Modal title={`Record Detailed GRN — ${grnModal.poNumber}`} onClose={() => setGrnModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                const firstItem = grnModal.items?.[0];
                if (!firstItem) return;
                const accepted = Number(grnForm.acceptedQty);
                const rejected = Number(grnForm.rejectedQty);
                void runAction(async () => {
                  await apiRequest(`/procurement/purchase-orders/${grnModal.id}/grn`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      deliveryNoteRef: grnForm.deliveryNoteRef,
                      notes: grnForm.notes,
                      lines: [
                        {
                          poItemId: firstItem.id,
                          itemId: firstItem.itemId,
                          receivedQty: accepted + rejected,
                          acceptedQty: accepted,
                          rejectedQty: rejected,
                          batchNumber: grnForm.batchNumber || undefined,
                        },
                      ],
                    },
                  });
                  setGrnModal(null);
                }, `GRN recorded for ${grnModal.poNumber}`);
              }}
            >
              <input className="input" placeholder="Supplier Delivery Note Ref" value={grnForm.deliveryNoteRef} onChange={(e) => setGrnForm({ ...grnForm, deliveryNoteRef: e.target.value })} />
              <input className="input" type="number" min={0} placeholder="Accepted Qty" value={grnForm.acceptedQty} onChange={(e) => setGrnForm({ ...grnForm, acceptedQty: Number(e.target.value) })} required />
              <input className="input" type="number" min={0} placeholder="Rejected / Quarantine Qty" value={grnForm.rejectedQty} onChange={(e) => setGrnForm({ ...grnForm, rejectedQty: Number(e.target.value) })} />
              <input className="input" placeholder="Batch / Lot Number (optional)" value={grnForm.batchNumber} onChange={(e) => setGrnForm({ ...grnForm, batchNumber: e.target.value })} />
              <button type="submit" className="btn btn-primary">Post GRN to Ledger</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Warehouses ({warehouses.length}) & Stock Transfers ({transfers.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setTransferModal(true)}>
            + New Transfer
          </button>
        </div>
        <ResponsiveTable<any>
          rows={transfers}
          rowKey={(t) => t.id}
          emptyMessage="No inter-store stock transfers yet."
          columns={[
            { key: "num", label: "Transfer #", render: (t) => <code>{t.transferNumber}</code> },
            { key: "src", label: "Source", render: (t) => t.sourceStore?.name ?? "—" },
            { key: "dst", label: "Destination", render: (t) => t.destinationStore?.name ?? "—" },
            { key: "status", label: "Status", render: (t) => <StatusBadge status={t.status} /> },
            {
              key: "act",
              label: "Actions",
              render: (t) => (
                <div style={{ display: "flex", gap: 6 }}>
                  {t.status === "REQUESTED" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/procurement/transfers/${t.id}/dispatch`, { method: "POST", token, tenantId }).then(() => undefined),
                          `Dispatched ${t.transferNumber}`
                        )
                      }
                    >
                      Dispatch
                    </button>
                  )}
                  {t.status === "IN_TRANSIT" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/procurement/transfers/${t.id}/receive`, { method: "POST", token, tenantId }).then(() => undefined),
                          `Received ${t.transferNumber}`
                        )
                      }
                    >
                      Receive
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Stock Balances ({balances.length}) &amp; Reservations ({reservations.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setReserveModal(true)}>
            + Reserve Stock
          </button>
        </div>
        <ResponsiveTable<any>
          rows={balances}
          rowKey={(b) => b.id}
          emptyMessage="No stock balances recorded."
          columns={[
            { key: "sku", label: "SKU", render: (b) => <code>{b.item?.sku}</code> },
            { key: "item", label: "Item", primary: true, render: (b) => b.item?.name },
            { key: "store", label: "Store", render: (b) => b.store?.name },
            { key: "qty", label: "On Hand", render: (b) => `${b.quantity} ${b.item?.uom ?? ""}` },
          ]}
        />
        {reservations.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <ResponsiveTable<any>
              rows={reservations}
              rowKey={(r) => r.id}
              emptyMessage="No active reservations."
              columns={[
                { key: "item", label: "Reserved Item", primary: true, render: (r) => r.item?.name ?? r.itemId },
                { key: "store", label: "Store", render: (r) => r.store?.name ?? r.storeId },
                { key: "qty", label: "Qty", render: (r) => r.quantityReserved },
                { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
                {
                  key: "rel",
                  label: "Action",
                  render: (r) =>
                    r.status === "RESERVED" ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/procurement/reservations/${r.id}/release`, { method: "POST", token, tenantId }).then(() => undefined),
                            "Reservation released"
                          )
                        }
                      >
                        Release
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>
        )}
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>Physical Stocktakes ({stocktakes.length})</h3>
          <div style={{ display: "flex", gap: 8 }}>
            <select className="input" value={stocktakeStoreId} onChange={(e) => setStocktakeStoreId(e.target.value)}>
              <option value="">Select Store for Audit</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!stocktakeStoreId}
              onClick={() =>
                void runAction(
                  () => apiRequest("/procurement/stocktakes", { method: "POST", token, tenantId, body: { storeId: stocktakeStoreId } }).then(() => undefined),
                  "Stocktake started"
                )
              }
            >
              + Start Stocktake
            </button>
          </div>
        </div>
        <ResponsiveTable<any>
          rows={stocktakes}
          rowKey={(s) => s.id}
          emptyMessage="No stocktakes started yet."
          columns={[
            { key: "num", label: "Audit #", render: (s) => <code>{s.auditNumber}</code> },
            { key: "store", label: "Store", primary: true, render: (s) => s.store?.name ?? "—" },
            { key: "type", label: "Type", render: (s) => s.auditType },
            { key: "status", label: "Status", render: (s) => <StatusBadge status={s.status} /> },
            {
              key: "act",
              label: "Action",
              render: (s) =>
                s.status === "PENDING_APPROVAL" ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/procurement/stocktakes/${s.id}/approve`, { method: "POST", token, tenantId }).then(() => undefined),
                        `Posted adjustments for ${s.auditNumber}`
                      )
                    }
                  >
                    Approve Adjustments
                  </button>
                ) : null,
            },
          ]}
        />
      </div>

      {reserveModal && (
        <Modal title="Reserve Stock" onClose={() => setReserveModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/procurement/reservations", {
                  method: "POST",
                  token,
                  tenantId,
                  body: { ...reserveForm, quantity: Number(reserveForm.quantity) },
                });
                setReserveModal(false);
              }, "Stock reserved");
            }}
          >
            <select className="input" value={reserveForm.storeId} onChange={(e) => setReserveForm({ ...reserveForm, storeId: e.target.value })} required>
              <option value="">Select Store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="input" value={reserveForm.itemId} onChange={(e) => setReserveForm({ ...reserveForm, itemId: e.target.value })} required>
              <option value="">Select Item</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>)}
            </select>
            <input className="input" type="number" min={1} value={reserveForm.quantity} onChange={(e) => setReserveForm({ ...reserveForm, quantity: Number(e.target.value) })} required />
            <button type="submit" className="btn btn-primary">Reserve</button>
          </form>
        </Modal>
      )}

      {transferModal && (
        <Modal title="Create Inter-Store Stock Transfer" onClose={() => setTransferModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/procurement/transfers", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    sourceStoreId: transferForm.sourceStoreId,
                    destinationStoreId: transferForm.destinationStoreId,
                    notes: transferForm.notes,
                    lines: [{ itemId: transferForm.itemId, requestedQty: Number(transferForm.requestedQty) }],
                  },
                });
                setTransferModal(false);
              }, "Stock transfer requested");
            }}
          >
            <select className="input" value={transferForm.sourceStoreId} onChange={(e) => setTransferForm({ ...transferForm, sourceStoreId: e.target.value })} required>
              <option value="">Source Store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="input" value={transferForm.destinationStoreId} onChange={(e) => setTransferForm({ ...transferForm, destinationStoreId: e.target.value })} required>
              <option value="">Destination Store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="input" value={transferForm.itemId} onChange={(e) => setTransferForm({ ...transferForm, itemId: e.target.value })} required>
              <option value="">Inventory Item</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>)}
            </select>
            <input className="input" type="number" min={1} value={transferForm.requestedQty} onChange={(e) => setTransferForm({ ...transferForm, requestedQty: Number(e.target.value) })} required />
            <button type="submit" className="btn btn-primary">Create Transfer</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
