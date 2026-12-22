/** Pure rules for employee benefits. No I/O. */

export const BENEFIT_PLAN_CATEGORIES = [
  "Medical",
  "Dental",
  "Optical",
  "Insurance",
  "Allowance",
  "Other",
] as const;
export type BenefitPlanCategory = (typeof BENEFIT_PLAN_CATEGORIES)[number];

export const BENEFIT_PERK_CATEGORIES = [
  "Fitness",
  "Food & Drink",
  "Health",
  "Learning",
  "Travel",
  "Shopping",
  "Other",
] as const;
export type BenefitPerkCategory = (typeof BENEFIT_PERK_CATEGORIES)[number];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MONEY = 9_999_999_999.99;

export function isBenefitPlanCategory(value: string): value is BenefitPlanCategory {
  return (BENEFIT_PLAN_CATEGORIES as readonly string[]).includes(value);
}

export function isBenefitPerkCategory(value: string): value is BenefitPerkCategory {
  return (BENEFIT_PERK_CATEGORIES as readonly string[]).includes(value);
}

/** Empty = not set (null). Otherwise a non-negative amount with at most two decimals. */
export function parseMoneyInput(value: string, label: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new Error(
      `${label} must be a number with up to two decimals, for example 280 or 280.50.`,
    );
  }
  const amount = Number(trimmed);
  if (amount > MAX_MONEY) throw new Error(`${label} is too large.`);
  return Math.round(amount * 100) / 100;
}

export function parseIsoDate(value: string, label: string): string {
  const trimmed = value.trim();
  if (!ISO_DATE.test(trimmed) || Number.isNaN(new Date(`${trimmed}T00:00:00Z`).getTime())) {
    throw new Error(`${label} is not a valid date.`);
  }
  return trimmed;
}

/** The enrollment runs from its effective date. An end date is inclusive. */
export function assertEnrollmentDates(effectiveDate: string, endDate: string | null): void {
  if (endDate !== null && endDate < effectiveDate) {
    throw new Error("The end date cannot be before the start date.");
  }
}

/** Open enrollments (no end date, or an end date today or later) are current coverage. */
export function isEnrollmentCurrent(
  enrollment: { effective_date: string; end_date: string | null },
  today: string,
): boolean {
  if (enrollment.effective_date > today) return false;
  return enrollment.end_date === null || enrollment.end_date >= today;
}

export function parseDependentsCount(value: string): number {
  const trimmed = value.trim();
  if (trimmed === "") return 0;
  if (!/^\d{1,2}$/.test(trimmed))
    throw new Error("Dependents must be a whole number from 0 to 20.");
  const count = Number(trimmed);
  if (count > 20) throw new Error("Dependents must be a whole number from 0 to 20.");
  return count;
}

export function cleanPromoCode(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length > 40) throw new Error("Promo code must be 40 characters or fewer.");
  return trimmed;
}

/** "RM 100,000" or "RM 280.50". */
export function formatRinggit(amount: number | null): string {
  if (amount === null) return "Not set";
  return `RM ${amount.toLocaleString("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Today's date (YYYY-MM-DD) in Malaysia time, which is where the company operates. */
export function todayInKualaLumpur(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(now);
}

/** "1 Jan 2026" from a YYYY-MM-DD date. */
export function formatBenefitDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
