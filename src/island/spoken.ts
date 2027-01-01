// What the island says in words of what the user has set themselves: a timer that has run out, a note whose time
// has come, a meeting that is about to begin. After its sound, once, and only the kinds of news the user has
// ticked (Settings, Voice). It says what the mascot's bubble shows for it.

import { minutesOf, momentOf } from "../core/agenda-rules";
import { isEvent, type Entry } from "../core/coming";
import { Events } from "../core/events";
import type { SpeakNews } from "../core/settings-model";
import type { Timer } from "../core/timers";
import { capital } from "../core/when-said";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";

/** Who has Nobi's microphone open: somebody who talks with the mascot, or the bubble that records what is dictated. */
const listening = new Set<"talk" | "dictation">();

/**
 * `who` has the microphone, or has it no more. `hush` hears whether anybody has: then nothing of Nobi's is said or
 * played into it, and what was to be said waits (`Speech.hold`).
 */
export function microphone(who: "talk" | "dictation", on: boolean, hush: (on: boolean) => void): void {
  if (on) listening.add(who);
  else listening.delete(who);
  hush(listening.size > 0);
}

/** A sentence, and what kind of news it is. */
export interface Spoken {
  kind: SpeakNews;
  line: string;
}

/** "Tea: time's up!" */
export const timerLine = (timer: Pick<Timer, "text">): string => (timer.text ? k("k.timer.overFor", { text: capital(timer.text) }) : k("k.timer.over"));

/** How long it is until then, in whole words: a voice reads "5 min" letter by letter. "" once it has begun. */
function until(start: string, now: Date): string {
  const minutes = minutesOf(start) - minutesOf(momentOf(now));
  if (minutes <= 0) return "";
  const [n, unit] = minutes % 60 || minutes < 60 ? [minutes, "minute" as const] : [minutes / 60, "hour" as const];
  return new Intl.RelativeTimeFormat(getLang(), { numeric: "always", style: "long" }).format(n, unit);
}

/** What is due, a sentence each, in the order it came in: what is about to begin first. */
export function dueLines(due: readonly Entry[], now = new Date()): Spoken[] {
  const lines = due.map((entry): Spoken =>
    isEvent(entry) ? { kind: "meeting", line: [Events.title(entry), until(entry.start, now)].filter(Boolean).join(", ") } : { kind: "timer", line: capital(entry.text ?? "") });
  return lines.filter(({ line }) => line.trim());
}

/** The sentences the user wants to hear, as one: a speaker says one thing at a time. */
export const together = (lines: readonly Spoken[], says: (kind: SpeakNews) => boolean): string =>
  lines.filter(({ kind }) => says(kind)).map(({ line }) => line.replace(/[.!?…]*$/, "")).join(". ");

/** The timers that were said, by their ids: one rings until somebody answers it, and is said the first time. */
const rung: string[] = [];

/** The sentence for a timer that rings; null when it was said before. */
export function timerSaid(timer: Pick<Timer, "id" | "text">): string | null {
  if (rung.includes(timer.id)) return null;
  rung.push(timer.id);
  // No list grows for as long as Nobi runs.
  if (rung.length > 40) rung.shift();
  return timerLine(timer);
}
