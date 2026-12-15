import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLATFORM_BASE_DOMAIN,
  extractSubdomainSlug,
  isPlatformHost,
  isReservedDomain,
  isReservedSlug,
  normalizeHost,
  normalizeTenantSlug,
} from "@facility360/tenancy";
import { ORGANISATION_TYPE_CATALOGUE } from "@facility360/shared-types";

describe("Multi-tenant domain & organisation catalogue helpers", () => {
  it("normalizes and checks reserved slugs and domains", () => {
    expect(DEFAULT_PLATFORM_BASE_DOMAIN).toBe("360facility.com");
    expect(normalizeTenantSlug("Acme FM Group!!")).toBe("acme-fm-group");
    expect(isReservedSlug("admin")).toBe(true);
    expect(isReservedSlug("acme-fm-group")).toBe(false);
    expect(normalizeHost("UVG.360Facility.com:3000")).toBe("uvg.360facility.com");
    expect(normalizeHost("bad host/path")).toBeNull();
    expect(isPlatformHost("app.360facility.com")).toBe(true);
    expect(isPlatformHost("uvg.360facility.com")).toBe(false);
    expect(extractSubdomainSlug("uvg.360facility.com")).toBe("uvg");
    expect(isReservedDomain("custom.360facility.com")).toBe(true);
    expect(isReservedDomain("portal.customer.com")).toBe(false);
  });

  it("exposes all 16 organisation types with KYC metadata", () => {
    expect(ORGANISATION_TYPE_CATALOGUE.length).toBeGreaterThanOrEqual(16);
    const warehouse = ORGANISATION_TYPE_CATALOGUE.find((t) => t.code === "WAREHOUSE_LOGISTICS");
    expect(warehouse).toBeDefined();
    expect(warehouse?.recommendedKycDocs.length).toBeGreaterThan(0);
  });
});
