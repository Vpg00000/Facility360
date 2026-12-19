"use client";

import React, { useState } from "react";
import { BarChart3, Bell, Bot, LayoutDashboard } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { INTELLIGENCE_ACCESS_PERMS, PortalGuard } from "../../components/PortalGuard";
import { IntelligenceWorkspace } from "../../components/IntelligenceWorkspace";

export default function IntelligencePage() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <PortalGuard
      requiredAnyPermissions={INTELLIGENCE_ACCESS_PERMS}
      title="BI, Search & Automation Restricted"
      description="Executive analytics, custom reporting, and workflow automation require management or operations permissions."
    >
      <PortalShell
        portalTitle="Intelligence, BI & Automation"
        activeTab={activeTab}
        onTabChange={setActiveTab}
        navItems={[
          { id: "overview", label: "Executive BI & Search", icon: <LayoutDashboard size={16} /> },
          { id: "communications", label: "Notifications & Channels", icon: <Bell size={16} /> },
          { id: "reports", label: "Custom Report Builder", icon: <BarChart3 size={16} /> },
          { id: "automations", label: "Automation Engine", icon: <Bot size={16} /> },
        ]}
      >
        <IntelligenceWorkspace activeSection={activeTab} />
      </PortalShell>
    </PortalGuard>
  );
}
