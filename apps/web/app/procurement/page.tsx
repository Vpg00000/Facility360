"use client";

import React, { useState } from "react";
import { Boxes, ClipboardList, FileCheck, LayoutDashboard, Store } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { PROCUREMENT_ACCESS_PERMS, PortalGuard } from "../../components/PortalGuard";
import { ProcurementWorkspace } from "../../components/ProcurementWorkspace";

export default function ProcurementPage() {
  const [activeTab, setActiveTab] = useState("dashboard");

  return (
    <PortalGuard
      requiredAnyPermissions={PROCUREMENT_ACCESS_PERMS}
      title="Procurement & Inventory Restricted"
      description="Vendor management, purchasing, and warehouse inventory require procurement or inventory permissions."
    >
      <PortalShell
        portalTitle="Procurement & Inventory"
        activeTab={activeTab}
        onTabChange={setActiveTab}
        navItems={[
          { id: "dashboard", label: "Dashboard & Alerts", icon: <LayoutDashboard size={16} /> },
          { id: "vendors", label: "Vendors & KYC", icon: <Store size={16} /> },
          { id: "sourcing", label: "Requisitions & RFQs", icon: <ClipboardList size={16} /> },
          { id: "orders", label: "Purchase Orders & GRN", icon: <FileCheck size={16} /> },
          { id: "warehouse", label: "Warehouses & Stock", icon: <Boxes size={16} /> },
        ]}
      >
        <ProcurementWorkspace activeSection={activeTab} />
      </PortalShell>
    </PortalGuard>
  );
}
