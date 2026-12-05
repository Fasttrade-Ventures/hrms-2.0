import { formatMoney, type DisplayCurrency } from "@/lib/money";

export function moneyOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Salary line for a public job. Blank when HR left both amounts empty. */
export function formatJobSalaryRange(
  salaryMin: number | null,
  salaryMax: number | null,
  currency: DisplayCurrency,
): string | null {
  if (salaryMin == null && salaryMax == null) return null;
  if (salaryMin != null && salaryMax != null) {
    return `${formatMoney(salaryMin, currency)} – ${formatMoney(salaryMax, currency)}`;
  }
  if (salaryMin != null) return `From ${formatMoney(salaryMin, currency)}`;
  return `Up to ${formatMoney(salaryMax as number, currency)}`;
}

export function careersVisibilityLabel(published: boolean, status: string): string {
  if (!published) return "Not on the careers page";
  if (status === "open") return "On the careers page";
  return "Marked to publish, hidden until the requisition is open";
}
