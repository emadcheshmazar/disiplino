/** Monday=0 … Sunday=6, matching Python `date.weekday()`. */
export function weekdayMonday0(isoDay: string): number {
  const date = new Date(`${isoDay}T12:00:00.000Z`);
  return (date.getUTCDay() + 6) % 7;
}

export function addDaysIso(isoDay: string, days: number): string {
  const date = new Date(`${isoDay}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function compareIsoDays(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function eachIsoDay(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    days.push(cursor);
    cursor = addDaysIso(cursor, 1);
  }
  return days;
}
