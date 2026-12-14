import {
  computeSubscriptionAmountInr,
  evaluateTenantEntitlement,
  FeatureRuleInput,
} from "@facility360/billing";
import {
  computeHmacSha256Hex,
  verifyHmacSha256Signature,
} from "../src/modules/saas/razorpay-signature.helper";

describe("Phase 6 Entitlement Engine & Razorpay HMAC Verification", () => {
  const starterFeatures: FeatureRuleInput[] = [
    { featureKey: "mod_properties", isEnabled: true, limitValue: 5 },
    { featureKey: "mod_white_label", isEnabled: false, limitValue: null },
  ];

  it("blocks mutations as read-only when subscription is EXPIRED or PAST_DUE", () => {
    const expired = evaluateTenantEntitlement({
      subscriptionStatus: "EXPIRED",
      planFeatures: starterFeatures,
      featureKey: "mod_properties",
      currentUsage: 1,
    });
    expect(expired.allowed).toBe(false);
    expect(expired.isExpiredReadOnly).toBe(true);

    const pastDue = evaluateTenantEntitlement({
      subscriptionStatus: "PAST_DUE",
      planFeatures: starterFeatures,
      featureKey: "mod_properties",
      currentUsage: 1,
    });
    expect(pastDue.allowed).toBe(false);
    expect(pastDue.isExpiredReadOnly).toBe(true);
  });

  it("enforces property quotas and lets active overrides unlock gated features", () => {
    const atLimit = evaluateTenantEntitlement({
      subscriptionStatus: "ACTIVE",
      planFeatures: starterFeatures,
      featureKey: "mod_properties",
      currentUsage: 5,
    });
    expect(atLimit.allowed).toBe(false);
    expect(atLimit.effectiveLimit).toBe(5);

    const whiteLabelBlocked = evaluateTenantEntitlement({
      subscriptionStatus: "ACTIVE",
      planFeatures: starterFeatures,
      featureKey: "mod_white_label",
    });
    expect(whiteLabelBlocked.allowed).toBe(false);

    const whiteLabelOverridden = evaluateTenantEntitlement({
      subscriptionStatus: "ACTIVE",
      planFeatures: starterFeatures,
      overrides: [{ featureKey: "mod_white_label", isEnabled: true, limitValue: null }],
      featureKey: "mod_white_label",
    });
    expect(whiteLabelOverridden.allowed).toBe(true);
  });

  it("calculates dynamic subscription billing with annual discount & 18% GST and validates HMAC signatures", () => {
    const annual = computeSubscriptionAmountInr(10000, "ANNUAL", 20);
    expect(annual.subtotalInr).toBe(96000);
    expect(annual.gstInr).toBe(17280);
    expect(annual.totalInr).toBe(113280);

    const secret = "test_razorpay_secret";
    const payload = "order_123|pay_456";
    const sig = computeHmacSha256Hex(payload, secret);
    expect(verifyHmacSha256Signature(payload, sig, secret)).toBe(true);
    expect(verifyHmacSha256Signature(payload, "deadbeef", secret)).toBe(false);
    expect(verifyHmacSha256Signature(payload, "not-hex!", secret)).toBe(false);
  });
});
