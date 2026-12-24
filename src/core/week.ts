// The day card's week (src/ui/cards/day.ts): which seven days it shows and
// what its caption calls them. No DOM, so the tests walk it across months,
// years and clock changes.

/**
 * The first day of the week, 1 (Monday) … 7 (Sunday): Monday in Turkish; in
 * English whatever the system's locale says (Sunday in the US); in any other
 * language that too if the system speaks it, else what its own country does.
 * Monday where the engine doesn't know.
 */
export function firstWeekday(lang: string, systemLocale: string): number {
  if (lang === "tr") return 1;
  try {
    type WeekInfo = { firstDay?: number };
    const system = new Intl.Locale(systemLocale || "en");
    const own = lang === "en" ? system : new Intl.Locale(lang);
    const locale = (system.language === own.language ? system : own) as Intl.Locale & { getWeekInfo?(): WeekInfo; weekInfo?: WeekInfo };
    const day = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
    if (day && day >= 1 && day <= 7) return day;
  } catch {
    // An engine without week data, or a tag it cannot read: Monday.
  }
  return 1;
}

/**
 * The seven days, each at noon, of the week `offset` weeks from the one that
 * holds `today`, starting on `firstDay` (1 Monday … 7 Sunday). Noon, because a
 * clock change never moves it to another date.
 */
export function weekDays(today: Date, firstDay: number, offset = 0): Date[] {
  const start = firstDay % 7;
  const back = (today.getDay() - start + 7) % 7;
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate() - back + offset * 7;
  return Array.from({ length: 7 }, (_, i) => new Date(y, m, d + i, 12));
}

/** The six weeks a month is shown in, each day at noon: some of the month before and of the one after stand there. */
export function monthDays(month: Date, firstDay: number): Date[] {
  const [year, at] = [month.getFullYear(), month.getMonth()];
  const [start] = weekDays(new Date(year, at, 1, 12), firstDay);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12));
}

/** How many weeks the one that holds `to` is from the one that holds `today`: the `offset` that shows it. */
export function weeksTo(today: Date, to: Date, firstDay: number): number {
  const [a, b] = [weekDays(today, firstDay)[0], weekDays(to, firstDay)[0]];
  return Math.round((b.getTime() - a.getTime()) / (7 * 86_400_000));
}

/**
 * The week's caption: its month, or both months when it spans two — "Kas – Ara
 * 2026", "Dec 2026 – Jan 2027".
 */
export function weekCaption(days: readonly Date[], lang: string): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (first.getMonth() === last.getMonth()) {
    return new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" }).format(first);
  }
  const shortYear = new Intl.DateTimeFormat(lang, { month: "short", year: "numeric" });
  const from = first.getFullYear() === last.getFullYear()
    ? new Intl.DateTimeFormat(lang, { month: "short" }).format(first)
    : shortYear.format(first);
  return `${from} – ${shortYear.format(last)}`;
}
