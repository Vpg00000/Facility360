"use client";

import React, { useState } from "react";
import { FileCheck2, FileText, PenTool } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { DocumentsContractsWorkspace } from "../../components/DocumentsContractsWorkspace";

export default function DocumentsPage() {
  const [activeTab, setActiveTab] = useState("documents");

  return (
    <PortalShell
      portalTitle="Documents, Contracts & eSign"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      navItems={[
        { id: "documents", label: "Document Control", icon: <FileText size={16} /> },
        { id: "contracts", label: "Contract Lifecycle", icon: <FileCheck2 size={16} /> },
        { id: "signatures", label: "Digital Signatures", icon: <PenTool size={16} /> },
      ]}
    >
      <DocumentsContractsWorkspace activeSection={activeTab} />
    </PortalShell>
  );
}
