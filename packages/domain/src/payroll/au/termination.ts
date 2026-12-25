import { lookupPaygWithholding, type PaygScale, type PaygSchedule } from "./payg";

export type UnusedLeaveTerminationReason =
  | "normal"
  | "genuine_redundancy"
  | "invalidity"
  | "early_retirement";

/**
 * Schedule 7 withholding on unused annual leave paid on termination.
 * Post-17 August 1993 leave on a normal termination uses marginal rates (Schedule 1).
 * Genuine redundancy, invalidity and early retirement use 32%.
 * No TFN: 47% resident or 45% foreign resident. Working holiday makers use Schedule 15.
 */
export function unusedLeaveTerminationWithholding(input: {
  amount: number;
  reason: UnusedLeaveTerminationReason;
  tfnProvided: boolean;
  foreignResident: boolean;
  workingHolidayMaker: boolean;
  taxFreeThreshold: boolean;
  studyLoan: boolean;
  frequency: "weekly" | "biweekly" | "monthly";
  schedule: PaygSchedule;
  paygScale?: PaygScale;
  priorPaymentsThisIncomeYear?: number;
}): number {
  const amount = Math.max(0, input.amount);
  if (input.workingHolidayMaker) {
    return lookupPaygWithholding({
      taxableEarnings: amount,
      frequency: input.frequency,
      taxFreeThreshold: false,
      studyLoan: false,
      schedule: input.schedule,
      scale: input.tfnProvided ? "working_holiday_maker" : "working_holiday_maker_no_tfn",
      priorPaymentsThisIncomeYear: input.priorPaymentsThisIncomeYear,
    });
  }
  if (!input.tfnProvided) {
    return Math.floor(Math.floor(amount) * (input.foreignResident ? 0.45 : 0.47));
  }
  if (input.reason !== "normal") {
    return Math.round(amount * 0.32);
  }
  return lookupPaygWithholding({
    taxableEarnings: amount,
    frequency: input.frequency,
    taxFreeThreshold: input.taxFreeThreshold,
    studyLoan: input.studyLoan,
    schedule: input.schedule,
    scale: input.paygScale,
  });
}
