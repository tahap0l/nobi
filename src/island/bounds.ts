// The bounds the user gave a task (core/bounds.ts), for as long as its session lives: when its time is up, that is said
// once, and what its turn changed outside of them stands on the card of the result. Rust asks about the rest itself.

import type { Bounds } from "../core/bounds";
import { IslandBridge } from "../core/bridge";
import type { TurnResult } from "../core/result";
import { State, type Session } from "../core/state";

const asked = new WeakSet<Session>();
let late: (s: Session, minutes: number) => void = () => {};
/** `tell`: its time is up, and it still works. */
export const whenLate = (tell: typeof late): void => void (late = tell);

/** A turn begins: the first time, somebody looks whether the session is a task with bounds. */
export function boundsBegin(s: Session): void {
  if (s.far || asked.has(s)) return;
  asked.add(s);
  void IslandBridge.boundsOf(s.id).then((its) => {
    if (!its) return;
    const { at, ...bounds } = its;
    s.bounds = bounds;
    if (bounds.minutes) window.setTimeout(() => timeIsUp(s, bounds), Math.max(0, at + bounds.minutes * 60_000 - Date.now()));
    State.notify();
  });
}

function timeIsUp(s: Session, { minutes }: Bounds): void {
  // Over, or waiting for the user: it took no longer than it was given.
  if (State.session(s.id) !== s || s.over) return;
  s.late = minutes;
  late(s, minutes);
  State.notify();
}

/** Which files of the turn lie outside. */
export async function boundsCrossed(s: Session, r: TurnResult): Promise<void> {
  const files = r.turned?.files.map((it) => it.file) ?? [];
  if (!s.bounds || !(s.bounds.only.length + s.bounds.keep.length) || !files.length) return;
  r.outside = (await IslandBridge.boundsCrossed(s.id, r.turned!.root, files)) ?? [];
  if (r.outside.length) State.notify();
}
