// A card that was answered stays for a moment as a picture of that, and then goes: a request's (views.ts `leave`), and a
// script's question (asked.ts). The answer itself went out with the press; the style sheet moves the rest (`leaves`).

import { D } from "../core/tempo";

/** What became of a card: allowed with a click or by holding on, sent back (a no, the terminal, a plan with a note), or answered elsewhere. */
export type Farewell = "allow" | "seal" | "back" | "gone";

/** What is next comes a frame before the card is out of sight, so that the island never shows nothing. */
const LAST_FRAME_MS = 16;
/** So long it stays. */
export const FAREWELL_MS: Record<Farewell, number> = {
  gone: D.fast - LAST_FRAME_MS, back: D.fast - LAST_FRAME_MS, allow: 2 * D.fast - LAST_FRAME_MS, seal: 3 * D.fast - LAST_FRAME_MS,
};
