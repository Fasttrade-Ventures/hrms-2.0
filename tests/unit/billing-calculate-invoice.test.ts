import { describe, expect, it } from "vitest";

import {
  calculateSubscriptionAmount,
  pricingFromPlanRow,
} from "../../apps/web/src/lib/billing/calculate-invoice";

describe("calculateSubscriptionAmount", () => {
  it("charges base only for 10 staff on monthly Professional (RM 99)", () => {
    const result = calculateSubscriptionAmount({
      tier: "professional",
      interval: "month",
      activeEmployees: 10,
    });
    expect(result.baseSen).toBe(9900);
    expect(result.overageCount).toBe(0);
    expect(result.subtotalSen).toBe(9900);
    expect(result.sstSen).toBe(792);
    expect(result.totalSen).toBe(10692);
  });

  it("adds overage for 20 staff on monthly Professional (RM 6 extra)", () => {
    const result = calculateSubscriptionAmount({
      tier: "professional",
      interval: "month",
      activeEmployees: 20,
    });
    expect(result.overageCount).toBe(10);
    expect(result.subtotalSen).toBe(9900 + 10 * 600);
    expect(result.totalSen).toBe(15900 + Math.round(15900 * 0.08));
  });

  it("annual subscription excludes overage from base invoice", () => {
    const result = calculateSubscriptionAmount({
      tier: "professional",
      interval: "year",
      activeEmployees: 20,
    });
    expect(result.baseSen).toBe(99000);
    expect(result.overageSen).toBe(0);
    expect(result.subtotalSen).toBe(99000);
  });

  it("annual overage invoice bills monthly overage only", () => {
    const result = calculateSubscriptionAmount({
      tier: "professional",
      interval: "year",
      activeEmployees: 20,
      invoiceType: "overage",
    });
    expect(result.baseSen).toBe(0);
    expect(result.overageSen).toBe(6000);
    expect(result.subtotalSen).toBe(6000);
  });

  it("scales for 50 staff on Enterprise monthly (RM 10 extra)", () => {
    const result = calculateSubscriptionAmount({
      tier: "enterprise",
      interval: "month",
      activeEmployees: 50,
    });
    expect(result.overageCount).toBe(40);
    expect(result.subtotalSen).toBe(17900 + 40 * 1000);
  });

  it("keeps a subscription's own signed-up prices when plan prices change", () => {
    const snapshot = pricingFromPlanRow({
      base_amount_sen_monthly: 24900,
      base_amount_sen_yearly: 249000,
      overage_amount_sen: 1800,
      included_headcount: 10,
    });
    const result = calculateSubscriptionAmount({
      tier: "professional",
      interval: "month",
      activeEmployees: 12,
      pricing: snapshot,
    });
    expect(result.baseSen).toBe(24900);
    expect(result.subtotalSen).toBe(24900 + 2 * 1800);
  });
});
