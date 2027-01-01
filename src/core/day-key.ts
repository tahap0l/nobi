// A day as the agenda's file has it, "YYYY-MM-DD", and as a date. Apart from the agenda itself, so that whoever only speaks of
// days needs nothing of it (the settings window may not ask for the user's notes).

/** "YYYY-MM-DD" for a local date. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}
