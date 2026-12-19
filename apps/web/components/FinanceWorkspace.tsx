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

export function FinanceWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const [dashboard, setDashboard] = useState<any>(null);
  const [ageing, setAgeing] = useState<any>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [trialBalance, setTrialBalance] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [reconciliations, setReconciliations] = useState<any[]>([]);

  // Modals
  const [payModal, setPayModal] = useState(false);
  const [allocModal, setAllocModal] = useState<any | null>(null);
  const [billModal, setBillModal] = useState(false);
  const [bankModal, setBankModal] = useState(false);
  const [stmtModal, setStmtModal] = useState(false);
  const [jeModal, setJeModal] = useState(false);

  // Forms
  const [payForm, setPayForm] = useState({
    payerName: "",
    paymentMethod: "BANK_TRANSFER",
    amountInr: 1000,
    manualReference: "",
    invoiceId: "",
  });
  const [allocForm, setAllocForm] = useState({ invoiceId: "", amountInr: 1000 });
  const [billForm, setBillForm] = useState({
    vendorId: "",
    vendorInvoiceNo: "",
    billDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    description: "",
    quantity: 1,
    unitPriceInr: 1000,
  });
  const [bankForm, setBankForm] = useState({
    displayName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    openingBalanceInr: 0,
  });
  const [stmtForm, setStmtForm] = useState({
    bankAccountId: "",
    sourceFileName: "statement.csv",
    periodFrom: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    periodTo: new Date().toISOString().slice(0, 10),
    openingBalanceInr: 0,
    closingBalanceInr: 0,
    description: "Bank Credit",
    creditInr: 0,
    debitInr: 0,
  });
  const [jeForm, setJeForm] = useState({
    narration: "",
    debitCode: "5000",
    debitName: "Repairs & Maintenance Expense",
    creditCode: "1010",
    creditName: "Bank Account - Operating",
    amountInr: 500,
  });
  const [periodModal, setPeriodModal] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    fiscalYear: "FY2026-27",
    periodCode: "2026-12",
    name: "December 2026",
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
  const [refundModal, setRefundModal] = useState<any | null>(null);
  const [refundForm, setRefundForm] = useState({ requestedAmountInr: 100, reason: "" });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [dash, age, accs, prds, jrnls, tb, pays, rcpts, refs, invs, vBills, vnds, bdgts, banks, recs] =
        await Promise.all([
          apiRequest<any>("/finance/dashboard", { token, tenantId }).catch(() => null),
          apiRequest<any>("/finance/receivables/ageing", { token, tenantId }).catch(() => null),
          apiRequest<any[]>("/finance/accounts", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/periods", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/journal-entries", { token, tenantId }).catch(() => []),
          apiRequest<any>("/finance/trial-balance", { token, tenantId }).catch(() => null),
          apiRequest<any[]>("/finance/payments", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/receipts", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/refunds", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/invoices", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/vendor-bills", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/procurement/vendors", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/budgets/utilization", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/bank-accounts", { token, tenantId }).catch(() => []),
          apiRequest<any[]>("/finance/reconciliations", { token, tenantId }).catch(() => []),
        ]);
      setDashboard(dash);
      setAgeing(age);
      setAccounts(accs);
      setPeriods(prds);
      setJournals(jrnls);
      setTrialBalance(tb);
      setPayments(pays);
      setReceipts(rcpts);
      setRefunds(refs);
      setInvoices(invs);
      setBills(vBills);
      setVendors(vnds);
      setBudgets(bdgts);
      setBankAccounts(banks);
      setReconciliations(recs);
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Operation failed");
    }
  };

  if (activeSection === "dashboard") {
    const b = ageing?.buckets;
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Total Invoiced</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(dashboard?.totalInvoicedInr ?? 0).toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Confirmed Collections</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(dashboard?.totalCollectedInr ?? 0).toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Outstanding AR</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(dashboard?.outstandingReceivablesInr ?? 0).toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Outstanding AP</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(dashboard?.outstandingPayablesInr ?? 0).toLocaleString("en-IN")}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Pending Verifications</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.pendingManualVerifications ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Unreconciled Bank Lines</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.unmatchedBankLines ?? 0}</div>
          </div>
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Accounts Receivable Ageing</h3>
            <button type="button" className="btn btn-sm" onClick={() => void loadAll()} disabled={loading}>
              Refresh
            </button>
          </div>
          {b && (
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13, marginBottom: 12 }}>
              <span>Current: <strong>₹{Number(b.current).toLocaleString("en-IN")}</strong></span>
              <span>1–30d: <strong>₹{Number(b.days1To30).toLocaleString("en-IN")}</strong></span>
              <span>31–60d: <strong>₹{Number(b.days31To60).toLocaleString("en-IN")}</strong></span>
              <span>61–90d: <strong>₹{Number(b.days61To90).toLocaleString("en-IN")}</strong></span>
              <span>90+d: <strong>₹{Number(b.days90Plus).toLocaleString("en-IN")}</strong></span>
            </div>
          )}
          <ResponsiveTable<any>
            rows={ageing?.items ?? []}
            rowKey={(r) => r.id}
            emptyMessage="No outstanding receivables."
            columns={[
              { key: "num", label: "Invoice #", render: (r) => <code>{r.invoiceNumber}</code> },
              { key: "cust", label: "Customer", primary: true, render: (r) => r.customerName },
              { key: "out", label: "Outstanding", render: (r) => `₹${Number(r.outstandingInr).toLocaleString("en-IN")}` },
              { key: "days", label: "Days Past Due", render: (r) => r.daysPastDue },
            ]}
          />
        </div>
      </div>
    );
  }

  if (activeSection === "accounting") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Chart of Accounts ({accounts.length})</h3>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                void runAction(
                  () => apiRequest("/finance/accounts/seed-defaults", { method: "POST", token, tenantId }).then(() => undefined),
                  "Default Chart of Accounts seeded"
                )
              }
            >
              Seed Default CoA
            </button>
          </div>
          <ResponsiveTable<any>
            rows={accounts}
            rowKey={(a) => a.id}
            emptyMessage="No accounts configured yet."
            columns={[
              { key: "code", label: "Code", render: (a) => <code>{a.code}</code> },
              { key: "name", label: "Account Name", primary: true, render: (a) => a.name },
              { key: "cls", label: "Class", render: (a) => a.accountClass },
              { key: "norm", label: "Normal", render: (a) => a.normalBalance },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Double-Entry Journals ({journals.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setJeModal(true)}>
              + New Journal Entry
            </button>
          </div>
          <ResponsiveTable<any>
            rows={journals}
            rowKey={(j) => j.id}
            emptyMessage="No journal entries yet."
            columns={[
              { key: "num", label: "Journal #", render: (j) => <code>{j.entryNumber}</code> },
              { key: "nar", label: "Narration", primary: true, render: (j) => j.narration },
              { key: "dr", label: "Debit", render: (j) => `₹${Number(j.totalDebitInr).toLocaleString("en-IN")}` },
              { key: "cr", label: "Credit", render: (j) => `₹${Number(j.totalCreditInr).toLocaleString("en-IN")}` },
              { key: "st", label: "Status", render: (j) => <StatusBadge status={j.status ?? "POSTED"} /> },
              {
                key: "act",
                label: "Actions",
                render: (j) => (
                  <div style={{ display: "flex", gap: 6 }}>
                    {(j.status === "PENDING_APPROVAL" || j.status === "DRAFT") && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/finance/journals/${j.id}/approve`, { method: "POST", token, tenantId }).then(() => undefined),
                            `Posted ${j.entryNumber}`
                          )
                        }
                      >
                        Approve &amp; Post
                      </button>
                    )}
                    {j.status === "POSTED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/finance/journals/${j.id}/reverse`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: { reason: "Operational reversal" },
                              }).then(() => undefined),
                            `Reversed ${j.entryNumber}`
                          )
                        }
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>
            Trial Balance {trialBalance?.isBalanced ? "(Balanced)" : "(Unbalanced)"}
          </h3>
          <ResponsiveTable<any>
            rows={trialBalance?.accounts ?? []}
            rowKey={(r) => r.accountCode}
            emptyMessage="No posted journal lines yet."
            columns={[
              { key: "code", label: "Code", render: (r) => <code>{r.accountCode}</code> },
              { key: "name", label: "Account", primary: true, render: (r) => r.accountName },
              { key: "dr", label: "Debit", render: (r) => `₹${Number(r.debitInr).toLocaleString("en-IN")}` },
              { key: "cr", label: "Credit", render: (r) => `₹${Number(r.creditInr).toLocaleString("en-IN")}` },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Financial Periods ({periods.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setPeriodModal(true)}>
              + New Period
            </button>
          </div>
          <ResponsiveTable<any>
            rows={periods}
            rowKey={(p) => p.id}
            emptyMessage="No financial periods configured."
            columns={[
              { key: "code", label: "Code", render: (p) => <code>{p.periodCode}</code> },
              { key: "name", label: "Period", primary: true, render: (p) => `${p.name} (${p.fiscalYear})` },
              { key: "status", label: "Status", render: (p) => <StatusBadge status={p.status} /> },
              {
                key: "act",
                label: "Actions",
                render: (p) => (
                  <div style={{ display: "flex", gap: 6 }}>
                    {p.status === "OPEN" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/finance/periods/${p.id}/transition`, { method: "POST", token, tenantId, body: { status: "LOCKED" } }).then(() => undefined),
                            `Locked ${p.periodCode}`
                          )
                        }
                      >
                        Lock
                      </button>
                    )}
                    {p.status !== "CLOSED" && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/finance/periods/${p.id}/transition`, { method: "POST", token, tenantId, body: { status: "CLOSED" } }).then(() => undefined),
                            `Closed ${p.periodCode}`
                          )
                        }
                      >
                        Close
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>

        {periodModal && (
          <Modal title="New Financial Period" onClose={() => setPeriodModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/finance/periods", { method: "POST", token, tenantId, body: periodForm });
                  setPeriodModal(false);
                }, "Financial period created");
              }}
            >
              <input className="input" placeholder="Fiscal Year" value={periodForm.fiscalYear} onChange={(e) => setPeriodForm({ ...periodForm, fiscalYear: e.target.value })} required />
              <input className="input" placeholder="Period Code (e.g. 2026-12)" value={periodForm.periodCode} onChange={(e) => setPeriodForm({ ...periodForm, periodCode: e.target.value })} required />
              <input className="input" placeholder="Period Name" value={periodForm.name} onChange={(e) => setPeriodForm({ ...periodForm, name: e.target.value })} required />
              <input className="input" type="date" value={periodForm.startDate} onChange={(e) => setPeriodForm({ ...periodForm, startDate: e.target.value })} required />
              <input className="input" type="date" value={periodForm.endDate} onChange={(e) => setPeriodForm({ ...periodForm, endDate: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Create Period</button>
            </form>
          </Modal>
        )}

        {jeModal && (
          <Modal title="New Double-Entry Manual Journal" onClose={() => setJeModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/finance/journals", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      narration: jeForm.narration,
                      lines: [
                        { accountCode: jeForm.debitCode, accountName: jeForm.debitName, debitInr: Number(jeForm.amountInr), creditInr: 0 },
                        { accountCode: jeForm.creditCode, accountName: jeForm.creditName, debitInr: 0, creditInr: Number(jeForm.amountInr) },
                      ],
                    },
                  });
                  setJeModal(false);
                }, "Journal submitted for approval");
              }}
            >
              <input className="input" placeholder="Narration" value={jeForm.narration} onChange={(e) => setJeForm({ ...jeForm, narration: e.target.value })} required />
              <input className="input" placeholder="Debit Account Code" value={jeForm.debitCode} onChange={(e) => setJeForm({ ...jeForm, debitCode: e.target.value })} required />
              <input className="input" placeholder="Credit Account Code" value={jeForm.creditCode} onChange={(e) => setJeForm({ ...jeForm, creditCode: e.target.value })} required />
              <input className="input" type="number" min={1} placeholder="Amount (INR)" value={jeForm.amountInr} onChange={(e) => setJeForm({ ...jeForm, amountInr: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Submit Journal</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "payments") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Customer Payments &amp; Verification Queue</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setPayModal(true)}>
              + Declare Manual Payment
            </button>
          </div>
          <ResponsiveTable<any>
            rows={payments}
            rowKey={(p) => p.id}
            emptyMessage="No customer payments recorded."
            columns={[
              { key: "num", label: "Payment #", render: (p) => <code>{p.paymentNumber}</code> },
              { key: "payer", label: "Payer", primary: true, render: (p) => p.payerName },
              { key: "method", label: "Method", render: (p) => p.paymentMethod },
              { key: "amt", label: "Amount", render: (p) => `₹${Number(p.amountInr).toLocaleString("en-IN")}` },
              { key: "status", label: "Status", render: (p) => <StatusBadge status={p.status} /> },
              {
                key: "act",
                label: "Actions",
                render: (p) => (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {p.status === "PENDING" && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/finance/payments/${p.id}/verify-manual`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: { approved: true },
                              }).then(() => undefined),
                            `Verified ${p.paymentNumber}`
                          )
                        }
                      >
                        Verify
                      </button>
                    )}
                    {p.status === "CONFIRMED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setRefundModal(p);
                          setRefundForm({ requestedAmountInr: Number(p.amountInr), reason: "" });
                        }}
                      >
                        Refund
                      </button>
                    )}
                    {p.status === "CONFIRMED" && Number(p.allocatedInr) < Number(p.amountInr) && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setAllocModal(p);
                          setAllocForm({
                            invoiceId: p.invoiceId ?? invoices[0]?.id ?? "",
                            amountInr: Number(p.amountInr) - Number(p.allocatedInr),
                          });
                        }}
                      >
                        Allocate
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Issued Receipts ({receipts.length})</h3>
          <ResponsiveTable<any>
            rows={receipts}
            rowKey={(r) => r.id}
            emptyMessage="No receipts issued yet."
            columns={[
              { key: "num", label: "Receipt #", render: (r) => <code>{r.receiptNumber}</code> },
              { key: "payer", label: "Payer", primary: true, render: (r) => r.payerName },
              { key: "amt", label: "Amount", render: (r) => `₹${Number(r.amountInr).toLocaleString("en-IN")}` },
              { key: "date", label: "Issued At", render: (r) => new Date(r.issuedAt).toLocaleDateString("en-IN") },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Refund Requests ({refunds.length})</h3>
          <ResponsiveTable<any>
            rows={refunds}
            rowKey={(r) => r.id}
            emptyMessage="No refund requests."
            columns={[
              { key: "num", label: "Refund #", render: (r) => <code>{r.refundNumber}</code> },
              { key: "reason", label: "Reason", primary: true, render: (r) => r.reason },
              { key: "amt", label: "Amount", render: (r) => `₹${Number(r.requestedAmountInr).toLocaleString("en-IN")}` },
              { key: "st", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
              {
                key: "act",
                label: "Action",
                render: (r) =>
                  r.status === "REQUESTED" ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/finance/refunds/${r.id}/complete`, { method: "POST", token, tenantId, body: {} }).then(() => undefined),
                          `Completed refund ${r.refundNumber}`
                        )
                      }
                    >
                      Complete Refund
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>

        {refundModal && (
          <Modal title={`Request Refund — ${refundModal.paymentNumber}`} onClose={() => setRefundModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/finance/payments/${refundModal.id}/refunds`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: { requestedAmountInr: Number(refundForm.requestedAmountInr), reason: refundForm.reason },
                  });
                  setRefundModal(null);
                }, "Refund requested");
              }}
            >
              <input className="input" type="number" min={1} value={refundForm.requestedAmountInr} onChange={(e) => setRefundForm({ ...refundForm, requestedAmountInr: Number(e.target.value) })} required />
              <input className="input" placeholder="Refund Reason" value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Submit Refund Request</button>
            </form>
          </Modal>
        )}

        {payModal && (
          <Modal title="Declare Manual Payment (Pending Verification)" onClose={() => setPayModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/finance/payments/manual-declare", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      ...payForm,
                      amountInr: Number(payForm.amountInr),
                      invoiceId: payForm.invoiceId || undefined,
                    },
                  });
                  setPayModal(false);
                }, "Manual payment submitted for verification");
              }}
            >
              <input className="input" placeholder="Payer Name" value={payForm.payerName} onChange={(e) => setPayForm({ ...payForm, payerName: e.target.value })} required />
              <select className="input" value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
                <option value="UPI_MANUAL">UPI (Manual)</option>
              </select>
              <select className="input" value={payForm.invoiceId} onChange={(e) => setPayForm({ ...payForm, invoiceId: e.target.value })}>
                <option value="">Optional Target Invoice</option>
                {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — ₹{i.totalInr}</option>)}
              </select>
              <input className="input" type="number" min={1} placeholder="Amount (INR)" value={payForm.amountInr} onChange={(e) => setPayForm({ ...payForm, amountInr: Number(e.target.value) })} required />
              <input className="input" placeholder="UTR / Cheque / Receipt Reference" value={payForm.manualReference} onChange={(e) => setPayForm({ ...payForm, manualReference: e.target.value })} />
              <button type="submit" className="btn btn-primary">Submit Declaration</button>
            </form>
          </Modal>
        )}

        {allocModal && (
          <Modal title={`Allocate Payment — ${allocModal.paymentNumber}`} onClose={() => setAllocModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/finance/payments/${allocModal.id}/allocate`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: { invoiceId: allocForm.invoiceId, amountInr: Number(allocForm.amountInr) },
                  });
                  setAllocModal(null);
                }, "Payment allocated to invoice");
              }}
            >
              <select className="input" value={allocForm.invoiceId} onChange={(e) => setAllocForm({ ...allocForm, invoiceId: e.target.value })} required>
                <option value="">Select Invoice</option>
                {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — ₹{i.totalInr}</option>)}
              </select>
              <input className="input" type="number" min={1} value={allocForm.amountInr} onChange={(e) => setAllocForm({ ...allocForm, amountInr: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Confirm Allocation</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "payables") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Accounts Payable — Vendor Bills (3-Way Match)</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setBillModal(true)}>
              + Record Vendor Bill
            </button>
          </div>
          <ResponsiveTable<any>
            rows={bills}
            rowKey={(b) => b.id}
            emptyMessage="No vendor bills recorded."
            columns={[
              { key: "num", label: "Bill #", render: (b) => <code>{b.billNumber}</code> },
              { key: "vinv", label: "Vendor Inv #", primary: true, render: (b) => b.vendorInvoiceNo },
              { key: "tot", label: "Total", render: (b) => `₹${Number(b.totalInr).toLocaleString("en-IN")}` },
              { key: "match", label: "3-Way Match", render: (b) => <StatusBadge status={b.matchStatus} /> },
              { key: "status", label: "Status", render: (b) => <StatusBadge status={b.status} /> },
              {
                key: "act",
                label: "Actions",
                render: (b) => (
                  <div style={{ display: "flex", gap: 6 }}>
                    {b.status === "SUBMITTED" && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/finance/vendor-bills/${b.id}/approve`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: {},
                              }).then(() => undefined),
                            `Approved ${b.billNumber}`
                          )
                        }
                      >
                        Approve
                      </button>
                    )}
                    {b.status === "APPROVED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/finance/vendor-bills/${b.id}/payments`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: {
                                  paymentMethod: "BANK_TRANSFER",
                                  amountInr: Number(b.totalInr) - Number(b.paidInr),
                                  confirmImmediately: true,
                                },
                              }).then(() => undefined),
                            `Paid ${b.billNumber}`
                          )
                        }
                      >
                        Pay Full
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Cost Centre Budget Utilization</h3>
          <ResponsiveTable<any>
            rows={budgets}
            rowKey={(b) => b.costCentreId}
            emptyMessage="No cost centres configured."
            columns={[
              { key: "code", label: "Code", render: (b) => <code>{b.code}</code> },
              { key: "name", label: "Cost Centre", primary: true, render: (b) => b.name },
              { key: "bdg", label: "Budget", render: (b) => `₹${Number(b.budgetInr).toLocaleString("en-IN")}` },
              { key: "act", label: "Actual", render: (b) => `₹${Number(b.actualExpenseInr).toLocaleString("en-IN")}` },
              { key: "avail", label: "Available", render: (b) => `₹${Number(b.availableBudgetInr).toLocaleString("en-IN")}` },
            ]}
          />
        </div>

        {billModal && (
          <Modal title="Record Vendor Bill" onClose={() => setBillModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/finance/vendor-bills", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      vendorId: billForm.vendorId,
                      vendorInvoiceNo: billForm.vendorInvoiceNo,
                      billDate: billForm.billDate,
                      dueDate: billForm.dueDate,
                      lines: [
                        {
                          description: billForm.description,
                          quantity: Number(billForm.quantity),
                          unitPriceInr: Number(billForm.unitPriceInr),
                        },
                      ],
                    },
                  });
                  setBillModal(false);
                }, "Vendor bill recorded");
              }}
            >
              <select className="input" value={billForm.vendorId} onChange={(e) => setBillForm({ ...billForm, vendorId: e.target.value })} required>
                <option value="">Select Vendor</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
              <input className="input" placeholder="Vendor Invoice Number" value={billForm.vendorInvoiceNo} onChange={(e) => setBillForm({ ...billForm, vendorInvoiceNo: e.target.value })} required />
              <input className="input" placeholder="Line Description" value={billForm.description} onChange={(e) => setBillForm({ ...billForm, description: e.target.value })} required />
              <input className="input" type="number" min={1} placeholder="Quantity" value={billForm.quantity} onChange={(e) => setBillForm({ ...billForm, quantity: Number(e.target.value) })} required />
              <input className="input" type="number" min={1} placeholder="Unit Price (INR)" value={billForm.unitPriceInr} onChange={(e) => setBillForm({ ...billForm, unitPriceInr: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Save Vendor Bill</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>Organisation Bank Accounts ({bankAccounts.length})</h3>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => setBankModal(true)}>+ Add Bank Account</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setStmtModal(true)}>+ Import Statement</button>
          </div>
        </div>
        <ResponsiveTable<any>
          rows={bankAccounts}
          rowKey={(b) => b.id}
          emptyMessage="No organisation bank accounts configured."
          columns={[
            { key: "disp", label: "Display Name", primary: true, render: (b) => b.displayName },
            { key: "bank", label: "Bank", render: (b) => b.bankName },
            { key: "mask", label: "Account #", render: (b) => <code>{b.accountNumberMasked}</code> },
            { key: "open", label: "Opening Balance", render: (b) => `₹${Number(b.openingBalanceInr).toLocaleString("en-IN")}` },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Bank Reconciliations ({reconciliations.length})</h3>
        <ResponsiveTable<any>
          rows={reconciliations}
          rowKey={(r) => r.id}
          emptyMessage="No bank reconciliations yet."
          columns={[
            { key: "acc", label: "Bank Account", primary: true, render: (r) => r.bankAccount?.displayName ?? "—" },
            { key: "stmt", label: "Statement Bal", render: (r) => `₹${Number(r.statementBalanceInr).toLocaleString("en-IN")}` },
            { key: "book", label: "Book Bal", render: (r) => `₹${Number(r.bookBalanceInr).toLocaleString("en-IN")}` },
            { key: "var", label: "Variance", render: (r) => `₹${Number(r.varianceInr).toLocaleString("en-IN")}` },
            { key: "st", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
            {
              key: "act",
              label: "Action",
              render: (r) =>
                r.status !== "APPROVED" ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/finance/reconciliations/${r.id}/approve`, { method: "POST", token, tenantId }).then(() => undefined),
                        "Reconciliation approved"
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

      {bankModal && (
        <Modal title="Add Bank Account" onClose={() => setBankModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/finance/bank-accounts", {
                  method: "POST",
                  token,
                  tenantId,
                  body: { ...bankForm, openingBalanceInr: Number(bankForm.openingBalanceInr) },
                });
                setBankModal(false);
              }, "Bank account added");
            }}
          >
            <input className="input" placeholder="Display Name" value={bankForm.displayName} onChange={(e) => setBankForm({ ...bankForm, displayName: e.target.value })} required />
            <input className="input" placeholder="Bank Name" value={bankForm.bankName} onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} required />
            <input className="input" placeholder="Account Number (stored encrypted)" value={bankForm.accountNumber} onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })} required />
            <input className="input" placeholder="IFSC Code" value={bankForm.ifscCode} onChange={(e) => setBankForm({ ...bankForm, ifscCode: e.target.value })} />
            <input className="input" type="number" placeholder="Opening Balance (INR)" value={bankForm.openingBalanceInr} onChange={(e) => setBankForm({ ...bankForm, openingBalanceInr: Number(e.target.value) })} />
            <button type="submit" className="btn btn-primary">Save Bank Account</button>
          </form>
        </Modal>
      )}

      {stmtModal && (
        <Modal title="Import Bank Statement" onClose={() => setStmtModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/finance/bank-statements/import", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    bankAccountId: stmtForm.bankAccountId,
                    sourceFileName: stmtForm.sourceFileName,
                    periodFrom: stmtForm.periodFrom,
                    periodTo: stmtForm.periodTo,
                    openingBalanceInr: Number(stmtForm.openingBalanceInr),
                    closingBalanceInr: Number(stmtForm.closingBalanceInr),
                    lines: [
                      {
                        txDate: stmtForm.periodTo,
                        description: stmtForm.description,
                        creditInr: Number(stmtForm.creditInr),
                        debitInr: Number(stmtForm.debitInr),
                      },
                    ],
                  },
                });
                setStmtModal(false);
              }, "Statement imported & reconciliation draft created");
            }}
          >
            <select className="input" value={stmtForm.bankAccountId} onChange={(e) => setStmtForm({ ...stmtForm, bankAccountId: e.target.value })} required>
              <option value="">Select Bank Account</option>
              {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.displayName} ({b.accountNumberMasked})</option>)}
            </select>
            <input className="input" placeholder="Statement File Name" value={stmtForm.sourceFileName} onChange={(e) => setStmtForm({ ...stmtForm, sourceFileName: e.target.value })} required />
            <input className="input" type="number" placeholder="Closing Balance (INR)" value={stmtForm.closingBalanceInr} onChange={(e) => setStmtForm({ ...stmtForm, closingBalanceInr: Number(e.target.value) })} required />
            <input className="input" placeholder="Transaction Description" value={stmtForm.description} onChange={(e) => setStmtForm({ ...stmtForm, description: e.target.value })} required />
            <input className="input" type="number" placeholder="Credit (INR)" value={stmtForm.creditInr} onChange={(e) => setStmtForm({ ...stmtForm, creditInr: Number(e.target.value) })} />
            <button type="submit" className="btn btn-primary">Import Statement</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
