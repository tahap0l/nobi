// The tortoise, in the round: a high dome of raised horn plates, a small head on a long neck that stretches out of
// it and goes in, four stubby legs at its corners and a pointed tail. It stands side on, as it was drawn, and looks
// at you over its shoulder. At night it carries a short candle on its back.

import { tortoise as flat } from "../../baykus/wild";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { ball, blown, join, limb, ring, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, halves } from "./common";

const C = flat.colors;
const { sin, cos, min, max, abs, atan2, hypot, acos, PI } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
const HORN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.12 };
const HIDE: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.08 };
const [HORN_LIGHT, SEAM, SKIN_DARK] = ["#E4B850", "#3A3C1C", "#8E7A48"] as const;

// ── How it carries itself ────────────────────────────────────────────────────

/** How far in it is, 0 out to 1 all of it inside: a fright, sleep, what it has not got over yet (the less the better it knows its user), and what a trick does (`Stage.own` above nought). */
const tucked = ({ g }: Pose): number => (g.alone ? 0 : clamp(max(1.3 * g.scare, smooth(g.asleep), smooth((g.ruffled - (0.18 + 0.5 * g.fond)) / 0.24), g.own), 0, 1));
/** How far its neck is stretched up: a trick's (`Stage.own` below nought), a joy, a hand it leans into, a question. */
const craned = (p: Pose): number => clamp(max(-p.g.own, 0.8 * p.g.joy, 0.5 * p.g.pet, 0.7 * p.g.question, 0.5 * p.g.listening), 0, 1) * (1 - tucked(p));

/**
 * It is built side on, and goes the way it stands: what the engine turns a body and a head by as they walk is taken
 * back, about the axis they are turned on. `by`: how far that is for this bone.
 */
const sideOn = ({ g }: Pose, [x, y, z]: V3, by: number): { at: V3; turn: V3 } => {
  const a = by * clamp(g.pace, -1, 1);
  return { at: [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)], turn: [0, -a, 0] };
};

// ── The shell ────────────────────────────────────────────────────────────────

/** The dome: its middle, its top, how high it is, and the rim under it; how deep it is for its width. */
const [SHELL_X, TOP, HIGH, RIM, DEEP] = [-7, -25, 54, 34.6, 0.76] as const;
const egg = ball([0, RIM - 2, 0], 42, HIGH + 3.6, 42 * DEEP);
/** Half an egg, with a soft edge where it is cut off below. */
const dome: Solid = (x, y, z) => { const [d, e] = [egg(x, y, z), y - RIM]; const h = max(2.4 - abs(d - e), 0) / 2.4; return max(d, e) + h * h * 0.6; };
/** How far down the dome a height is, 0 at its top to 1 at its rim, and how far round a place is (0..1). */
const down = (y: number) => acos(clamp(1 - (y - TOP) / HIGH, -1, 1)) / (PI / 2);
const about = (x: number, z: number) => atan2(x, z / DEEP) / (2 * PI) + 0.5;
/**
 * How far a place on it is from the nearest seam between two plates: a ring round the crown, eight seams from that
 * down, the line its rim begins at, and the small plates of the rim, twice as many.
 */
