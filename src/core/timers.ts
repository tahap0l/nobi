// The timers that run (src-tauri/src/timers.rs), for whoever shows them. In the browser
// preview they live here.

import { getLang, numberFormat } from "../i18n/core";
import { Bridge, IS_TAURI, onEvent } from "./bridge";

export interface Timer {
  id: string;
  /** What it is for; may be empty. */
  text: string;
  /** When it rings, ms since 1970. */
  at: number;
  /** How long it was set for, ms. */
  length: number;
}

let all: Timer[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function heard(next: Timer[] | null): Timer[] {
  if (next) {
    all = next;
    for (const fn of listeners) fn();
  }
  return all;
}

export const Timers = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) {
      // `?timers=4:Tea,75` in the browser preview: these run, by their minutes and names.
      const demo = new URLSearchParams(location.search).get("timers")?.split(",") ?? [];
      return void demo.forEach((one) => void Timers.set(one.split(":")[1] ?? "", Number.parseFloat(one) * 60_000));
    }
    void Bridge.timers().then(heard);
    void onEvent<Timer[]>("timers-changed", heard);
  },
  /** The next one first. */
  all: () => all,
  /** A new one, `ms` from now; rejects with `timers_full` when there are too many. */
  async set(text: string, ms: number): Promise<Timer | null> {
    const before = new Set(all.map((t) => t.id));
    if (IS_TAURI) heard(await Bridge.timerSet(text, ms));
    else heard([...all, { id: String(Math.random()), text, at: Date.now() + ms, length: ms }].sort((a, b) => a.at - b.at));
    return all.find((t) => !before.has(t.id)) ?? null;
  },
  async stop(id: string) {
    heard(IS_TAURI ? await Bridge.timerStop(id) : all.filter((t) => t.id !== id));
  },
  /** It has run out, and somebody has heard it: it rings no more. */
  over(id: string) {
    if (IS_TAURI) void Bridge.timerOver(id);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/**
 * What is left, as a clock counts it: "4:00", "1:30:00", and "2 days 1:59:59", as nobody reads 49 hours. Rounded up: a new timer begins
 * with what was asked.
 */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const clock = days || hours ? `${hours}:${pad(minutes)}:${pad(s % 60)}` : `${minutes}:${pad(s % 60)}`;
  return days ? `${numberFormat({ style: "unit", unit: "day", unitDisplay: "long" }, getLang()).format(days)} ${clock}` : clock;
}
