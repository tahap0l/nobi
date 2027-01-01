// What the mascot says by itself: Rust has the moment (src-tauri/src/nudge.rs), the island the facts
// (src/island/nudges.ts), the bubble the words (src/talk/says.ts).

import type { Occasion } from "./bridge";

/** One line: when, what, and how that stands. */
export interface FactRow {
  time: string;
  text: string;
  is?: string;
  /** The colour of its calendar, or of its session, as a style. */
  bar?: string;
}

export interface Facts {
  /** What to call the user, or "". */
  name: string;
  /** The day, or the sessions that ended. */
  rows: FactRow[];
  /** So many more than fit. */
  more: number;
  /** The one thing to know about the weather, or "". */
  weather: string;
  /** Who waits, and for how long. */
  session: string;
  minutes: number;
  /** The day of theirs that it is about (occasion.ts). */
  theirs?: Pick<Occasion, "kind" | "said" | "time">;
}