const [CROWN, EDGE] = [0.44, 0.9] as const;
function seam(x: number, y: number, z: number): number {
  const d = down(y);
  const far = hypot(x, z / DEEP);
  const turn = about(x, z);
  const along = (n: number) => abs(((turn * n + 0.5) % 1) - 0.5) * ((2 * PI * far) / n);
  const across = (at: number) => abs(d - at) * 46;
  if (d < CROWN) return across(CROWN);
  if (d < EDGE) return min(across(CROWN), across(EDGE), along(8));
  return min(across(EDGE), along(16));
}
/** Each plate is raised in its middle, and the seams lie between them. */
const shell: Solid = (x, y, z) => { const d = dome(x, y, z); return d > 4 || d < -4 ? d : d - (1.7 * (1 - Math.exp(-((seam(x, y, z) / 4.2) ** 2))) - 0.6) * soft(-y, 1 - RIM, 7 - RIM); };
const shellPaint: Paint = (() => {
  const base = fading(TOP - 10, RIM, "#7E7C34", C.bodyBottom);
  const [dark, light, under] = [rgb(SEAM), rgb(HORN_LIGHT), rgb(C.belly)];
  return (x, y, z, nx, ny, nz) => {
    if (ny > 0.6 && y > RIM - 2) return under;
    const s = seam(x, y, z);
    // Dark in the seams, and a dry light on the middle of every plate.
    const c = mixed(base(x, y, z, nx, ny, nz), light, 0.62 * soft(s, 4.5, 11.5));
    return mixed(c, dark, 0.92 * soft(-s, -2.6, -0.9));
  };
})();
const shellPart: Part = {
  on: "body", loose: 0,
  form: { solid: shell, from: [-46, TOP - 4, -36], to: [46, RIM + 4, 36], fine: 2, paint: shellPaint },
  stuff: HORN,
  // What a trick does with it (`Stage.other`): round about itself, a turn for each.
  moves: (p) => { const to = sideOn(p, [SHELL_X, 0, 0], 1.05); return { at: to.at, turn: [0, to.turn[1] + 2 * PI * p.g.other, 0], about: [0, 0, 0] }; },
};
/** In the session's colour: the edge of its shell, all the way round. */
const edge: Part = {
  on: "body", loose: 0,
  form: { solid: (x, y, z) => ring([0, RIM - 1.6, 0], 39.6, 1.6, "y", 2)(x, y, z / DEEP) * DEEP, from: [-45, RIM - 6, -35], to: [45, RIM + 3, 35], fine: 1.5, paint: () => [1, 1, 1] },
  stuff: HIDE,
  moves: (p) => ({ ...sideOn(p, [SHELL_X, 0, 0], 1.05), about: [0, 0, 0] }),
  tint: ({ accent }) => (accent ? [accent[0], accent[1], accent[2], 1] : [0, 0, 0, 0]),
  shows: ({ accent }) => (accent ? 1 : 0),
};

// ── Legs and tail ────────────────────────────────────────────────────────────

const LONG = 19.6;
const legForm = {
  solid: join(1.2, rope([[0, -3, 0, 6.6], [0.3, 8, 0.4, 6.2], [0.6, LONG - 5.6, 1, 5.8]], 2), ...[-1, 0, 1].map((k) => ball([0.6 + 3.5 * k, LONG - 1.6, 5.4 - abs(k)], 1.7, 1.5, 1.9))),
  from: [-9, -11, -9] as V3, to: [10, LONG + 3, 11] as V3, fine: 1.5,
  paint: ((): Paint => {
    const skin = fading(-2, LONG, C.wing, C.wingTip);
    const [claw, scale] = [rgb(C.claw), rgb(SKIN_DARK)];
    return (x, y, z, nx, ny, nz) => {
      // Scales: two folds across it; and three claws.
      const c = mixed(skin(x, y, z, nx, ny, nz), scale, 0.5 * soft(-min(abs(y - 4.5 - 0.1 * x * x * 0.2), abs(y - 10 - 0.02 * x * x)), -0.9, -0.2));
      return mixed(c, claw, soft(y, LONG - 3.4, LONG - 2.6) * soft(z, 3.2, 4.2));
    };
  })(),
};
/** One of its four legs: where it stands, and how much of a stride after the others it takes its step. Drawn in when it is. */
const leg = (x: number, z: number, after: number): Part => ({
  on: "body", loose: 0, form: legForm, stuff: HIDE,
  moves: (p) => {
    const out = 1 - tucked(p);
    if (out < 0.04) return null;
    const step = p.g.footfall(x, after);
    // Horn does not give: what a landing does to it is taken by its legs.
    return { ...sideOn(p, [x + step.x, 31.4 + step.y, z], 1.05), size: [1, out * (1 - 0.05 * clamp(p.g.squash, -1.5, 1.5)), 1], about: [0, 0, 0] };
  },
});

const TAIL_AT: V3 = [-44, 28, 0];
const tail: Part = {
  on: "body", root: [0, 0, 0], loose: [3, 0.3],
  form: {
    solid: limb([3, -0.5, 0], [-11, 3.6, 0], 3.6, 0.7), from: [-15, -7, -6], to: [9, 9, 6], fine: 1.2,
    paint: plain(SKIN_DARK), gives: (x) => clamp(-x / 11, 0, 1),
  },
  stuff: HIDE,
  bend: ({ g }) => [0, 0.9 * g.wag, 0.4 * g.wag + 0.3 * g.lag],
  moves: (p) => ({ ...sideOn(p, TAIL_AT, 1.05), size: [1 - 0.7 * tucked(p), 1, 1], about: [0, 0, 0] }),
};

// ── Head and neck ────────────────────────────────────────────────────────────

