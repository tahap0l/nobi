// Everything a figure has on it and about it that is no part of it: what it wears, what it holds for its work, what
// it shows over its head. The engine (owl.ts) says what there is, as it says it to the drawn mascots; here it is put
// on the figure's bones, in the same picture and under the same light.

import type { Character } from "../../baykus/cast";
import type { Bones, Figure, Pose } from "../figure";
import type { Studio } from "../studio";
import { wearing, type Worn } from "./clothes";
import { Shown } from "./kit";

/** What a figure has with it this frame. */
export interface Carried {
  /** The drawn mascot it is: where a piece suits it and in which colours is said there (`Character.wears`). Null for a figure that is nobody's. */
  who: Character | null;
  /** What it has on; null: nothing. */
  worn: Worn | null;
  /** The session's colour: a bow at the neck is that ribbon. */
  accent: string | null;
  /** Headphones, so far on (0..1). */
  music: number;
}

/**
 * Draws all of it, for `pose` to call between what is solid of the figure and what is glass. `wait`: what is there in
 * full from the first picture on is cast at once and not a moment later.
 */
export function carry(studio: Studio, bones: Bones, f: Figure, p: Pose, has: Carried, wait = false): void {
  const shown = new Shown(studio, bones, p, wait);
  if (has.worn && bones.limbs) wearing(shown, f, p, has.who, has.worn, has.music, has.accent);
  shown.end();
}

export { covers } from "./clothes";
export type { Worn };
