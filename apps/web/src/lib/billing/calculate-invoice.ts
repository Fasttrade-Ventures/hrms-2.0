import type { ProductTier } from "@hrms/platform";

import { BILLING_PLANS, SST_RATE, type BillingInterval } from "./plans";

export type InvoiceType = "subscription" | "overage";

/** Prices a subscription pays. Existing subscriptions keep the prices they signed up at. */
export type PlanPricing = {
  baseMonthlySen: number;
  baseYearlySen: number;
  overageSen: number;
  includedHeadcount: number;
};

export function pricingFromPlanRow(row: {
  base_amount_sen_monthly: number;
  base_amount_sen_yearly: number;
  overage_amount_sen: number;
  included_headcount: number;
}): PlanPricing {
  return {
    baseMonthlySen: row.base_amount_sen_monthly,
    baseYearlySen: row.base_amount_sen_yearly,
    overageSen: row.overage_amount_sen,
    includedHeadcount: row.included_headcount,
  };
}

export type CalculateInvoiceInput = {
  tier: ProductTier;
  interval: BillingInterval;
  activeEmployees: number;
  invoiceType?: InvoiceType;
  pricing?: PlanPricing;
};

export type CalculateInvoiceResult = {
  subtotalSen: number;
  sstSen: number;
  totalSen: number;
  overageCount: number;
  baseSen: number;
  overageSen: number;
};

export function calculateSubscriptionAmount(input: CalculateInvoiceInput): CalculateInvoiceResult {
  const plan: PlanPricing = input.pricing ?? {
    baseMonthlySen: BILLING_PLANS[input.tier].baseAmountSenMonthly,
    baseYearlySen: BILLING_PLANS[input.tier].baseAmountSenYearly,
    overageSen: BILLING_PLANS[input.tier].overageAmountSen,
    includedHeadcount: BILLING_PLANS[input.tier].includedHeadcount,
  };
  const invoiceType = input.invoiceType ?? "subscription";
  const overageCount = Math.max(0, input.activeEmployees - plan.includedHeadcount);
  const overageSen = overageCount * plan.overageSen;

  let baseSen = 0;
  if (invoiceType === "subscription") {
    baseSen = input.interval === "year" ? plan.baseYearlySen : plan.baseMonthlySen;
  }

  let billableOverageSen = 0;
  if (invoiceType === "overage") {
    billableOverageSen = overageSen;
  } else if (input.interval === "month") {
    billableOverageSen = overageSen;
  }

  const subtotalSen = baseSen + billableOverageSen;
  const sstSen = Math.round(subtotalSen * SST_RATE);
  const totalSen = subtotalSen + sstSen;

  return {
    subtotalSen,
    sstSen,
    totalSen,
    overageCount,
    baseSen,
    overageSen: billableOverageSen,
  };
}
