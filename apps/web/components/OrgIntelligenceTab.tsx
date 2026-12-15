"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Bot, Cpu, Gauge, Lock, ShieldCheck } from "lucide-react";
import { apiRequest } from "../lib/api";
import { DpdpAdminPanel } from "./DpdpAdminPanel";
import { UtilityReadingsChart } from "./charts";
import { ResponsiveTable } from "./ui";

interface PropertyOption {
  id: string;
  name: string;
  code: string;
}

interface UtilityReadingRow {
  id: string;
  meterCode: string;
  utilityType: string;
  readingValue: string | number;
  unit: string;
  source: string;
  isAnomaly: boolean;
  anomalyNote: string | null;
  recordedAt: string;
  property: { name: string; code: string };
}

interface IntegrationRow {
  id: string;
  providerKey: string;
  displayName: string;
  endpointUrl: string | null;
  apiKeyHint: string | null;
  isEnabled: boolean;
  status: string;
  logs: Array<{ id: string; status: string; summary: string; createdAt: string }>;
}

interface AiInsightLog {
  id: string;
  question: string;
  answerSummary: string;
  financeRedacted: boolean;
  createdAt: string;
}

interface AiResponse {
  insightId: string;
  question: string;
  advisoryDisclaimer: string;
  financeRedacted: boolean;
  verifiedRecords: {
    openComplaints: number;
    topComplaintCategories: Array<{ category: string; count: number }>;
    overdueWorkOrders: Array<{ id: string; woNumber: string; title: string }>;
    upcomingPmSchedules: Array<{ id: string; title: string; nextDueAt: string }>;
    utilityAnomalies: Array<{ id: string; meterCode: string; readingValue: string | number; unit: string }>;
    lowStockCount: number | null;
    financialSummary: { recognisedRevenueInr: number; recordedExpensesInr: number } | null;
  };
  estimatesAndRecommendations: string[];
}

