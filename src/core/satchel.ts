// The day on the mascot's back: how full its satchel is, and what it does before the next appointment with others. How
// much is still to come and when that is says Rust (src-tauri/src/agenda/satchel.rs); the page goes by its own clock.

import { clamp } from "./anim";

/** What Rust says of today (`Day`). */
export interface Day {
  /** So many things are still to come. */
  left: number;
  /** When the next appointment with others begins (ms since 1970). */
  next: number | null;
  /** Nobody wants to be reminded of it now. */
  quiet: boolean;
}
export const FREE: Day = { left: 0, next: null, quiet: true };

/** How full a satchel is with so many things in it, 0 to 1: the first ones make the most of it, and it never bursts. */
export const fullness = (left: number): number => (left > 0 ? Math.min(1, (1.35 * left) / (left + 3.5)) : 0);
/** So many papers look out of it. */
export const papers = (left: number): number => clamp(Math.round(left), 0, 5);

/** It grows restless so long before the appointment, holds the door open in the last minute, and a little longer for who is late (ms). */
export const RESTLESS_MS = 10 * 60_000;
export const DOOR_MS = 60_000;
export const LATE_MS = 2 * 60_000;

/** What it does about it now: nothing, it is restless, or the door is open. */
export type Waiting = "no" | "restless" | "door";
export function waiting(day: Day, now: number): Waiting {
  if (day.quiet || day.next === null) return "no";
  const ahead = day.next - now;
  return ahead > RESTLESS_MS || ahead <= -LATE_MS ? "no" : ahead > DOOR_MS ? "restless" : "door";
}

/** When that will be something else (ms since 1970); null: never, as far as anybody knows. */
export function turnsAt(day: Day, now: number): number | null {
  const { next } = day;
  if (day.quiet || next === null) return null;
  return [next - RESTLESS_MS, next - DOOR_MS, next + LATE_MS].find((at) => at > now) ?? null;
}

/** What a restless one does, in turn: it looks at its watch, and steps from foot to foot. */
export const RESTLESS = ["watch", "march"] as const;
/** So long after the one thing comes the next (ms), the sooner the nearer it is. `chance`: 0 to 1. */
export function stirsAgainIn(ahead: number, chance: number): number {
  const near = 1 - clamp((ahead - DOOR_MS) / (RESTLESS_MS - DOOR_MS), 0, 1);
  return (50_000 - 33_000 * near) * (0.8 + 0.4 * chance);
}
