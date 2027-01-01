// Three small things of its own for each mascot, beside the one number only its kind has (tricks.ts): a cat
// washes its face and a robot runs a self-test. Small like what everybody does (fidgets.ts), and more often seen.

import type { MascotTheme } from "../core/mascot-theme";
import { FIDGETS } from "./fidgets";
import { ANIMALS } from "./quirks-animals";
import { MEADOW } from "./quirks-meadow";
import { NEWCOMERS } from "./quirks-new";
import { OTHERS } from "./quirks-others";
import { TREATS } from "./quirks-treats";
import type { Trick } from "./tricks";

/** What only one of them does between its numbers. */
export const QUIRKS: Record<MascotTheme, readonly Trick[]> = { ...ANIMALS, ...OTHERS, ...NEWCOMERS, ...TREATS, ...MEADOW };

/** What somebody leaves out of what everybody does: it means something else on them. */
const NOT: Partial<Record<MascotTheme, readonly string[]>> = {
  // Its hand at its face has the cloth in it: that is its number.
  robot: ["scratch"],
  // It has no hand to scratch with: its oars stay inside.
  paperboat: ["scratch"],
};

/** The small things of one of them: everybody's, and its own. */
export function smallThings(theme: MascotTheme): { everybodys: readonly Trick[]; own: readonly Trick[] } {
  const not = NOT[theme] ?? [];
  return { everybodys: FIDGETS.filter((trick) => !not.includes(trick.name)), own: QUIRKS[theme] };
}
