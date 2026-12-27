// What a mascot feels like doing next while nothing is asked of it. Never what it has just done, and not what it
// did shortly before where there is something else to choose from; what only its kind does more often than what
// everybody does, and what it has not done for far too long before anything else. The hour has a say: late in the
// evening, at night and early in the morning it yawns and stretches rather than hops, and takes its time between
// two things.
//
// Nothing here draws or keeps time: the engine (owl.ts) asks when it is free, with numbers of its own.

import type { Suits } from "./tricks";

/** Something to choose from: so much more often than a thing of weight 1. */
export interface Choice {
  name: string;
  weight: number;
  suits?: Suits;
}

/** What it did last is not done again, nor (where there is enough to choose from) what it did in the two turns before. */
const RECENT = 3;
/** Something that has waited this many times as long as it comes round on average is due: it comes before whatever is not. */
const LONG = 2.5;

/** How much more or less often something comes that suits sleepy hours, and something that suits lively ones, at `hour` (0 to 23). */
export function leaning(hour: number): Record<Suits, number> {
  if (hour >= 23 || hour < 6) return { sleepy: 3, lively: 0.3 };
  if (hour < 9 || hour >= 20) return { sleepy: 2, lively: 0.6 };
  return { sleepy: 0.6, lively: 1.2 };
}

/** How many times as long as by day it rests between two things at `hour`. */
export const drowsy = (hour: number): number => (hour >= 23 || hour < 6 ? 1.6 : 1);

export class Whims {
  private readonly rnd: () => number;
  private readonly recent: string[] = [];
  /** The turn in which each thing was last done, or first to be had. */
  private readonly last = new Map<string, number>();
  private turn = 0;

  /** `rnd`: numbers from 0 to 1, the same for the same seed. */
  constructor(rnd: () => number) {
    this.rnd = rnd;
  }

  /** One of `choices` at `hour`; null where there is none. `bias`: how much more or less often what suits a sleepy or a lively hour comes just now, whatever the hour. */
  pick(choices: readonly Choice[], hour: number, bias?: Partial<Record<Suits, number>>): string | null {
    if (!choices.length) return null;
    // With few things to choose from it remembers less, or it would do them in turn like a clock.
    const kept = this.recent.slice(-Math.min(RECENT, Math.max(1, Math.floor((choices.length - 1) / 2))));
    let open = choices.filter((c) => !kept.includes(c.name));
    // Somebody who can do one thing only does it again.
    if (!open.length) open = [...choices];
    const lean = leaning(hour);
    const plain = (c: Choice) => Math.max(0, c.weight) * (c.suits ? lean[c.suits] * (bias?.[c.suits] ?? 1) : 1);
    const whole = choices.reduce((sum, c) => sum + plain(c), 0);
    for (const { name } of choices) if (!this.last.has(name)) this.last.set(name, this.turn);
    const due = open.filter((c) => plain(c) * (this.turn - (this.last.get(c.name) ?? this.turn)) > LONG * whole);
    if (due.length) open = due;
    let at = this.rnd() * open.reduce((sum, c) => sum + plain(c), 0);
    let chosen = open[open.length - 1];
    for (const c of open) {
      at -= plain(c);
      if (at < 0) {
        chosen = c;
        break;
      }
    }
    this.did(chosen.name);
    return chosen.name;
  }

  /** It has not done these for as long as anybody remembers: they come before all else, each once. */
  owes(names: readonly string[]): void {
    for (const name of names) this.last.set(name, -Infinity);
  }

  /** Whether it did that in one of its last turns. */
  lately(name: string): boolean {
    return this.recent.includes(name);
  }

  /** It has done that, asked or of its own accord: not again at once. */
  did(name: string): void {
    this.recent.push(name);
    if (this.recent.length > RECENT) this.recent.shift();
    this.last.set(name, ++this.turn);
  }
}
