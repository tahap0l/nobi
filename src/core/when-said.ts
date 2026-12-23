// Days, times and spans in the words of the language the app speaks: "tomorrow",
// "Friday 25 December", "1 h 30 min". The browser knows them; nothing here is translated.

import { dateFormat, getLang, numberFormat } from "../i18n/core";
import { dayKey, parseDay } from "./agenda";

/** The first letter as a sentence begins with it. */
export function capital(text: string): string {
  const [first = ""] = text;
  return first.toLocaleUpperCase(getLang()) + text.slice(first.length);
}

const relative = new Map<string, Intl.RelativeTimeFormat>();

/** How many days it is to a day; less than none, if it has been. */
export const daysOff = (date: string, now = new Date()): number =>
  Math.round((parseDay(date).getTime() - parseDay(dayKey(now)).getTime()) / 86_400_000);

/** "in 12 days", "tomorrow", "3 days ago". */
export function daysName(days: number): string {
  const lang = getLang();
  let format = relative.get(lang);
  if (!format) relative.set(lang, (format = new Intl.RelativeTimeFormat(lang, { numeric: "auto" })));
  return format.format(days, "day");
}

/** "today", "tomorrow", "yesterday", or the day by its name and date. */
export function dayName(date: string, now = new Date()): string {
  const lang = getLang();
  const days = daysOff(date, now);
  if (Math.abs(days) <= 1) return daysName(days);
  const far = Math.abs(days) > 300;
  return dateFormat({ weekday: days > 0 && days < 7 ? "long" : "short", day: "numeric", month: days > 0 && days < 7 ? undefined : "long", year: far ? "numeric" : undefined }, lang).format(parseDay(date));
}

/** A day and, if there is one, the time of day: "tomorrow, 15:00". */
export function momentName(date: string, time: string | null, now = new Date()): string {
  return time ? `${dayName(date, now)}, ${time}` : dayName(date, now);
}

/** A span to be read: "4 min", "1 h 30 min", "45 sec". */
export function spanName(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const parts: string[] = [];
  const unit = (n: number, name: string) => {
    if (n) parts.push(numberFormat({ style: "unit", unit: name, unitDisplay: "short" }, getLang()).format(n));
  };
  unit(Math.floor(s / 86_400), "day");
  unit(Math.floor((s % 86_400) / 3600), "hour");
  unit(Math.floor((s % 3600) / 60), "minute");
  // Seconds beside hours are nobody's business.
  if (s < 3600) unit(s % 60, "second");
  return parts.join(" ") || numberFormat({ style: "unit", unit: "second", unitDisplay: "short" }, getLang()).format(0);
}
