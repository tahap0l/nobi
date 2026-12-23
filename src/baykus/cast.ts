// The mascots. The engine (owl.ts) owns all movement: springs, moods, emotes,
// hops, waves, blinks. A character says what it looks like: a palette, the
// silhouettes of its head and body, where its eyes and shoulders are, and the
// parts that are its own. So every one of them breathes, listens and reacts the
// same way, and none of them is another one repainted.
//
// Original artwork; nothing is imported.

import type { MascotTheme } from "../core/mascot-theme";
import { hawk, canary, eagle, owl, penguin } from "./birds";
import { fox, kangal, lion, panda, vancat, wolf } from "./beasts";
import { chameleon, dragon, octopus } from "./others";
import type { Outline, Stage } from "./stage";
import { cactus, lantern, mushroom, nazar } from "./things";

export interface Palette {
  headTop: string;
  headBottom: string;
  bodyTop: string;
  bodyBottom: string;
  belly: string;
  bellyMark: string;
  /** Wings, arms or tentacles: from the shoulder to the tip, and their light edge. */
  wing: string;
  wingTip: string;
  wingEdge: string;
  /** What the shade on every shape is mixed with: a deep tone of the character's own. */
  shadow: string;
  /** Mouth and closed eyes; `lash` where the eyes sit on something as dark as that. */
  line: string;
  lash?: string;
  lid: string;
  irisRim: string;
  iris: string;
  irisAmber: string;
  irisRed: string;
  pupil: string;
  beak: string;
  beakDark: string;
  nose: string;
  mouth: string;
  tongue: string;
  feet: string;
  crease: string;
  claw: string;
  blush: string;
  /** Dark and light markings, and the inside of the ears. */
  mark: string;
  light: string;
  inner: string;
}

/**
 * Where the signs in the air stand (owl units, for a mascot of any size): in
 * the clear beside its head, whatever that has there. Measured on the pose each
 * sign comes with, through all of its movement.
 */
export interface SignPlaces {
  /** The middles of the "!" and of the "?". */
  bang: readonly [x: number, y: number];
  question: readonly [x: number, y: number];
  /** Where a sleeper's z's set out from, and the first of the dots of a thought. */
  z: readonly [x: number, y: number];
  dots: readonly [x: number, y: number];
  /** Where a drop of sweat begins to run, and the middle of the arcs a voice comes in on. */
  drop: readonly [x: number, y: number];
  voice: readonly [x: number, y: number];
  /** How high the badge of a decision stands. */
  badge: number;
}

export interface Character {
  colors: Palette;
  head: Outline;
  body: Outline;
  eye: {
    x: number;
    y: number;
    r: number;
    /** Height for width, and how far the outer corners are raised (rad). */
    tall?: number;
    tilt?: number;
    /** The right eye's own colour. */
    right?: string;
    /** How much of a slit the pupil is, 0..1. */
    slit?: number;
  };
  shoulder: { x: number; y: number };
  /** How far the head reaches with its ears, horns or mane: half its width, its top, and below its chin. */
  bust: readonly [half: number, top: number, bottom?: number];
  /** Where its signs stand, where the owl's places (`SIGN_AT` in owl.ts) are not in clear air. */
  signs?: Partial<SignPlaces>;
  /** Limbs in front of the head: arms, which a mane or a ruff would hide. "holding": only while there is something in them. */
  limbsInFront?: boolean | "holding";
  /** How much its outline bristles when it is startled: 1 for feathers and fur, 0 for skin. */
  fluff?: number;
  /** How dark the head's shadow on the chest is. */
  neck?: number;
  /** Takes on the colour of what is going on, this far (0..1). */
  changes?: number;
  /** Only its head does: a lantern's glass, not its brass. */
  headChanges?: boolean;
  /** One great eye in the middle (`eye.x` is 0) instead of two: an `eyeball` of its own, and cheeks where it draws them. */
  single?: boolean;
  /** Resting cheek blush, 0..1. */
  blush?: number;
  /** A tail that shows, so an idle flick of it is worth playing. */
  hasTail?: boolean;
  /** Something of it that always moves faster than breath does: hundredths of its width a second. */
  flows?: number;
  /** Behind the body. */
  tail?(s: Stage, C: Palette): void;
  /** Over the body: belly, bib, feet. */
  torso(s: Stage, C: Palette): void;
  /** One limb in its own frame (outwards is −x, down is +y), `raise` 0..1.5. */
  limb(s: Stage, C: Palette, raise: number, side: number): void;
  /** Behind the head: ears, mane, horns. */
  behind?(s: Stage, C: Palette, head: Outline): void;
  /** On the head, under the eyes, clipped to its silhouette. */
  face?(s: Stage, C: Palette): void;
  /** Beak or snout. x = 0 is where it points. */
  muzzle(s: Stage, C: Palette): void;
  /** How far the muzzle stands out of the face: it turns further than the eyes do. */
  out?: number;
  /** In front of everything on the head. */
  front?(s: Stage, C: Palette, head: Outline): void;
  /** Worn on the head, over everything on it and whichever way it is turned: a hood, a cap. */
  cap?(s: Stage, C: Palette, head: Outline): void;
  /** In front of the head and behind the hands, in the body's frame: the pot it sits in. It wears the session's colour. */
  rim?(s: Stage, C: Palette, accent: string | null): void;
  /** Stretches the head above its middle, for a character without ears to raise. */
  crown?(s: Stage): number;
  /** An eye of another make than the others': in its own frame, `open` 0..1. */
  eyeball?(s: Stage, C: Palette, side: number, r: number, open: number): void;
  /** A collar of its own, in the session's colour when there is one; `y` is its lowest point. */
  neckwear?(s: Stage, C: Palette, accent: string | null, y: number): void;
  /** The colour of its lids this frame, when the light on them changes. */
  lid?(s: Stage, C: Palette): string;
  /** In the eye's frame, over the eye. */
  brow?(s: Stage, C: Palette, side: number, r: number): void;
  /** The back of the head, while it turns right round: `x` is its middle, `k` (0..1) how squarely we see it. */
  nape?(s: Stage, C: Palette, x: number, k: number): void;
}

export const CAST: Record<MascotTheme, Character> = {
  owl, wolf, hawk, octopus, lion, canary, eagle, fox, kangal, vancat, panda, penguin, dragon, chameleon,
  lantern, nazar, cactus, mushroom,
};
