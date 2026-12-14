import {
  calculateGstLine,
  EffectiveTaxRule,
  resolveEffectiveTaxRate,
  roundInr,
} from "@facility360/billing";

describe("@facility360/billing GST & Effective-Dated Tax Engine", () => {
  const rules: EffectiveTaxRule[] = [
    {
      hsnSacCode: "998533",
      ratePercent: 18,
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
      effectiveTo: new Date("2026-03-31T23:59:59.000Z"),
    },
    {
      hsnSacCode: "998533",
      ratePercent: 12,
      effectiveFrom: new Date("2026-04-01T00:00:00.000Z"),
      effectiveTo: null,
    },
    {
      hsnSacCode: "8415",
      ratePercent: 28,
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
      effectiveTo: null,
    },
  ];

  it("resolves effective-dated tax rate by invoice date without hardcoding", () => {
    expect(resolveEffectiveTaxRate(rules, "998533", new Date("2025-10-15T10:00:00.000Z"))).toBe(18);
    expect(resolveEffectiveTaxRate(rules, "998533", new Date("2026-06-01T10:00:00.000Z"))).toBe(12);
    expect(resolveEffectiveTaxRate(rules, "8415", new Date("2026-06-01T10:00:00.000Z"))).toBe(28);
  });

  it("throws when no effective rule covers the requested HSN/SAC or date", () => {
    expect(() =>
      resolveEffectiveTaxRate(rules, "998533", new Date("2023-05-01T00:00:00.000Z"))
    ).toThrow(/No active effective-dated tax rule/);
    expect(() =>
      resolveEffectiveTaxRate(rules, "999999", new Date("2026-06-01T00:00:00.000Z"))
    ).toThrow(/No active effective-dated tax rule/);
  });

  it("splits INTRA_STATE supply equally into CGST and SGST and INTER_STATE into IGST", () => {
    const intra = calculateGstLine({
      quantity: 2,
      unitPriceInr: 1000,
      taxRatePercent: 18,
      supplierState: "Maharashtra",
      placeOfSupplyState: " maharashtra ",
    });
    expect(intra.supplyType).toBe("INTRA_STATE");
    expect(intra.taxableAmountInr).toBe(2000);
    expect(intra.cgstInr).toBe(180);
    expect(intra.sgstInr).toBe(180);
    expect(intra.igstInr).toBe(0);
    expect(intra.lineTotalInr).toBe(2360);

    const inter = calculateGstLine({
      quantity: 1,
      unitPriceInr: 10000,
      taxRatePercent: 28,
      supplierState: "Maharashtra",
      placeOfSupplyState: "Karnataka",
    });
    expect(inter.supplyType).toBe("INTER_STATE");
    expect(inter.cgstInr).toBe(0);
    expect(inter.sgstInr).toBe(0);
    expect(inter.igstInr).toBe(2800);
    expect(inter.lineTotalInr).toBe(12800);
    expect(roundInr(12.345)).toBe(12.35);
  });
});
