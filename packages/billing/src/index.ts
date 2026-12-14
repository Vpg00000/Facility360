export interface EffectiveTaxRule {
  hsnSacCode: string;
  ratePercent: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

export interface GstLineCalculation {
  taxableAmountInr: number;
  taxRatePercent: number;
  supplyType: "INTRA_STATE" | "INTER_STATE";
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalTaxInr: number;
  lineTotalInr: number;
}

export function roundInr(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function resolveEffectiveTaxRate(
  rules: readonly EffectiveTaxRule[],
  hsnSacCode: string,
  asOfDate: Date
): number {
  const matching = rules
    .filter((r) => {
      if (r.hsnSacCode !== hsnSacCode) return false;
      const afterStart = asOfDate >= r.effectiveFrom;
      const beforeEnd = r.effectiveTo === null || asOfDate <= r.effectiveTo;
      return afterStart && beforeEnd;
    })
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());

  if (matching.length === 0) {
    throw new Error(
      `No active effective-dated tax rule found for HSN/SAC ${hsnSacCode} on ${asOfDate.toISOString()}`
    );
  }
  return matching[0].ratePercent;
}

export function calculateGstLine(params: {
  quantity: number;
  unitPriceInr: number;
  taxRatePercent: number;
  supplierState: string;
  placeOfSupplyState: string;
}): GstLineCalculation {
  const taxableAmountInr = roundInr(params.quantity * params.unitPriceInr);
  const isIntra =
    params.supplierState.trim().toLowerCase() ===
    params.placeOfSupplyState.trim().toLowerCase();

  const totalTaxInr = roundInr((taxableAmountInr * params.taxRatePercent) / 100);
  let cgstInr = 0;
  let sgstInr = 0;
  let igstInr = 0;

  if (isIntra) {
    cgstInr = roundInr(totalTaxInr / 2);
    sgstInr = roundInr(totalTaxInr - cgstInr);
  } else {
    igstInr = totalTaxInr;
  }

  return {
    taxableAmountInr,
    taxRatePercent: params.taxRatePercent,
    supplyType: isIntra ? "INTRA_STATE" : "INTER_STATE",
    cgstInr,
    sgstInr,
    igstInr,
    totalTaxInr,
    lineTotalInr: roundInr(taxableAmountInr + totalTaxInr),
  };
}

export interface FeatureRuleInput {
  featureKey: string;
  isEnabled: boolean;
  limitValue: number | null;
  effectiveFrom?: Date;
  effectiveTo?: Date | null;
}

export interface EntitlementEvaluation {
  allowed: boolean;
  isExpiredReadOnly: boolean;
  isEnabled: boolean;
  effectiveLimit: number | null;
  currentUsage: number;
  reason?: string;
}

const READ_ONLY_SUBSCRIPTION_STATUSES = new Set([
  "EXPIRED",
  "CANCELLED",
  "SUSPENDED",
  "SUSPENDED_READONLY",
  "PAST_DUE",
]);

export function evaluateTenantEntitlement(params: {
  subscriptionStatus: string | null | undefined;
  planFeatures: readonly FeatureRuleInput[];
  overrides?: readonly FeatureRuleInput[];
  featureKey: string;
  currentUsage?: number;
  asOfDate?: Date;
}): EntitlementEvaluation {
  const now = params.asOfDate ?? new Date();
  const currentUsage = params.currentUsage ?? 0;

  if (!params.subscriptionStatus || READ_ONLY_SUBSCRIPTION_STATUSES.has(params.subscriptionStatus)) {
    return {
      allowed: false,
      isExpiredReadOnly: true,
      isEnabled: false,
      effectiveLimit: 0,
      currentUsage,
      reason: `Subscription status ${params.subscriptionStatus ?? "NONE"} restricts mutations to read-only. Renew your plan to continue.`,
    };
  }

  const activeOverride = (params.overrides ?? []).find((o) => {
    if (o.featureKey !== params.featureKey) return false;
    const afterStart = !o.effectiveFrom || now >= o.effectiveFrom;
    const beforeEnd = !o.effectiveTo || now <= o.effectiveTo;
    return afterStart && beforeEnd;
  });

  const planRule = params.planFeatures.find((f) => f.featureKey === params.featureKey);
  const resolved = activeOverride ?? planRule;

  if (!resolved || !resolved.isEnabled) {
    return {
      allowed: false,
      isExpiredReadOnly: false,
      isEnabled: false,
      effectiveLimit: 0,
      currentUsage,
      reason: `Feature "${params.featureKey}" is not included in your current subscription plan.`,
    };
  }

  if (resolved.limitValue !== null && currentUsage >= resolved.limitValue) {
    return {
      allowed: false,
      isExpiredReadOnly: false,
      isEnabled: true,
      effectiveLimit: resolved.limitValue,
      currentUsage,
      reason: `Plan limit reached for "${params.featureKey}" (${currentUsage}/${resolved.limitValue}). Upgrade plan or purchase an add-on.`,
    };
  }

  return {
    allowed: true,
    isExpiredReadOnly: false,
    isEnabled: true,
    effectiveLimit: resolved.limitValue,
    currentUsage,
  };
}

export function computeSubscriptionAmountInr(
  monthlyBaseInr: number,
  billingCycle: "MONTHLY" | "ANNUAL",
  annualDiscountPercent = 20
): { subtotalInr: number; gstInr: number; totalInr: number } {
  const subtotalInr =
    billingCycle === "ANNUAL"
      ? roundInr(monthlyBaseInr * 12 * ((100 - annualDiscountPercent) / 100))
      : roundInr(monthlyBaseInr);
  const gstInr = roundInr(subtotalInr * 0.18);
  return {
    subtotalInr,
    gstInr,
    totalInr: roundInr(subtotalInr + gstInr),
  };
}

