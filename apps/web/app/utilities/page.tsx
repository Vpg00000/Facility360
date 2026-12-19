"use client";

import React, { useState } from "react";
import { Plug, Webhook, Zap } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { PortalGuard, UTILITIES_ACCESS_PERMS } from "../../components/PortalGuard";
import { UtilitiesIntegrationsWorkspace } from "../../components/UtilitiesIntegrationsWorkspace";

export default function UtilitiesPage() {
  const [activeTab, setActiveTab] = useState("utilities");

  return (
    <PortalGuard
      requiredAnyPermissions={UTILITIES_ACCESS_PERMS}
      title="Utilities & Integrations Restricted"
      description="Utility billing, meter management, and API integrations require operations or administrator permissions."
    >
      <PortalShell
        portalTitle="Utilities & Integration Hub"
        activeTab={activeTab}
        onTabChange={setActiveTab}
        navItems={[
          { id: "utilities", label: "Utilities & Billing", icon: <Zap size={16} /> },
          { id: "integrations", label: "Integration Hub & APIs", icon: <Plug size={16} /> },
          { id: "webhooks-io", label: "Webhooks & Import/Export", icon: <Webhook size={16} /> },
        ]}
      >
        <UtilitiesIntegrationsWorkspace activeSection={activeTab} />
      </PortalShell>
    </PortalGuard>
  );
}