const HEAD = sym([0, -11], [6.6, -10.4], [11.4, -5], [12, 1.6], [9, 7.6], [3.8, 9.8], [0, 10]);
const head = blown(halves(HEAD), -11, 10, 0.98, 2.1);

const BIG = 1.36;
/** Where the middle of its head is, and how large: out beside its shell, up on its neck, or in under the front of it. */
function headAt(p: Pose): readonly [at: V3, size: number] {
  const { g } = p;
  if (g.alone) return [[0, 0, 0], 1];
  const [inn, up] = [tucked(p), craned(p)];
  const x = lerp(lerp(40.6, 38, up), 20, inn) + 3 * g.gazeX * (1 - inn);
  // Inside, it neither nods nor breathes where anybody could see it.
  const y = lerp(lerp(4, -22, up), 21.6, inn) - 2.4 * g.gazeY * (1 - inn) + 0.5 * g.breath * g.live * (1 - inn) - p.headDy * inn;
  // A third larger than it was drawn: in the round a head this small would be all shell.
  return [[x + 3 * (1 - inn), y - 2 * (1 - inn), lerp(11, 1, inn)], BIG * lerp(1, 0.6, inn)];
}
/** What is on its head goes where that is. Made for its middle; an eye to either side of it goes along. */
const carried = (p: Pose, side = 1): Move => {
  const [at, size] = headAt(p);
  const to = sideOn(p, at, 0.55);
  return { at: [side * to.at[0], to.at[1], to.at[2]], turn: [0, side * to.turn[1], 0], size, about: [0, 0, 0] };
};

const headPaint: Paint = (() => {
  const skin = fading(-11, 10, C.headTop, C.headBottom);
  const dark = rgb(SKIN_DARK);
  // Darker over its crown, and a wrinkle under each eye.
  return (x, y, z, nx, ny, nz) => mixed(mixed(skin(x, y, z, nx, ny, nz), dark, 0.42 * soft(-y, 5.5, 10)), dark, 0.5 * soft(-abs(hypot(abs(x) - 5.6, y + 1.6) - 6.2), -0.5, -0.1) * (y > 1.5 && z > 0 ? 1 : 0));
})();

/** A horny beak: a wide, dry line, and two small nostrils over it. */
const BEAK: V3 = [0, 5.4, 9.2];
const beak: Part = {
  on: "head", loose: 0,
  form: {
    // A closed smile: the lower part of a wide ring; and two small nostrils over it.
    solid: join(0, (x, y, z) => max(ring([0, -3.2, 9.6], 9.4, 0.5, "z")(x, y, z + 0.05 * x * x), 4.4 - y), ...[-1, 1].map((k) => ball([1.7 * k, 2, 10.7], 0.7, 0.55, 0.8))),
    from: [-8, 0, 5], to: [8, 8.5, 13], fine: 0.55, paint: plain(C.line),
  },
  stuff: HIDE,
  moves: (p) => {
    const to = carried(p);
    const k = to.size as number;
    // It opens downwards from its own line.
    const tall = 1 + 1.6 * p.g.mouth;
    return { ...to, at: [to.at![0], to.at![1] + BEAK[1] * k * (1 - tall) + 0.8 * k * p.g.mouth, to.at![2]], size: [k * (1 - 0.12 * p.g.mouth), k * tall, k] };
  },
};

/** The neck: wrinkled, and as long as it has to be. It is made a unit long, and laid from under the front of the shell to the head. */
const NECK_AT: V3 = [24, 24, 3];
const NECK = 20;
const neck: Part = {
  on: "head", loose: 0,
  form: {
    solid: ((): Solid => {
      const tube = limb([0, 0, 0], [NECK, 0, 0], 7.4, 6.2);
      // Three folds round it.
      return (x, y, z) => tube(x, y, z) - 0.45 * cos((x / NECK) * 2 * PI * 3.2);
    })(),
    from: [-11, -11, -11], to: [NECK + 10, 11, 11], fine: 1.7, paint: (x) => mixed(rgb(SKIN_DARK), rgb(C.headBottom), soft(x, 2, NECK)),
  },
  stuff: HIDE,
  moves: (p) => {
    const [at, size] = headAt(p);
    if (p.g.alone) return null;
    const from = sideOn(p, NECK_AT, 0.55);
    const to = sideOn(p, [at[0] - 1 * size, at[1] + 4 * size, at[2] - 3 * size], 0.55);
    const [dx, dy, dz] = [to.at[0] - from.at[0], to.at[1] - from.at[1], to.at[2] - from.at[2]];
    const far = hypot(dx, dy, dz);
    return { at: from.at, turn: [0, -atan2(dz, hypot(dx, dy)), atan2(dy, dx)], size: [max(0.2, far / NECK), 1, 1], about: [0, 0, 0] };
  },
};

