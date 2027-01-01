// What the agenda says of when: how often a note comes again, how long ago it was, which day it stands
// on. Days, spans and lists come from Intl; the few words round them from i18n/island.ts.

import { dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { minutesOf, momentOf, ownMoment, rings } from "./agenda-rules";
import type { AgendaItem } from "./bridge";
import { dayKey } from "./day-key";
import { nextAfter, type Rule } from "./repeat";
import { dayName, spanName, withTime } from "./when-said";

/** "Monday, Wednesday and Friday"; with commas alone where the engine knows no better (macOS 11). */
export function listed(names: readonly string[]): string {
  return typeof Intl.ListFormat === "function" ? new Intl.ListFormat(getLang(), { type: "conjunction" }).format(names) : names.join(", ");
}

/** "every day", "every Monday and Thursday", "every 2 weeks", "on weekdays". */
export function ruleName(rule: Rule): string {
  const n = rule.n ?? 1;
  if (rule.every !== "week" || !rule.on?.length) return n === 1 ? t(`rep.${rule.every}`) : t(`rep.${rule.every}s`, { n });
  // From Monday on, wherever the week begins.
  const on = [...rule.on].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (n === 1 && on.length === 7) return t("rep.day");
  if (n === 1 && on.join() === "1,2,3,4,5") return t("rep.workdays");
  const lang = getLang();
  const format = dateFormat({ weekday: on.length > 2 ? "short" : "long" }, lang);
  const days = listed(on.map((day) => {
    // 3 January 2027 is a Sunday.
    const name = format.format(new Date(2027, 0, 3 + day, 12));
    // Turkish writes a day without its date small; the engine has it with a date in mind.
    return lang === "tr" ? name.toLocaleLowerCase(lang) : name;
  }));
  return n === 1 ? t("rep.on", { days }) : t("rep.weeksOn", { n, days });
}

/** "09:00 and 21:00". */
export const timesName = (time: string | null, also: readonly { time: string | null }[] = []): string | null =>
  (time ? listed([time, ...also.flatMap((x) => x.time ?? [])]) : null);

/** When a note is: "tomorrow, 15:00", or how often: "every Monday, 9:30". `also`: the notes for its further times. */
export function whenName(note: { date: string; time: string | null; repeat?: Rule | null; also?: readonly { time: string | null }[] }, now = new Date()): string {
  const time = timesName(note.time, note.also);
  if (!note.repeat) return withTime(dayName(note.date, now), time);
  const often = withTime(ruleName(note.repeat), time);
  // "Monday 28 · every day, 08:00": it begins later than it might.
  const next = nextAfter({ ...note.repeat, since: dayKey(now) }, dayKey(now));
  return next && note.date > next ? `${dayName(note.date, now)} · ${often}` : often;
}

const relative = new Map<string, Intl.RelativeTimeFormat>();

/** How long ago the note's time was, or how long it is to it. */
export function sinceName(item: AgendaItem, now = new Date()): string {
  const at = ownMoment(item) ?? rings(item);
  return at ? spanTo(at, now) : "";
}

/** "in 25 min", "in 1h 20min". */
export function inName(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return t("w.day.in", { time: h && m ? t("time.hmin", { h, m }) : h ? t("time.h", { n: h }) : t("time.min", { n: m }) });
}

/** How long it is to a moment, or how long ago it was: "in 5 min", "now", "20 min. ago". */
export function spanTo(at: string, now = new Date()): string {
  const minutes = minutesOf(at) - minutesOf(momentOf(now));
  if (minutes > 0) return inName(minutes);
  const lang = getLang();
  let format = relative.get(lang);
  if (!format) relative.set(lang, (format = new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "short" })));
  if (!minutes) return format.format(0, "second");
  return minutes > -60 ? format.format(minutes, "minute") : format.format(Math.trunc(minutes / 60), "hour");
}

/** How long before its time a note reminds. */
export const earlyName = (minutes: number): string => (minutes ? t("w.day.before", { time: spanName(minutes * 60_000) }) : t("w.day.onTime"));
