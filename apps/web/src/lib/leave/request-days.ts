import { countWorkingDays } from "@hrms/domain";

/** The shared counter looks up holidays by the UTC key of local midnight.
 * Convert holiday dates the same way as the cursor so a Malaysian Friday
 * doesn't match Saturday's midnight instead. Keep this local to leave requests. */
export function leaveRequestDays(startDate: string, endDate: string, halfDay: boolean, holidays: string[] = []) {
  const midnight = (date: string) => new Date(`${date}T00:00:00`);
  return countWorkingDays(midnight(startDate), midnight(endDate), {
    weekendMode: "sat_sun",
    halfDay,
    holidays: holidays.map(date => midnight(date).toISOString().slice(0, 10)),
  });
}
