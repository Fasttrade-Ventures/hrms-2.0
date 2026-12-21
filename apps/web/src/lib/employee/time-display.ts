/** Format date-only database values without converting to the device's time zone. */
export function workDateLabel(
  iso: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" },
) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

export function isWorkDate(value?: string): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
}

export function shiftTime(time: string) {
  if (!/^\d{2}:\d{2}/.test(time)) return "—";
  const hours = Number(time.slice(0, 2));
  return `${hours % 12 || 12}:${time.slice(3, 5)} ${hours < 12 ? "AM" : "PM"}`;
}

export function durationLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

export function clockLabel(value: string | number | null, timeZone: string) {
  if (value == null) return "—";
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

export function arrivalDifference(start: string, end: string, arrival: string) {
  const minutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  const delta =
    minutes(arrival) -
    minutes(start) +
    (minutes(start) > minutes(end) && minutes(arrival) <= minutes(end) ? 1440 : 0);
  return delta > 0
    ? `${delta} minute${delta === 1 ? "" : "s"} after shift start`
    : "At or before shift start";
}
