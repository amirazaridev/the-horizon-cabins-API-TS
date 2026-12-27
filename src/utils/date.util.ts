const DAY_MS = 86_400_000;

export function todayInTimezone(timeZone: string, now: Date = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function nightsBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

export function addDaysUtc(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function isoWeekday(date: Date): number {
  const day = date.getUTCDay();
  return day === 0 ? 7 : day;
}

const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

export function endOfTehranDayUtc(date: Date): Date {
  return new Date(addDaysUtc(date, 1).getTime() - TEHRAN_OFFSET_MS);
}
