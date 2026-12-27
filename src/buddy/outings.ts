// What the mascot on the desktop does of its own accord beyond standing in its place: when it sets out and how, how
// fast its feet go on the way, how long a nap is and how long it is up after one. Nothing here asks Rust or draws:
// main.ts does, and this can be tried without a window.

import type { Going, Sleeps, Tilt } from "../baykus/aim";
import type { Way } from "../baykus/owl";
import { Whims, drowsy, type Choice } from "../baykus/whims";

/** How far it may go, where it goes at all (`Settings.buddyRoam`). */
export type Roam = "near" | "far";
/** What it sets out to do: somewhere on foot in one of its ways, or under its window's edge and up again for a look about. */
export type Outing = Way | "peek";

/** Idle for this long it sets out (ms): at least, and up to so much more. */
const WAITS: Record<Roam, readonly [number, number]> = { near: [11_000, 15_000], far: [6_500, 9_500] };
/** The first time it is so much sooner: it has just come, or its user has chosen that it moves. */
const FIRST = 0.5;

/** What there is to choose from. A walk is what it mostly does; lively, it runs and hops more. */
export const OUTINGS: Record<Roam, readonly Choice[]> = {
  near: [
    { name: "walk", weight: 5 },
    { name: "sneak", weight: 1.5 },
    { name: "hop", weight: 1.8, suits: "lively" },
    { name: "run", weight: 1, suits: "lively" },
    { name: "peek", weight: 1.5 },
  ],
  far: [
    { name: "walk", weight: 5 },
    { name: "sneak", weight: 1.2 },
    { name: "hop", weight: 2.4, suits: "lively" },
    { name: "run", weight: 2.2, suits: "lively" },
    { name: "peek", weight: 1.5 },
  ],
};

/**
 * Asleep for so long (ms: at least, and up to so much more) it looks whether somebody is there, and wakes if so. Then
 * it is `UP` for so long before it nods off again, far shorter than the two minutes somebody's hand gives it.
 */
const NAPS: Record<Roam, readonly [number, number]> = { near: [240_000, 180_000], far: [120_000, 90_000] };
const UP: Record<Roam, readonly [number, number]> = { near: [40_000, 25_000], far: [60_000, 40_000] };
/** At night it sleeps so many times as long. */
const SOUND = 3;
/** Nobody was there: it looks again after so long. */
const AGAIN = [75_000, 60_000] as const;

/** Rust moves its window softly off and softly to a stop: for this share of the way at each end (`ease_ends` in stroll.rs). */
const SOFT = 0.12;

/** How much of its full pace it has `t` (0 to 1) of the way: its feet take shorter steps where the window goes slower. */
export function pace(t: number): number {
  return Math.min(1, Math.max(0, Math.min(t, 1 - t) / SOFT));
}

/** A mouse that has gone further than this (in the mascot's widths) has been moved. */
const MOVED = 0.02;

/** Whether the mouse has been moved between two looks at it: somebody sits there. */
export function isThere(was: readonly [number, number] | null, now: readonly [number, number] | null): boolean {
  return was !== null && now !== null && Math.hypot(now[0] - was[0], now[1] - was[1]) > MOVED;
}

/** One that is about nothing in particular (src/baykus/aim.ts): everything as it always was. */
const PLAIN: Tilt = { wait: 1, outings: {}, to: null };
const AS_EVER: Sleeps = { doze: 1, nap: 1, up: 1 };

/** What it feels like, and when: the same for the same numbers. What it is about has a say in all of it. */
export class Leisure {
  private readonly rnd: () => number;
  private readonly whims: Whims;

  /** `rnd`: numbers from 0 to 1. */
  constructor(rnd: () => number) {
    this.rnd = rnd;
    this.whims = new Whims(rnd);
  }

  private some([least, more]: readonly [number, number]): number {
    return least + this.rnd() * more;
  }

  /** How long it stands about before it next sets out, ms; Infinity: it stays where it is. */
  wait(roam: Roam, hour: number, first = false, tilt: Tilt = PLAIN): number {
    return (first ? FIRST : 1) * this.some(WAITS[roam]) * drowsy(hour) * tilt.wait;
  }

  /** What it sets out to do this time: not what it did the last time, and nothing that what it is about leaves out. */
  next(roam: Roam, hour: number, tilt: Tilt = PLAIN): Outing {
    const times = (name: string): number => tilt.outings[name as Going] ?? 1;
    const choices = tilt === PLAIN ? OUTINGS[roam] : OUTINGS[roam].map((choice) => ({ ...choice, weight: choice.weight * times(choice.name) })).filter(({ weight }) => weight > 0);
    return (this.whims.pick(choices, hour) ?? "walk") as Outing;
  }

  /** How long it sleeps before it looks whether somebody is there, ms. */
  nap(roam: Roam, hour: number, sleeps: Sleeps = AS_EVER): number {
    return this.some(NAPS[roam]) * (drowsy(hour) > 1 ? SOUND : 1) * sleeps.nap;
  }

  /** How long it is up after a nap that nothing has ended, ms. */
  up(roam: Roam, sleeps: Sleeps = AS_EVER): number {
    return this.some(UP[roam]) * sleeps.up;
  }

  /** Nobody was there: how long until it looks again, ms. */
  again(): number {
    return this.some(AGAIN);
  }
}
