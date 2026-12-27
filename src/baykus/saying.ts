// What a mascot does with its head, its brows and its hands while it says something: a question is asked with the
// head to one side and an open hand, a joke ends in a wink, a doubt looks away. The talking side says which kind of
// line it is (`OwlEngine.say`), and for how long; the gesture is laid over that time.
//
// Like a trick (tricks.ts), a gesture only says where things are: `u` is how far through the line it is, 0 to 1.
// The engine eases it in and out, moves the mouth where no voice does, and leaves it out where nothing may move.

import { seg } from "../core/anim";
import { bump, go, there } from "./fidgets";
import type { Kicks, Moves } from "./tricks";

export const SAYINGS = [
  "tell", "greeting", "farewell", "question", "joke", "doubt", "think", "yes", "no", "thanks", "sorry", "wow", "cheer", "shrug", "whisper",
  "list", "soft",
] as const;
export type Saying = (typeof SAYINGS)[number];

export const isSaying = (kind: unknown): kind is Saying => typeof kind === "string" && (SAYINGS as readonly string[]).includes(kind);

/** The parts of an expression a gesture may set (owl.ts has them all). */
type Look = "open" | "slant" | "eye" | "pupil" | "happy" | "tuft" | "tilt" | "nod" | "wingL" | "wingR" | "gazeX" | "gazeY" | "blush" | "puff" | "squint";

/** What a gesture adds to the body. */
export type Told = Pick<Moves, "mouth" | "roll" | "turn" | "lean" | "tall" | "lift" | "x" | "touch" | "hold">;

// Eyes that smile are shut for it (`happy` near 1) or hardly narrowed (below a quarter): held half way they are
// neither, so no gesture holds them there.

export interface Gesture {
  /** Seconds it takes where nobody says how long the line is. */
  dur: number;
  /** How wide its mouth goes for a syllable, against a plain sentence's; and whether its hands talk along as they do in one. */
  mouth?: number;
  hands?: false;
  /** It may as well be done the other way round. */
  sided?: true;
  /** A wave goes with it, this far through the line. */
  wave?: number;
  look?(to: (part: Look, value: number) => void, u: number): void;
  move?(m: Told, u: number): void;
  /** Moments, by how far through the line; `spirited` ones are left out by one that is tired or sulks. */
  beats?: readonly (readonly [at: number, what: (k: Kicks) => void, spirited?: true])[];
}

const TAU = Math.PI * 2;

/** In over the first part of the line, out over its last. */
const through = (u: number, into = 0.18, out = 0.8): number => there(u, 0, into, out, 1, 0.08, 0.08);

