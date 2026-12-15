"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Download,
  Globe,
  Layers,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { KycDocumentType, ORGANISATION_TYPE_CATALOGUE } from "@facility360/shared-types";
import { apiRequest } from "../lib/api";
import { uploadMedia } from "../lib/media";
import { useSession } from "../lib/session";

interface AddressJson {
  line1?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

interface OrgFullDetails {
  id: string;
  name: string;
  displayName: string | null;
  legalName: string | null;
  slug: string;
  orgType: string;
  businessType: string | null;
  registrationNumber: string | null;
  gstin: string | null;
  pan: string | null;
  registeredAddressJson: AddressJson | null;
  operationalAddressJson: AddressJson | null;
  officialEmail: string | null;
  officialPhone: string | null;
  website: string | null;
  contactPersonName: string | null;
  description: string | null;
  expectedPropertyCount: number | null;
  expectedUserCount: number | null;
  defaultLocale: string;
  defaultCurrency: string;
  defaultTimezone: string;
  dateFormat: string;
  timeFormat: string;
  numberFormat: string;
  brandingJson: {
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    portalTitle?: string;
    supportEmail?: string;
  } | null;
  status: string;
  kycStatus: string;
}

export function OrgProfileBrandingTab() {
  const { token, tenantId, refreshMe, switchTenant } = useSession();
  const [org, setOrg] = useState<OrgFullDetails | null>(null);
  const [settings, setSettings] = useState<Array<{ id: string; key: string; valueJson: unknown }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    displayName: "",
    legalName: "",
    slug: "",
    businessType: "",
    registrationNumber: "",
    gstin: "",
    pan: "",
    officialEmail: "",
    officialPhone: "",
    website: "",
    contactPersonName: "",
    description: "",
    regLine1: "",
    regCity: "",
    regState: "",
    regCountry: "India",
    regPostalCode: "",
    defaultLocale: "en-IN",
    defaultCurrency: "INR",
    defaultTimezone: "Asia/Kolkata",
    dateFormat: "DD/MM/YYYY",
    timeFormat: "24h" as "12h" | "24h",
    numberFormat: "en-IN",
    primaryColor: "#2563eb",
    secondaryColor: "#0f172a",
    portalTitle: "",
    supportEmail: "",
  });

  const [newSettingKey, setNewSettingKey] = useState("");
  const [newSettingVal, setNewSettingVal] = useState("");
  const [closureReason, setClosureReason] = useState("");
  const [newOrgForm, setNewOrgForm] = useState({
    organisationName: "",
    slug: "",
    orgType: "FM_COMPANY",
  });

  const load = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const [orgData, settingsData] = await Promise.all([
        apiRequest<OrgFullDetails>("/organisations/current", { token, tenantId }),
        apiRequest<Array<{ id: string; key: string; valueJson: unknown }>>("/organisations/settings", {
          token,
          tenantId,
        }),
      ]);
      setOrg(orgData);
      setSettings(settingsData);
      setForm({
        name: orgData.name ?? "",
        displayName: orgData.displayName ?? "",
        legalName: orgData.legalName ?? "",
        slug: orgData.slug ?? "",
        businessType: orgData.businessType ?? "",
        registrationNumber: orgData.registrationNumber ?? "",
        gstin: orgData.gstin ?? "",
        pan: orgData.pan ?? "",
        officialEmail: orgData.officialEmail ?? "",
        officialPhone: orgData.officialPhone ?? "",
        website: orgData.website ?? "",
        contactPersonName: orgData.contactPersonName ?? "",
        description: orgData.description ?? "",
        regLine1: orgData.registeredAddressJson?.line1 ?? "",
        regCity: orgData.registeredAddressJson?.city ?? "",
        regState: orgData.registeredAddressJson?.state ?? "",
        regCountry: orgData.registeredAddressJson?.country ?? "India",
        regPostalCode: orgData.registeredAddressJson?.postalCode ?? "",
        defaultLocale: orgData.defaultLocale ?? "en-IN",
        defaultCurrency: orgData.defaultCurrency ?? "INR",
        defaultTimezone: orgData.defaultTimezone ?? "Asia/Kolkata",
        dateFormat: orgData.dateFormat ?? "DD/MM/YYYY",
        timeFormat: (orgData.timeFormat === "12h" ? "12h" : "24h"),
        numberFormat: orgData.numberFormat ?? "en-IN",
        primaryColor: orgData.brandingJson?.primaryColor ?? "#2563eb",
        secondaryColor: orgData.brandingJson?.secondaryColor ?? "#0f172a",
        portalTitle: orgData.brandingJson?.portalTitle ?? "",
        supportEmail: orgData.brandingJson?.supportEmail ?? "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load organisation settings");
    }
  };

  useEffect(() => {
    void load();
  }, [token, tenantId]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const registeredAddress =
        form.regLine1.trim() && form.regCity.trim() && form.regState.trim() && form.regPostalCode.trim()
          ? {
              line1: form.regLine1.trim(),
              city: form.regCity.trim(),
              state: form.regState.trim(),
              country: form.regCountry.trim() || "India",
              postalCode: form.regPostalCode.trim(),
            }
          : undefined;

      await apiRequest("/organisations/current", {
        method: "PATCH",
        token,
        tenantId,
        body: {
          name: form.name.trim(),
          displayName: form.displayName.trim() || undefined,
          legalName: form.legalName.trim() || undefined,
          slug: form.slug.trim().toLowerCase(),
          businessType: form.businessType.trim() || undefined,
          registrationNumber: form.registrationNumber.trim() || undefined,
          gstin: form.gstin.trim() || undefined,
          pan: form.pan.trim().toUpperCase() || undefined,
          registeredAddress,
          officialEmail: form.officialEmail.trim() || undefined,
          officialPhone: form.officialPhone.trim() || undefined,
          website: form.website.trim() || undefined,
          contactPersonName: form.contactPersonName.trim() || undefined,
          description: form.description.trim() || undefined,
          defaultLocale: form.defaultLocale,
          defaultCurrency: form.defaultCurrency,
          defaultTimezone: form.defaultTimezone,
          dateFormat: form.dateFormat,
          timeFormat: form.timeFormat,
          numberFormat: form.numberFormat,
          branding: {
            primaryColor: form.primaryColor,
            secondaryColor: form.secondaryColor,
            portalTitle: form.portalTitle.trim() || undefined,
            supportEmail: form.supportEmail.trim() || undefined,
          },
        },
      });
      await refreshMe();
      await load();
      setNotice("Organisation profile, regional defaults & white-label branding updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !newSettingKey.trim()) return;
    setError(null);
    try {
      let parsed: unknown = newSettingVal;
      try {
        parsed = JSON.parse(newSettingVal);
      } catch {
        parsed = newSettingVal;
      }
      await apiRequest("/organisations/settings", {
        method: "PUT",
        token,
        tenantId,
        body: { key: newSettingKey.trim(), value: parsed },
      });
      setNewSettingKey("");
      setNewSettingVal("");
      setNotice("Organisation configuration setting saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save setting");
    }
  };

  const handleExportData = async () => {
    if (!token || !tenantId) return;
    try {
      const snapshot = await apiRequest<Record<string, unknown>>("/organisations/current/export", {
        token,
        tenantId,
      });
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${org?.slug || "organisation"}-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice("Organisation export downloaded & audited.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  };

  const handleRequestClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !closureReason.trim()) return;
    setError(null);
    try {
      await apiRequest("/organisations/current/closure-request", {
        method: "POST",
        token,
        tenantId,
        body: { reason: closureReason.trim(), retentionDays: 90 },
      });
      setClosureReason("");
      await refreshMe();
      await load();
      setNotice("Controlled closure request logged with 90-day data retention.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Closure request failed");
    }
  };

  const handleCreateSecondOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const created = await apiRequest<{ id: string; name: string }>("/organisations/create", {
        method: "POST",
        token,
        tenantId,
        body: newOrgForm,
      });
      setNewOrgForm({ organisationName: "", slug: "", orgType: "FM_COMPANY" });
      await switchTenant(created.id);
      setNotice(`Created and switched to ${created.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create additional organisation");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <form className="card" onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}><Palette size={16} /> Profile, Branding &amp; Regional Settings</h3>
          {org && <span className="badge badge-trial">{org.orgType} • {org.status}</span>}
        </div>

        <div className="grid-3">
          <div>
            <label className="label">Organisation Name</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className="label">Display Name</label>
            <input className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </div>
          <div>
            <label className="label">Subdomain Slug</label>
            <input className="input" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required />
          </div>
          <div>
            <label className="label">Legal Name</label>
            <input className="input" value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
          </div>
          <div>
            <label className="label">GSTIN</label>
            <input className="input" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          </div>
          <div>
            <label className="label">PAN</label>
            <input className="input" value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })} />
          </div>
          <div>
            <label className="label">Official Email</label>
            <input className="input" type="email" value={form.officialEmail} onChange={(e) => setForm({ ...form, officialEmail: e.target.value })} />
          </div>
          <div>
            <label className="label">Official Phone</label>
            <input className="input" value={form.officialPhone} onChange={(e) => setForm({ ...form, officialPhone: e.target.value })} />
          </div>
          <div>
            <label className="label">Website</label>
            <input className="input" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </div>
        </div>

        <div className="grid-4">
          <div>
            <label className="label">Default Currency</label>
            <select className="select" value={form.defaultCurrency} onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value })}>
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="AED">AED (د.إ)</option>
              <option value="SGD">SGD (S$)</option>
            </select>
          </div>
          <div>
            <label className="label">Default Locale</label>
            <select className="select" value={form.defaultLocale} onChange={(e) => setForm({ ...form, defaultLocale: e.target.value })}>
              <option value="en-IN">en-IN</option>
              <option value="hi-IN">hi-IN</option>
              <option value="en-US">en-US</option>
            </select>
          </div>
          <div>
            <label className="label">Timezone</label>
            <select className="select" value={form.defaultTimezone} onChange={(e) => setForm({ ...form, defaultTimezone: e.target.value })}>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
          <div>
            <label className="label">Date / Time Format</label>
            <div style={{ display: "flex", gap: 6 }}>
              <input className="input" value={form.dateFormat} onChange={(e) => setForm({ ...form, dateFormat: e.target.value })} />
              <select className="select" value={form.timeFormat} onChange={(e) => setForm({ ...form, timeFormat: e.target.value as "12h" | "24h" })}>
                <option value="24h">24h</option>
                <option value="12h">12h</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid-4" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
          <div>
            <label className="label">Primary Brand Color</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="color" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} />
              <input className="input" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Portal Title</label>
            <input className="input" value={form.portalTitle} onChange={(e) => setForm({ ...form, portalTitle: e.target.value })} placeholder="Customer Operations Portal" />
          </div>
          <div>
            <label className="label">Support Email</label>
            <input className="input" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} placeholder="helpdesk@company.com" />
          </div>
          <div>
            <label className="label">Reg. Address City</label>
            <input className="input" value={form.regCity} onChange={(e) => setForm({ ...form, regCity: e.target.value })} placeholder="Mumbai" />
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Profile & Branding"}
          </button>
        </div>
      </form>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Configuration Settings Key/Value</h3>
          <form onSubmit={handleSaveSetting} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input className="input" placeholder="key (e.g. approval.threshold)" value={newSettingKey} onChange={(e) => setNewSettingKey(e.target.value)} required />
            <input className="input" placeholder="value or JSON" value={newSettingVal} onChange={(e) => setNewSettingVal(e.target.value)} required />
            <button type="submit" className="btn btn-sm btn-primary">Save</button>
          </form>
          {settings.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No custom organisation settings configured.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
              {settings.map((s) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: 8 }}>
                  <code>{s.key}</code>
                  <span>{JSON.stringify(s.valueJson)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0 }}>Create Another Organisation</h3>
          <p style={{ fontSize: 12, color: "var(--text-muted)", margin: 0 }}>
            Add another independent organisation under your user identity and switch seamlessly.
          </p>
          <form onSubmit={handleCreateSecondOrg} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <input
              className="input"
              placeholder="New Organisation Name"
              value={newOrgForm.organisationName}
              onChange={(e) => setNewOrgForm({ ...newOrgForm, organisationName: e.target.value })}
              required
            />
            <div className="grid-2">
              <input
                className="input"
                placeholder="new-org-slug"
                value={newOrgForm.slug}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, slug: e.target.value.toLowerCase() })}
                required
              />
              <select
                className="select"
                value={newOrgForm.orgType}
                onChange={(e) => setNewOrgForm({ ...newOrgForm, orgType: e.target.value })}
              >
                {ORGANISATION_TYPE_CATALOGUE.map((t) => (
                  <option key={t.code} value={t.code}>{t.label}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={14} /> Create &amp; Switch Workspace
            </button>
          </form>
        </div>
      </div>

      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ margin: "0 0 4px" }}>Data Export &amp; Controlled Closure</h3>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Export tenant records as JSON or submit a controlled closure request with 90-day retention (never hard-deleted immediately).
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn-sm" onClick={handleExportData}>
            <Download size={14} /> Export Org Snapshot
          </button>
          <form onSubmit={handleRequestClosure} style={{ display: "flex", gap: 6 }}>
            <input
              className="input"
              style={{ width: 220 }}
              placeholder="Closure reason (min 5 chars)"
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
            />
            <button type="submit" className="btn btn-sm btn-danger">Request Closure</button>
          </form>
        </div>
      </div>
    </div>
  );
}

interface HierarchyResponse {
  businessUnits: Array<{
    id: string;
    name: string;
    code: string;
    description: string | null;
    isActive: boolean;
    _count: { branches: number; orgDepartments: number; properties: number; employees: number };
  }>;
  branches: Array<{
    id: string;
    name: string;
    code: string;
    city: string | null;
    state: string | null;
    isHeadquarters: boolean;
    businessUnit: { id: string; name: string; code: string } | null;
    _count: { orgDepartments: number; properties: number; employees: number };
  }>;
  departments: Array<{
    id: string;
    name: string;
    code: string;
    businessUnit: { id: string; name: string; code: string } | null;
    branch: { id: string; name: string; code: string } | null;
    _count: { employees: number };
  }>;
  portfolios: Array<{
    id: string;
    name: string;
    code: string | null;
    region: string | null;
    _count: { properties: number };
  }>;
  properties: Array<{
    id: string;
    name: string;
    code: string;
    category: string;
    city: string;
    businessUnitId: string | null;
    branchId: string | null;
    portfolioId: string | null;
  }>;
}

export function OrgHierarchyTab() {
  const { token, tenantId } = useSession();
  const [data, setData] = useState<HierarchyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [buForm, setBuForm] = useState({ name: "", code: "", description: "" });
  const [branchForm, setBranchForm] = useState({
    name: "",
    code: "",
    businessUnitId: "",
    city: "",
    state: "",
    isHeadquarters: false,
  });
  const [deptForm, setDeptForm] = useState({
    name: "",
    code: "",
    businessUnitId: "",
    branchId: "",
  });
  const [pfForm, setPfForm] = useState({ name: "", code: "", region: "" });

  const load = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const res = await apiRequest<HierarchyResponse>("/organisations/hierarchy", { token, tenantId });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load organisation hierarchy");
    }
  };

  useEffect(() => {
    void load();
  }, [token, tenantId]);

  const handleCreate = async (url: string, body: Record<string, unknown>, label: string, reset: () => void) => {
    if (!token || !tenantId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(url, { method: "POST", token, tenantId, body });
      reset();
      setNotice(`${label} created.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to create ${label}`);
    }
  };

  const handleDelete = async (url: string, label: string) => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      await apiRequest(url, { method: "DELETE", token, tenantId });
      setNotice(`${label} archived.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Delete failed`);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div className="grid-2">
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate("/organisations/hierarchy/business-units", buForm, "Business Unit", () =>
              setBuForm({ name: "", code: "", description: "" })
            );
          }}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <h3 style={{ margin: 0 }}><Layers size={15} /> Business Units</h3>
          <div className="grid-2">
            <input className="input" placeholder="Unit Name" value={buForm.name} onChange={(e) => setBuForm({ ...buForm, name: e.target.value })} required />
            <input className="input" placeholder="Code (e.g. IFM-SOUTH)" value={buForm.code} onChange={(e) => setBuForm({ ...buForm, code: e.target.value })} required />
          </div>
          <input className="input" placeholder="Description" value={buForm.description} onChange={(e) => setBuForm({ ...buForm, description: e.target.value })} />
          <button type="submit" className="btn btn-sm btn-primary"><Plus size={13} /> Add Business Unit</button>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {data?.businessUnits.map((bu) => (
              <div key={bu.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                <div>
                  <strong>{bu.name}</strong> (<code>{bu.code}</code>)
                  <div style={{ color: "var(--text-muted)" }}>
                    {bu._count.branches} branches • {bu._count.orgDepartments} depts • {bu._count.properties} properties
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => handleDelete(`/organisations/hierarchy/business-units/${bu.id}`, bu.name)}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </form>

        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate(
              "/organisations/hierarchy/branches",
              { ...branchForm, businessUnitId: branchForm.businessUnitId || undefined },
              "Branch",
              () => setBranchForm({ name: "", code: "", businessUnitId: "", city: "", state: "", isHeadquarters: false })
            );
          }}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <h3 style={{ margin: 0 }}><Building2 size={15} /> Branches &amp; Regional Offices</h3>
          <div className="grid-2">
            <input className="input" placeholder="Branch Name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required />
            <input className="input" placeholder="Code (e.g. BLR-RO)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} required />
            <select className="select" value={branchForm.businessUnitId} onChange={(e) => setBranchForm({ ...branchForm, businessUnitId: e.target.value })}>
              <option value="">All Business Units</option>
              {data?.businessUnits.map((bu) => <option key={bu.id} value={bu.id}>{bu.name}</option>)}
            </select>
            <input className="input" placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} />
          </div>
          <label style={{ fontSize: 12, display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={branchForm.isHeadquarters} onChange={(e) => setBranchForm({ ...branchForm, isHeadquarters: e.target.checked })} />
            Mark as Organisation HQ
          </label>
          <button type="submit" className="btn btn-sm btn-primary"><Plus size={13} /> Add Branch</button>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {data?.branches.map((br) => (
              <div key={br.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                <div>
                  <strong>{br.name}</strong> (<code>{br.code}</code>) {br.isHeadquarters ? <span className="badge badge-active">HQ</span> : null}
                  <div style={{ color: "var(--text-muted)" }}>
                    {br.businessUnit ? `${br.businessUnit.name} • ` : ""}{br.city || "—"} • {br._count.properties} sites
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => handleDelete(`/organisations/hierarchy/branches/${br.id}`, br.name)}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </form>
      </div>

      <div className="grid-2">
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate(
              "/organisations/hierarchy/departments",
              {
                ...deptForm,
                businessUnitId: deptForm.businessUnitId || undefined,
                branchId: deptForm.branchId || undefined,
              },
              "Department",
              () => setDeptForm({ name: "", code: "", businessUnitId: "", branchId: "" })
            );
          }}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <h3 style={{ margin: 0 }}>Functional Departments</h3>
          <div className="grid-2">
            <input className="input" placeholder="Department Name" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} required />
            <input className="input" placeholder="Code (e.g. MAINT)" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} required />
            <select className="select" value={deptForm.businessUnitId} onChange={(e) => setDeptForm({ ...deptForm, businessUnitId: e.target.value })}>
              <option value="">All BUs</option>
              {data?.businessUnits.map((bu) => <option key={bu.id} value={bu.id}>{bu.name}</option>)}
            </select>
            <select className="select" value={deptForm.branchId} onChange={(e) => setDeptForm({ ...deptForm, branchId: e.target.value })}>
              <option value="">All Branches</option>
              {data?.branches.map((br) => <option key={br.id} value={br.id}>{br.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-sm btn-primary"><Plus size={13} /> Add Department</button>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {data?.departments.map((d) => (
              <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                <div>
                  <strong>{d.name}</strong> (<code>{d.code}</code>)
                  <div style={{ color: "var(--text-muted)" }}>
                    {d.businessUnit?.name || "Org-Wide"}{d.branch ? ` / ${d.branch.name}` : ""}
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => handleDelete(`/organisations/hierarchy/departments/${d.id}`, d.name)}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </form>

        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate("/organisations/hierarchy/portfolios", pfForm, "Portfolio", () =>
              setPfForm({ name: "", code: "", region: "" })
            );
          }}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          <h3 style={{ margin: 0 }}>Property Portfolios</h3>
          <div className="grid-3">
            <input className="input" placeholder="Portfolio Name" value={pfForm.name} onChange={(e) => setPfForm({ ...pfForm, name: e.target.value })} required />
            <input className="input" placeholder="Code" value={pfForm.code} onChange={(e) => setPfForm({ ...pfForm, code: e.target.value })} />
            <input className="input" placeholder="Region" value={pfForm.region} onChange={(e) => setPfForm({ ...pfForm, region: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-sm btn-primary"><Plus size={13} /> Add Portfolio</button>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {data?.portfolios.map((pf) => (
              <div key={pf.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                <div>
                  <strong>{pf.name}</strong> {pf.code ? <code>{pf.code}</code> : null}
                  <div style={{ color: "var(--text-muted)" }}>
                    {pf.region || "Global"} • {pf._count.properties} properties
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => handleDelete(`/organisations/hierarchy/portfolios/${pf.id}`, pf.name)}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

interface TenantDomainRow {
  id: string;
  domain: string;
  domainType: string;
  verificationStatus: string;
  dnsRecordName: string | null;
  dnsRecordHint: string | null;
  lastError: string | null;
  sslStatus: string;
  isPrimary: boolean;
}

export function OrgDomainsKycTab() {
  const { token, tenantId } = useSession();
  const [domains, setDomains] = useState<TenantDomainRow[]>([]);
  const [kycDocs, setKycDocs] = useState<Array<{ id: string; docType: string; title: string; fileName: string; status: string; reviewNotes: string | null }>>([]);
  const [newDomain, setNewDomain] = useState("");
  const [createdChallenge, setCreatedChallenge] = useState<{ type: string; name: string; value: string } | null>(null);
  const [docType, setDocType] = useState<string>(KycDocumentType.CERTIFICATE_OF_INCORPORATION);
  const [docTitle, setDocTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const [domList, docs] = await Promise.all([
        apiRequest<TenantDomainRow[]>("/organisations/domains", { token, tenantId }),
        apiRequest<Array<{ id: string; docType: string; title: string; fileName: string; status: string; reviewNotes: string | null }>>("/organisations/kyc-documents", { token, tenantId }),
      ]);
      setDomains(domList);
      setKycDocs(docs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load domains & KYC vault");
    }
  };

  useEffect(() => {
    void load();
  }, [token, tenantId]);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        domain: TenantDomainRow;
        dnsChallenge: { type: string; name: string; value: string };
      }>("/organisations/domains", {
        method: "POST",
        token,
        tenantId,
        body: { domain: newDomain.trim() },
      });
      setCreatedChallenge(res.dnsChallenge);
      setNewDomain("");
      setNotice("Custom domain added. Publish the DNS TXT challenge record below to verify ownership.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register domain");
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    if (!token || !tenantId) return;
    setBusyId(domainId);
    setError(null);
    try {
      const res = await apiRequest<TenantDomainRow>(`/organisations/domains/${domainId}/verify`, {
        method: "POST",
        token,
        tenantId,
      });
      setNotice(
        res.verificationStatus === "ACTIVE"
          ? `Verified and activated ${res.domain}.`
          : `Verification check completed: status=${res.verificationStatus}, ssl=${res.sslStatus}${res.lastError ? ` — ${res.lastError}` : ""}`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "DNS check failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !docFile) return;
    setError(null);
    setBusyId("kyc-upload");
    try {
      const uploaded = await uploadMedia(
        docFile,
        { token, tenantId },
        { category: "ORG_KYC_DOCUMENT", entityType: "organisation_kyc_documents", entityId: tenantId }
      );
      await apiRequest("/organisations/kyc-documents", {
        method: "POST",
        token,
        tenantId,
        body: {
          docType,
          title: docTitle.trim() || docFile.name,
          mediaAttachmentId: uploaded.mediaAttachmentId,
          objectKey: uploaded.objectKey,
          fileName: docFile.name,
          mimeType: docFile.type || "application/pdf",
          sizeBytes: docFile.size,
        },
      });
      setDocTitle("");
      setDocFile(null);
      setNotice("KYC document verified and attached.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "KYC upload failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}><Globe size={16} /> Subdomains &amp; Custom Domains</h3>
        <form onSubmit={handleAddDomain} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            className="input"
            placeholder="portal.customer-company.com"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Add Custom Domain</button>
        </form>

        {createdChallenge && (
          <div className="card" style={{ background: "var(--bg)", marginBottom: 12, fontSize: 12 }}>
            <strong>One-Time DNS TXT Challenge (save now — stored hashed in DB):</strong>
            <div>Type: <code>{createdChallenge.type}</code></div>
            <div>Name: <code>{createdChallenge.name}</code></div>
            <div>Value: <code>{createdChallenge.value}</code></div>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {domains.map((d) => (
            <div key={d.id} className="card" style={{ padding: 10, background: "var(--bg)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong>{d.domain}</strong>{" "}
                  <span className="badge">{d.domainType}</span>{" "}
                  {d.isPrimary && <span className="badge badge-active">Primary</span>}
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    Status: <strong>{d.verificationStatus}</strong> • SSL: {d.sslStatus}
                    {d.dnsRecordName ? ` • TXT: ${d.dnsRecordName} (${d.dnsRecordHint})` : ""}
                  </div>
                  {d.lastError && <div style={{ fontSize: 11, color: "var(--warning)", marginTop: 4 }}>{d.lastError}</div>}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {d.domainType === "CUSTOM_DOMAIN" && (
                    <button type="button" className="btn btn-sm" disabled={busyId === d.id} onClick={() => handleVerifyDomain(d.id)}>
                      <RefreshCw size={12} /> Verify DNS
                    </button>
                  )}
                  {d.verificationStatus === "ACTIVE" && !d.isPrimary && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => apiRequest(`/organisations/domains/${d.id}/primary`, { method: "PATCH", token, tenantId }).then(load).catch((err) => setError(err.message))}
                    >
                      <CheckCircle2 size={12} /> Set Primary
                    </button>
                  )}
                  {d.domainType === "CUSTOM_DOMAIN" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => apiRequest(`/organisations/domains/${d.id}`, { method: "DELETE", token, tenantId }).then(load).catch((err) => setError(err.message))}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid-2">
        <form className="card" onSubmit={handleUploadKyc} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 style={{ margin: 0 }}><Upload size={15} /> Upload KYC Verification Document</h3>
          <select className="select" value={docType} onChange={(e) => setDocType(e.target.value)}>
            {Object.values(KycDocumentType).map((dt) => (
              <option key={dt} value={dt}>{dt.replace(/_/g, " ")}</option>
            ))}
          </select>
          <input className="input" placeholder="Document Title" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} />
          <input className="input" type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} required />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busyId === "kyc-upload" || !docFile}>
            {busyId === "kyc-upload" ? "Uploading..." : "Upload KYC Document"}
          </button>
        </form>

        <div className="card">
          <h3 style={{ marginTop: 0 }}><ShieldCheck size={15} /> Organisation KYC Vault</h3>
          {kycDocs.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No KYC documents uploaded yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {kycDocs.map((doc) => (
                <div key={doc.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                  <div>
                    <strong>{doc.title}</strong> ({doc.docType})
                    <div style={{ color: "var(--text-muted)" }}>{doc.fileName}</div>
                  </div>
                  <span className={`badge ${doc.status === "APPROVED" ? "badge-active" : "badge-trial"}`}>{doc.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
