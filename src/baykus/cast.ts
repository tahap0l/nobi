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
import { astronaut, cloud, ghost, robot } from "./figures";
import { chameleon, dragon, octopus } from "./others";
import type { Wears } from "./clothes";
import type { Outline, Stage } from "./stage";
import { bee, hedgehog, seal } from "./meadow";
import { cactus, lantern, mushroom, nazar } from "./things";
import { balloon, lokum, simit } from "./treats";
import { goldfish, paperboat, tea } from "./wares";
import { phoenix, squirrel, stag, stork, tortoise } from "./wild";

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
  /** How far to either side the rings of a call begin; without it, a little inside of what its head reaches. */
  ring?: number;
}

/** How a character goes on foot. */
export interface Gait {
  /** Two steps take this long (s), and each foot holds the ground for this part of them. */
  stride: number;
  hold: number;
  /** So high a foot lifts, and the body with it: a small bob over the foot it stands on, or a leap from one to the other. */
  up: number;
  bob: number;
  leaps?: boolean;
}

export interface Character {
  colors: Palette;
  head: Outline;
  /** Left out by one that is all of a piece: its head is the whole of it. */
  body?: Outline;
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
    /** How far what is round the eye reaches, against the eye: a turret, a ring. Glasses go round that. */
    socket?: number;
    /** The small light in it is a star. */
    star?: boolean;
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
  /** So high it floats, for one that does not stand: the ground is where the others' feet are. */
  floats?(s: Stage): number;
  /** It has no feet to stroll on: it glides, and leans into its way. */
  glides?: boolean;
  /** Its own way to go on foot; the others take short steps (`STEPS` in owl.ts). */
  gait?: Gait;
  /** How little it weighs: its hops take so many times as long, and its limbs and its head come after as slowly. */
  light?: number;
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
  /** Something in it is liquid: the engine keeps how it leans and swings (`Stage.slosh`). */
  sloshes?: boolean;
  /**
   * How little it gives, 0..1: one made of paper or of horn is not squashed by a landing nor stretched by a leap, and
   * does not swell with its breath. It shows these on itself in its own way (`Stage.squash`, `Stage.stretch`).
   */
  stiff?: number;
  /**
   * It stays on the ground where the others hop: glass does not leap. What is alive in it does (`Stage.lift` says
   * how high the hop would be).
   */
  rooted?: boolean;
  /** Its limbs are not where its body is, but go with what swims in it: where that is against the body's middle, and how large against its own size. */
  limbsAt?(s: Stage): readonly [x: number, y: number, size: number];
  /**
   * What swims in it is kept inside it: called in the body's frame before its head, and before each of its limbs,
   * to set the clip they are drawn in. Whatever leaves that on purpose is left room for there.
   */
  within?(s: Stage, part: "head" | "limb"): void;
  /** Where it has hold of an umbrella, where that is not at the end of a limb that hangs from its shoulder. */
  grip?(s: Stage): readonly [x: number, y: number];
  /** It is still for long, then does two or three small things one upon the other, and is still again. */
  bursts?: boolean;
  /** How far it leans by itself just now (rad), for one that is never quite in balance: no further than a breath is seen. */
  sways?(s: Stage): number;
  /** The radius its face goes round on when it turns, where that is not half its width: a flat thing is wider than its face goes. */
  round?: number;
  /**
   * What it does when something stirs or happens beside it, where the others only look: one of its own small things,
   * by name (the stag stops in mid-step). Now and then, not every time.
   */
  heeds?: string;
  /**
   * Its tail stands far out to its right. In a room hardly wider than itself (`OwlEngine.narrow`: the window of
   * the mascot on the desktop) it swings out no further than this (rad), and nothing it does pushes it out.
   */
  tailOut?: number;
  /**
   * Something of it that moves by itself faster than breath does: hundredths of its
   * width a second, as it is now where that depends on something. Light that comes
   * and goes counts for as much as makes its steps too small to see.
   */
  flows?: number | ((s: Stage) => number);
  /** Behind the body. */
  tail?(s: Stage, C: Palette): void;
  /** Over the body: belly, bib, feet. */
  torso(s: Stage, C: Palette): void;
  /** One limb in its own frame (outwards is −x, down is +y), `raise` 0..1.5. */
  limb(s: Stage, C: Palette, raise: number, side: number): void;
  /** Behind the head: ears, mane, horns. */
  behind?(s: Stage, C: Palette, head: Outline): void;
  /** Fills the head, whose path is on the canvas: for one that two colours from top to bottom don't make. */
  skin?(s: Stage, C: Palette): void;
  /** On the head, under the eyes, clipped to its silhouette. */
  face?(s: Stage, C: Palette): void;
  /** Beak or snout. x = 0 is where it points. */
  muzzle(s: Stage, C: Palette): void;
  /** How far the muzzle stands out of the face: it turns further than the eyes do. */
  out?: number;
  /** In front of everything on the head. */
  front?(s: Stage, C: Palette, head: Outline): void;
  /** Where clothes (`clothes.ts`) suit it, where the places worked out from its head don't. */
  wears?: Wears;
  /** The frame of its reading glasses, where a dark one would not show on its face. */
  frames?: string;
  /** A head with corners: how round headphones go over them. */
  corner?: number;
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
  /** It wears that round the whole of itself, under its arms. */
  belted?: boolean;
  /** Where its neck is, where that is not just below its head: a glass has its waist. What is tied round a neck is tied there. */
  collar?: number;
  /**
   * Where what it wears on its body is drawn, where its head is not over its body but beside it: the middle of its neck,
   * and how large it is there, 0 while its head is in.
   */
  throat?(s: Stage): readonly [x: number, y: number, size: number];
  /** The colour of its lids, for a face that changes its own. */
  lid?(s: Stage): string;
  /** In the eye's frame, over the eye. */
  brow?(s: Stage, C: Palette, side: number, r: number): void;
  /** The back of the head, while it turns right round: `x` is its middle, `k` (0..1) how squarely we see it. */
  nape?(s: Stage, C: Palette, x: number, k: number): void;
  /**
   * Behind and in front of everything, where the mascot stands and not where it
   * hops or leans to: a shadow or a puddle on the floor, weather in the air.
   */
  under?(s: Stage, C: Palette): void;
  over?(s: Stage, C: Palette): void;
  /** On the floor it stands on, over its shadow and behind itself: what it has built there. */
  floor?(s: Stage, C: Palette): void;
}

export const CAST: Record<MascotTheme, Character> = {
  owl, wolf, hawk, octopus, lion, canary, eagle, fox, kangal, vancat, panda, penguin, dragon, chameleon,
  robot, ghost, astronaut, cloud,
  lantern, nazar, cactus, mushroom,
  tea, stag, paperboat, stork, goldfish, tortoise, squirrel, phoenix,
  lokum,
  balloon,
  simit,
  hedgehog,
  seal,
  bee,
};
