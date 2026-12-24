// How lively the desktop mascot is: one choice for how it moves about and when it is there. It only sets
// what there is, `buddyWhen` (presence.rs), `buddyRoam` (stroll.rs) and `buddyMotion` (hold.rs), and whoever
// had chosen those keeps what they had. mascot_menu.rs has the same four.
//
// While the system asks for less movement (motion.ts) the mascot keeps still, and the choice says what is so:
// calm. Whoever picks "normal" or "lively" then has seen that, and means it: the mascot moves all the same.
// Turning it on says nothing of the kind, for it is there from the first start on. And a choice made while the
// system asked for nothing is none against it, should it ask one day.

import type { Settings } from "./settings-model";

export const LIVELY = ["needed", "calm", "normal", "lively"] as const;
export type Lively = (typeof LIVELY)[number];

type Set = Pick<Settings, "buddyWhen" | "buddyRoam" | "buddyMotion">;
const BY_ROAM = { still: "calm", near: "normal", far: "lively" } as const;
const ROAMS = { calm: "still", normal: "near", lively: "far" } as const;

/** Whether the mascot on the desktop keeps still. `less`: the system asks for less movement. */
export const keepsStill = (s: Pick<Settings, "buddyMotion">, less: boolean): boolean => less && s.buddyMotion !== "on";

/** What is so just now. */
export function livelyOf(s: Set, less: boolean): Lively {
  if (s.buddyWhen === "needed") return "needed";
  return keepsStill(s, less) ? "calm" : BY_ROAM[s.buddyRoam];
}

export function beLively(s: Set, how: Lively, less: boolean): void {
  s.buddyWhen = how === "needed" ? "needed" : "always";
  if (how === "needed") return;
  s.buddyRoam = ROAMS[how];
  if (how === "calm") s.buddyMotion = "auto";
  else if (less) s.buddyMotion = "on";
}

/** How many seconds it rests at least between two tricks of its own accord. */
export const RESTS: Record<Lively, number> = { needed: Infinity, calm: Infinity, normal: 45, lively: 16 };
