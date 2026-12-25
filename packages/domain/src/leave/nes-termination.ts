/** NES notice of termination, Fair Work Ombudsman dismissal page, Fair Work Act s.117. */
export function nesNoticeWeeks(input: {
  continuousServiceYears: number;
  age: number;
}): number {
  const years = Math.max(0, input.continuousServiceYears);
  let weeks = 1;
  if (years > 5) weeks = 4;
  else if (years > 3) weeks = 3;
  else if (years > 1) weeks = 2;
  if (input.age > 45 && years >= 2) weeks += 1;
  return weeks;
}

/**
 * NES redundancy pay, Fair Work Ombudsman redundancy pay table, Fair Work Act s.119.
 * Small business employers (fewer than 15 employees) are generally exempt.
 */
export function nesRedundancyWeeks(continuousServiceYears: number): number {
  const years = Math.max(0, continuousServiceYears);
  if (years < 1) return 0;
  if (years < 2) return 4;
  if (years < 3) return 6;
  if (years < 4) return 7;
  if (years < 5) return 8;
  if (years < 6) return 10;
  if (years < 7) return 11;
  if (years < 8) return 13;
  if (years < 9) return 14;
  if (years < 10) return 16;
  return 12;
}

export function nesRedundancyPay(input: {
  continuousServiceYears: number;
  weeklyBaseRate: number;
  employeeCount: number;
}): { weeks: number; amount: number; smallBusinessExempt: boolean } {
  const smallBusinessExempt = input.employeeCount < 15;
  const weeks = smallBusinessExempt ? 0 : nesRedundancyWeeks(input.continuousServiceYears);
  return {
    weeks,
    amount: Math.round(weeks * Math.max(0, input.weeklyBaseRate) * 100) / 100,
    smallBusinessExempt,
  };
}
