// On which days a note that comes again falls (agenda.json's `repeat`). The same rules stand in
// src-tauri/src/agenda/repeat.rs; tests/fixtures/repeats.json holds both to them. A 31st is the last
// day of a shorter month, and 29 February the 28th; the week begins on Monday.

import type { Every, Repeat } from "./when";

export interface Rule {
  every: Every;
  /** Every how many of them; left out: each. */
  n?: number;
  /** Days of the week, 0 is Sunday, where it is weekly; left out: the day it began on. */
  on?: number[];
  /** "YYYY-MM-DD", the first day. "Every two weeks" counts from it, and "every month" has its day from it. */
  since: string;
}

/** What was read from a line, as it is kept: from `since` on. */
export function ruleOf({ every, n, on }: Repeat, since: string): Rule {
  return { every, ...(n > 1 ? { n } : {}), ...(on?.length ? { on } : {}), since };
}

const DAY = 86_400_000;
/** Days since 1970, whatever the clocks do. */
export const dayNumber = (key: string): number => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) / DAY;
export const dayOfNumber = (n: number): string => new Date(n * DAY).toISOString().slice(0, 10);
/** 1 January 1970 was a Thursday. */
const weekday = (n: number) => (((n + 4) % 7) + 7) % 7;
/** The Monday its week begins with. */
const monday = (n: number) => n - ((weekday(n) + 6) % 7);
const lastOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export function fallsOn(rule: Rule, day: string): boolean {
  if (day < rule.since) return false;
  const n = Math.max(1, rule.n ?? 1);
  const [at, since] = [dayNumber(day), dayNumber(rule.since)];
  if (rule.every === "day") return (at - since) % n === 0;
  if (rule.every === "week") {
    const on = rule.on?.length ? rule.on : [weekday(since)];
    return on.includes(weekday(at)) && ((monday(at) - monday(since)) / 7) % n === 0;
  }
  const [y, m, d] = day.split("-").map(Number);
  const [sy, sm, sd] = rule.since.split("-").map(Number);
  if (d !== Math.min(sd, lastOf(y, m))) return false;
  return rule.every === "month" ? ((y - sy) * 12 + m - sm) % n === 0 : m === sm && (y - sy) % n === 0;
}

/** The first day after `day`; null for a rule that has none in twenty years. */
export function nextAfter(rule: Rule, day: string): string | null {
  const from = Math.max(dayNumber(day) + 1, dayNumber(rule.since));
  for (let at = from; at < from + 366 * 20; at++) if (fallsOn(rule, dayOfNumber(at))) return dayOfNumber(at);
  return null;
}

/** The last day up to `day`, that one included, and after `after`. */
export function lastUntil(rule: Rule, day: string, after: string): string | null {
  for (let at = dayNumber(day); at > dayNumber(after); at--) if (fallsOn(rule, dayOfNumber(at))) return dayOfNumber(at);
  return null;
}
