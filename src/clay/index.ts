// The one studio a page has, and whether the mascots are in the round there at all.

import type { MascotTheme } from "../core/mascot-theme";
import type { Figure } from "./figure";
import { FIGURES } from "./figures/index";
import { Studio } from "./studio";

let studio: Studio | null | undefined;
let wanted = true;

/** Flat, as they were drawn before: where the computer can't, and for whoever wants them so. */
export function inTheRound(on: boolean): void {
  wanted = on;
}

/** The studio, if this page has one and it is lit. */
export function lit(): Studio | null {
  if (!wanted) return null;
  if (studio === undefined) studio = typeof document === "undefined" ? null : Studio.open();
  return studio && !studio.lost ? studio : null;
}

export const figureOf = (theme: MascotTheme): Figure | null => FIGURES[theme] ?? null;
