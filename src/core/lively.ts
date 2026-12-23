// How lively the desktop mascot is: one choice for how it moves about and when it is there. It only sets
// what there is, `buddyWhen` (presence.rs) and `buddyRoam` (stroll.rs), and whoever had chosen those
// keeps what they had. mascot_menu.rs has the same four.

import type { Settings } from "./settings-model";

export const LIVELY = ["needed", "calm", "normal", "lively"] as const;
export type Lively = (typeof LIVELY)[number];

type Set = Pick<Settings, "buddyWhen" | "buddyRoam">;
const BY_ROAM = { still: "calm", near: "normal", far: "lively" } as const;
const ROAMS = { calm: "still", normal: "near", lively: "far" } as const;

export const livelyOf = (s: Set): Lively => (s.buddyWhen === "needed" ? "needed" : BY_ROAM[s.buddyRoam]);

export function beLively(s: Set, how: Lively): void {
  s.buddyWhen = how === "needed" ? "needed" : "always";
  if (how !== "needed") s.buddyRoam = ROAMS[how];
}

/** How many seconds it rests at least between two tricks of its own accord. */
export const RESTS: Record<Lively, number> = { needed: Infinity, calm: Infinity, normal: 45, lively: 16 };
