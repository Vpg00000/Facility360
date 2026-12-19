"use client";

import React, { useState } from "react";
import { BarChart3, Bell, Bot, LayoutDashboard } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { IntelligenceWorkspace } from "../../components/IntelligenceWorkspace";

export default function IntelligencePage() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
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
  );
}
