// What starts later, and again: "at 3 am", "when my limit resets", "when shop-web is done", "every weekday at 9". Its user
// plans it with a press of their own, and at its time it starts as that press would have done. Rust keeps the list and
// looks at the clock (src-tauri/src/planned.rs); this has a copy of it for the pages.

import { IS_TAURI, onEvent } from "./bridge";
import type { LaunchWish } from "./launcher";
import type { Seal } from "./letter";
import type { Rule } from "./repeat";

/** When it starts (planned/list.rs `When`). */
export type Starts =
  | { on: "time"; at: number }
  /** Once the limit of its agent's plan is over: then, as far as anybody knows. */
  | { on: "limit"; at: number }
  /** Once the turn of this session is over. */
  | { on: "after"; session: string; name: string }
  /** At "HH:MM", on the days of the rule. `day`: the next of them, which Rust works out. */
  | { on: "again"; time: string; rule: Rule; day?: string };

/** Why one waits for its user (planned/list.rs `Why`). */
export type Why =
  | { is: "missed"; at: number }
  | { is: "stuck"; says: string }
  | { is: "broke" }
  | { is: "failed" };

/** A run of one that comes again, until its turn is over. */
export interface Run {
  at: number;
  session: string | null;
  folder: string;
  tree: string | null;
}

export interface Planned {
  id: number;
  /** What its user calls it; "": by its words. */
  name: string;
  wish: LaunchWish;
  /** What its agent is called. */
  agent: string;
  /** The names of what goes along. */
  files: string[];
  when: Starts;
  /** When it starts by itself; null: it rests, or waits for somebody. */
  next: number | null;
  awake: boolean;
  paused: boolean;
  asks: Why | null;
  /** It is on its way just now. */
  begins: boolean;
  run: Run | null;
  /** How the last run ended; "": nobody saw it. */
  last: { at: number; seal: Seal | "" } | null;
  /** What its agent said last. In memory only. */
  says: string;
}

/** A new one, or `id` changed. */
export interface Asked {
  id?: number;
  name: string;
  wish: LaunchWish;
  when: Starts;
  awake: boolean;
}

/** So many that start once, and so many that come again (planned/list.rs). */
export const MOST_PLANNED = 10;
/** Why one can't be planned, as Rust says it; anything else is a sentence. */
export const NOT_PLANNED = ["planned_full", "planned_past", "planned_gone", "planned_empty", "planned_runs"] as const;

export const comesAgain = (one: Planned): boolean => one.when.on === "again";

let all: Planned[] = [];
let loaded = false;
const listeners = new Set<() => void>();

export const Plans = {
  /** `ask`: the page's own way to the list. */
  load(ask: () => Promise<Planned[] | null>) {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) return;
    void onEvent<Planned[]>("planned-changed", Plans.heard).then(ask).then(Plans.heard);
  },
  all: (): readonly Planned[] => all,
  /** So it is from now on; null: nobody could say. */
  heard(next: Planned[] | null): void {
    if (!next) return;
    all = next;
    for (const fn of listeners) fn();
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
