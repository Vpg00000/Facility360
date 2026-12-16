import { HierarchyLevel, HierarchyNodeConfig, PropertyCategoryCode } from "@facility360/shared-types";

export const DEFAULT_HIERARCHY_PRESETS: Record<PropertyCategoryCode, HierarchyNodeConfig[]> = {
  [PropertyCategoryCode.RESIDENTIAL]: [
    { level: HierarchyLevel.PROPERTY, label: "Society / Estate", enabled: true },
    { level: HierarchyLevel.TOWER, label: "Tower", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Apartment / Villa", enabled: true },
  ],
  [PropertyCategoryCode.COMMERCIAL]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Business Park", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Office Suite", enabled: true },
  ],
  [PropertyCategoryCode.INDUSTRIAL]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.SITE, label: "Industrial Site", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Plant / Production Block", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Zone", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Bay / Equipment Area", enabled: true },
  ],
  [PropertyCategoryCode.HOSPITALITY]: [
    { level: HierarchyLevel.PROPERTY, label: "Hotel", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Wing / Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Room", enabled: true },
  ],
  [PropertyCategoryCode.MIXED_USE]: [
    { level: HierarchyLevel.PORTFOLIO, label: "Portfolio", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Development", enabled: true },
    { level: HierarchyLevel.TOWER, label: "Tower / Zone", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Unit / Space", enabled: true },
  ],
  [PropertyCategoryCode.IFM_SITE]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Managed Property", enabled: true },
    { level: HierarchyLevel.SITE, label: "Site", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor / Department", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Zone / Space", enabled: true },
  ],
  [PropertyCategoryCode.HEALTHCARE]: [
    { level: HierarchyLevel.PROPERTY, label: "Hospital / Campus", enabled: true },
    { level: HierarchyLevel.CAMPUS, label: "Campus", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.WING, label: "Medical Wing", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.FLOOR_DEPARTMENT, label: "Clinical Department", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Room / Ward / OT", enabled: true },
  ],
  [PropertyCategoryCode.EDUCATION]: [
    { level: HierarchyLevel.PROPERTY, label: "Institution", enabled: true },
    { level: HierarchyLevel.CAMPUS, label: "Campus", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Academic Block", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Classroom / Lab", enabled: true },
  ],
  [PropertyCategoryCode.WAREHOUSE_LOGISTICS]: [
    { level: HierarchyLevel.PROPERTY, label: "Warehouse / Park", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Warehouse Building", enabled: true },
    { level: HierarchyLevel.ZONE, label: "Storage Zone", enabled: true },
    { level: HierarchyLevel.AISLE, label: "Aisle", enabled: true },
    { level: HierarchyLevel.RACK, label: "Rack", enabled: true },
    { level: HierarchyLevel.BIN, label: "Bin / Position", enabled: true },
  ],
  [PropertyCategoryCode.INSTITUTIONAL_GOVT]: [
    { level: HierarchyLevel.PROPERTY, label: "Facility", enabled: true },
    { level: HierarchyLevel.SITE, label: "Operational Site", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Office / Room", enabled: true },
  ],
  [PropertyCategoryCode.SPECIALISED]: [
    { level: HierarchyLevel.PROPERTY, label: "Specialised Facility", enabled: true },
    { level: HierarchyLevel.SITE, label: "Operational Site", enabled: true },
    { level: HierarchyLevel.ZONE, label: "Functional Zone", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Structure", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Level", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Space", enabled: true },
  ],
};

export function resolveHierarchyConfig(
  category: PropertyCategoryCode,
  custom?: HierarchyNodeConfig[] | null
): HierarchyNodeConfig[] {
  if (custom && custom.length > 0) {
    return custom;
  }
  return DEFAULT_HIERARCHY_PRESETS[category] ?? DEFAULT_HIERARCHY_PRESETS[PropertyCategoryCode.IFM_SITE];
}

export const DEFAULT_PLATFORM_BASE_DOMAIN = "360facility.com";

export const RESERVED_SLUGS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "login",
  "register",
  "portal",
  "platform",
  "super-admin",
  "org-admin",
  "property-admin",
  "workforce",
  "settings",
  "support",
  "billing",
  "assets",
  "static",
  "cdn",
  "docs",
  "mail",
  "status",
  "auth",
  "webhook",
  "webhooks",
  "ns1",
  "ns2",
  "ftp",
  "smtp",
  "localhost",
  "system",
  "root",
  "internal",
]);

export function normalizeTenantSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(normalizeTenantSlug(slug));
}

export function normalizeHost(rawHost: string | undefined | null): string | null {
  if (!rawHost) return null;
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first) return null;
  // Strip optional port, reject whitespace, slashes, scheme prefixes, or control chars
  const withoutPort = first.replace(/:\d+$/, "");
  if (
    !withoutPort ||
    withoutPort.length > 253 ||
    /[\s/\\@?#]/.test(withoutPort) ||
    withoutPort.includes("..")
  ) {
    return null;
  }
  // Must be valid ASCII DNS hostname labels (supports IPv4/localhost for dev)
  if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(withoutPort)) {
    return null;
  }
  return withoutPort;
}

export function isPlatformHost(host: string, baseDomain = DEFAULT_PLATFORM_BASE_DOMAIN): boolean {
  const normalizedHost = normalizeHost(host);
  const normalizedBase = normalizeHost(baseDomain) ?? DEFAULT_PLATFORM_BASE_DOMAIN;
  if (!normalizedHost) return false;
  if (
    normalizedHost === "localhost" ||
    normalizedHost === "127.0.0.1" ||
    normalizedHost === normalizedBase ||
    normalizedHost === `www.${normalizedBase}` ||
    normalizedHost === `app.${normalizedBase}` ||
    normalizedHost === `admin.${normalizedBase}` ||
    normalizedHost === `api.${normalizedBase}` ||
    normalizedHost === `platform.${normalizedBase}`
  ) {
    return true;
  }
  return false;
}

export function extractSubdomainSlug(
  host: string,
  baseDomain = DEFAULT_PLATFORM_BASE_DOMAIN
): string | null {
  const normalizedHost = normalizeHost(host);
  const normalizedBase = normalizeHost(baseDomain) ?? DEFAULT_PLATFORM_BASE_DOMAIN;
  if (!normalizedHost || !normalizedBase) return null;
  const suffix = `.${normalizedBase}`;
  if (!normalizedHost.endsWith(suffix)) return null;
  const sub = normalizedHost.slice(0, -suffix.length);
  if (!sub || sub.includes(".")) return null;
  if (isReservedSlug(sub)) return null;
  return sub;
}

export function isReservedDomain(
  domain: string,
  baseDomain = DEFAULT_PLATFORM_BASE_DOMAIN
): boolean {
  const normalized = normalizeHost(domain);
  const normalizedBase = normalizeHost(baseDomain) ?? DEFAULT_PLATFORM_BASE_DOMAIN;
  if (!normalized) return true;
  if (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === normalizedBase ||
    normalized.endsWith(`.${normalizedBase}`)
  ) {
    return true;
  }
  return false;
}
