// Everything a figure has on it and about it that is no part of it: what it wears, what it holds for its work, what
// it shows over its head. The engine (owl.ts) says what there is, as it says it to the drawn mascots; here it is put
// on the figure's bones, in the same picture and under the same light.

import type { Character } from "../../baykus/cast";
import type { Garbed } from "../../baykus/garb";
import { lookOf, type Bones, type Figure, type Pose } from "../figure";
import type { Studio } from "../studio";
import { wearing, type Worn } from "./clothes";
import { dressed } from "./garments";
import { Shown, THINGS } from "./kit";
import { lettered, type Letter } from "./letter";
import { Air } from "./signs";
import { knitArms, knitting, umbrella } from "./pastimes";
import { armsAt, lightOf, touching, working, type Work } from "./props";

/** What a figure has with it this frame. */
export interface Carried {
  /** The drawn mascot it is: where a piece suits it and in which colours is said there (`Character.wears`). Null for a figure that is nobody's. */
  who: Character | null;
  /** What it has on its head; null: nothing. And on its body beside that. */
  worn: Worn | null;
  also?: Garbed | null;
  /** The session's colour: a bow at the neck is that ribbon. */
  accent: string | null;
  /** What it works with and how much of it is there (0..1.1), and headphones, so far on (0..1). */
  work: Work;
  /** What it does with its own hands while it is calm, by the same weight: a hat on its needles, so far done and of that yarn, or an umbrella. */
  /** The letter or the note in its hand. */
  letter?: Letter | null;
  /** What is in the air about it: its signs. */
  air?: Air;
  pastime?: { knit: { done: number; yarn: number } } | "umbrella" | null;
}

/** Nothing in its hands, nothing on its ears. */
export const IDLE: Work = { prop: null, w: 0, music: 0 };

/**
 * What its arms do about what it has: as the engine has them, but for a hand that holds something up. And the light
 * that falls on it from what it holds, which the studio has to know of before the figure is drawn.
 */
export function ready(studio: Studio, f: Figure, p: Pose, has: Carried): Pose {
  const light = lightOf(f, p, has.work);
  if (light) studio.spot(light.at, light.light, light.reach);
  const held = has.pastime && has.pastime !== "umbrella" ? knitArms(f, p) : armsAt(f, p, has.work);
  // A hand that touches the face reaches it, whatever else the arm was at.
  const arms: Pose["arms"] = p.g.touch > 0.02 ? [held[0], touching(f, p, held[1], p.g.touch)] : held;
  return arms === p.arms ? p : { ...p, arms };
}

/**
 * Draws all of it, for `pose` to call between what is solid of the figure and what is glass. `wait`: what is there in
 * full from the first picture on is cast at once and not a moment later. False: something of it is still being cast (`THINGS`).
 */
export function carry(studio: Studio, bones: Bones, f: Figure, p: Pose, has: Carried, wait = false): boolean {
  const shown = new Shown(studio, bones, p, wait);
  // In the lamp's picture an eye is no eye: nothing shows it again there.
  working(shown, f, p, has.worn?.piece === "specs" ? { ...has.work, specs: true } : has.work, studio.shading ? null : lookOf(f, p, 1));
  if (bones.limbs && has.pastime === "umbrella") umbrella(shown, f, p, has.work.w);
  else if (bones.limbs && has.pastime && has.pastime !== "umbrella") knitting(shown, f, p, has.work.w, has.pastime.knit.done, has.pastime.knit.yarn);
  if (has.letter && bones.limbs) lettered(shown, f, p, has.letter);
  if (has.worn) wearing(shown, f, p, has.who, has.worn, has.work.music, has.accent);
  if (has.also && bones.limbs) dressed(shown, f, p, has.also, has.work.music, has.accent);
  has.air?.show(shown);
  shown.end();
  return !shown.lacks;
}

export { covers } from "./clothes";
export { Air, THINGS };
export type { Work, Worn };
