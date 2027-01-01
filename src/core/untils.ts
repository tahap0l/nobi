// What is waited for just now ("tell me when …"): Rust keeps the list (src-tauri/src/until.rs), and this has a copy of it
// for the bubble, which adds to it (src/talk/until.ts), and for the island, which watches the agents for it.

import { Bridge, IS_TAURI, onEvent } from "./bridge";
import type { Until } from "./until";

let all: Until[] = [];
let loaded = false;
const listeners = new Set<() => void>();

export const Untils = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) return;
    void Bridge.untils().then(Untils.heard);
    void onEvent<Until[]>("untils-changed", Untils.heard);
  },
  all: (): readonly Until[] => all,
  /** So it is from now on; null: nobody could say. */
  heard(next: Until[] | null): void {
    if (!next) return;
    all = next;
    for (const fn of listeners) fn();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
