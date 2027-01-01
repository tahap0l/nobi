// The computer's own controls (src-tauri/src/controls.rs), for the island's card and the mascot's
// bubble: what they stand at, read only while somebody looks, and what a press does. And what keeps
// the computer awake (awake.rs), which the island shows even when nobody has opened anything.

import { Bridge, IS_TAURI, onEvent, type Awake, type ControlDeed, type Controls } from "./bridge";
import { State } from "./state";

/** What they stand at once this is done: shown at once, and put right by the next reading. */
export function after(c: Controls, deed: ControlDeed, now = Date.now()): Controls {
  switch (deed.do) {
    case "sound": return { ...c, sound: c.sound && { ...c.sound, level: deed.to } };
    case "silent": return { ...c, sound: c.sound && { ...c.sound, silent: deed.on } };
    case "output": return { ...c, outputs: c.outputs.map((o) => ({ ...o, chosen: o.id === deed.id })) };
    case "mic": return { ...c, micOff: deed.off };
    case "brightness": return { ...c, brightness: deed.to };
    case "dark": return { ...c, dark: deed.on };
    case "awake":
      // Whether an agent works just now is Rust's to say.
      if (deed.wish === "agents") return { ...c, whileAgents: true };
      if (deed.wish === "off") return { ...c, whileAgents: false, awake: null };
      if (deed.wish === "done") return { ...c, awake: { until: null, agents: true } };
      return { ...c, awake: { until: typeof deed.wish === "object" ? now + deed.wish.for * 60_000 : null, agents: false } };
    default: return c;
  }
}

/** Sends one value after the other; of those that come meanwhile only the last. A slider moves faster than a system answers. */
export function oneAtATime<T>(send: (value: T) => Promise<unknown>): (value: T) => void {
  let next: { value: T } | null = null;
  let busy = false;
  const go = async () => {
    busy = true;
    while (next) {
      const { value } = next;
      next = null;
      await send(value).catch(() => undefined);
    }
    busy = false;
  };
  return (value) => {
    next = { value };
    if (!busy) void go();
  };
}

/** How much a wish for "louder" or "brighter" does, in percent. */
export const STEP = 10;
/** One step on from `level`, never past the end; what is above it already stays (some systems go to 150 %). */
export const louder = (level: number) => Math.max(level, Math.min(100, level + STEP));
export const quieter = (level: number) => Math.max(0, Math.min(100, level) - STEP);

const EVERY = 2_000;
const RETRY = 10_000;

let now: Controls | null = null;
let awake: Awake | null = null;
let asking = false;
let due = 0;
/** Counts what was done: a reading that began before it is out of date. */
let done = 0;
let doing = 0;
let loaded = false;

function heard(next: Controls | null): void {
  now = next;
  if (next) awake = next.awake;
  State.notify();
}

export const Computer = {
  /** What they stood at when somebody last looked. */
  now: () => now,
  /** Somebody looks: asks, when the last answer is old and nothing is being done just now. */
  want(): void {
    if (asking || doing || Date.now() < due) return;
    asking = true;
    const before = done;
    const over = (next: Controls | null) => {
      asking = false;
      if (before !== done) return;
      due = Date.now() + (next ? EVERY : RETRY);
      heard(next);
    };
    Bridge.controls().then((next) => over(next ?? null), () => over(null));
  },
  /** Asks, whatever is known. */
  async read(): Promise<Controls | null> {
    const next = await Bridge.controls().catch(() => null);
    heard(next);
    return next;
  },
  /** Does it; false when this computer didn't, and then it shows what is so. */
  async act(deed: ControlDeed): Promise<boolean> {
    done++;
    doing++;
    if (now) heard(after(now, deed));
    const ok = await Bridge.control(deed).then((ok) => ok === true, () => false);
    doing--;
    done++;
    // What came of it is asked for at the next look, and at once where it didn't work.
    due = ok ? Date.now() + 300 : 0;
    if (!ok && now) void Computer.read();
    return ok;
  },
  /** Turned up or down, it is heard again. */
  async sound(to: number): Promise<boolean> {
    if (now?.sound?.silent) await Computer.act({ do: "silent", on: false });
    return Computer.act({ do: "sound", to });
  },
  /** What keeps the computer awake; null: it may sleep. */
  awake(at = Date.now()): Awake | null {
    return awake?.until != null && awake.until <= at ? null : awake;
  },
  /** Hears of it from now on. */
  load(): void {
    if (loaded || !IS_TAURI) return;
    loaded = true;
    const told = (next: Awake | null) => {
      awake = next ?? null;
      if (now) now = { ...now, awake };
      State.notify();
    };
    void Bridge.awake().then(told);
    void onEvent<Awake | null>("awake-changed", told);
  },
};
