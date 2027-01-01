// "Good night": what the day leaves, for who goes to bed. Three things at most, each with one press: what was left
// undone, who is still at work (or waits for an answer), and what comes first when they are up again. Nothing of it is
// asked for or kept anywhere: it is read out of the agenda and out of what the island's page says of the sessions.

import { Agenda, addDays, dayKey } from "./agenda";
import { carried, minutesOf, momentOf } from "./agenda-rules";
import { isPastMidnight } from "./bedtime";
import type { AgendaItem } from "./bridge";
import type { IslandFacts } from "./chat-facts";
import { isEvent, type Entry } from "./coming";
import { Events } from "./events";
import { capital } from "./when-said";

/** So long before the first thing of the day somebody wants to be up; and for a day without an hour, this one. */
const AHEAD_MIN = 60;
const MORNING = "09:00";

export interface Night {
  /** Left undone on the day that ends. What comes again does so by itself. */
  left: AgendaItem[];
  /** The day that comes: tomorrow, or after midnight the one that has begun. */
  next: string;
  works: readonly string[];
  /** Who waits for an answer, where nobody is at work. */
  waits: string | null;
  first: First | null;
}

/** What comes first, and the time at which it may be reminded of; null where that is over, or already so. */
export interface First {
  entry: Entry;
  text: string;
  time: string | null;
  remind: string | null;
}

const timeOf = (entry: Entry, day: string): string | null =>
  isEvent(entry) ? (entry.allDay || !entry.start.startsWith(day) ? null : entry.start.slice(11)) : entry.time;

function firstOf(day: string, now: string): First | null {
  const entries: Entry[] = [...Events.on(day), ...[...Agenda.on(day), ...Agenda.comingOn(day)].filter((note) => !note.done)];
  const timed = entries.filter((entry) => timeOf(entry, day)).sort((a, b) => timeOf(a, day)!.localeCompare(timeOf(b, day)!));
  const entry = timed.find((one) => `${day} ${timeOf(one, day)}` > now) ?? entries.find((one) => !timeOf(one, day) && (isEvent(one) || one.star)) ?? entries.find((one) => !timeOf(one, day));
  if (!entry) return null;
  const time = timeOf(entry, day);
  const at = time ? minutesOf(`${day} ${time}`) - AHEAD_MIN : minutesOf(`${day} ${MORNING}`);
  // It comes early already; or that hour belongs to the evening, or is over.
  const knows = !isEvent(entry) && !!time && !!entry.early;
  const ok = !knows && at > minutesOf(now) && at >= minutesOf(`${day} 00:00`);
  return { entry, time, text: capital(isEvent(entry) ? Events.title(entry) : entry.text), remind: ok ? clock(at) : null };
}

const clock = (minutes: number): string => {
  const of = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(of / 60)).padStart(2, "0")}:${String(of % 60).padStart(2, "0")}`;
};

/** What there is to say; null: nothing, and it is a good night and no more. */
export function nightOf(at: Date, { works, waits }: Pick<IslandFacts, "works" | "waits">): Night | null {
  const today = dayKey(at);
  const late = isPastMidnight(at);
  const next = late ? today : addDays(today, 1);
  const left = Agenda.on(late ? addDays(today, -1) : today).filter((note) => !note.done && !note.repeat);
  const first = firstOf(next, momentOf(at));
  const waiting = works.length ? null : waits?.name ?? null;
  return left.length || works.length || waiting || first ? { left, next, works, waits: waiting, first } : null;
}

/** What was left goes on to the day that comes. Gives the way back. */
export async function takeAlong(left: readonly AgendaItem[], at = new Date()): Promise<() => Promise<void>> {
  const now = momentOf(at);
  for (const note of left) {
    if (note.date < now.slice(0, 10)) await Agenda.put(carried([note], now)[0]);
    else await Agenda.later(note, "tomorrow");
  }
  return async () => { for (const note of left) await Agenda.put(note); };
}

/** It reminds of the first thing at that time. Gives the way back. */
export async function remindOf({ entry, time, text, remind }: First, day: string): Promise<() => Promise<void>> {
  // A note of theirs that comes once knows it itself; beside an event, and in a series, one stands for that day alone.
  if (!isEvent(entry) && !entry.repeat) {
    await Agenda.put(time ? { ...entry, early: AHEAD_MIN } : { ...entry, time: remind });
    return () => Agenda.put(entry);
  }
  const id = Agenda.newId();
  await Agenda.put({ id, text: time ? `${text} ${time}` : text, date: day, time: remind, done: false });
  return () => Agenda.remove(id);
}
