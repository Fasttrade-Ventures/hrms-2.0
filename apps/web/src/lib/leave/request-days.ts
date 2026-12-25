import { countWorkingDays } from "@hrms/domain";

export function leaveRequestDays(startDate: string, endDate: string, halfDay: boolean, holidays: string[] = []) {
  const midnight = (date: string) => new Date(`${date}T00:00:00`);
  return countWorkingDays(midnight(startDate), midnight(endDate), {
    weekendMode: "sat_sun",
    halfDay,
    holidays,
  });
}
