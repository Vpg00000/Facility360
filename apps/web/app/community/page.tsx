"use client";

import React, { useState } from "react";
import { Calendar, LayoutDashboard, ShieldAlert, Sparkles, Users } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { CommunityWorkspace } from "../../components/CommunityWorkspace";

export default function CommunityPage() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <PortalShell
      portalTitle="Community Hub"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      navItems={[
        { id: "overview", label: "Overview & Calendar", icon: <LayoutDashboard size={16} /> },
        { id: "groups", label: "Groups & Meetings", icon: <Users size={16} /> },
        { id: "amenities", label: "Amenities & Check-In", icon: <Sparkles size={16} /> },
        { id: "alerts", label: "Alerts, Lost & Found", icon: <ShieldAlert size={16} /> },
      ]}
    >
      <CommunityWorkspace activeSection={activeTab} />
    </PortalShell>
  );
}
