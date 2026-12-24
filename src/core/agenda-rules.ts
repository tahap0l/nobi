// When a note reminds, whether it still waits for an answer, and what an answer makes of it.
//
// Rust does this to agenda.json (src-tauri/src/agenda/moments.rs); the pages ask the same rules what to
// show, and in the browser preview they are all there is. tests/fixtures/agenda-rings.json and
// agenda-answers.json hold both to them. A moment is "YYYY-MM-DD HH:MM" as the clock on the wall shows
// it, and sorts as text.

import type { AgendaItem } from "./bridge";
import { dayNumber, dayOfNumber, lastUntil, nextAfter } from "./repeat";

/** What the user makes of a note: done, or not done after all; read, and no more than that; again tomorrow, or in so many minutes. */
export type Answer = "done" | "open" | "seen" | "tomorrow" | number;

const pad = (n: number) => String(n).padStart(2, "0");

/** The moment it is, or was, on the clock. */
export const momentOf = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** A moment in minutes since 1970, and back. Clock changes are nobody's business here. */
export const minutesOf = (moment: string): number => dayNumber(moment) * 1_440 + Number(moment.slice(11, 13)) * 60 + Number(moment.slice(14, 16));
const moment = (minutes: number): string => {
  const ofDay = ((minutes % 1_440) + 1_440) % 1_440;
  return `${dayOfNumber((minutes - ofDay) / 1_440)} ${pad(Math.floor(ofDay / 60))}:${pad(ofDay % 60)}`;
};
const day = (at: string) => at.slice(0, 10);

/** When the thing itself is. */
export const ownMoment = (item: AgendaItem): string | null => (item.time ? `${item.date} ${item.time}` : null);

/** When it is due next: the moment it was put off to, while that is still to come, or its own. */
export const dueAt = (item: AgendaItem, now: string): string | null => (item.later && item.later > now ? item.later : ownMoment(item));

/** The moment it reminds at: the one it was put off to, or its own, less what it is to come early by. */
export function rings(item: AgendaItem): string | null {
  if (item.done) return null;
  const own = ownMoment(item);
  return item.later ?? (own && item.early ? moment(minutesOf(own) - item.early) : own);
}

/** It has reminded and nobody has answered: it stays in sight until somebody does, or its day is over. */
export function waits(item: AgendaItem, now: string): boolean {
  const at = rings(item);
  return !!at && at <= now && item.seen !== at && (item.date >= day(now) || day(at) === day(now));
}

/** On the page of `day`: a series that will fall on it, and stands on an earlier day until then. */
export const comes = (item: AgendaItem, day: string): boolean => !!item.repeat && item.date < day;

/** The places of a day's list, from the top: the next things come first (`core/coming.ts`). */
export const PLACES = { begins: 0, waits: 1, star: 2, ahead: 3, whole: 4, untimed: 5, gone: 6, done: 7 } as const;

/** Where a note stands on the page of `day`, and among those of the same place: the lower number first. */
export function placeOf(item: AgendaItem, day: string, now: string): [place: number, by: number] {
  const due = minutesOf(`${day} ${dueAt(item, now)?.slice(11) ?? "00:00"}`);
  if (item.done) return [PLACES.done, due];
  // The latest of what waits is at the top.
  if (waits(item, now) && !comes(item, day)) return [PLACES.waits, -minutesOf(rings(item)!)];
  if (item.star) return [PLACES.star, due];
  if (!item.time) return [PLACES.untimed, 0];
  return [now.startsWith(day) && due < minutesOf(now) ? PLACES.gone : PLACES.ahead, due];
}

/** A copy without the fields that are named: what is not said is not written. */
function without(item: AgendaItem, ...fields: (keyof AgendaItem)[]): AgendaItem {
  const copy = { ...item };
  for (const field of fields) delete copy[field];
  return copy;
}

/** A series nobody ticked goes on by itself to the last day it has fallen on. */
export function rolled(item: AgendaItem, now: string): AgendaItem {
  if (!item.repeat || item.done || item.date >= day(now) || (item.later && item.later > now)) return item;
  const latest = lastUntil(item.repeat, day(now), item.date);
  return latest ? { ...without(item, "later", "seen"), date: latest } : item;
}

/** As read already, if its moment has gone by: whoever puts a note there has it before their eyes. */
function read(item: AgendaItem, now: string): AgendaItem {
  const at = rings(item);
  return at && at <= now ? { ...item, seen: at } : without(item, "seen");
}

/**
 * A note as somebody puts it there: what has gone by already is not reminded of, and one that was to come
 * early, but is too near for that, reminds at its own time.
 */
export function fresh(item: AgendaItem, now: string): AgendaItem {
  const plain = without(item, "later", "seen");
  const [at, own] = [rings(plain), ownMoment(plain)];
  if (!at || at > now) return plain;
  return own && own > now ? { ...plain, later: own } : { ...plain, seen: at };
}

/** The list once the note `id` has been answered. */
export function answered(items: AgendaItem[], id: string, answer: Answer, now: string): AgendaItem[] {
  const found = items.find((i) => i.id === id);
  if (!found) return items;
  const item = rolled(found, now);
  const becomes = (next: AgendaItem) => items.map((i) => (i.id === id ? next : i));
  const today = day(now);
  const plain = without(item, "later", "seen");
  if (answer === "done") {
    if (item.done) return items;
    // One that comes again leaves a tick on its day and goes on to the first one after today.
    const onward = item.repeat && nextAfter(item.repeat, item.date > today ? item.date : today);
    if (!onward) return becomes({ ...plain, done: true });
    const tick = { ...without(plain, "repeat", "early"), id: `${id.slice(0, 29)}-${item.date}`, done: true, of: id };
    return [...becomes({ ...plain, date: onward }).filter((i) => i.id !== tick.id), tick];
  }
  if (answer === "open") {
    // The last tick of a series taken back: the series stands on that day again.
    const last = item.of && !items.some((i) => i.of === item.of && i.date > item.date);
    const series = last ? items.find((i) => i.id === item.of && i.repeat) : undefined;
    if (series) return items.filter((i) => i.id !== id).map((i) => (i === series ? read({ ...without(i, "later"), date: item.date }, now) : i));
    return becomes(read({ ...item, done: false }, now));
  }
  if (answer === "seen") return becomes({ ...item, ...(rings(item) ? { seen: rings(item)! } : {}) });
  const own = ownMoment(item);
  const tomorrow = dayOfNumber(dayNumber(now) + 1);
  if (answer === "tomorrow" && item.date <= today) return becomes({ ...plain, date: tomorrow });
  // It reminds again, and never after the thing itself: that stays where it is.
  const at = answer === "tomorrow" ? `${tomorrow}${rings(item)?.slice(10) ?? ""}` : moment(minutesOf(now) + answer);
  return becomes({ ...plain, later: own && own > now && own < at ? own : at });
}

/** The list with what earlier days left undone standing on today. A time that has gone by means nothing there, but to a series. */
export function carried(items: AgendaItem[], now: string): AgendaItem[] {
  return items.map((one) => {
    const item = rolled(one, now);
    if (item.done || item.date >= day(now)) return item;
    const moved = { ...without(item, "later", "seen"), date: day(now) };
    if (!moved.time || ownMoment(moved)! >= now) return moved;
    return moved.repeat ? read(moved, now) : { ...without(moved, "early"), time: null };
  });
}
