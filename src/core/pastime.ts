// What the mascot does with its own hands while nobody needs them: it knits for as long as the user focuses,
// and holds an umbrella while it rains where they live. What it has knitted it wears until midnight.

import type { OwlMood } from "../baykus/owl";

/** A hat in the making: on the clock, when it was begun and when it is done, and in which yarn (src/baykus/pastimes.ts). */
export interface Piece {
  from: number;
  until: number;
  yarn: number;
}
export type Pastime = "umbrella" | Piece;

/** What Rust keeps of it (knitted.rs): so many hats in this month (202612), the yarn of the last one, and the day it is worn (20261223). */
export interface Knitted {
  hats: number;
  month: number;
  yarn: number;
  day: number;
}

const monthOf = (now: Date) => now.getFullYear() * 100 + now.getMonth() + 1;
const dayOf = (now: Date) => monthOf(now) * 100 + now.getDate();

/** So many hats this month. */
export const hatsBy = (k: Knitted, now: Date): number => (k.month === monthOf(now) ? k.hats : 0);
/** Every hat is of another yarn than the one before. */
export const nextYarn = (k: Knitted | undefined): number => (k?.yarn ?? 0) + 1;
/** The yarn of the hat that is worn today, or null. */
export const hatOn = (k: Knitted | undefined, now: Date): number | null => (k?.day === dayOf(now) ? k.yarn : null);

/** How much of a piece is done, 0 to 1. */
export function doneOf({ from, until }: Piece, now = Date.now()): number {
  return until > from ? Math.max(0, Math.min(1, (now - from) / (until - from))) : 1;
}

/**
 * The mood while it knits. What the agents do is not its business then, for that is what the user has a run for.
 * What needs the user is, and so is what is told all the same (`hushes`: what finishes keeps quiet).
 */
export function knits(mood: OwlMood, hushes: boolean): OwlMood {
  const calm = mood === "working" || mood === "thinking" || mood === "sleeping" || (mood === "finished" && hushes);
  return calm ? "idle" : mood;
}

/**
 * The island's mood as the mascot on the desktop is told it. The island nods off once nobody has been at it for a while,
 * a minute after the last word of an agent. The mascot has two calm minutes of its own, and may be at a dance somebody
 * has just asked it for: it is told to sleep only when nobody is `onWatch`, for Nobi is paused or not to disturb.
 */
export const asTold = (mood: OwlMood, onWatch: boolean): OwlMood => (mood === "sleeping" && onWatch ? "idle" : mood);

/** As the island tells it to the mascot on the desktop, a page of its own: "umbrella", "knit 1766500000000 1766501500000 3". */
export const asWord = (p: Pastime | null): string | null => (p === null || p === "umbrella" ? p : `knit ${p.from} ${p.until} ${p.yarn}`);

export function ofWord(word: string | null): Pastime | null {
  if (word === "umbrella") return word;
  const [, from, until, yarn] = /^knit (\d{1,15}) (\d{1,15}) (\d{1,9})$/.exec(word ?? "") ?? [];
  return from ? { from: Number(from), until: Number(until), yarn: Number(yarn) } : null;
}
