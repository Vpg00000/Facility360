"use client";

import { useEffect, useState } from "react";
import { Check, FileText, Lock, Package, Plus, Receipt, TrendingUp } from "lucide-react";
import { apiRequest } from "../lib/api";
import { ExpenseCategoryChart, MonthlyExpenseTrend, ProfitByPropertyChart } from "./charts";
import { ExportCsvButton } from "./ui";

interface PropertyOption {
  id: string;
  name: string;
  code: string;
  state: string;
}

interface ClientOption {
  id: string;
  name: string;
}

interface ContractRow {
  id: string;
  contractNumber: string;
  title: string;
  contractValueInr: string | number;
  startsAt: string;
  endsAt: string;
  status: string;
  client: { name: string };
  property: { name: string } | null;
}

interface VendorRow {
  id: string;
  name: string;
  category: string;
  gstin: string | null;
  contactName: string;
  contactEmail: string;
}

interface StoreRow {
  id: string;
  name: string;
  code: string;
  property: { name: string } | null;
}

interface InventoryItemRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  hsnCode: string;
  uom: string;
  reorderLevel: number;
}

interface StockBalanceRow {
  id: string;
  storeId: string;
  itemId: string;
  quantity: string | number;
  store: { name: string; code: string };
  item: { sku: string; name: string; uom: string; reorderLevel: number };
}

interface PurchaseOrderRow {
  id: string;
  poNumber: string;
  status: string;
  totalInr: string | number;
  vendor: { name: string };
  store: { name: string };
  items: Array<{ id: string; quantity: string | number; receivedQty: string | number; unitPriceInr: string | number; item: { name: string; sku: string } }>;
  goodsReceipts: Array<{ id: string; grnNumber: string; receivedAt: string }>;
}