export function OrgIntelligenceTab({
  token,
  tenantId,
  properties,
  onNotice,
  onError,
}: {
  token: string;
  tenantId: string;
  properties: PropertyOption[];
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [question, setQuestion] = useState("Summarise open complaints, SLA risks, utility anomalies & financial health.");
  const [aiResult, setAiResult] = useState<AiResponse | null>(null);
  const [readings, setReadings] = useState<UtilityReadingRow[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationRow[]>([]);
  const [dpdpExportPreview, setDpdpExportPreview] = useState<string | null>(null);
  const [insightHistory, setInsightHistory] = useState<AiInsightLog[]>([]);

  const [meterForm, setMeterForm] = useState({
    propertyId: properties[0]?.id ?? "",
    meterCode: "MTR-APEX-ELEC-01",
    utilityType: "ELECTRICITY" as "ELECTRICITY" | "WATER" | "DIESEL" | "SOLAR",
    readingValue: 4310,
    unit: "KWH" as "KWH" | "KL" | "LITRES",
    source: "SMART_METER_IOT" as "MANUAL" | "SMART_METER_IOT",
  });

  const [intForm, setIntForm] = useState({
    providerKey: "WHATSAPP_CLOUD" as "SMART_METER_MQTT" | "RAZORPAY" | "WHATSAPP_CLOUD" | "BIOMETRIC_DEVICE",
    displayName: "WhatsApp Business Cloud API",
    endpointUrl: "https://graph.facebook.com/v20.0",
    apiKeyHint: "****88f1",
    isEnabled: true,
  });

  const loadData = async () => {
    if (!token || !tenantId) return;
    const [rRes, iRes, hRes] = await Promise.all([
      apiRequest<UtilityReadingRow[]>("/enterprise/utilities/readings", { token, tenantId }).catch(() => []),
      apiRequest<IntegrationRow[]>("/enterprise/integrations", { token, tenantId }).catch(() => []),
      apiRequest<AiInsightLog[]>("/enterprise/ai/insights", { token, tenantId }).catch(() => []),
    ]);
    setReadings(rRes);
    setIntegrations(iRes);
    setInsightHistory(hRes);
    if (!meterForm.propertyId && properties[0]) {
      setMeterForm((m) => ({ ...m, propertyId: properties[0].id }));
    }
  };

  useEffect(() => {
    void loadData();
  }, [token, tenantId, properties.length]);

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    onError("");
    onNotice("");
    try {
      const res = await apiRequest<AiResponse>("/enterprise/ai/ask", {
        method: "POST",
        token,
        tenantId,
        body: { question },
      });
      setAiResult(res);
      setInsightHistory((prev) => [
        {
          id: res.insightId,
          question: res.question,
          answerSummary: res.estimatesAndRecommendations.join(" "),
          financeRedacted: res.financeRedacted,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "AI query failed");
    }
  };

  const handleRecordReading = async (e: React.FormEvent) => {
    e.preventDefault();
    onError("");
    try {
      const created = await apiRequest<UtilityReadingRow>("/enterprise/utilities/readings", {
        method: "POST",
        token,
        tenantId,
        body: { ...meterForm, readingValue: Number(meterForm.readingValue) },
      });
      onNotice(
        created.isAnomaly
          ? `Recorded reading — ANOMALY FLAGGED: ${created.anomalyNote}`
          : `Utility reading recorded for ${created.meterCode}.`
      );
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to record meter reading");
    }
  };

  const handleSaveIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    onError("");
    try {
      await apiRequest("/enterprise/integrations", {
        method: "PUT",
        token,
        tenantId,
        body: {
          ...intForm,
          endpointUrl: intForm.endpointUrl || undefined,
          apiKeyHint: intForm.apiKeyHint || undefined,
        },
      });
      onNotice(`Integration ${intForm.providerKey} saved.`);
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save integration");
    }
  };

  const handleExportMyData = async () => {
    onError("");
    try {
      const data = await apiRequest<Record<string, unknown>>("/enterprise/dpdp/export-my-data", {
        method: "POST",
        token,
        tenantId,
      });
      setDpdpExportPreview(JSON.stringify(data, null, 2));
      onNotice("DPDP Personal Data Export generated and audited.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to export personal data");
    }
  };

  return (
    <>
      <div className="card">
        <h3 style={{ marginTop: 0 }}><Bot size={16} style={{ verticalAlign: "middle" }} /> Ask FACILITY360 — AI Operational Intelligence</h3>
        <form onSubmit={handleAskAi} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input className="input" style={{ flex: 1, minWidth: 260 }} required value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button type="submit" className="btn btn-primary">Ask AI</button>
        </form>

        {aiResult && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 12, color: "var(--accent)", display: "flex", alignItems: "center", gap: 6 }}>
              <Lock size={13} /> {aiResult.advisoryDisclaimer}
            </div>
            <div className="grid-kpi">
              <div className="card" style={{ background: "var(--bg)" }}>
                <div className="label">Open Complaints</div>
                <div className="kpi-value">{aiResult.verifiedRecords.openComplaints}</div>
              </div>
              <div className="card" style={{ background: "var(--bg)" }}>
                <div className="label">SLA-Overdue WOs</div>
                <div className="kpi-value">{aiResult.verifiedRecords.overdueWorkOrders.length}</div>
              </div>
              <div className="card" style={{ background: "var(--bg)" }}>
                <div className="label">Utility Spikes</div>
                <div className="kpi-value">{aiResult.verifiedRecords.utilityAnomalies.length}</div>
              </div>
              <div className="card" style={{ background: "var(--bg)" }}>
                <div className="label">Financial Insight</div>
                <div className="kpi-value" style={{ fontSize: 16 }}>
                  {aiResult.verifiedRecords.financialSummary
                    ? `₹${aiResult.verifiedRecords.financialSummary.recognisedRevenueInr.toLocaleString("en-IN")} Rev`
                    : "RBAC Redacted"}
                </div>
              </div>
            </div>

            <div className="card" style={{ background: "var(--bg)" }}>
              <strong>Advisory Estimates &amp; Recommendations</strong>
              <ul style={{ margin: "8px 0 0 18px", padding: 0 }}>
                {aiResult.estimatesAndRecommendations.map((rec, idx) => (
                  <li key={idx} style={{ fontSize: 13, marginBottom: 4 }}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {insightHistory.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}><Bot size={16} style={{ verticalAlign: "middle" }} /> Insight History</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {insightHistory.slice(0, 8).map((h) => (
              <div key={h.id} style={{ padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{h.question}</strong>
                  <span style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                    {new Date(h.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </div>
                <div style={{ color: "var(--text-muted)", marginTop: 4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {h.answerSummary || "Verified snapshot generated."}
                  {h.financeRedacted ? " (Financial metrics redacted per RBAC.)" : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <UtilityReadingsChart readings={readings} />

      <div className="card">
        <h3 style={{ marginTop: 0 }}><Gauge size={16} style={{ verticalAlign: "middle" }} /> Smart Utilities &amp; IoT Anomaly Monitor</h3>
        <form onSubmit={handleRecordReading} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 14 }}>
          <select className="select" required value={meterForm.propertyId} onChange={(e) => setMeterForm({ ...meterForm, propertyId: e.target.value })}>
            <option value="">Select property</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input className="input" required value={meterForm.meterCode} onChange={(e) => setMeterForm({ ...meterForm, meterCode: e.target.value })} />
          <select className="select" value={meterForm.utilityType} onChange={(e) => setMeterForm({ ...meterForm, utilityType: e.target.value as "ELECTRICITY" | "WATER" | "DIESEL" | "SOLAR" })}>
            <option value="ELECTRICITY">ELECTRICITY</option>
            <option value="WATER">WATER</option>
            <option value="DIESEL">DIESEL</option>
            <option value="SOLAR">SOLAR</option>
          </select>
          <input className="input" type="number" step="0.1" required value={meterForm.readingValue} onChange={(e) => setMeterForm({ ...meterForm, readingValue: Number(e.target.value) })} />
          <button type="submit" className="btn btn-sm btn-primary">Ingest Reading</button>
        </form>

        <ResponsiveTable
          rows={readings.slice(0, 8)}
          rowKey={(r) => r.id}
          emptyMessage="No meter readings recorded yet."
          columns={[
            { key: "meter", label: "Meter", primary: true, render: (r) => <span style={{ fontFamily: "monospace" }}>{r.meterCode}</span> },
            { key: "property", label: "Property", render: (r) => r.property.name },
            { key: "type", label: "Type", render: (r) => r.utilityType },
            { key: "value", label: "Value", render: (r) => <strong>{Number(r.readingValue)} {r.unit}</strong> },
            { key: "source", label: "Source", render: (r) => <span className="badge">{r.source}</span> },
            {
              key: "status", label: "Status",
              render: (r) =>
                r.isAnomaly ? (
                  <span className="badge badge-danger"><AlertTriangle size={11} /> ANOMALY</span>
                ) : (
                  <span className="badge badge-active">NORMAL</span>
                ),
            },
          ]}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}><Cpu size={16} style={{ verticalAlign: "middle" }} /> Integrations Hub</h3>
          <form onSubmit={handleSaveIntegration} style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            <select className="select" value={intForm.providerKey} onChange={(e) => setIntForm({ ...intForm, providerKey: e.target.value as typeof intForm.providerKey })}>
              <option value="SMART_METER_MQTT">SMART_METER_MQTT</option>
              <option value="WHATSAPP_CLOUD">WHATSAPP_CLOUD</option>
              <option value="RAZORPAY">RAZORPAY</option>
              <option value="BIOMETRIC_DEVICE">BIOMETRIC_DEVICE</option>
            </select>
            <input className="input" required value={intForm.displayName} onChange={(e) => setIntForm({ ...intForm, displayName: e.target.value })} />
            <input className="input" placeholder="Endpoint URL" value={intForm.endpointUrl} onChange={(e) => setIntForm({ ...intForm, endpointUrl: e.target.value })} />
            <button type="submit" className="btn btn-sm btn-primary">Save Connector</button>
          </form>
          {integrations.map((i) => (
            <div key={i.id} style={{ fontSize: 12, paddingBlock: 4 }}>
              <strong>{i.providerKey}</strong> — {i.displayName} <span className="badge badge-active">{i.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}><ShieldCheck size={16} style={{ verticalAlign: "middle" }} /> Indian DPDP Privacy &amp; Export</h3>
          <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Generate a machine-readable JSON export of your personal profile, consent audit, and property occupancies.
          </p>
          <button type="button" className="btn btn-sm btn-primary" onClick={handleExportMyData}>
            Export My Personal Data (DPDP)
          </button>
          {dpdpExportPreview && (
            <pre style={{ marginTop: 10, padding: 10, background: "var(--bg)", borderRadius: 8, fontSize: 11, maxHeight: 180, overflow: "auto" }}>
              {dpdpExportPreview}
            </pre>
          )}
        </div>
      </div>

      <DpdpAdminPanel token={token} tenantId={tenantId} onNotice={onNotice} onError={onError} />
    </>
  );
}
