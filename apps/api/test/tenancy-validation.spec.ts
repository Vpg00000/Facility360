import { PropertyCategoryCode, HierarchyLevel } from "@facility360/shared-types";
import { resolveHierarchyConfig } from "@facility360/tenancy";
import { registerOrganisationSchema } from "@facility360/validation";

describe("Configurable Property Hierarchy & Shared Validation Tests", () => {
  it("resolves distinct hierarchy presets for Residential, Commercial, Industrial, and Hospitality", () => {
    const residential = resolveHierarchyConfig(PropertyCategoryCode.RESIDENTIAL);
    const commercial = resolveHierarchyConfig(PropertyCategoryCode.COMMERCIAL);
    const industrial = resolveHierarchyConfig(PropertyCategoryCode.INDUSTRIAL);
    const hospitality = resolveHierarchyConfig(PropertyCategoryCode.HOSPITALITY);

    expect(residential.some((n) => n.label === "Apartment / Villa")).toBe(true);
    expect(commercial.some((n) => n.label === "Office Suite")).toBe(true);
    expect(industrial.some((n) => n.label === "Plant / Production Block")).toBe(true);
    expect(hospitality.some((n) => n.level === HierarchyLevel.ROOM)).toBe(true);
  });

  it("allows custom per-property hierarchy overrides", () => {
    const custom = [
      { level: HierarchyLevel.PROPERTY, label: "Campus", enabled: true },
      { level: HierarchyLevel.BUILDING, label: "Lab Block", enabled: true },
      { level: HierarchyLevel.UNIT, label: "Cleanroom", enabled: true },
    ];
    expect(resolveHierarchyConfig(PropertyCategoryCode.INDUSTRIAL, custom)).toEqual(custom);
  });

  it("validates Indian GSTIN and password complexity on organisation registration", () => {
    const valid = registerOrganisationSchema.safeParse({
      organisationName: "Test Org",
      slug: "test-org",
      orgType: "FM_COMPANY",
      gstin: "27AABCU9603R1ZM",
      ownerFullName: "Priya Rao",
      ownerEmail: "priya@testorg.in",
      password: "StrongPassword123",
      consentAccepted: true,
    });
    expect(valid.success).toBe(true);

    const invalidGstin = registerOrganisationSchema.safeParse({
      organisationName: "Test Org",
      slug: "test-org",
      orgType: "FM_COMPANY",
      gstin: "BADGSTIN",
      ownerFullName: "Priya Rao",
      ownerEmail: "priya@testorg.in",
      password: "StrongPassword123",
      consentAccepted: true,
    });
    expect(invalidGstin.success).toBe(false);
  });
});
