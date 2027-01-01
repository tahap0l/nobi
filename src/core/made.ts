// The pictures a session's turn has made or changed (src-tauri/src/made.rs), as the page knows them.

/** One of them, by its number: where it lies only Rust knows. */
export interface Made {
  id: string;
  /** From the project's folder on, or its name alone. */
  file: string;
  /** There is one as it was before the turn. */
  was: boolean;
}

/** Why one can't be shown, in Rust's words (`No` in picture_head.rs). */
export const NOT_SHOWN = ["gone", "large", "broken"] as const;
export const whyNot = (said: unknown): (typeof NOT_SHOWN)[number] => NOT_SHOWN.find((why) => String(said).includes(why)) ?? "broken";

/** The one that is open large (State.made), and how far the slider is, in hundredths. */
export interface OpenMade {
  session: string;
  id: string;
  slide: number;
}
