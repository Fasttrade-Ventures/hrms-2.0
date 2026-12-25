/** ATO Schedule 11, payments from 1 July 2026. ETP cap $270,000; whole-of-income cap $180,000. */
export const AU_ETP_CAP_2026_27 = 270_000;
export const AU_WHOLE_OF_INCOME_CAP_2026_27 = 180_000;
export const AU_GENUINE_REDUNDANCY_BASE_2026_27 = 13_598;
export const AU_GENUINE_REDUNDANCY_YEAR_2026_27 = 6_801;

export function preservationAge(dateOfBirth: string): number {
  if (dateOfBirth < "1960-07-01") return 55;
  if (dateOfBirth < "1961-07-01") return 56;
  if (dateOfBirth < "1962-07-01") return 57;
  if (dateOfBirth < "1963-07-01") return 58;
  if (dateOfBirth < "1964-07-01") return 59;
  return 60;
}

export function genuineRedundancyTaxFreeLimit(completedYears: number): number {
  return AU_GENUINE_REDUNDANCY_BASE_2026_27 + AU_GENUINE_REDUNDANCY_YEAR_2026_27 * Math.max(0, completedYears);
}

/**
 * Withholding on the taxable component of a life-benefit ETP.
 * Under preservation age: 32% up to the applicable cap, 47% above.
 * Preservation age or over: 17% up to the cap, 47% above.
 * No TFN: 47%, cents ignored.
 */
export function etpWithholding(input: {
  taxableComponent: number;
  dateOfBirth: string;
  payDate: string;
  tfnProvided: boolean;
  genuineRedundancy: boolean;
  otherTaxablePaymentsThisYear: number;
}): number {
  const amount = Math.max(0, input.taxableComponent);
  if (!input.tfnProvided) return Math.floor(Math.floor(amount) * 0.47);
  const age = preservationAge(input.dateOfBirth);
  const year = Number(input.payDate.slice(0, 4));
  const month = Number(input.payDate.slice(5, 7));
  const incomeYearEnd = `${month >= 7 ? year + 1 : year}-06-30`;
  const reached =
    Number(incomeYearEnd.slice(0, 4)) - Number(input.dateOfBirth.slice(0, 4)) > age ||
    (Number(incomeYearEnd.slice(0, 4)) - Number(input.dateOfBirth.slice(0, 4)) === age &&
      incomeYearEnd.slice(5) >= input.dateOfBirth.slice(5));
  const wholeOfIncome = Math.max(0, AU_WHOLE_OF_INCOME_CAP_2026_27 - Math.max(0, input.otherTaxablePaymentsThisYear));
  const cap = input.genuineRedundancy ? AU_ETP_CAP_2026_27 : Math.min(AU_ETP_CAP_2026_27, wholeOfIncome);
  const under = Math.min(amount, cap);
  const over = Math.max(0, amount - cap);
  const underRate = reached ? 0.17 : 0.32;
  return Math.round(under * underRate + over * 0.47);
}
