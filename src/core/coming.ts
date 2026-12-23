// The user's notes and the events of other calendars beside each other: what comes next, and the rows of a day.

import { Agenda, addDays, dayKey } from "./agenda";
import { PLACES, minutesOf, momentOf, placeOf } from "./agenda-rules";
import type { AgendaItem, CalendarEvent } from "./bridge";
import { Events, waits } from "./events";

export type Entry = AgendaItem | CalendarEvent;
export const isEvent = (entry: Entry): entry is CalendarEvent => "calendar" in entry;

/** A note or an event, in short. */
export interface Coming {
  id: string;
  date: string;
  time: string | null;
  text: string;
}

const short = (event: CalendarEvent): Coming =>
  ({ id: event.id, date: event.start.slice(0, 10), time: event.allDay ? null : event.start.slice(11), text: Events.title(event) });

/** The one that comes first; what has no time comes before what has one. */
function first<T extends Coming>(...all: (T | undefined)[]): T | undefined {
  const at = (one: T) => `${one.date} ${one.time ?? ""}`;
  return all.filter((one): one is T => !!one).sort((a, b) => at(a).localeCompare(at(b)))[0];
}

/** The next thing today that has a time still ahead. */
export function comingNext(now = new Date()): (Coming & { time: string }) | undefined {
  const at = momentOf(now);
  const event = Events.on(at.slice(0, 10)).find((e) => !e.allDay && e.start >= at);
  const note = Agenda.next(now);
  return first(note && { ...note, date: at.slice(0, 10) }, event && { ...short(event), time: event.start.slice(11) });
}

/** The first thing that begins on one of the `days` after today. */
export function comingAhead(now = new Date(), days = 14): Coming | undefined {
  const today = dayKey(now);
  const [from, to] = [`${addDays(today, 1)} 00:00`, `${addDays(today, days + 1)} 00:00`];
  const event = Events.all().find((e) => e.start >= from && e.start < to);
  return first<Coming>(Agenda.ahead(now, days), event && short(event));
}

/** So many days ahead events are told, and notes: a birthday may be among them. */
const EVENTS_AHEAD = 14;
const NOTES_AHEAD = 60;

/** A day that has something, and what. */
export interface DayWith {
  day: string;
  entries: Entry[];
}

/**
 * What comes after `day`, day by day. `there`: what stands on its own page already. What comes again is told
 * once, and what lasts for days on the first of them.
 */
export function following(day: string, there: readonly Entry[], now = new Date(), most = 40): DayWith[] {
  const told = new Set(there.map((entry) => entry.id));
  const days: DayWith[] = [];
  let count = 0;
  for (let i = 1; i <= NOTES_AHEAD && count < most; i += 1) {
    const on = addDays(day, i);
    const notes = [...Agenda.on(on), ...Agenda.comingOn(on)].filter((note) => !note.done);
    const entries = [...(i <= EVENTS_AHEAD ? Events.on(on) : []), ...notes].filter((entry) => !told.has(entry.id));
    if (!entries.length) continue;
    for (const entry of entries) told.add(entry.id);
    count += entries.length;
    days.push({ day: on, entries: inOrder(entries, on, momentOf(now)) });
  }
  return days;
}

function placeOfEvent(event: CalendarEvent, day: string, now: string): [place: number, by: number] {
  const begins = event.start.startsWith(day) ? minutesOf(event.start) : minutesOf(`${day} 00:00`);
  if (waits(event, now)) return [PLACES.begins, begins];
  if (event.allDay) return [PLACES.whole, begins];
  return [now.startsWith(day) && event.end <= now ? PLACES.gone : PLACES.ahead, begins];
}

/**
 * The rows of a day, the next things first: what is about to begin; what has reminded and waits; what is important,
 * what is on or still to come, what lasts all day, what has no time; then what has gone by, and what is done.
 */
export function inOrder<T extends Entry>(entries: readonly T[], day: string, now: string): T[] {
  const places = new Map(entries.map((entry) => [entry, isEvent(entry) ? placeOfEvent(entry, day, now) : placeOf(entry, day, now)]));
  return [...entries].sort((a, b) => {
    const [x, y] = [places.get(a)!, places.get(b)!];
    return x[0] - y[0] || x[1] - y[1];
  });
}
