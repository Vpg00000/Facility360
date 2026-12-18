"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { ResponsiveTable } from "./ui";

interface PropertyTypeRow {
  id: string;
  code: string;
  name: string;
  category: string;
  description?: string | null;
  isActive: boolean;
}

interface StructureNodeRow {
  id: string;
  parentId?: string | null;
  nodeType: string;
  code: string;
  name: string;
  areaValue?: string | number | null;
  capacity?: number | null;
}

interface SpaceRow {
  id: string;
  spaceCode: string;
  name: string;
  spaceCategory: string;
  spaceType: string;
  areaValue?: string | number | null;
  capacity?: number | null;
}

interface TemplateRow {
  id: string;
  name: string;
  code: string;
  category: string;
  description?: string | null;
}

interface DraftRow {
  id: string;
  stepIndex: number;
  primaryTypeCode?: string | null;
  propertyName?: string | null;
  propertyCode?: string | null;
  status: string;
}

interface ImportJobRow {
  id: string;
  importType: string;
  fileName: string;
  status: string;
  totalRows: number;
  successRows: number;
  errorRows: number;
  createdAt: string;
}

export function PropertyUniversalWorkspace({
  token,
  tenantId,
  propertyId,
  onMutated,
}: {
  token: string;
  tenantId: string;
  propertyId?: string;
  onMutated?: () => void;
}) {
  const [subTab, setSubTab] = useState<
    "types" | "hierarchy" | "spaces" | "templates" | "onboarding" | "import"
  >("hierarchy");

  const [types, setTypes] = useState<PropertyTypeRow[]>([]);
  const [typeSearch, setTypeSearch] = useState("");
  const [nodes, setNodes] = useState<StructureNodeRow[]>([]);
  const [spaces, setSpaces] = useState<SpaceRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [importJobs, setImportJobs] = useState<ImportJobRow[]>([]);
  const [templatePreview, setTemplatePreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [customType, setCustomType] = useState({ code: "", name: "", category: "COMMERCIAL", description: "" });
  const [nodeForm, setNodeForm] = useState({ parentId: "", nodeType: "BUILDING", code: "", name: "", capacity: "" });
  const [moveForm, setMoveForm] = useState({ nodeId: "", newParentId: "" });
  const [spaceForm, setSpaceForm] = useState({
    structureNodeId: "",
    spaceCode: "",
    name: "",
    spaceCategory: "COMMON_SHARED",
    spaceType: "LOBBY",
    capacity: "",
  });
  const [wizard, setWizard] = useState({
    draftId: "",
    stepIndex: 1,
    primaryTypeCode: "APARTMENT_COMPLEX",
    propertyName: "",
    propertyCode: "",
    city: "",
    state: "",
  });
  const [importForm, setImportForm] = useState({
    importType: "STRUCTURES",
    fileName: "import.csv",
    csvContent: "",
    dryRun: true,
  });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    try {
      const [tRes, tplRes, drRes, jobRes] = await Promise.all([
        apiRequest<{ propertyTypes?: PropertyTypeRow[] } | PropertyTypeRow[]>(
          `/properties/universal/types${typeSearch ? `?q=${encodeURIComponent(typeSearch)}` : ""}`,
          { token, tenantId }
        ).catch(() => []),
        apiRequest<TemplateRow[]>("/properties/universal/templates", { token, tenantId }).catch(() => []),
        apiRequest<DraftRow[]>("/properties/universal/onboarding/drafts", { token, tenantId }).catch(() => []),
        apiRequest<ImportJobRow[]>("/properties/universal/import/jobs", { token, tenantId }).catch(() => []),
      ]);
      setTypes(Array.isArray(tRes) ? tRes : (tRes.propertyTypes ?? []));
      setTemplates(tplRes);
      setDrafts(drRes);
      setImportJobs(jobRes);

      if (propertyId) {
        const [hRes, sRes] = await Promise.all([
          apiRequest<{ nodes?: StructureNodeRow[]; structureNodes?: StructureNodeRow[] } | StructureNodeRow[]>(
            `/properties/universal/${propertyId}/hierarchy`,
            { token, tenantId }
          ).catch(() => []),
          apiRequest<SpaceRow[]>(`/properties/universal/${propertyId}/spaces`, { token, tenantId }).catch(() => []),
        ]);
        const extractedNodes = Array.isArray(hRes)
          ? hRes
          : (hRes.nodes ?? hRes.structureNodes ?? []);
        setNodes(extractedNodes);
        setSpaces(sRes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load universal property data");
    }
  }, [token, tenantId, propertyId, typeSearch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<unknown>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadAll();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="notice-box">{notice}</div>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(
          [
            ["hierarchy", `Hierarchy (${nodes.length})`],
            ["spaces", `Spaces (${spaces.length})`],
            ["templates", `Templates (${templates.length})`],
            ["types", `Property Types (${types.length})`],
            ["onboarding", `Onboarding Wizard (${drafts.length})`],
            ["import", `Bulk CSV Import (${importJobs.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`btn btn-sm ${subTab === id ? "btn-primary" : ""}`}
            onClick={() => setSubTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "hierarchy" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Add Physical Structure Node</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!propertyId) { setError("Select a property first."); return; }
                  void runAction(async () => {
                    await apiRequest(`/properties/universal/${propertyId}/structure`, {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        parentId: nodeForm.parentId || null,
                        nodeType: nodeForm.nodeType,
                        code: nodeForm.code,
                        name: nodeForm.name,
                        capacity: nodeForm.capacity ? Number(nodeForm.capacity) : undefined,
                      },
                    });
                    setNodeForm({ parentId: "", nodeType: "BUILDING", code: "", name: "", capacity: "" });
                  }, "Structure node added.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={nodeForm.parentId} onChange={(e) => setNodeForm({ ...nodeForm, parentId: e.target.value })}>
                  <option value="">-- Root Level (No Parent) --</option>
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>[{n.nodeType}] {n.name} ({n.code})</option>
                  ))}
                </select>
                <select className="select" value={nodeForm.nodeType} onChange={(e) => setNodeForm({ ...nodeForm, nodeType: e.target.value })}>
                  <option value="CAMPUS">Campus</option>
                  <option value="ZONE">Zone</option>
                  <option value="BUILDING">Building</option>
                  <option value="TOWER">Tower</option>
                  <option value="BLOCK">Block</option>
                  <option value="WING">Wing</option>
                  <option value="FLOOR">Floor</option>
                  <option value="AISLE">Aisle</option>
                  <option value="RACK">Rack</option>
                  <option value="BIN">Bin</option>
                </select>
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" placeholder="Code (e.g. TWR-A)" required value={nodeForm.code} onChange={(e) => setNodeForm({ ...nodeForm, code: e.target.value })} />
                  <input className="input" placeholder="Name (e.g. Tower A)" required value={nodeForm.name} onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Add Node</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Move Structure Node</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest(`/properties/universal/structure/${moveForm.nodeId}/move`, {
                      method: "POST",
                      token,
                      tenantId,
                      body: { newParentId: moveForm.newParentId || null },
                    });
                    setMoveForm({ nodeId: "", newParentId: "" });
                  }, "Structure node moved.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={moveForm.nodeId} onChange={(e) => setMoveForm({ ...moveForm, nodeId: e.target.value })}>
                  <option value="">-- Select Node to Move --</option>
                  {nodes.map((n) => <option key={n.id} value={n.id}>[{n.nodeType}] {n.name}</option>)}
                </select>
                <select className="select" value={moveForm.newParentId} onChange={(e) => setMoveForm({ ...moveForm, newParentId: e.target.value })}>
                  <option value="">-- New Parent (Root) --</option>
                  {nodes.filter((n) => n.id !== moveForm.nodeId).map((n) => (
                    <option key={n.id} value={n.id}>[{n.nodeType}] {n.name}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-sm" disabled={!moveForm.nodeId}>Move Node</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Physical Hierarchy Nodes</h3>
            <ResponsiveTable
              rows={nodes}
              rowKey={(n) => n.id}
              emptyMessage="No universal hierarchy nodes configured for this property yet."
              columns={[
                { key: "code", label: "Code", primary: true, render: (n) => <span style={{ fontFamily: "monospace" }}>{n.code}</span> },
                { key: "name", label: "Name", render: (n) => <strong>{n.name}</strong> },
                { key: "type", label: "Level", render: (n) => <span className="badge badge-trial">{n.nodeType}</span> },
                { key: "parent", label: "Parent", render: (n) => nodes.find((p) => p.id === n.parentId)?.name ?? "Root" },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "spaces" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Universal Space</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!propertyId) { setError("Select a property first."); return; }
                void runAction(async () => {
                  await apiRequest(`/properties/universal/${propertyId}/spaces`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      structureNodeId: spaceForm.structureNodeId || null,
                      spaceCode: spaceForm.spaceCode,
                      name: spaceForm.name,
                      spaceCategory: spaceForm.spaceCategory,
                      spaceType: spaceForm.spaceType,
                      capacity: spaceForm.capacity ? Number(spaceForm.capacity) : undefined,
                    },
                  });
                  setSpaceForm({ structureNodeId: "", spaceCode: "", name: "", spaceCategory: "COMMON_SHARED", spaceType: "LOBBY", capacity: "" });
                }, "Space created.");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <div className="grid-split">
                <input className="input" placeholder="Space Code (e.g. LOBBY-01)" required value={spaceForm.spaceCode} onChange={(e) => setSpaceForm({ ...spaceForm, spaceCode: e.target.value })} />
                <input className="input" placeholder="Space Name" required value={spaceForm.name} onChange={(e) => setSpaceForm({ ...spaceForm, name: e.target.value })} />
              </div>
              <div className="grid-split">
                <select className="select" value={spaceForm.spaceCategory} onChange={(e) => setSpaceForm({ ...spaceForm, spaceCategory: e.target.value })}>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="OFFICE">Office</option>
                  <option value="HOSPITALITY">Hospitality</option>
                  <option value="HEALTHCARE">Healthcare</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="WAREHOUSE">Warehouse</option>
                  <option value="COMMON_SHARED">Common / Shared</option>
                </select>
                <input className="input" placeholder="Space Type (e.g. LOBBY, MEETING_ROOM, BAY)" required value={spaceForm.spaceType} onChange={(e) => setSpaceForm({ ...spaceForm, spaceType: e.target.value })} />
              </div>
              <select className="select" value={spaceForm.structureNodeId} onChange={(e) => setSpaceForm({ ...spaceForm, structureNodeId: e.target.value })}>
                <option value="">-- Optional Structure Node --</option>
                {nodes.map((n) => <option key={n.id} value={n.id}>[{n.nodeType}] {n.name}</option>)}
              </select>
              <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Add Space</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Universal Spaces</h3>
            <ResponsiveTable
              rows={spaces}
              rowKey={(s) => s.id}
              emptyMessage="No spaces configured yet."
              columns={[
                { key: "code", label: "Code", primary: true, render: (s) => <span style={{ fontFamily: "monospace" }}>{s.spaceCode}</span> },
                { key: "name", label: "Name", render: (s) => <strong>{s.name}</strong> },
                { key: "cat", label: "Category", render: (s) => <span className="badge">{s.spaceCategory}</span> },
                { key: "type", label: "Type", render: (s) => s.spaceType },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "templates" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Property Templates</h3>
          {templatePreview && (
            <div className="notice-box" style={{ marginBottom: 10 }}>
              <strong>Preview:</strong> {templatePreview}
            </div>
          )}
          <ResponsiveTable
            rows={templates}
            rowKey={(t) => t.id}
            emptyMessage="No property templates found."
            columns={[
              { key: "name", label: "Template", primary: true, render: (t) => <strong>{t.name}</strong> },
              { key: "cat", label: "Category", render: (t) => <span className="badge">{t.category}</span> },
              {
                key: "act",
                label: "Actions",
                render: (t) => (
                  <span style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!propertyId}
                      onClick={async () => {
                        if (!propertyId) return;
                        try {
                          const prev = await apiRequest<Record<string, unknown>>(
                            `/properties/universal/${propertyId}/templates/${t.id}/preview`,
                            { token, tenantId }
                          );
                          setTemplatePreview(JSON.stringify(prev));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Preview failed");
                        }
                      }}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!propertyId}
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/properties/universal/${propertyId}/templates/${t.id}/apply`, {
                              method: "POST",
                              token,
                              tenantId,
                              body: { templateId: t.id, sections: ["STRUCTURES", "MODULES"] },
                            }),
                          `Applied template ${t.name}.`
                        )
                      }
                    >
                      Apply
                    </button>
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {subTab === "types" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Register Custom Property Type</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/properties/universal/types", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      code: customType.code.toUpperCase(),
                      name: customType.name,
                      category: customType.category,
                      description: customType.description || undefined,
                      suggestedHierarchy: ["BUILDING", "FLOOR"],
                    },
                  });
                  setCustomType({ code: "", name: "", category: "COMMERCIAL", description: "" });
                }, "Custom property type registered.");
              }}
              style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            >
              <input className="input" style={{ maxWidth: 180 }} placeholder="CODE (e.g. DATA_CENTER)" required value={customType.code} onChange={(e) => setCustomType({ ...customType, code: e.target.value })} />
              <input className="input" style={{ maxWidth: 220 }} placeholder="Display Name" required value={customType.name} onChange={(e) => setCustomType({ ...customType, name: e.target.value })} />
              <select className="select" style={{ maxWidth: 180 }} value={customType.category} onChange={(e) => setCustomType({ ...customType, category: e.target.value })}>
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="HOSPITALITY">Hospitality</option>
                <option value="HEALTHCARE">Healthcare</option>
                <option value="EDUCATION">Education</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="WAREHOUSE_LOGISTICS">Warehouse &amp; Logistics</option>
                <option value="INSTITUTIONAL_GOVERNMENT">Institutional</option>
                <option value="SPECIALISED">Specialised</option>
              </select>
              <button type="submit" className="btn btn-sm btn-primary">Add Type</button>
            </form>
          </div>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Universal Property Type Catalogue</h3>
              <input className="input" style={{ maxWidth: 240 }} placeholder="Search types..." value={typeSearch} onChange={(e) => setTypeSearch(e.target.value)} />
            </div>
            <ResponsiveTable
              rows={types.slice(0, 50)}
              rowKey={(t) => t.id}
              emptyMessage="No property types found."
              columns={[
                { key: "code", label: "Code", primary: true, render: (t) => <span style={{ fontFamily: "monospace" }}>{t.code}</span> },
                { key: "name", label: "Name", render: (t) => <strong>{t.name}</strong> },
                { key: "cat", label: "Category", render: (t) => <span className="badge">{t.category}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "onboarding" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Property Onboarding Wizard (Persistent Drafts)</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/properties/universal/onboarding/drafts", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    draftId: wizard.draftId || undefined,
                    stepIndex: wizard.stepIndex,
                    primaryTypeCode: wizard.primaryTypeCode,
                    propertyName: wizard.propertyName,
                    propertyCode: wizard.propertyCode,
                    payloadJson: { city: wizard.city, state: wizard.state },
                    activateNow: wizard.stepIndex >= 9,
                  },
                });
              }, wizard.stepIndex >= 9 ? "Property activated!" : "Onboarding draft saved.");
            }}
            style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
          >
            <div className="grid-split">
              <select className="select" value={wizard.primaryTypeCode} onChange={(e) => setWizard({ ...wizard, primaryTypeCode: e.target.value })}>
                {types.slice(0, 40).map((t) => <option key={t.id} value={t.code}>{t.name} ({t.category})</option>)}
                {types.length === 0 && <option value="APARTMENT_COMPLEX">Apartment Complex</option>}
              </select>
              <select className="select" value={wizard.stepIndex} onChange={(e) => setWizard({ ...wizard, stepIndex: Number(e.target.value) })}>
                <option value={1}>Step 1: Type &amp; Basics (Save Draft)</option>
                <option value={5}>Step 5: Structure (Save Draft)</option>
                <option value={10}>Step 10: Activate Property</option>
              </select>
            </div>
            <div className="grid-split">
              <input className="input" placeholder="Property Name" required value={wizard.propertyName} onChange={(e) => setWizard({ ...wizard, propertyName: e.target.value })} />
              <input className="input" placeholder="Property Code" required value={wizard.propertyCode} onChange={(e) => setWizard({ ...wizard, propertyCode: e.target.value })} />
            </div>
            <div className="grid-split">
              <input className="input" placeholder="City" value={wizard.city} onChange={(e) => setWizard({ ...wizard, city: e.target.value })} />
              <input className="input" placeholder="State" value={wizard.state} onChange={(e) => setWizard({ ...wizard, state: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-sm btn-primary">
              {wizard.stepIndex >= 9 ? "Activate Property" : "Save Draft"}
            </button>
          </form>
          {drafts.map((d) => (
            <div key={d.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
              <strong>{d.propertyName || "Untitled Draft"}</strong> ({d.propertyCode || "—"}) • Step {d.stepIndex} • {d.status}
            </div>
          ))}
        </div>
      )}

      {subTab === "import" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Controlled Bulk CSV Import</h3>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <select className="select" style={{ maxWidth: 220 }} value={importForm.importType} onChange={(e) => setImportForm({ ...importForm, importType: e.target.value })}>
              <option value="STRUCTURES">Structures</option>
              <option value="UNITS">Units</option>
              <option value="SPACES">Spaces</option>
              <option value="PARKING_SPACES">Parking Spaces</option>
              <option value="PROPERTIES">Properties</option>
            </select>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                try {
                  const tpl = await apiRequest<{ csvTemplate: string }>(
                    `/properties/universal/import/template/${importForm.importType}`,
                    { token, tenantId }
                  );
                  setImportForm({ ...importForm, csvContent: tpl.csvTemplate });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to load CSV template");
                }
              }}
            >
              Load CSV Template
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/properties/universal/import", {
                  method: "POST",
                  token,
                  tenantId,
                  body: {
                    ...importForm,
                    propertyId: propertyId || undefined,
                  },
                });
              }, importForm.dryRun ? "Dry-run validation complete." : "CSV import completed.");
            }}
            style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
          >
            <textarea className="input" rows={4} placeholder="Paste CSV content..." required value={importForm.csvContent} onChange={(e) => setImportForm({ ...importForm, csvContent: e.target.value })} />
            <label style={{ display: "flex", gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={importForm.dryRun} onChange={(e) => setImportForm({ ...importForm, dryRun: e.target.checked })} />
              Dry Run (Validate Only)
            </label>
            <button type="submit" className="btn btn-sm btn-primary">Run Import</button>
          </form>
          {importJobs.map((j) => (
            <div key={j.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
              <strong>{j.importType}</strong> ({j.fileName}) • {j.status} • {j.successRows}/{j.totalRows} ok, {j.errorRows} errors
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
