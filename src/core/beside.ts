// The pointer is in one of the mascot's windows where nothing is drawn: it is there for what lies
// below, and the window steps aside (src-tauri/src/beside.rs). On Linux the X server sees to that by itself.

import { Bridge } from "./bridge";

/** The window steps aside a moment after it has heard; until then the pointer's every move would say it again. */
const AGAIN_MS = 80;
let toldAt = -Infinity;

export function pointerIsBeside(): void {
  const now = performance.now();
  if (now - toldAt < AGAIN_MS) return;
  toldAt = now;
  void Bridge.windowBeside();
}
