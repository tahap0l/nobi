// When something that is planned starts (planned.ts), read from what somebody types into the launcher or says to the mascot.
// when.ts reads the words; here is what a start needs besides. Without a time of day there is none, one that is over isn't
// one, and where a time is asked for a bare number is an hour. planned-said.ts says it again.

import type { Lang } from "../i18n/core";
import { addDays, dayKey, parseDay } from "./day-key";
import type { Starts } from "./planned";
import { nextAfter, ruleOf, type Rule } from "./repeat";
import { readWhen, type Repeat } from "./when";

/** The moment a line names. */
export interface Moment {
  date: string;
  /** "HH:MM". */
  time: string;
  /** It is counted from now, in ms. */
  from: number | null;
  repeat: Repeat | null;
}

/** How often, as the launcher offers it. Anything else that when.ts reads can be typed. */
export const RHYTHMS = ["once", "day", "workdays", "week"] as const;
export type Rhythm = (typeof RHYTHMS)[number];

/** When the clock on the wall shows that. In the hour that summer time leaves out it is an hour later. */
export function at(date: string, time: string): number {
  const day = parseDay(date);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(time.slice(0, 2)), Number(time.slice(3, 5))).getTime();
}

/** "9", "9:30" and "09.30", as they are typed where only a time is asked for. */
const BARE = /^(\d{1,2})(?:[.:](\d{2}))?$/;

function bare(text: string): string | null {
  const [, h, m = "00"] = BARE.exec(text.trim()) ?? [];
  return h !== undefined && Number(h) < 24 && Number(m) < 60 ? `${h.padStart(2, "0")}:${m}` : null;
}

/**
 * The moment `line` names, and what it says besides; null: it names none that a start can have. `asked`: the line is the
 * answer to "when?", and has to be nothing else.
 */
export function momentIn(line: string, now: Date, lang: Lang, asked = false): { moment: Moment; rest: string } | null {
  // A number alone is the hour it says; "3:00" in a sentence is rather the afternoon.
  const number = asked ? bare(line) : null;
  const when = number ? null : readWhen(line, now, lang);
  const time = number ?? when?.time ?? (asked && when ? bare(when.text) : null);
  const rest = when?.time ? when.text : asked && time ? "" : when?.text ?? "";
  if (!time || (asked && rest)) return null;
  const moment = { date: when?.date ?? dayKey(now), time, from: when?.from ?? null, repeat: when?.repeat ?? null };
  if (moment.repeat || moment.from !== null || at(moment.date, time) > now.getTime()) return { moment, rest };
  // It was so today. Where no day was named, tomorrow is meant; "tonight at 3" is the night that comes, and not the afternoon.
  const next = addDays(moment.date, 1);
  if (!when?.said.some(({ kind }) => kind === "day")) return { moment: { ...moment, date: next }, rest };
  const early = `${String(Number(time.slice(0, 2)) - 12).padStart(2, "0")}${time.slice(2)}`;
  const isNight = time >= "12:00" && !line.includes(time.slice(0, 2)) && at(next, early) > now.getTime();
  return isNight ? { moment: { ...moment, date: next, time: early }, rest } : null;
}

const OFTEN: Record<Rhythm, (date: string) => Repeat | null> = {
  once: () => null,
  day: () => ({ every: "day", n: 1 }),
  workdays: () => ({ every: "week", n: 1, on: [1, 2, 3, 4, 5] }),
  week: (date) => ({ every: "week", n: 1, on: [parseDay(date).getDay()] }),
};

/** What is planned for that moment; null: it is over. `rhythm`: how often, where that was chosen and not typed. */
export function startsAt({ date, time, from, repeat }: Moment, rhythm: Rhythm | null, now: Date): Starts | null {
  const often = rhythm ? OFTEN[rhythm](date) : repeat;
  if (often) return { on: "again", time, rule: ruleOf(often, date) };
  const when = from === null ? at(date, time) : now.getTime() + from;
  return when > now.getTime() ? { on: "time", at: when } : null;
}

/** Which of the rhythms that is; null: another one, in words. */
export function rhythmOf(rule: Pick<Rule, "every" | "n" | "on"> | null): Rhythm | null {
  if (!rule) return "once";
  const days = [...(rule.on ?? [])].sort().join();
  if ((rule.n ?? 1) !== 1) return null;
  if (rule.every === "day" || (rule.every === "week" && days === "0,1,2,3,4,5,6")) return "day";
  return rule.every !== "week" ? null : days === "1,2,3,4,5" ? "workdays" : days.length < 2 ? "week" : null;
}

/** The first time it starts, as far as this page knows; null: it isn't up to the clock. */
export function firstOf(when: Starts, now: Date): number | null {
  if (when.on === "time" || when.on === "limit") return when.at;
  if (when.on === "after") return null;
  const today = dayKey(now);
  const first = nextAfter(when.rule, addDays(today, -1));
  const day = first && at(first, when.time) <= now.getTime() ? nextAfter(when.rule, first) : first;
  return day ? at(day, when.time) : null;
}
