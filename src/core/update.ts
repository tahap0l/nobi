// The island's side of an update: where it stands (`update.rs`), and what its
// chip in the header says. Outside the app, `?update=` shows each state.

import { Bridge, IS_TAURI, NO_UPDATE, onEvent, type UpdateState } from "./bridge";

/** The states `?update=` can show in the browser preview. */
const DEMO: Record<string, Partial<UpdateState>> = {
  newer: {},
  page: { here: false },
  download: { step: "download", percent: 42 },
  waiting: { step: "waiting", percent: 100 },
  install: { step: "install", percent: 100 },
  failed: { failed: "signature" },
  done: { newer: null, updated: "9.0.0" },
};

let now: UpdateState = NO_UPDATE;
let loaded = false;
const listeners = new Set<(now: UpdateState, before: UpdateState) => void>();

function set(next: UpdateState | null) {
  if (!next) return;
  const before = now;
  now = next;
  for (const fn of listeners) fn(now, before);
}

export const Update = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) {
      const demo = DEMO[new URLSearchParams(location.search).get("update") ?? ""];
      if (demo) set({ ...NO_UPDATE, newer: "9.0.0", here: true, ...demo });
      return;
    }
    void onEvent<UpdateState>("update-state", set).then(() => Bridge.updateState().then(set));
  },
  state: () => now,
  onChange(fn: (now: UpdateState, before: UpdateState) => void) {
    listeners.add(fn);
  },
  /** The chip's click: installs here, or opens the page where that can't be. */
  go() {
    if (!now.newer || now.step !== "idle") return;
    if (now.here) void Bridge.updateInstall(now.newer);
    else void Bridge.updateOpen();
  },
  putAway() {
    set({ ...now, putAway: true });
    void Bridge.updatePutAway();
  },
};

/**
 * What the header's chip shows; null for no chip. An install under way always
 * shows, an offer until it is put away. Never next to a request's card: that is
 * the one thing to look at.
 */
export type UpdateChip = { kind: "offer" | "page" | "failed" | "busy"; percent: number | null; closable: boolean };

export function updateChip(s: UpdateState, onCard: boolean): UpdateChip | null {
  if (onCard) return null;
  if (s.step !== "idle") return { kind: "busy", percent: s.step === "download" ? s.percent : 100, closable: false };
  if (!s.newer || s.putAway) return null;
  return { kind: s.failed ? "failed" : s.here ? "offer" : "page", percent: null, closable: true };
}
