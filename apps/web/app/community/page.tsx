"use client";

import React, { useState } from "react";
import { Calendar, LayoutDashboard, ShieldAlert, Sparkles, Users } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { COMMUNITY_OPS_ACCESS_PERMS, PortalGuard } from "../../components/PortalGuard";
import { CommunityWorkspace } from "../../components/CommunityWorkspace";

export default function CommunityPage() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <PortalGuard
      requiredAnyPermissions={COMMUNITY_OPS_ACCESS_PERMS}
      title="Community Operations Restricted"
      description="The Community Hub management console is restricted to authorised community and property staff. Residents can access Community Feed, Amenities & Events, and Notices & Polls from the Resident Portal."
    >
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
    </PortalGuard>
  );
}
