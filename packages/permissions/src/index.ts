import { RoleTier } from "@facility360/shared-types";

export const PERMISSIONS = {
  // Platform level (Facility360 Technologies Pvt. Ltd.)
  PLATFORM_ORGS_READ: "platform:organisations:read",
  PLATFORM_ORGS_MANAGE: "platform:organisations:manage",
  PLATFORM_ORGS_APPROVE: "platform:organisations:approve",
  PLATFORM_PLANS_MANAGE: "platform:plans:manage",
  PLATFORM_ENTITLEMENTS_MANAGE: "platform:entitlements:manage",
  PLATFORM_BILLING_READ: "platform:billing:read",
  PLATFORM_BILLING_MANAGE: "platform:billing:manage",
  PLATFORM_HEALTH_READ: "platform:health:read",
  PLATFORM_AUDIT_READ: "platform:audit:read",
  PLATFORM_SUPPORT_MANAGE: "platform:support:manage",
  PLATFORM_SUPPORT_IMPERSONATE: "platform:support:impersonate",

  // Organisation & IAM
  ORG_PROFILE_READ: "org:profile:read",
  ORG_PROFILE_UPDATE: "org:profile:update",
  ORG_MEMBERS_READ: "org:members:read",
  ORG_MEMBERS_MANAGE: "org:members:manage",
  ORG_ROLES_READ: "org:roles:read",
  ORG_ROLES_MANAGE: "org:roles:manage",
  ORG_CLIENTS_READ: "org:clients:read",
  ORG_CLIENTS_MANAGE: "org:clients:manage",
  ORG_CONTRACTS_READ: "org:contracts:read",
  ORG_CONTRACTS_MANAGE: "org:contracts:manage",
  ORG_SUBSCRIPTION_READ: "org:subscription:read",
  ORG_SUBSCRIPTION_MANAGE: "org:subscription:manage",
  ORG_AUDIT_READ: "org:audit:read",

  // Property & Hierarchy
  PROPERTY_READ: "property:properties:read",
  PROPERTY_CREATE: "property:properties:create",
  PROPERTY_UPDATE: "property:properties:update",
  PROPERTY_DELETE: "property:properties:delete",
  PROPERTY_STRUCTURE_MANAGE: "property:structure:manage",
  PROPERTY_DOCS_READ: "property:documents:access_documents",
  PROPERTY_DOCS_MANAGE: "property:documents:manage",

  // Occupants & Visitors
  OCCUPANT_READ: "occ:occupants:read",
  OCCUPANT_MANAGE: "occ:occupants:manage",
  VISITOR_READ: "sec:visitors:read",
  VISITOR_CREATE: "sec:visitors:create",
  VISITOR_CHECKIN: "sec:visitors:update",

  // Operations (Complaints, Work Orders, PM, Housekeeping)
  COMPLAINT_READ: "ops:complaints:read",
  COMPLAINT_CREATE: "ops:complaints:create",
  COMPLAINT_ASSIGN: "ops:complaints:assign",
  COMPLAINT_APPROVE: "ops:complaints:approve",
  WORK_ORDER_READ: "ops:work_orders:read",
  WORK_ORDER_MANAGE: "ops:work_orders:manage",
  WORK_ORDER_ASSIGN: "ops:work_orders:assign",
  WORK_ORDER_EXECUTE: "ops:work_orders:update",

  // Finance & Billing
  FINANCE_VIEW: "fin:ledger:view_financial",
  FINANCE_INVOICE_CREATE: "fin:invoices:create",
  FINANCE_INVOICE_APPROVE: "fin:invoices:approve",
  FINANCE_EXPORT: "fin:reports:export",

  // Events & Amenities
  EVENT_READ: "comm:events:read",
  EVENT_CREATE: "comm:events:create",
  EVENT_APPROVE: "comm:events:approve",
  AMENITY_READ: "comm:amenities:read",
  AMENITY_BOOK: "comm:amenities:create",
  AMENITY_MANAGE: "comm:amenities:manage",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export interface RoleDefinition {
  code: string;
  name: string;
  tier: RoleTier;
  requiresMfa: boolean;
  permissions: readonly string[];
}

export const SYSTEM_ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    code: "PLATFORM_SUPER_ADMIN",
    name: "Platform Super Admin",
    tier: RoleTier.PLATFORM,
    requiresMfa: true,
    permissions: [
      PERMISSIONS.PLATFORM_ORGS_READ,
      PERMISSIONS.PLATFORM_ORGS_MANAGE,
      PERMISSIONS.PLATFORM_ORGS_APPROVE,
      PERMISSIONS.PLATFORM_PLANS_MANAGE,
      PERMISSIONS.PLATFORM_ENTITLEMENTS_MANAGE,
      PERMISSIONS.PLATFORM_BILLING_READ,
      PERMISSIONS.PLATFORM_BILLING_MANAGE,
      PERMISSIONS.PLATFORM_HEALTH_READ,
      PERMISSIONS.PLATFORM_AUDIT_READ,
      PERMISSIONS.PLATFORM_SUPPORT_MANAGE,
    ],
  },
  {
    code: "PLATFORM_ADMIN",
    name: "Platform Admin",
    tier: RoleTier.PLATFORM,
    requiresMfa: true,
    permissions: [
      PERMISSIONS.PLATFORM_ORGS_READ,
      PERMISSIONS.PLATFORM_ORGS_APPROVE,
      PERMISSIONS.PLATFORM_HEALTH_READ,
      PERMISSIONS.PLATFORM_SUPPORT_MANAGE,
    ],
  },
  {
    code: "PLATFORM_AUDITOR",
    name: "Platform Auditor",
    tier: RoleTier.PLATFORM,
    requiresMfa: true,
    permissions: [
      PERMISSIONS.PLATFORM_ORGS_READ,
      PERMISSIONS.PLATFORM_AUDIT_READ,
      PERMISSIONS.PLATFORM_HEALTH_READ,
    ],
  },
  {
    code: "ORG_OWNER",
    name: "Organisation Owner",
    tier: RoleTier.ORGANISATION,
    requiresMfa: true,
    permissions: [
      PERMISSIONS.ORG_PROFILE_READ,
      PERMISSIONS.ORG_PROFILE_UPDATE,
      PERMISSIONS.ORG_MEMBERS_READ,
      PERMISSIONS.ORG_MEMBERS_MANAGE,
      PERMISSIONS.ORG_ROLES_READ,
      PERMISSIONS.ORG_ROLES_MANAGE,
      PERMISSIONS.ORG_CLIENTS_READ,
      PERMISSIONS.ORG_CLIENTS_MANAGE,
      PERMISSIONS.ORG_CONTRACTS_READ,
      PERMISSIONS.ORG_CONTRACTS_MANAGE,
      PERMISSIONS.ORG_SUBSCRIPTION_READ,
      PERMISSIONS.ORG_SUBSCRIPTION_MANAGE,
      PERMISSIONS.ORG_AUDIT_READ,
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.PROPERTY_CREATE,
      PERMISSIONS.PROPERTY_UPDATE,
      PERMISSIONS.PROPERTY_DELETE,
      PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
      PERMISSIONS.PROPERTY_DOCS_READ,
      PERMISSIONS.PROPERTY_DOCS_MANAGE,
      PERMISSIONS.OCCUPANT_READ,
      PERMISSIONS.OCCUPANT_MANAGE,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_CREATE,
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
      PERMISSIONS.WORK_ORDER_READ,
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.FINANCE_INVOICE_CREATE,
      PERMISSIONS.FINANCE_INVOICE_APPROVE,
      PERMISSIONS.FINANCE_EXPORT,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.EVENT_CREATE,
      PERMISSIONS.EVENT_APPROVE,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_BOOK,
      PERMISSIONS.AMENITY_MANAGE,
    ],
  },
  {
    code: "ORG_OPS_MANAGER",
    name: "Operations Manager",
    tier: RoleTier.ORGANISATION,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.ORG_PROFILE_READ,
      PERMISSIONS.ORG_CLIENTS_READ,
      PERMISSIONS.ORG_CONTRACTS_READ,
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.PROPERTY_UPDATE,
      PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
      PERMISSIONS.OCCUPANT_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
      PERMISSIONS.WORK_ORDER_READ,
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.AMENITY_READ,
    ],
  },
  {
    code: "ORG_FINANCE_MANAGER",
    name: "Finance Manager",
    tier: RoleTier.ORGANISATION,
    requiresMfa: true,
    permissions: [
      PERMISSIONS.ORG_PROFILE_READ,
      PERMISSIONS.ORG_CLIENTS_READ,
      PERMISSIONS.ORG_CONTRACTS_READ,
      PERMISSIONS.ORG_SUBSCRIPTION_READ,
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.FINANCE_INVOICE_CREATE,
      PERMISSIONS.FINANCE_INVOICE_APPROVE,
      PERMISSIONS.FINANCE_EXPORT,
    ],
  },
  {
    code: "PROPERTY_MANAGER",
    name: "Property Manager",
    tier: RoleTier.PROPERTY,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.PROPERTY_UPDATE,
      PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
      PERMISSIONS.PROPERTY_DOCS_READ,
      PERMISSIONS.PROPERTY_DOCS_MANAGE,
      PERMISSIONS.OCCUPANT_READ,
      PERMISSIONS.OCCUPANT_MANAGE,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
      PERMISSIONS.WORK_ORDER_READ,
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.EVENT_CREATE,
      PERMISSIONS.EVENT_APPROVE,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_MANAGE,
    ],
  },
  {
    code: "SITE_SUPERVISOR",
    name: "Site Supervisor",
    tier: RoleTier.PROPERTY,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.OCCUPANT_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
      PERMISSIONS.WORK_ORDER_READ,
      PERMISSIONS.WORK_ORDER_ASSIGN,
      PERMISSIONS.WORK_ORDER_EXECUTE,
    ],
  },
  {
    code: "TECHNICIAN",
    name: "Technician",
    tier: RoleTier.WORKFORCE,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.WORK_ORDER_READ,
      PERMISSIONS.WORK_ORDER_EXECUTE,
    ],
  },
  {
    code: "SECURITY_GUARD",
    name: "Security Guard",
    tier: RoleTier.WORKFORCE,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.VISITOR_CHECKIN,
    ],
  },
  {
    code: "PROPERTY_OWNER",
    name: "Property Owner",
    tier: RoleTier.OCCUPANT,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_CREATE,
      PERMISSIONS.FINANCE_VIEW,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.EVENT_CREATE,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_BOOK,
    ],
  },
  {
    code: "RESIDENT",
    name: "Resident",
    tier: RoleTier.OCCUPANT,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_CREATE,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_BOOK,
    ],
  },
  {
    code: "FAMILY_MEMBER",
    name: "Family Member",
    tier: RoleTier.OCCUPANT,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_CREATE,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_BOOK,
    ],
  },
  {
    code: "OFFICE_EMPLOYEE",
    name: "Office Employee",
    tier: RoleTier.OCCUPANT,
    requiresMfa: false,
    permissions: [
      PERMISSIONS.PROPERTY_READ,
      PERMISSIONS.VISITOR_READ,
      PERMISSIONS.VISITOR_CREATE,
      PERMISSIONS.COMPLAINT_READ,
      PERMISSIONS.COMPLAINT_CREATE,
      PERMISSIONS.EVENT_READ,
      PERMISSIONS.AMENITY_READ,
      PERMISSIONS.AMENITY_BOOK,
    ],
  },
];

export function hasAllPermissions(
  userPermissions: readonly string[],
  requiredPermissions: readonly string[]
): boolean {
  if (requiredPermissions.length === 0) return true;
  const granted = new Set(userPermissions);
  return requiredPermissions.every((perm) => granted.has(perm));
}

export function hasAnyPermission(
  userPermissions: readonly string[],
  candidatePermissions: readonly string[]
): boolean {
  if (candidatePermissions.length === 0) return true;
  const granted = new Set(userPermissions);
  return candidatePermissions.some((perm) => granted.has(perm));
}
