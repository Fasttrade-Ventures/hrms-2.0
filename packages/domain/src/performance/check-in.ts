const DAY_MS = 24 * 60 * 60 * 1000;

function utcEpochDay(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error("Check-in date must be YYYY-MM-DD.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const parsed = new Date(utc);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error("Check-in date must be YYYY-MM-DD.");
  }

  return Math.round(utc / DAY_MS);
}

export function checkInIsDue(input: {
  lastCheckInOn: string | null;
  today: string;
  intervalDays: number;
}): boolean {
  if (!(input.intervalDays >= 1)) {
    throw new Error("Check-in interval must be at least 1 day.");
  }
  if (input.lastCheckInOn == null) return true;

  const elapsed = utcEpochDay(input.today) - utcEpochDay(input.lastCheckInOn);
  return elapsed >= input.intervalDays;
}

export function checkInBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) {
    throw new Error("Check-in note is required.");
  }
  if (trimmed.length > 2000) {
    throw new Error("Check-in note must be 2000 characters or fewer.");
  }
  return trimmed;
}
