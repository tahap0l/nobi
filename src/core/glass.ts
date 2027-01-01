// The mascot's hourglass: how far the sand is, which is how far the next timer is. It is turned over when a timer begins,
// and held up when one rings, until somebody has answered it or it has rung often enough (src-tauri/src/timers.rs).

import { clamp } from "./anim";
import type { Timer } from "./timers";

/** It rings three times, ten seconds apart: so long after the last one it is put down (ms). */
const HELD_MS = 12_000;

/** What there is to see of it: how much sand is still above, 0 to 1, and whether it is held up. */
export interface Sand {
  left: number;
  up: boolean;
}

export class Glass {
  private next: Timer | null = null;
  private known: ReadonlySet<string> | null = null;
  private upUntil = -Infinity;

  /** All timers that run now. Whether the one it shows has just begun: then it is turned over. */
  hears(all: readonly Timer[]): boolean {
    const was = this.known;
    this.known = new Set(all.map((timer) => timer.id));
    this.next = all.reduce<Timer | null>((next, timer) => (next === null || timer.at < next.at ? timer : next), null);
    // What ran before this page was there has been turned over already.
    return was !== null && this.next !== null && !was.has(this.next.id);
  }

  rings(now: number): void {
    this.upUntil = now + HELD_MS;
  }

  /** Somebody has answered it. */
  heard(): void {
    this.upUntil = -Infinity;
  }

  /** What there is to see at `now`; null: no timer, and no hourglass. */
  at(now: number): Sand | null {
    if (now < this.upUntil) return { left: 0, up: true };
    const { next } = this;
    return next && { left: clamp((next.at - now) / Math.max(1, next.length), 0, 1), up: false };
  }

  /** When it has to be drawn again although nothing else moves (ms from `now`): the sand has gone on by then. Null: never. */
  again(now: number): number | null {
    if (now < this.upUntil) return this.upUntil - now;
    return this.next && clamp(this.next.length / 50, 1_000, 60_000);
  }
}
