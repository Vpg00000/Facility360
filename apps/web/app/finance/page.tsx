"use client";

import React, { useState } from "react";
import { BookOpen, CreditCard, Landmark, LayoutDashboard, Receipt } from "lucide-react";
import { PortalShell } from "../../components/PortalShell";
import { FinanceWorkspace } from "../../components/FinanceWorkspace";

export default function FinancePage() {
  const [activeTab, setActiveTab] = useState("dashboard");

  return (
    <PortalShell
      portalTitle="Finance & Accounting"
      activeTab={activeTab}
      onTabChange={setActiveTab}
      navItems={[
        { id: "dashboard", label: "Dashboard & AR Ageing", icon: <LayoutDashboard size={16} /> },
        { id: "accounting", label: "Accounting & Trial Balance", icon: <BookOpen size={16} /> },
        { id: "payments", label: "Payments, Receipts & Refunds", icon: <CreditCard size={16} /> },
        { id: "payables", label: "Accounts Payable & Budgets", icon: <Receipt size={16} /> },
        { id: "banking", label: "Banking & Reconciliation", icon: <Landmark size={16} /> },
      ]}
    >
      <FinanceWorkspace activeSection={activeTab} />
    </PortalShell>
  );
}
