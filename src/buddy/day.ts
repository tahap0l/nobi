// What the mascot has with it on the desktop, and what it does about it: the day in its satchel, the hourglass of a timer,
// and before an appointment a look at its watch and a door held open. What there is says Rust (`buddy-day`, the timers);
// how far it is says the clock here. How it looks is in src/baykus/carries.ts.

import { Glass } from "../core/glass";
import { FREE, fullness, papers, RESTLESS, stirsAgainIn, turnsAt, waiting, type Day, type Waiting } from "../core/satchel";
import type { Timer } from "../core/timers";
import type { Carries } from "../baykus/carries";

/** What the page says and does for it. */
export interface Around {
  now(): number;
  /** It may stir of its own accord: awake, with nothing else to do or to show. */
  free(): boolean;
  /** It does one of its small things. Whether it has begun. */
  act(name: string): boolean;
  /** There is something new to draw, asleep or not. */
  draw(): void;
  /** This is worth waking it for, and coming out from behind the edge. */
  wakes(): void;
  /** In so many milliseconds, once: what undoes that. */
  later(then: () => void, ms: number): () => void;
  chance(): number;
}

/** One that is in the middle of something is restless a little later. */
const SOON_MS = 4_000;

export class DayOnIt {
  private readonly on: Carries;
  private readonly around: Around;
  private readonly glass = new Glass();
  private day: Day = FREE;
  private was: Waiting = "no";
  /** When it next stirs for it, how often it has, and for which appointment the door has been shut again. */
  private stirsAt = Infinity;
  private stirred = 0;
  private gone: number | null = null;
  private undo: (() => void) | null = null;

  constructor(on: Carries, around: Around) {
    this.on = on;
    this.around = around;
  }

  /** What Rust says of today; null: nothing any more. */
  hears(day: Day | null): void {
    this.day = day ?? FREE;
    this.step();
  }

  /** All timers that run now: the one that rings next is the one it has an hourglass for. */
  timers(all: readonly Timer[]): void {
    if (this.glass.hears(all)) this.on.turn();
    this.step();
  }
  rings(): void {
    this.glass.rings(this.around.now());
    this.around.wakes();
    this.step();
  }
  heard(): void {
    this.glass.heard();
    this.step();
  }

  /** What it does about the next appointment now. */
  get waits(): Waiting {
    const { day } = this;
    return day.next !== null && day.next === this.gone ? "no" : waiting(day, this.around.now());
  }

  /** Somebody has gone through the door: it is shut behind them. */
  through(): void {
    this.gone = this.day.next;
    this.step();
  }

  /** How everything stands now; and once more when that will be something else. */
  step(): void {
    const { on, day, around } = this;
    const now = around.now();
    on.full = fullness(day.left);
    if (day.left > 0) on.papers = papers(day.left);
    const sand = this.glass.at(now);
    on.up = sand?.up ?? false;
    on.sand = sand?.left ?? null;
    const waits = this.waits;
    if (waits !== this.was) {
      this.was = waits;
      if (waits === "restless") [this.stirsAt, this.stirred] = [now, 0];
      // It is time: for that it gets up, and comes out.
      if (waits === "door") around.wakes();
    }
    on.door = waits === "door";
    if (waits !== "restless") this.stirsAt = Infinity;
    else if (now >= this.stirsAt) {
      const stirs = around.free() && around.act(RESTLESS[this.stirred % RESTLESS.length]);
      if (stirs) this.stirred++;
      this.stirsAt = now + (stirs ? stirsAgainIn(day.next! - now, around.chance()) : SOON_MS);
    }
    around.draw();
    this.undo?.();
    const next = [this.glass.again(now), (turnsAt(day, now) ?? Infinity) - now, this.stirsAt - now].filter((ms): ms is number => ms !== null && ms < Infinity);
    // A clock that is put on, or a computer that slept: it looks at the time at least once a minute while there is something to wait for.
    this.undo = next.length ? around.later(() => this.step(), Math.max(50, Math.min(60_000, ...next))) : null;
  }
}
