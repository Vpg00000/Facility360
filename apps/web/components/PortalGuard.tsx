"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { resolvePostLoginRoute } from "../lib/auth-routing";
import { useSession } from "../lib/session";
import { PageLoader } from "./ui";

export const ORG_ADMIN_ACCESS_PERMS = [
  "org:profile:read",
  "org:settings:manage",
  "org:members:read",
  "org:roles:read",
  "org:hierarchy:manage",
  "org:clients:read",
  "org:contracts:read",
  "org:subscription:read",
  "org:audit:read",
  "org:kyc:manage",
  "property:properties:create",
] as const;

export const ENTERPRISE_IFM_ACCESS_PERMS = [
  "property:properties:update",
  "property:structure:manage",
  "org:contracts:read",
  "ops:work_orders:read",
  "ops:housekeeping:manage",
] as const;

export const DOCUMENTS_ACCESS_PERMS = [
  "docs:documents:read",
  "docs:documents:manage",
  "contracts:lifecycle:read",
  "org:contracts:read",
  "media:storage:manage",
  "property:documents:manage",
] as const;

export const UTILITIES_ACCESS_PERMS = [
  "utilities:operations:read",
  "utilities:operations:manage",
  "integrations:hub:read",
  "integrations:hub:manage",
  "property:properties:update",
  "org:profile:read",
] as const;

export const INTELLIGENCE_ACCESS_PERMS = [
  "org:profile:read",
  "org:settings:manage",
  "ops:work_orders:read",
  "ops:assets:read",
  "fin:reports:export",
  "fin:invoices:create",
] as const;

export const COMMUNITY_OPS_ACCESS_PERMS = [
  "comm:notices:manage",
  "comm:events:approve",
  "comm:amenities:manage",
  "comm:feed:moderate",
  "comm:feed:manage",
  "occ:occupants:read",
  "org:profile:read",
] as const;

export const FINANCE_OPS_ACCESS_PERMS = [
  "fin:invoices:create",
  "fin:invoices:approve",
  "fin:payments:create",
  "fin:payments:verify",
  "fin:payments:refund",
  "fin:reports:export",
  "fin:accounts:manage",
  "fin:journals:post",
  "fin:banking:manage",
] as const;

export const PROCUREMENT_ACCESS_PERMS = [
  "proc:orders:read",
  "inv:stock:read",
] as const;

export const PROPERTY_ADMIN_ACCESS_PERMS = [
  "property:properties:update",
  "property:structure:manage",
  "occ:occupants:read",
  "occ:occupants:manage",
  "ops:complaints:assign",
  "ops:complaints:approve",
  "ops:work_orders:manage",
  "ops:housekeeping:manage",
  "sec:gates:manage",
  "sec:roster:manage",
  "sec:visitors:update",
  "comm:notices:manage",
  "comm:events:approve",
  "fin:invoices:create",
  "fin:payments:create",
  "hr:workforce:read",
] as const;

export const WORKFORCE_ACCESS_PERMS = [
  "ops:work_orders:update",
  "ops:housekeeping:update",
  "sec:patrol:create",
  "sec:visitors:update",
  "inv:stock:manage",
  "hr:attendance:create",
  "hr:workforce:read",
] as const;

export function hasAnyPerm(
  me: { user: { isPlatformUser?: boolean }; permissions?: string[] } | null | undefined,
  requiredAny: readonly string[]
): boolean {
  if (!me) return false;
  if (me.user.isPlatformUser) return true;
  if (requiredAny.length === 0) return true;
  const granted = new Set(me.permissions ?? []);
  return requiredAny.some((p) => granted.has(p));
}

export function canViewOnboardingStatus(
  me: { user: { isPlatformUser?: boolean }; permissions?: string[] } | null | undefined
): boolean {
  return hasAnyPerm(me, [
    "org:kyc:manage",
    "org:profile:read",
    "org:settings:manage",
    "org:subscription:read",
    "org:members:manage",
  ]);
}

export function PortalGuard({
  requiredAnyPermissions = [],
  requirePlatformUser = false,
  title = "Access restricted",
  description = "You do not have permission to access this workspace.",
  children,
}: {
  requiredAnyPermissions?: readonly string[];
  requirePlatformUser?: boolean;
  title?: string;
  description?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { token, me, loading } = useSession();

  useEffect(() => {
    if (!loading && !token) {
      router.replace("/login");
    }
  }, [loading, token, router]);

  if (loading || !token || !me) {
    return <PageLoader label="Checking access..." />;
  }

  const allowed = requirePlatformUser
    ? Boolean(me.user.isPlatformUser)
    : hasAnyPerm(me, requiredAnyPermissions);

  if (!allowed) {
    const homeRoute = resolvePostLoginRoute({
      isPlatformUser: me.user.isPlatformUser,
      roles: me.roles,
    });
    return (
      <main className="shell" style={{ maxWidth: 560, paddingTop: 64 }}>
        <div className="card" style={{ textAlign: "center", padding: 32 }}>
          <div style={{ display: "inline-flex", padding: 12, borderRadius: 999, background: "rgba(239,68,68,0.12)", color: "var(--danger)", marginBottom: 14 }}>
            <ShieldAlert size={28} />
          </div>
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>{title}</h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 20 }}>
            {description} Your current role ({me.roles.join(", ") || "USER"}) is not authorised for this section.
          </p>
          <Link href={homeRoute} className="btn btn-primary">
            Return to my workspace
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
