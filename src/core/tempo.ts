// The times and the curves everything on the island moves by, for what script moves. tones.css has the same for
// what the style sheets move (`--d-…`, `--ease-…`); tests/styles.test.mjs holds the two to one another.

import { cubicBezier } from "./anim";

/** In milliseconds: a press or something that goes, a change of state, something that comes, the light, a second hand. */
export const D = { fast: 120, state: 180, move: 280, light: 460, tick: 900 } as const;

/** For what comes: fast at first, then slower and slower. */
export const easeOut = cubicBezier(0.2, 0.8, 0.2, 1);
/** The same for `Element.animate`. */
export const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** For what goes. */
export const easeIn = cubicBezier(0.4, 0, 1, 1);
/** Past its end and back, for what is small. */
export const easeSpring = cubicBezier(0.3, 1.35, 0.5, 1);