interface TaxRuleRow {
  id: string;
  hsnSacCode: string;
  description: string;
  ratePercent: string | number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

interface CostCentreRow {
  id: string;
  code: string;
  name: string;
  budgetInr: string | number;
}

interface QuotationRow {
  id: string;
  quotationNumber: string;
  customerName: string;
  subtotalInr: string | number;
  taxTotalInr: string | number;
  totalInr: string | number;
  status: string;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  customerName: string;
  invoiceChannel: string;
  status: string;
  isImmutable: boolean;
  supplierState: string;
  placeOfSupplyState: string;
  subtotalInr: string | number;
  cgstTotalInr: string | number;
  sgstTotalInr: string | number;
  igstTotalInr: string | number;
  totalInr: string | number;
  notes: Array<{ id: string; noteNumber: string; noteType: string; totalInr: string | number }>;
}

interface ExpenseRow {
  id: string;
  category: string;
  description: string;
  amountInr: string | number;
  taxInr: string | number;
  totalInr: string | number;
  expenseDate: string;
  property: { name: string } | null;
}

interface JournalEntryRow {
  id: string;
  entryNumber: string;
  referenceType: string;
  narration: string;
  totalDebitInr: string | number;
  totalCreditInr: string | number;
  entryDate: string;
}

interface ProfitabilityData {
  totals: {
    revenueInr: number;
    expenseInr: number;
    netProfitInr: number;
    ledgerBalanced: boolean;
    totalDebitsInr: number;
    totalCreditsInr: number;
    journalCount: number;
  };
  byProperty: Array<{ id: string; name: string; revenueInr: number; expenseInr: number; netProfitInr: number; marginPercent: number }>;
  byClient: Array<{ id: string; name: string; revenueInr: number; expenseInr: number; netProfitInr: number; marginPercent: number }>;
}

export function OrgErpTabs({
  token,
  tenantId,
  tab,
  properties,
  clients,
  highlightId,
  onNotice,
  onError,
}: {
  token: string;
  tenantId: string;
  tab: "contracts_vendors" | "procurement" | "finance";
  properties: PropertyOption[];
  clients: ClientOption[];
  /** Deep-linked record id — matching vendor/invoice rows are highlighted. */
  highlightId?: string | null;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [items, setItems] = useState<InventoryItemRow[]>([]);
  const [balances, setBalances] = useState<StockBalanceRow[]>([]);
  const [pos, setPos] = useState<PurchaseOrderRow[]>([]);
  const [taxRules, setTaxRules] = useState<TaxRuleRow[]>([]);
  const [costCentres, setCostCentres] = useState<CostCentreRow[]>([]);
  const [quotations, setQuotations] = useState<QuotationRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [journals, setJournals] = useState<JournalEntryRow[]>([]);
  const [profitability, setProfitability] = useState<ProfitabilityData | null>(null);

  // Forms
  const [contractForm, setContractForm] = useState({
    clientId: "",
    propertyId: "",
    contractNumber: "",
    title: "",
    contractValueInr: 1200000,
    startsAt: "2026-04-01",
    endsAt: "2027-03-31",
  });

  const [vendorForm, setVendorForm] = useState({
    name: "",
    category: "HVAC_SPARES",
    gstin: "",
    contactName: "",
    contactEmail: "",
  });

  const [poForm, setPoForm] = useState({
    vendorId: "",
    storeId: "",
    propertyId: "",
    itemId: "",
    quantity: 10,
    unitPriceInr: 850,
  });

  const [issueForm, setIssueForm] = useState({
    storeId: "",
    itemId: "",
    quantity: 2,
    referenceNote: "Issued for PM work order",
  });

  const [invoiceForm, setInvoiceForm] = useState({
    clientId: "",
    propertyId: "",
    costCentreId: "",
    customerName: "Apex Tech Holdings Pvt. Ltd.",
    supplierState: "Maharashtra",
    placeOfSupplyState: "Maharashtra",
    invoiceChannel: "STANDARD" as "STANDARD" | "POS",
    description: "Monthly IFM Retainer Fee",
    hsnSacCode: "998533",
    quantity: 1,
    unitPriceInr: 150000,
  });

  const [expenseForm, setExpenseForm] = useState({
    propertyId: "",
    clientId: "",
    category: "HVAC_MAINTENANCE",
    description: "Chiller coolant top-up & inspection",
    amountInr: 18000,
    taxInr: 3240,
    expenseDate: "2026-04-15",
  });

  const [noteForm, setNoteForm] = useState({
    invoiceId: "",
    noteType: "CREDIT" as "CREDIT" | "DEBIT",
    reason: "SLA credit adjustment",
    amountInr: 5000,
    taxInr: 900,
  });

  const loadErpData = async () => {
    if (!token || !tenantId) return;
    const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
    const [cRes, vRes, sRes, iRes, bRes, poRes, trRes, ccRes, qtRes, invRes, expRes, jeRes, plRes] =
      await Promise.all([
        safe(apiRequest<ContractRow[]>("/procurement/contracts", { token, tenantId }), []),
        safe(apiRequest<VendorRow[]>("/procurement/vendors", { token, tenantId }), []),
        safe(apiRequest<StoreRow[]>("/procurement/stores", { token, tenantId }), []),
        safe(apiRequest<InventoryItemRow[]>("/procurement/items", { token, tenantId }), []),
        safe(apiRequest<StockBalanceRow[]>("/procurement/stock-balances", { token, tenantId }), []),
        safe(apiRequest<PurchaseOrderRow[]>("/procurement/purchase-orders", { token, tenantId }), []),
        safe(apiRequest<TaxRuleRow[]>("/finance/tax-rules", { token, tenantId }), []),
        safe(apiRequest<CostCentreRow[]>("/finance/cost-centres", { token, tenantId }), []),
        safe(apiRequest<QuotationRow[]>("/finance/quotations", { token, tenantId }), []),
        safe(apiRequest<InvoiceRow[]>("/finance/invoices", { token, tenantId }), []),
        safe(apiRequest<ExpenseRow[]>("/finance/expenses", { token, tenantId }), []),
        safe(apiRequest<JournalEntryRow[]>("/finance/journal-entries", { token, tenantId }), []),
        safe(apiRequest<ProfitabilityData | null>("/finance/profitability", { token, tenantId }), null),
      ]);
    setContracts(cRes);
    setVendors(vRes);
    setStores(sRes);
    setItems(iRes);
    setBalances(bRes);
    setPos(poRes);
    setTaxRules(trRes);
    setCostCentres(ccRes);
    setQuotations(qtRes);
    setInvoices(invRes);
    setExpenses(expRes);
    setJournals(jeRes);
    setProfitability(plRes);

    if (!poForm.vendorId && vRes[0]) setPoForm((p) => ({ ...p, vendorId: vRes[0].id }));
    if (!poForm.storeId && sRes[0]) setPoForm((p) => ({ ...p, storeId: sRes[0].id }));
    if (!poForm.itemId && iRes[0]) setPoForm((p) => ({ ...p, itemId: iRes[0].id }));
    if (!issueForm.storeId && sRes[0]) setIssueForm((p) => ({ ...p, storeId: sRes[0].id }));
    if (!issueForm.itemId && iRes[0]) setIssueForm((p) => ({ ...p, itemId: iRes[0].id }));
    if (!contractForm.clientId && clients[0]) setContractForm((c) => ({ ...c, clientId: clients[0].id }));
    if (!invoiceForm.clientId && clients[0]) setInvoiceForm((f) => ({ ...f, clientId: clients[0].id }));
    if (!invoiceForm.propertyId && properties[0]) setInvoiceForm((f) => ({ ...f, propertyId: properties[0].id }));
  };

  useEffect(() => {
    void loadErpData();
  }, [token, tenantId, tab]);

  const submitAction = async (fn: () => Promise<void>, successMessage: string) => {
    onError("");
    onNotice("");
    try {
      await fn();
      onNotice(successMessage);
      await loadErpData();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  if (tab === "contracts_vendors") {
    return (
      <>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Create Client Service Contract</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/procurement/contracts", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    clientId: contractForm.clientId,
                    propertyId: contractForm.propertyId || undefined,
                    contractNumber: contractForm.contractNumber,
                    title: contractForm.title,
                    contractValueInr: Number(contractForm.contractValueInr),
                    startsAt: new Date(`${contractForm.startsAt}T00:00:00.000Z`).toISOString(),
                    endsAt: new Date(`${contractForm.endsAt}T23:59:59.000Z`).toISOString(),
                  },
                });
                setContractForm((c) => ({ ...c, contractNumber: "", title: "" }));
              }, "Client service contract created.");
            }}
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}
          >
            <div>
              <label className="label">Client</label>
              <select className="select" required value={contractForm.clientId} onChange={(e) => setContractForm({ ...contractForm, clientId: e.target.value })}>
                <option value="">Select client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Property (Optional)</label>
              <select className="select" value={contractForm.propertyId} onChange={(e) => setContractForm({ ...contractForm, propertyId: e.target.value })}>
                <option value="">All / Multi-Site</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Contract #</label>
              <input className="input" required placeholder="UVG-CON-2026-02" value={contractForm.contractNumber} onChange={(e) => setContractForm({ ...contractForm, contractNumber: e.target.value })} />
            </div>
            <div>
              <label className="label">Title</label>
              <input className="input" required placeholder="IFM Annual Contract" value={contractForm.title} onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Value (INR)</label>
              <input className="input" type="number" min={1} required value={contractForm.contractValueInr} onChange={(e) => setContractForm({ ...contractForm, contractValueInr: Number(e.target.value) })} />
            </div>
            <div style={{ alignSelf: "end" }}>
              <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Contract</button>
            </div>
          </form>

          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>Contract #</th><th>Title</th><th>Client</th><th>Value (INR)</th><th>Status</th></tr></thead>
              <tbody>
                {contracts.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "monospace" }}>{c.contractNumber}</td>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.client.name}</td>
                    <td>₹{Number(c.contractValueInr).toLocaleString("en-IN")}</td>
                    <td><span className="badge badge-active">{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Vendor Master & GSTIN Directory</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/procurement/vendors", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    name: vendorForm.name,
                    category: vendorForm.category,
                    gstin: vendorForm.gstin || undefined,
                    contactName: vendorForm.contactName,
                    contactEmail: vendorForm.contactEmail,
                  },
                });
                setVendorForm({ name: "", category: "HVAC_SPARES", gstin: "", contactName: "", contactEmail: "" });
              }, "Vendor registered.");
            }}
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}
          >
            <div><label className="label">Vendor Name</label><input className="input" required value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} /></div>
            <div><label className="label">Category</label><input className="input" required value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} /></div>
            <div><label className="label">GSTIN</label><input className="input" value={vendorForm.gstin} onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value })} /></div>
            <div><label className="label">Contact Name</label><input className="input" required value={vendorForm.contactName} onChange={(e) => setVendorForm({ ...vendorForm, contactName: e.target.value })} /></div>
            <div><label className="label">Contact Email</label><input className="input" type="email" required value={vendorForm.contactEmail} onChange={(e) => setVendorForm({ ...vendorForm, contactEmail: e.target.value })} /></div>
            <div style={{ alignSelf: "end" }}><button type="submit" className="btn btn-primary"><Plus size={14} /> Add Vendor</button></div>
          </form>

          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>Vendor</th><th>Category</th><th>GSTIN</th><th>Contact</th></tr></thead>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.id} id={highlightId === v.id ? `rec-${v.id}` : undefined} className={highlightId === v.id ? "record-hit" : undefined}>
                    <td><strong>{v.name}</strong></td>
                    <td><span className="badge">{v.category}</span></td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{v.gstin ?? "—"}</td>
                    <td>{v.contactName} ({v.contactEmail})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  if (tab === "procurement") {
    return (
      <>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Create Purchase Order</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/procurement/purchase-orders", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    vendorId: poForm.vendorId,
                    storeId: poForm.storeId,
                    propertyId: poForm.propertyId || undefined,
                    items: [{ itemId: poForm.itemId, quantity: Number(poForm.quantity), unitPriceInr: Number(poForm.unitPriceInr) }],
                  },
                });
              }, "Purchase order drafted.");
            }}
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}
          >
            <div>
              <label className="label">Vendor</label>
              <select className="select" required value={poForm.vendorId} onChange={(e) => setPoForm({ ...poForm, vendorId: e.target.value })}>
                <option value="">Select vendor</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Store</label>
              <select className="select" required value={poForm.storeId} onChange={(e) => setPoForm({ ...poForm, storeId: e.target.value })}>
                <option value="">Select store</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Item</label>
              <select className="select" required value={poForm.itemId} onChange={(e) => setPoForm({ ...poForm, itemId: e.target.value })}>
                <option value="">Select item</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.sku})</option>)}
              </select>
            </div>
            <div><label className="label">Quantity</label><input className="input" type="number" min={1} required value={poForm.quantity} onChange={(e) => setPoForm({ ...poForm, quantity: Number(e.target.value) })} /></div>
            <div><label className="label">Unit Price (INR)</label><input className="input" type="number" min={1} required value={poForm.unitPriceInr} onChange={(e) => setPoForm({ ...poForm, unitPriceInr: Number(e.target.value) })} /></div>
            <div style={{ alignSelf: "end" }}><button type="submit" className="btn btn-primary"><Plus size={14} /> Create PO</button></div>
          </form>

          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>PO #</th><th>Vendor</th><th>Store</th><th>Total (INR)</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {pos.map((po) => (
                  <tr key={po.id}>
                    <td style={{ fontFamily: "monospace" }}>{po.poNumber}</td>
                    <td>{po.vendor.name}</td>
                    <td>{po.store.name}</td>
                    <td>₹{Number(po.totalInr).toLocaleString("en-IN")}</td>
                    <td><span className="badge badge-trial">{po.status}</span></td>
                    <td style={{ display: "flex", gap: 6 }}>
                      {po.status === "DRAFT" && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void submitAction(() => apiRequest(`/procurement/purchase-orders/${po.id}/approve`, { method: "POST", token, tenantId }).then(() => undefined), `Approved ${po.poNumber}`)}>
                          <Check size={12} /> Approve
                        </button>
                      )}
                      {po.status === "APPROVED" && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void submitAction(() => apiRequest(`/procurement/purchase-orders/${po.id}/receive`, { method: "POST", token, tenantId, body: {} }).then(() => undefined), `GRN received & stock updated for ${po.poNumber}`)}>
                          <Package size={12} /> Receive GRN
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Multi-Store Stock Balances & Material Issue</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/procurement/stock-issue", {
                  method: "POST",
                  token,
                  tenantId,
                  body: { ...issueForm, quantity: Number(issueForm.quantity) },
                });
              }, "Material issued and stock decremented atomically.");
            }}
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 16 }}
          >
            <div>
              <label className="label">Store</label>
              <select className="select" required value={issueForm.storeId} onChange={(e) => setIssueForm({ ...issueForm, storeId: e.target.value })}>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Item</label>
              <select className="select" required value={issueForm.itemId} onChange={(e) => setIssueForm({ ...issueForm, itemId: e.target.value })}>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </div>
            <div><label className="label">Issue Qty</label><input className="input" type="number" min={1} required value={issueForm.quantity} onChange={(e) => setIssueForm({ ...issueForm, quantity: Number(e.target.value) })} /></div>
            <div><label className="label">Reference</label><input className="input" value={issueForm.referenceNote} onChange={(e) => setIssueForm({ ...issueForm, referenceNote: e.target.value })} /></div>
            <div style={{ alignSelf: "end" }}><button type="submit" className="btn btn-sm btn-primary">Issue Material</button></div>
          </form>

          <div className="table-wrap">
            <table>
              <thead><tr><th>Store</th><th>SKU & Item</th><th>On Hand</th><th>Reorder Level</th></tr></thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td>{b.store.name} ({b.store.code})</td>
                    <td><strong>{b.item.name}</strong> <span style={{ fontSize: 12, color: "var(--text-muted)" }}>({b.item.sku})</span></td>
                    <td><strong>{Number(b.quantity)} {b.item.uom}</strong></td>
                    <td>{b.item.reorderLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {profitability && (
        <div className="grid-kpi">
          <div className="card">
            <div className="label">Recognised Revenue</div>
            <div className="kpi-value">₹{profitability.totals.revenueInr.toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div className="label">Operating Expenses</div>
            <div className="kpi-value">₹{profitability.totals.expenseInr.toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div className="label">Net Profit</div>
            <div className="kpi-value">₹{profitability.totals.netProfitInr.toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div className="label">Ledger Integrity ({profitability.totals.journalCount} JEs)</div>
            <div className="kpi-value" style={{ fontSize: 20 }}>
              {profitability.totals.ledgerBalanced ? "BALANCED" : "UNBALANCED"}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        {profitability && <ProfitByPropertyChart data={profitability.byProperty} />}
        <ExpenseCategoryChart expenses={expenses} />
        <MonthlyExpenseTrend expenses={expenses} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}><Receipt size={16} style={{ verticalAlign: "middle" }} /> Generate GST / POS Immutable Invoice</h3>
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
          Tax rates resolve dynamically from effective-dated DB rules ({taxRules.map((t) => `${t.hsnSacCode}: ${Number(t.ratePercent)}%`).join(" • ") || "Loading rules..."}).
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitAction(async () => {
              await apiRequest("/finance/invoices", {
                method: "POST",
                token,
                tenantId,
                body: {
                  clientId: invoiceForm.clientId || undefined,
                  propertyId: invoiceForm.propertyId || undefined,
                  costCentreId: invoiceForm.costCentreId || undefined,
                  customerName: invoiceForm.customerName,
                  supplierState: invoiceForm.supplierState,
                  placeOfSupplyState: invoiceForm.placeOfSupplyState,
                  invoiceChannel: invoiceForm.invoiceChannel,
                  issueNow: true,
                  lines: [
                    {
                      description: invoiceForm.description,
                      hsnSacCode: invoiceForm.hsnSacCode,
                      quantity: Number(invoiceForm.quantity),
                      unitPriceInr: Number(invoiceForm.unitPriceInr),
                    },
                  ],
                },
              });
            }, "GST invoice issued, frozen, and posted to balanced double-entry ledger.");
          }}
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}
        >
          <div>
            <label className="label">Client</label>
            <select className="select" value={invoiceForm.clientId} onChange={(e) => setInvoiceForm({ ...invoiceForm, clientId: e.target.value })}>
              <option value="">Walk-in / Direct</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Property</label>
            <select className="select" value={invoiceForm.propertyId} onChange={(e) => setInvoiceForm({ ...invoiceForm, propertyId: e.target.value })}>
              <option value="">Org-wide</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Channel</label>
            <select className="select" value={invoiceForm.invoiceChannel} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiceChannel: e.target.value as "STANDARD" | "POS" })}>
              <option value="STANDARD">STANDARD TAX INVOICE</option>
              <option value="POS">POS RETAIL BILL</option>
            </select>
          </div>
          <div>
            <label className="label">HSN / SAC Code</label>
            <select className="select" value={invoiceForm.hsnSacCode} onChange={(e) => setInvoiceForm({ ...invoiceForm, hsnSacCode: e.target.value })}>
              {taxRules.map((tr) => (
                <option key={tr.id} value={tr.hsnSacCode}>{tr.hsnSacCode} ({Number(tr.ratePercent)}%)</option>
              ))}
              {taxRules.length === 0 && <option value="998533">998533</option>}
            </select>
          </div>
          <div><label className="label">Supplier State</label><input className="input" required value={invoiceForm.supplierState} onChange={(e) => setInvoiceForm({ ...invoiceForm, supplierState: e.target.value })} /></div>
          <div><label className="label">Place of Supply</label><input className="input" required value={invoiceForm.placeOfSupplyState} onChange={(e) => setInvoiceForm({ ...invoiceForm, placeOfSupplyState: e.target.value })} /></div>
          <div><label className="label">Line Description</label><input className="input" required value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })} /></div>
          <div><label className="label">Amount (INR)</label><input className="input" type="number" min={1} required value={invoiceForm.unitPriceInr} onChange={(e) => setInvoiceForm({ ...invoiceForm, unitPriceInr: Number(e.target.value) })} /></div>
          <div style={{ alignSelf: "end" }}><button type="submit" className="btn btn-primary"><Lock size={14} /> Issue Immutable Invoice</button></div>
        </form>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead><tr><th>Invoice #</th><th>Customer</th><th>Channel</th><th>GST Split</th><th>Total (INR)</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} id={highlightId === inv.id ? `rec-${inv.id}` : undefined} className={highlightId === inv.id ? "record-hit" : undefined}>
                  <td style={{ fontFamily: "monospace" }}>{inv.invoiceNumber}</td>
                  <td>{inv.customerName}</td>
                  <td><span className="badge">{inv.invoiceChannel}</span></td>
                  <td style={{ fontSize: 12 }}>
                    {Number(inv.igstTotalInr) > 0
                      ? `IGST ₹${Number(inv.igstTotalInr).toLocaleString("en-IN")}`
                      : `CGST ₹${Number(inv.cgstTotalInr).toLocaleString("en-IN")} + SGST ₹${Number(inv.sgstTotalInr).toLocaleString("en-IN")}`}
                  </td>
                  <td><strong>₹{Number(inv.totalInr).toLocaleString("en-IN")}</strong></td>
                  <td><span className="badge badge-active">{inv.status}{inv.isImmutable ? " • LOCKED" : ""}</span></td>
                  <td>
                    {inv.status === "ISSUED" && (
                      <button type="button" className="btn btn-sm" onClick={() => void submitAction(() => apiRequest(`/finance/invoices/${inv.id}/mark-paid`, { method: "POST", token, tenantId }).then(() => undefined), `Marked ${inv.invoiceNumber} as PAID`)}>
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}><FileText size={16} style={{ verticalAlign: "middle" }} /> Issue Credit / Debit Note</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/finance/notes", {
                  method: "POST",
                  token,
                  tenantId,
                  body: { ...noteForm, amountInr: Number(noteForm.amountInr), taxInr: Number(noteForm.taxInr) },
                });
              }, "Adjustment note issued & ledger updated.");
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <select className="select" required value={noteForm.invoiceId} onChange={(e) => setNoteForm({ ...noteForm, invoiceId: e.target.value })}>
              <option value="">Select issued invoice</option>
              {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} ({i.customerName})</option>)}
            </select>
            <select className="select" value={noteForm.noteType} onChange={(e) => setNoteForm({ ...noteForm, noteType: e.target.value as "CREDIT" | "DEBIT" })}>
              <option value="CREDIT">CREDIT NOTE</option>
              <option value="DEBIT">DEBIT NOTE</option>
            </select>
            <input className="input" required placeholder="Reason" value={noteForm.reason} onChange={(e) => setNoteForm({ ...noteForm, reason: e.target.value })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input className="input" type="number" min={1} required placeholder="Base INR" value={noteForm.amountInr} onChange={(e) => setNoteForm({ ...noteForm, amountInr: Number(e.target.value) })} />
              <input className="input" type="number" min={0} required placeholder="Tax INR" value={noteForm.taxInr} onChange={(e) => setNoteForm({ ...noteForm, taxInr: Number(e.target.value) })} />
            </div>
            <button type="submit" className="btn btn-sm btn-primary">Post Adjustment Note</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}><TrendingUp size={16} style={{ verticalAlign: "middle" }} /> Record Property Expense</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(async () => {
                await apiRequest("/finance/expenses", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    propertyId: expenseForm.propertyId || undefined,
                    clientId: expenseForm.clientId || undefined,
                    category: expenseForm.category,
                    description: expenseForm.description,
                    amountInr: Number(expenseForm.amountInr),
                    taxInr: Number(expenseForm.taxInr),
                    expenseDate: new Date(`${expenseForm.expenseDate}T12:00:00.000Z`).toISOString(),
                  },
                });
              }, "Expense recorded & journal posted.");
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <select className="select" value={expenseForm.propertyId} onChange={(e) => setExpenseForm({ ...expenseForm, propertyId: e.target.value })}>
              <option value="">Select property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" required placeholder="Category" value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} />
            <input className="input" required placeholder="Description" value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input className="input" type="number" min={1} required value={expenseForm.amountInr} onChange={(e) => setExpenseForm({ ...expenseForm, amountInr: Number(e.target.value) })} />
              <input className="input" type="number" min={0} required value={expenseForm.taxInr} onChange={(e) => setExpenseForm({ ...expenseForm, taxInr: Number(e.target.value) })} />
            </div>
            <button type="submit" className="btn btn-sm btn-primary">Record Expense</button>
          </form>
        </div>
      </div>

      {profitability && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <h3 style={{ margin: 0 }}>Profitability by Property &amp; Double-Entry Ledger</h3>
            <ExportCsvButton
              filename="profitability-by-property.csv"
              headers={["Property", "Revenue (INR)", "Expenses (INR)", "Net Profit (INR)", "Margin %"]}
              rows={profitability.byProperty.map((r) => [r.name, r.revenueInr, r.expenseInr, r.netProfitInr, r.marginPercent])}
            />
          </div>
          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table>
              <thead><tr><th>Property</th><th>Revenue (INR)</th><th>Expenses (INR)</th><th>Net Profit</th><th>Margin %</th></tr></thead>
              <tbody>
                {profitability.byProperty.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.name}</strong></td>
                    <td>₹{row.revenueInr.toLocaleString("en-IN")}</td>
                    <td>₹{row.expenseInr.toLocaleString("en-IN")}</td>
                    <td><strong>₹{row.netProfitInr.toLocaleString("en-IN")}</strong></td>
                    <td>{row.marginPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 style={{ marginBottom: 8 }}>Recent Quotations ({quotations.length}) &amp; Expenses ({expenses.length})</h4>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12, marginBottom: 16 }}>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Quote #</th><th>Customer</th><th>Total</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {quotations.slice(0, 5).map((qt) => (
                    <tr key={qt.id}>
                      <td style={{ fontFamily: "monospace" }}>{qt.quotationNumber}</td>
                      <td>{qt.customerName}</td>
                      <td>₹{Number(qt.totalInr).toLocaleString("en-IN")}</td>
                      <td><span className="badge">{qt.status}</span></td>
                      <td>
                        {qt.status !== "CONVERTED" && (
                          <button type="button" className="btn btn-sm" onClick={() => void submitAction(() => apiRequest(`/finance/quotations/${qt.id}/convert`, { method: "POST", token, tenantId }).then(() => undefined), `Converted ${qt.quotationNumber} to immutable invoice`)}>
                            Convert
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {quotations.length === 0 && <tr><td colSpan={5} style={{ color: "var(--text-muted)" }}>No quotations yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Category</th><th>Description</th><th>Cost Centre</th><th>Total</th></tr></thead>
                <tbody>
                  {expenses.slice(0, 5).map((ex) => (
                    <tr key={ex.id}>
                      <td><span className="badge">{ex.category}</span></td>
                      <td>{ex.description}</td>
                      <td>{costCentres[0]?.code ?? "—"}</td>
                      <td>₹{Number(ex.totalInr).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                  {expenses.length === 0 && <tr><td colSpan={4} style={{ color: "var(--text-muted)" }}>No expenses recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <h4 style={{ margin: "0 0 8px" }}>Recent Double-Entry Journal Entries ({journals.length})</h4>
            <ExportCsvButton
              filename="journal-entries.csv"
              headers={["Entry #", "Type", "Narration", "Debit (INR)", "Credit (INR)"]}
              rows={journals.map((j) => [j.entryNumber, j.referenceType, j.narration, Number(j.totalDebitInr), Number(j.totalCreditInr)])}
            />
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Entry #</th><th>Type</th><th>Narration</th><th>Debit (INR)</th><th>Credit (INR)</th></tr></thead>
              <tbody>
                {journals.slice(0, 8).map((je) => (
                  <tr key={je.id}>
                    <td style={{ fontFamily: "monospace" }}>{je.entryNumber}</td>
                    <td><span className="badge">{je.referenceType}</span></td>
                    <td>{je.narration}</td>
                    <td>₹{Number(je.totalDebitInr).toLocaleString("en-IN")}</td>
                    <td>₹{Number(je.totalCreditInr).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