// ── The candle it carries at night ───────────────────────────────────────────

const lit = ({ g }: Pose): number => g.night * (1 - smooth(g.asleep)) * (1 - clamp(abs(g.other) * 4, 0, 1));
const onCrown = (p: Pose): Move => ({ ...sideOn(p, [SHELL_X, TOP - 0.4, 0], 1.05), about: [0, 0, 0] });
const candle: Part = {
  on: "body", loose: 0, moves: onCrown, shows: lit,
  form: { // A saucer, a stump of wax with a drip down its side, and a wick.
    solid: join(0.6, ball([0, 0.4, 0], 6.4, 1.7, 6.4), limb([0, 0, 0], [0, -5.6, 0], 3.3, 3.2), limb([2.6, -5.4, 2], [2.9, -1.6, 2.2], 1.1, 1.4), limb([0, -6.4, 0], [0.3, -8.8, 0], 0.5, 0.4)), from: [-9, -12, -9], to: [9, 5, 9], fine: 1.1, paint: (_x, y) => (y < -7.6 ? rgb("#5A4A2A") : mixed(rgb("#FFF8E4"), rgb("#D9CFAE"), soft(y, -7, 0))) },
  stuff: HIDE,
};
const flame: Part = {
  on: "body", root: [0.3, -8.4, 0], shows: lit,
  form: {
    solid: ((): Solid => { const drop = ball([0.3, -12.6, 0], 3.1, 5.4, 3.1); return (x, y, z) => drop(x, y, z) + 0.13 * (-8 - y); })(),
    from: [-5, -22, -5], to: [6, -5, 5], fine: 0.8,
    // A bright yellow core, orange at its edge.
    paint: (_x, y) => mixed([2.8, 2.5, 1.3], [2.2, 0.75, 0.1], soft(-y, 11.5, 17)), gives: (_x, y) => clamp((-8.4 - y) / 8, 0, 1),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1 },
  loose: [5, 0.3],
  // It leans back when the tortoise walks, and with whatever moves the shell.
  bend: ({ g }) => [0, 0, -0.5 * g.pace - 0.6 * g.lag + (g.still ? 0 : 0.05 * g.breath)],
  moves: onCrown,
};

/** Warm cheeks, under its eyes: they go with its head. */
const cheek: Part = {
  on: "head", both: true, loose: 0,
  form: { solid: ball([8.6, 3.4, 6.6], 2.7, 1.7, 1.5), from: [4, 0.5, 3.5], to: [13, 7, 10], fine: 0.8, paint: plain(C.blush) },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 0.35 },
  moves: (p, side) => carried(p, side),
  shows: ({ g }) => min(1, 0.55 + g.blush),
};
/** The light of its candle: a ball of it round the flame, strong at night. */
const halo: Part = {
  on: "body", loose: 0, moves: onCrown,
  form: { solid: ball([0.3, -12, 0], 19), from: [-23, -35, -23], to: [24, 11, 23], fine: 3.4, paint: plain("#FFB84A") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1, clear: 0.62 },
  shows: lit,
};

export const tortoise: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-15, -15, -14], to: [15, 14, 14], fine: 1.3, paint: headPaint }, stuff: HIDE, moves: (p) => carried(p) },
    beak, neck,
    shellPart, edge, tail,
    leg(-25, 15, 0.5), leg(15, 15, 0), leg(-18, -15, 0), leg(22, -15, 0.5),
    candle, flame, cheek, halo,
  ],
  head,
  eye: eyeOf(C, { x: 5.6, y: -2.4, r: 4.1, tall: 1.04, sunk: 0.24, ahead: 0.35, rides: carried, face: rgb(C.headTop) }),
  shoulder: [20, 30.6, 16],
  foot: [0, 0, 0],
  headBall: [40, 4, 9, 0],
  bodyBall: [SHELL_X, 12, 0, 0],
  // Its neck is where its head is: what is worn round it goes out and in with that.
  throat: { y: 6.8, r: 9.8, deep: 1, rides: carried },
  // And so does what it wears on its head or before its eyes.
  crown: carried,
  face: carried,
  tucked,
};
