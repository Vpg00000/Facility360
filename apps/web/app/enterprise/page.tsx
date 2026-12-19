"use client";

import React, { useState } from "react";
import { Building2, ClipboardList, Factory, Hotel, LayoutDashboard } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { EnterpriseWorkspace } from "../../components/EnterpriseWorkspace";

export default function EnterprisePage() {
  const [activeTab, setActiveTab] = useState("control-room");

  return (
    <PortalShell
      portalTitle="Enterprise IFM Operations"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      navItems={[
        { id: "control-room", label: "Control Room & Sites", icon: <LayoutDashboard size={16} /> },
        { id: "services", label: "IFM Service Delivery", icon: <ClipboardList size={16} /> },
        { id: "hospitality", label: "Hospitality & Healthcare", icon: <Hotel size={16} /> },
        { id: "industrial", label: "Permits & Warehouse Docks", icon: <Factory size={16} /> },
      ]}
    >
      <EnterpriseWorkspace activeSection={activeTab} />
    </PortalShell>
  );
}