export const GESTURES: Record<Saying, Gesture> = {
  // A plain sentence: the hands talk along (owl.ts), and the head goes with the stress.
  tell: {
    dur: 1.8,
    look(to, u) {
      to("tilt", 0.05 * Math.sin(u * TAU * 1.5) * through(u));
    },
  },
  // Up comes the head, bright eyes, a wave.
  greeting: {
    dur: 1.6,
    wave: 0.05,
    look(to, u) {
      const w = through(u, 0.14, 0.7);
      to("eye", 1 + 0.1 * w);
      to("tuft", 0.7 * w);
      to("happy", there(u, 0.04, 0.16, 0.36, 0.5, 0, 0));
      to("nod", -2.2 * bump(u, 0, 0.4));
      to("wingL", 0);
    },
    move(m, u) {
      m.tall = 0.03 * bump(u, 0, 0.35);
      m.roll = 0.07 * there(u, 0.1, 0.3, 0.6, 0.85);
    },
    beats: [[0.08, (k) => k.hop(3.5, 0.24), true]],
  },
  // A slower wave, and a small bow at the end.
  farewell: {
    dur: 1.8,
    wave: 0.3,
    look(to, u) {
      to("tilt", 0.12 * through(u, 0.3, 0.85));
      to("happy", 0.2 * bump(u, 0.3, 0.7));
      to("nod", 2.6 * bump(u, 0.66, 0.98));
      to("open", 1 - 0.7 * bump(u, 0.7, 0.96));
      to("wingL", 0);
    },
  },
  // The head to one side, an ear up, an open hand; it ends on the user and stays there.
  question: {
    dur: 1.9,
    sided: true,
    look(to, u) {
      const w = go(u, 0.1, 0.5, 0.15, 0.1) * (1 - seg(u, 0.94, 1));
      to("tilt", 0.24 * w);
      to("tuft", 0.55 * w);
      to("eye", 1 + 0.1 * w);
      to("slant", -0.18 * w);
      to("wingR", 0.5 * go(u, 0.18, 0.6, 0.1, 0.15) * (1 - seg(u, 0.9, 1)));
      to("wingL", 0);
      to("gazeX", 0);
      to("gazeY", 0.12 * w);
      to("nod", -1.4 * w);
    },
    move(m, u) {
      m.roll = 0.05 * go(u, 0.14, 0.55) * (1 - seg(u, 0.92, 1));
      m.tall = 0.016 * bump(u, 0.55, 0.95);
      // What is left of its last word: a mouth that waits for the answer.
      m.mouth = 0.2 * seg(u, 0.84, 0.9) * (1 - seg(u, 0.97, 1));
    },
    beats: [[0.3, (k) => k.flick(1, 5)]],
  },
  // A grin through it, shoulders that go with the laugh, and a wink where the joke is.
  joke: {
    dur: 2,
    sided: true,
    look(to, u) {
      // No more of a smile than leaves the other eye open: a wink with both shut is none.
      to("happy", 0.22 * through(u, 0.2, 0.92));
      to("tilt", -0.1 * through(u, 0.25, 0.9));
      to("squint", go(u, 0.7, 0.78, 0, 0) * (1 - go(u, 0.88, 0.97, 0, 0)));
      to("tuft", 0.4 * through(u));
      to("blush", 0.3 * bump(u, 0.6, 1));
    },
    move(m, u) {
      m.tall = -0.014 * (bump(u, 0.52, 0.6) + bump(u, 0.62, 0.7) + bump(u, 0.72, 0.8));
      m.roll = -0.05 * bump(u, 0.66, 0.98);
    },
    beats: [[0.54, (k) => k.squash(1.2), true], [0.64, (k) => k.squash(1.2), true], [0.74, (k) => k.squash(1), true]],
  },
  // It looks away, a hand at its chin, the head slowly to one side.
  doubt: {
    dur: 2.2,
    sided: true,
    mouth: 0.7,
    hands: false,
    look(to, u) {
      const w = through(u, 0.3, 0.86);
      to("gazeX", -0.75 * w);
      to("gazeY", 0.3 * w);
      to("tilt", -0.16 * go(u, 0.1, 0.7, 0.05, 0.05) * (1 - seg(u, 0.9, 1)));
      to("slant", 0.16 * w);
      to("squint", 0.35 * w);
      to("tuft", -0.2 * w);
      to("open", 1 - 0.14 * w);
      to("wingL", 0);
    },
    move(m, u) {
      const w = through(u, 0.3, 0.86);
      m.touch = 0.82 * w;
      m.turn = -0.2 * w;
      m.lean = -0.02 * w;
    },
  },
  // Up and away, and still: let me see.
  think: {
    dur: 1.6,
    sided: true,
    mouth: 0.6,
    hands: false,
    look(to, u) {
      const w = through(u, 0.25, 0.8);
      to("gazeX", 0.5 * w);
      to("gazeY", 0.85 * w);
      to("tilt", 0.1 * w);
      to("open", 1 - 0.08 * w);
      to("wingL", 0);
      to("wingR", 0);
      to("tuft", 0.15 * w);
    },
    move(m, u) {
      m.turn = 0.12 * through(u, 0.3, 0.8);
    },
  },
  // Two small nods.
  yes: {
    dur: 1.3,
    look(to, u) {
      to("nod", 3.2 * (bump(u, 0.08, 0.36) + 0.8 * bump(u, 0.42, 0.68)));
      to("happy", 0.2 * through(u, 0.2, 0.85));
      to("tuft", 0.3 * through(u));
    },
    move(m, u) {
      m.tall = -0.012 * (bump(u, 0.08, 0.36) + bump(u, 0.42, 0.68));
    },
  },
  // A small shake of the head: softer than the no of a decision.
  no: {
    dur: 1.4,
    hands: false,
    look(to, u) {
      to("slant", -0.12 * through(u));
      to("open", 1 - 0.1 * through(u));
      to("wingL", 0);
      to("wingR", 0);
    },
    move(m, u) {
      m.turn = 0.26 * Math.sin(u * TAU * 2.2) * bump(u, 0.04, 0.72);
    },
  },
  // Eyes shut, the head bowed, warm cheeks, both hands together.
  thanks: {
    dur: 1.8,
    hands: false,
    look(to, u) {
      const bow = there(u, 0.2, 0.46, 0.7, 0.92, 0.1, 0.06);
      to("open", 1 - 0.88 * bow);
      to("nod", 3.4 * bow);
      to("blush", 0.85 * through(u, 0.2, 0.95));
      to("happy", there(u, 0.72, 0.8, 0.9, 0.99, 0, 0));
      to("tuft", -0.15 * bow);
      to("wingL", 0.1 * bow);
      to("wingR", 0.1 * bow);
    },
    move(m, u) {
      const bow = there(u, 0.2, 0.46, 0.7, 0.92, 0.1, 0.06);
      m.hold = 0.55 * bow;
      m.tall = -0.02 * bow;
    },
  },
  // Small: ears and eyes down.
  sorry: {
    dur: 1.9,
    mouth: 0.7,
    hands: false,
    look(to, u) {
      const w = through(u, 0.22, 0.88);
      to("tuft", -0.85 * w);
      to("nod", 2.6 * w);
      to("gazeY", -0.6 * w);
      to("slant", -0.5 * w);
      to("open", 1 - 0.24 * w);
      to("wingL", 0);
      to("wingR", 0);
    },
    move(m, u) {
      m.tall = -0.03 * through(u, 0.22, 0.88);
    },
  },
  // Eyes wide, back it leans, the hands come up a little.
  wow: {
    dur: 1.5,
    look(to, u) {
      const w = there(u, 0.02, 0.2, 0.6, 0.95, 0, 0.14);
      to("eye", 1 + 0.26 * w);
      to("pupil", 1 - 0.3 * w);
      to("tuft", w);
      to("wingL", 0.46 * w);
      to("wingR", 0.46 * w);
      to("open", 1);
      to("nod", -1.6 * w);
    },
    move(m, u) {
      const w = there(u, 0.02, 0.2, 0.6, 0.95, 0, 0.14);
      m.tall = 0.035 * w;
      m.mouth = 0.5 * bump(u, 0, 0.3);
    },
    beats: [[0.03, (k) => k.ruffle(4)], [0.03, (k) => k.squash(-2)]],
  },
  // Both hands up, and off the ground for it.
  cheer: {
    dur: 1.6,
    look(to, u) {
      const w = there(u, 0.04, 0.26, 0.7, 0.96, 0.1, 0.1);
      to("wingL", 0.95 * w);
      to("wingR", 0.95 * w);
      to("happy", w);
      to("tuft", w);
      to("blush", 0.4 * w);
    },
    beats: [[0.12, (k) => k.hop(7, 0.34), true]],
  },
  // Both hands out, the head to one side: no idea.
  shrug: {
    dur: 1.5,
    sided: true,
    hands: false,
    look(to, u) {
      const w = there(u, 0.1, 0.36, 0.66, 0.94, 0.2, 0.12);
      to("wingL", 0.42 * w);
      to("wingR", 0.42 * w);
      to("tilt", 0.15 * w);
      to("slant", -0.2 * w);
      to("eye", 1 + 0.06 * w);
      to("tuft", 0.3 * w);
      to("nod", -1 * w);
    },
    move(m, u) {
      m.tall = 0.03 * there(u, 0.1, 0.36, 0.66, 0.94, 0.2, 0.12);
    },
    beats: [[0.72, (k) => k.squash(1.4)]],
  },
  // It leans in, a hand beside its mouth, and looks whether anybody listens.
  whisper: {
    dur: 2.1,
    sided: true,
    mouth: 0.5,
    hands: false,
    look(to, u) {
      const w = through(u, 0.2, 0.88);
      to("gazeX", 0.7 * (bump(u, 0.1, 0.3) - bump(u, 0.34, 0.52)) * w);
      to("squint", 0.25 * w);
      to("eye", 1 - 0.05 * w);
      to("tuft", 0.5 * w);
      to("wingL", 0);
      to("nod", 1.6 * w);
    },
    move(m, u) {
      const w = through(u, 0.2, 0.88);
      m.touch = 0.56 * w;
      m.tall = -0.035 * w;
      m.lean = 0.03 * w;
    },
  },
  // One, two, three, on one hand.
  list: {
    dur: 2.4,
    hands: false,
    look(to, u) {
      const up = through(u, 0.12, 0.9);
      const beats = bump(u, 0.16, 0.34) + bump(u, 0.42, 0.6) + bump(u, 0.68, 0.86);
      to("wingR", 0.62 * up + 0.16 * beats);
      to("wingL", 0);
      to("gazeX", 0.42 * beats);
      to("gazeY", -0.1 * beats);
      to("nod", 1.2 * beats);
      to("tuft", 0.3 * up);
    },
  },
  // For somebody who is in a bad way: turned to them, still, one slow blink. No bounce, no hands.
  soft: {
    dur: 2.4,
    mouth: 0.6,
    hands: false,
    look(to, u) {
      const w = through(u, 0.25, 0.9);
      to("gazeX", 0);
      to("gazeY", 0);
      to("slant", -0.28 * w);
      to("tilt", 0.06 * w);
      to("tuft", -0.18 * w);
      to("open", 1 - 0.9 * there(u, 0.36, 0.48, 0.56, 0.72, 0, 0));
      to("wingL", 0);
      to("wingR", 0);
      to("happy", 0);
      to("nod", 0.8 * w);
    },
  },
};

/**
 * How open the mouth is `sec` seconds into a line of `len` seconds that nobody speaks out loud: syllables of
 * uneven length and weight, a breath between two groups of them, and shut before the line is over. `seed` makes
 * two lines differ.
 */
export function syllables(sec: number, len: number, seed: number): number {
  if (sec <= 0.06 || sec >= len - 0.12) return 0;
  // About five and a half a second, each a little longer or shorter than the last.
  const rate = 5.5;
  const at = sec * rate + 0.6 * Math.sin(sec * 2.3 + seed);
  const n = Math.floor(at);
  const u = at - n;
  const h = (k: number) => {
    const x = Math.sin((n + k) * 12.9898 + seed * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  // Every few syllables it takes a breath.
  if (h(1) < 0.16) return 0;
  const weight = 0.45 + 0.55 * h(2);
  return weight * Math.sin(Math.PI * u) ** 0.8;
}
