const LABELS: Record<string, string> = {
  negative_net: "Net pay is negative",
  missing_date_of_birth: "Date of birth missing (age-based EPF/SOCSO/EIS assumed under 60)",
  missing_citizenship: "Citizenship missing (computed as citizen)",
  below_minimum_wage: "Below the minimum wage",
  below_award_rate: "Below the award classification rate",
  deduction_cap_exceeded: "Deductions exceed 50% of wages (Employment Act s.24(8))",
  overtime_limit_exceeded: "Overtime above 104 hours this month (Employment Act)",
  late_wage_payment: "Pay date more than 7 days after the wage period (Employment Act s.19)",
  adjustment_recovers_pay: "Adjustment recovers pay already paid",
};

export function anomalyLabel(flag: string): string {
  return LABELS[flag] ?? flag.replace(/_/g, " ");
}
