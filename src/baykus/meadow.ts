// Those of the meadow, the cove and the hive: the hedgehog, the monk seal and the honey bee (see cast.ts).

import { clamp, lerp, seg } from "../core/anim";
import type { Character } from "./cast";
import { arm, COMMON, ear, mouth, onCrown, paws } from "./parts";
import { Outline, shape, sym, type Pt, type Shape, type Stage } from "./stage";

const TAU = Math.PI * 2;

const smooth = (x: number): number => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

// ── The hedgehog ────────────────────────────────────────────────────────────
// Small and shy: a cream face in a hood of spines, a button of a nose, and hands too small for anything but holding
// on. When it is too much it is a ball, and it comes out again when it is calm: half a ball in a fright, with its
// spines up and its eyes under them; all of it asleep, at a run, and for a good while after somebody has thrown it.

const HOG_HEAD = new Outline(sym([0, -38], [11, -37.4], [23, -33], [31, -23.6], [33.4, -11], [29, 1], [19.6, 10], [8, 15], [0, 16]));
const HOG_BODY = new Outline(sym([0, -8], [11, -6.6], [19.6, 4], [24, 19], [23.4, 36], [16.4, 48], [7, 50.8], [0, 51]));
const HOG_BIB = sym([0, 0], [10, 2], [15.6, 13], [16, 27], [11.6, 40], [5, 46.6], [0, 47.4]);
const HOG_EAR = shape([-6.6, 4], [-7.8, -3], [-4, -9.4], [2.6, -9.8], [6.8, -4], [6.6, 4]);
const HOG_EAR_IN = shape([-3.6, 3], [-4.4, -2.4], [-2, -6.4], [1.8, -6.4], [3.8, -2.4], [3.4, 3]);
const HOG_SNOUT = sym([0, -5.6], [4.6, -4.8], [7.4, -0.6], [6, 3.8], [2.6, 6.2], [0, 6.6]);
/** The hood on its forehead: its spines come down between the eyes in points, and round each of them. */
const HOG_TEETH: readonly Pt[] = [
  [33, -5, 1], [30.6, -11.6], [28.6, -9.6, 1], [25.8, -17], [23.2, -15.2, 1], [20.2, -23], [16.8, -21.8, 1], [13.6, -27], [10.4, -24.6, 1], [7, -28],
  [3.8, -25.2, 1], [1.8, -27],
];
export const HOG_HOOD = sym([0, -48], [22, -48], [40, -38], [40, -4], ...HOG_TEETH, [0, -22.4, 1]);
/** The edge of it alone: what lies over its eyes when it is afraid. */
const HOG_BROW = sym([0, -36], [18, -36], [31, -27], [33.6, -14], ...HOG_TEETH, [0, -22.4, 1]);
const HOG_LEAF = shape([0.4, -7.4, 1], [3.2, -5], [5.6, -1.6, 1], [4, 0.2], [5, 3, 1], [2.4, 3.6], [0.2, 7, 1], [-2.2, 3.8], [-4.8, 3.2, 1], [-3.8, 0.4], [-5.4, -1.8, 1], [-2.8, -5]);
const [SPINE, SPINE_DEEP, SPINE_END] = ["#7A5A42", "#4E3728", "#E6CBA2"] as const;
/** The ball it rolls on: so far from its middle to the ground. */
export const HOG_ROLL = 33;
/** Where the middle of that ball is. */
export const HOG_BALL_Y = 18;
/** So long it keeps a leaf that has come down on it, seconds. */
const LEAF_S = 70;

/** A row of spines, and where each of them ends and which way it points. */
interface Burr {
  shape: Shape;
  ends: Float32Array;
}

/**
 * A row of spines round an ellipse about nought, from one angle to another (rad, clockwise from our right): a valley on
 * it and a point `long` out of it, by turns. A whole turn is a ring; less is closed through its middle.
 */
function burr(rx: number, ry: number, n: number, long: number, from = 0, to = TAU): Burr {
  const pts: Pt[] = [];
  const ends: number[] = [];
  const whole = to - from >= TAU - 1e-6;
  const step = (to - from) / n;
  for (let i = 0; i < (whole ? n : n + 1); i++) {
    const a = from + i * step;
    pts.push([rx * Math.cos(a), ry * Math.sin(a)]);
    if (i === n) break;
    const [c, s] = [Math.cos(a + step / 2), Math.sin(a + step / 2)];
    pts.push([(rx + long) * c, (ry + long) * s, 1]);
    ends.push((rx + long) * c, (ry + long) * s, c, s);
  }
  if (!whole) {
    for (let i = 4; i >= 0; i--) {
      const a = from + ((to - from) * i) / 4;
      pts.push([0.5 * rx * Math.cos(a), 0.5 * ry * Math.sin(a)]);
    }
  }
  return { shape: shape(...pts), ends: new Float32Array(ends) };
}

/** Over its head, from below one ear to below the other. */
const [HOG_OVER_A, HOG_OVER_B] = [burr(36.6, 33, 17, 9.6, Math.PI - 0.5, TAU + 0.5), burr(33, 29.6, 16, 8.4, Math.PI - 0.4, TAU + 0.4)];
/** On its back: what shows of it to either side of its belly. */
const [HOG_BACK_A, HOG_BACK_B] = [burr(27.4, 25, 15, 8.8, Math.PI - 1, TAU + 1), burr(24, 22, 14, 7.6, Math.PI - 0.9, TAU + 0.9)];
/** Rolled up: four rings of them, one inside the other. */
const HOG_RINGS = [burr(26, 26, 21, 7.6), burr(19.8, 19.8, 16, 7.2), burr(13.4, 13.4, 11, 6.8), burr(7, 7, 7, 6)] as const;

/** Fills a row of spines, and lays the pale end on each of them where there is room to see it. */
function spines(s: Stage, row: Burr, fill: string, end: string): void {
  s.fill(row.shape, fill);
  if (s.d1 <= 0.01) return;
  s.fade(s.d1, () =>
    s.strokes(end, 1.5, (c) => {
      const e = row.ends;
      for (let i = 0; i < e.length; i += 4) {
        c.moveTo(e[i] - 3.8 * e[i + 2], e[i + 1] - 3.8 * e[i + 3]);
        c.lineTo(e[i] - 1 * e[i + 2], e[i + 1] - 1 * e[i + 3]);
      }
    }),
  );
}

/** What the hedgehog keeps from one picture to the next: the engine has no spring for a ball. */
interface Rolls {
  t: number;
  /** How much of a ball it is for its run, 0..1, and how far that has rolled (rad), which way. */
  ball: number;
  far: number;
  way: number;
  stride: number;
  /** Until when it keeps the leaf on its spines, in its own seconds. */
  leaf: number;
}
const ROLLS = new WeakMap<Stage, Rolls>();

/**
 * At a run it is a ball, and rolls as far as the ground goes by under it. It is one a moment after it sets off and
 * a moment after it stops: a frame does not know of the one before, so that is kept here, for each mascot by itself.
 */
export function rolls(s: Stage): Rolls {
  let r = ROLLS.get(s);
  const runs = s.haste > 1.4 && !s.still && !s.alone ? clamp(2.4 * Math.abs(s.pace), 0, 1) : 0;
  if (!r) ROLLS.set(s, (r = { t: s.t, ball: runs, far: 0, way: 1, stride: s.stride, leaf: -1 }));
  if (r.t === s.t) return r;
  const dt = s.t - r.t;
  // A picture by itself, or the first after a long while, is where it would have come to.
  if (dt < 0 || dt > 0.4) r.ball = runs;
  else r.ball += (runs - r.ball) * (1 - Math.exp(-dt * (runs > r.ball ? 16 : 7.5)));
  if (Math.abs(r.ball - runs) < 0.003) r.ball = runs;
  let step = s.stride - r.stride;
  step -= Math.round(step);
  if (Math.abs(s.pace) > 0.004) {
    // So far the ground goes by in a stride, whatever its way: the ball turns by exactly that.
    r.way = Math.sign(s.pace);
    r.far += (Math.abs(step) * s.reach) / Math.max(0.05, s.hold) / HOG_ROLL;
  } else if (r.ball > 0.01 && dt > 0 && dt <= 0.4) r.far += 3 * dt * r.ball;
  else r.far = 0;
  r.stride = s.stride;
  r.t = s.t;
  return r;
}

/**
 * How far the hedgehog is rolled up: 0 on its feet, a half with its head drawn in and its spines over its eyes, 1 a
 * ball. A fright is a half at once; asleep, at a run, and where a trick has it so (`Moves.own` above nought) it is all
 * of one; and thrown or dropped it stays one until that has worn off, sooner for somebody it knows.
 */
export function curled(s: Stage): number {
  if (s.alone) return 0;
  const fright = clamp(Math.max(1.25 * s.scare, 0.85 * s.danger, 0.5 * s.error, 0.3 * s.hush), 0, 1);
  // Nobody is told anything by a ball: what it has to show comes before what it has not got over.
  const shows = clamp(s.approval + s.question + s.working + s.thinking + s.finished + s.listening + s.error + s.danger, 0, 1);
  const wary = smooth((s.ruffled - (0.2 + 0.45 * s.fond)) / 0.25) * (1 - shows);
  return clamp(Math.max(0.5 * fright, smooth(s.asleep), s.own, rolls(s).ball, wary), 0, 1);
}

/** The two halves of that: how far its head is drawn in (0..1), and how much of a ball it is after that (0..1). */
export const halves = (c: number): readonly [drawn: number, ball: number] => [smooth(c / 0.5), smooth((c - 0.5) / 0.5)];

/** How far its spines stand up, 0..1: a fright, and what a trick does with them (`Moves.other` below nought: it shakes them straight). */
export const bristles = (s: Stage): number => clamp(Math.max(1.2 * s.scare, s.danger, 0.7 * s.surprise, 2 * s.puff, -s.other), 0, 1);

/** How far its nose is at something (`Moves.own` below nought). */
export const snuffs = (s: Stage): number => clamp(-s.own, 0, 1);

/**
 * The leaf on its spines: how far it has come down (0 above it in the air, 1 where it lies) and how much of it is
 * there. A trick brings it (`Moves.other` above nought); it keeps it for a good while, and loses it when it rolls up.
 */
export function leafOf(s: Stage): readonly [down: number, there: number] {
  const r = rolls(s);
  const falls = clamp(s.other, 0, 1);
  if (curled(s) > 0.7) r.leaf = -1;
  else if (falls > 0.96) r.leaf = s.t + LEAF_S;
  if (r.leaf > s.t) return [1, Math.min(1, (r.leaf - s.t) / 1.5)];
  return [falls, Math.min(1, 5 * falls)];
}

/** Where the leaf is on its head, by how far it has come down: it sails to and fro on its way. */
export function leafAt(down: number): readonly [x: number, y: number, turn: number] {
  const u = 1 - smooth(down);
  return [17 + 26 * u * u + 7 * Math.sin(u * 8) * u, -47 - 25 * u, 0.5 + 1.5 * Math.sin(u * 7) * u];
}

export const hedgehog: Character = {
  colors: {
    ...COMMON,
    headTop: "#FBEFD9", headBottom: "#F1DDBB", bodyTop: "#F7E6CA", bodyBottom: "#EBD2AC",
    belly: "#FFF7E8", bellyMark: "#EBD3AE", wing: "#E6C49C", wingTip: "#D4A882", wingEdge: "#F6E0C2",
    shadow: "#3A2418", line: "#3A261C", lid: "#EDD3AE", irisRim: "#1E130C", iris: "#6B4426", pupil: "#0E0805",
    beak: "#3A261C", beakDark: "#24160F", nose: "#2A1A14", mouth: "#5A2A22", feet: "#D9AC88", crease: "#A97854",
    blush: "#FF9C8A", mark: SPINE_DEEP, light: SPINE_END, inner: "#EBAA9A",
  },
  head: HOG_HEAD,
  body: HOG_BODY,
  eye: { x: 12.8, y: -11.6, r: 8, tall: 1.05 },
  shoulder: { x: 18.4, y: 12 },
  bust: [47, -55, 18],
  signs: { bang: [54, -40], question: [-54, -40], z: [48, -42], dots: [50, -48], drop: [47, -22], voice: [47, -12], badge: -64, ring: 46 },
  // Among its spines, and a blossom where they begin.
  wears: { hat: { y: -39.4 }, flower: { x: 27, y: -33 } },
  limbsInFront: true,
  // Its face has no fur to stand on end: its spines do that.
  fluff: 0,
  blush: 0.45,
  // Short legs, and many steps to the second.
  gait: { stride: 0.36, hold: 0.44, up: 5.4, bob: 1.6 },
  // Something stirs beside it: it is a ball at once, and looks out of it with one eye.
  heeds: "curl",
  // A ball neither bobs nor waddles: it has no feet to shift its weight onto.
  floats: (s) => -s.bob * rolls(s).ball,
  sways: (s) => -s.sway * rolls(s).ball,
  tail(s, C) {
    const { ctx } = s;
    const [drawn, ball] = halves(curled(s));
    // Drawn in, it is lower and broader: all of it, from here on.
    if (drawn > 0.01) {
      ctx.translate(0, 51);
      ctx.scale(1 + 0.05 * drawn, 1 - 0.11 * drawn);
      ctx.translate(0, -51);
    }
    if (ball > 0.98) return;
    // The spines of its back, to either side of its belly.
    const k = 1 + 0.12 * drawn + 0.1 * bristles(s);
    ctx.save();
    ctx.translate(0, 27);
    ctx.scale(k, k);
    ctx.rotate(0.05 * s.lag);
    spines(s, HOG_BACK_A, C.mark, C.light);
    spines(s, HOG_BACK_B, SPINE, C.light);
    ctx.restore();
  },
  torso(s, C) {
    if (halves(curled(s))[1] > 0.98) return;
    s.fill(HOG_BIB, s.down2("hog/bib", 0, 47, C.belly, C.bellyMark));
    s.model("bib", 0, 22, 20, C.shadow, 0.3, 0);
    paws(s, C, 9.6, 0.9);
  },
  limb(s, C) {
    // Hands that hardly reach each other; rolled up, they are in.
    const out = 1 - smooth((curled(s) - 0.5) / 0.3);
    if (out < 0.03) return;
    s.ctx.scale(0.74 * out, 0.62 * out);
    arm(s, C);
  },
  behind(s, C, head) {
    const { ctx } = s;
    const [drawn, ball] = halves(curled(s));
    // Drawn in, its head is low between its shoulders; rolled up, it is inside.
    if (drawn > 0.004) {
      ctx.translate(0, 7 * drawn + 13 * ball);
      ctx.scale(1 - 0.3 * ball, 1 - 0.3 * ball);
    }
    const up = bristles(s);
    // It shakes them straight, fast.
    const shake = s.still ? 0 : 0.07 * clamp(-s.other, 0, 1) * Math.sin(s.t * 41);
    const k = 1 + 0.07 * drawn + 0.11 * up;
    ctx.save();
    ctx.translate(0, -11);
    ctx.scale(k, k);
    ctx.rotate(0.06 * s.lag + shake);
    spines(s, HOG_OVER_A, C.mark, C.light);
    spines(s, HOG_OVER_B, SPINE, C.light);
    ctx.restore();
    for (const side of [-1, 1]) {
      ear(s, head, side, 1, 5, 0.5 - 0.22 * s.up + 0.5 * s.down + 0.3 * drawn, HOG_EAR, s.down2("hog/ear", -10, 4, SPINE, C.wingTip), HOG_EAR_IN, C.inner);
    }
  },
  face(s, C) {
    // Its hood, lower when it is afraid.
    const low = s.py + 5 * halves(curled(s))[0];
    s.mark(HOG_HOOD, s.down2("hog/hood", -40, -6, SPINE, C.mark), low);
    hoodEnds(s, C.light, low);
  },
  out: 8,
  muzzle(s, C) {
    const { ctx } = s;
    const at = snuffs(s);
    const goes = s.still ? 0 : at * Math.sin(s.t * 31);
    s.fade(s.d1 * 0.14, () => s.dot(0, 2.6, 8.6, 6, C.shadow));
    s.fill(HOG_SNOUT, s.down2("hog/snout", -6, 6.6, C.belly, C.headBottom));
    s.model("snout", 0, -1, 8, C.shadow, 0.45, 0.5);
    mouth(s, C, 3.8, 3.2);
    // A button of a nose, which goes when there is something to smell.
    ctx.save();
    ctx.translate(0, -3.8 - 0.8 * at + 0.5 * goes);
    ctx.scale(1 + 0.08 * goes, 1 - 0.07 * goes);
    s.dot(0, 0, 3.7, 3.1, C.nose);
    s.fade(s.d1 * 0.8, () => s.dot(-1.2, -1.1, 1.2, 0.8, "#FFFFFF", -0.4));
    ctx.restore();
  },
  cap(s, C) {
    const { ctx } = s;
    const [drawn] = halves(curled(s));
    // Afraid, its spines are down to its eyes, and it looks out from under them.
    if (drawn > 0.04 && s.c0 > 0.2) {
      s.fade(Math.min(1, 2.5 * drawn), () => {
        const low = s.py + 7.4 * drawn;
        s.mark(HOG_BROW, SPINE, low);
        hoodEnds(s, C.light, low);
      });
    }
    const [down, there] = leafOf(s);
    if (there < 0.02) return;
    const [x, y, turn] = leafAt(down);
    s.fade(there, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      s.fill(HOG_LEAF, s.down2("hog/leaf", -7, 7, "#F0A23A", "#C9541E"));
      s.fade(s.d1, () =>
        s.strokes("#8A3A12", 0.8, (c) => {
          c.moveTo(0.3, -6.4);
          c.lineTo(0.2, 9.4);
          c.moveTo(0.2, -1);
          c.lineTo(3.6, -2.6);
          c.moveTo(0.2, 1.6);
          c.lineTo(-3.4, 0.2);
        }),
      );
      ctx.restore();
    });
  },
  rim(s, C) {
    // Rolled up: a ball of spines on the ground, which turns as it rolls and breathes as it sleeps.
    const [, ball] = halves(curled(s));
    if (ball < 0.02) return;
    const { ctx } = s;
    const r = rolls(s);
    const k = 0.62 + 0.38 * smooth(1.3 * ball);
    ctx.save();
    ctx.translate(0, HOG_BALL_Y);
    ctx.scale(k, k);
    s.fade(Math.min(1, 3.4 * ball), () => {
      ctx.save();
      ctx.rotate(r.far * r.way + s.aside / HOG_ROLL);
      spines(s, HOG_RINGS[0], C.mark, C.light);
      spines(s, HOG_RINGS[1], SPINE, C.light);
      spines(s, HOG_RINGS[2], C.mark, C.light);
      spines(s, HOG_RINGS[3], SPINE, C.light);
      s.path(HOG_RINGS[0].shape);
      ctx.restore();
      // Round, and lit from where everybody is: the light does not roll with it.
      s.solid("hog/ball", 0, 0, 34, C.shadow, 0.8, 0.5);
    });
    ctx.restore();
  },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    const [drawn, ball] = halves(curled(s));
    // In the session's colour: a band at its neck, which is inside with the rest of it.
    s.fade(1 - ball, () =>
      s.strokes(accent, Math.max(4, 1.9 * s.px), (c) => {
        c.moveTo(-12.6, y - 1.4 + 5 * drawn);
        c.quadraticCurveTo(0, y + 3.2 + 5 * drawn, 12.6, y - 1.4 + 5 * drawn);
      }),
    );
  },
};

/** The pale ends of the spines on its forehead, which go round with its head. */
function hoodEnds(s: Stage, color: string, low: number): void {
  s.fade(s.d1 * 0.9, () =>
    s.strokes(color, 1.3, (c) => {
      for (const [x, y, end] of HOG_TEETH) {
        if (!end) continue;
        for (const side of x > 2 ? [-1, 1] : [1]) {
          if (s.facing(side * x) < 0.3) continue;
          const at = s.at(side * x);
          c.moveTo(at - side * 0.5, y + low - 3.4);
          c.lineTo(at, y + low - 0.9);
        }
      }
      if (s.facing(0) > 0.3) {
        c.moveTo(s.at(0), -22.4 + low - 3.6);
        c.lineTo(s.at(0), -22.4 + low - 1);
      }
    }),
  );
}

// ── The monk seal ───────────────────────────────────────────────────────────
// From a cove of the Aegean: slate on its back and wet with it, the pale patch on its belly that monk seals have,
// long whiskers, and eyes that are all dark with a light in them. It has no feet: it goes in bounds, its chest first
// and its belly after. What it likes it claps for, and it has a ball.

const SEAL_HEAD = new Outline(sym([0, -40], [10, -39.6], [21.6, -35.6], [31, -26.6], [35.6, -13], [33, 0], [23, 11], [9, 16.4], [0, 17.4]));
const SEAL_BODY = new Outline(sym([0, -10], [12, -8], [21, 4], [27.6, 20], [29, 36], [23.4, 47.4], [10, 51], [0, 51]));
const SEAL_BELLY = sym([0, 3], [9.6, 5], [16.6, 16], [19, 30], [14.6, 42.6], [7, 48.4], [0, 49.2]);
const SEAL_MUZZLE = sym([0, -6.4], [5, -7], [11.4, -3.4], [13, 3], [8.8, 8.2], [3, 9.6], [0, 8.8]);
const SEAL_NOSE = sym([0, -7.6], [3.6, -7.8], [5.2, -5.6], [2.6, -2.8], [0, -2.2]);
const SEAL_FLIPPER = shape([0, -5], [-7, -1], [-10.4, 10], [-10, 21], [-6.4, 28.6], [-1, 30], [3.8, 26], [5.6, 14], [4.6, 1]);
/** One of the two it sits on, to our right. */
const SEAL_FLUKE = shape([2, 45], [10, 42.6], [20, 43.6], [27.6, 47.6], [24, 51.6], [12, 52], [3, 51]);
/** Its ball: how large, and the colours of its stripes. */
export const SEAL_BALL = 9;
export const SEAL_STRIPES = ["#FFF6E4", "#F0614A", "#FFF6E4", "#2FA9B8", "#FFF6E4", "#F7B733"] as const;

/**
 * Where it is in a bound: how far off the ground, how far it leans into its way (rad), how much it gives (+ flat
 * and broad as it lands, − long as it leaves the ground), and how far its flippers are out. One bound to a stride;
 * higher in hops, longer at a run, and hardly off the ground on tiptoe.
 */
export function bound(s: Stage): readonly [lift: number, lean: number, gives: number, out: number] {
  const much = Math.abs(s.pace);
  if (much < 0.004 || s.still) return NO_BOUND;
  const u = ((s.stride % 1) + 1) % 1;
  // In hops the ground is left as everybody leaves it: the engine lifts it then.
  const high = s.together ? 0 : s.haste > 1.5 ? 8.6 : s.haste < 0.8 ? 2.2 : 6.6;
  const air = seg(u, 0.16, 0.66);
  const half = (a: number, b: number) => (u <= a || u >= b ? 0 : Math.sin((Math.PI * (u - a)) / (b - a)));
  return [
    much * high * 4 * air * (1 - air),
    Math.sign(s.pace) * much * 0.085 * Math.sin(TAU * (u + 0.05)),
    much * (0.5 * half(0, 0.18) - 0.6 * half(0.16, 0.5) + half(0.64, 0.9)),
    much * half(0.1, 0.7),
  ];
}
const NO_BOUND = [0, 0, 0, 0] as const;

/** How much its whiskers tickle (`Moves.own` below nought). */
export const tickles = (s: Stage): number => clamp(-s.own, 0, 1);

/**
 * Where its ball is, by how far it has come (`Moves.own` above nought, 0 to 1): down from our eye (+) and towards us
 * (+) from its middle. Up out of its flippers onto its nose; there for a while; over its head and down behind its
 * back, up off its tail, over its head again, and into its flippers.
 */
export function ballAt(u: number): readonly [y: number, z: number] {
  const arc = (a: number, b: number, from: readonly [number, number], to: readonly [number, number], top: number): readonly [number, number] => {
    const t = seg(u, a, b);
    const flat = lerp(from[0], to[0], t);
    // As something thrown goes: its highest point is `top`.
    const rise = Math.max(0, Math.min(from[0], to[0]) - top);
    return [flat - rise * 4 * t * (1 - t) * (1 + 0.5 * Math.abs(from[0] - to[0]) / (rise + 1)) * 0.8, lerp(from[1], to[1], t * t * (3 - 2 * t))];
  };
  const [HANDS, NOSE, BACK] = [[25, 31], [-34, 30], [36, -36]] as const;
  if (u < 0.16) return arc(0, 0.16, HANDS, NOSE, -52);
  if (u < 0.55) return NOSE;
  if (u < 0.72) return arc(0.55, 0.72, NOSE, BACK, -66);
  return arc(0.72, 0.95, BACK, HANDS, -64);
}

/** How much the ball is on its nose on that way, 0..1: its head is back under it then. */
export const onNose = (u: number): number => smooth(seg(u, 0.08, 0.16)) * (1 - smooth(seg(u, 0.55, 0.6)));

/** How much of its ball is there (`Moves.other` above nought). */
export const ballThere = (s: Stage): number => clamp(s.other, 0, 1);

/** Its ball, drawn flat: six stripes that go round as it turns. */
function beachBall(s: Stage, x: number, y: number, k: number, turn: number): void {
  const { ctx } = s;
  const r = SEAL_BALL * k;
  ctx.save();
  ctx.translate(x, y);
  s.dot(0, 0, r, r, SEAL_STRIPES[0]);
  // Gores from pole to pole, seen from the side: each a lens, narrower the further round it is.
  for (let i = 0; i < 6; i++) {
    const a = turn + (i / 6) * TAU;
    const [from, to] = [Math.sin(a), Math.sin(a + TAU / 6)];
    if (Math.cos(a + TAU / 12) < -0.2 || i % 2 === 0) continue;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(0.01, Math.abs(from) * r), r, 0, from > 0 ? -Math.PI / 2 : Math.PI / 2, from > 0 ? Math.PI / 2 : (3 * Math.PI) / 2);
    ctx.ellipse(0, 0, Math.max(0.01, Math.abs(to) * r), r, 0, to > 0 ? Math.PI / 2 : (3 * Math.PI) / 2, to > 0 ? -Math.PI / 2 : Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = SEAL_STRIPES[i];
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  s.solid("seal/ball", 0, 0, r, "#3A1C30", 0.8, 0.9);
  ctx.restore();
}

/** The ball where it is just now, if it is on this side of the seal: behind its back it is drawn before the seal is. */
function ballNow(s: Stage, behind: boolean): void {
  const there = ballThere(s);
  if (there < 0.02) return;
  const u = clamp(s.own, 0, 1);
  const [y, z] = ballAt(u);
  if (z < 0 !== behind) return;
  // On its nose it goes where the nose goes.
  s.fade(Math.min(1, 3 * there), () => beachBall(s, 0, y + s.headDy * onNose(u), 0.5 + 0.5 * there, u * 14));
}

/** Three long whiskers a side, which swing after its head and tremble when they tickle. */
function sealWhiskers(s: Stage, color: string): void {
  const tremble = s.still ? 0 : tickles(s) * Math.sin(s.t * 47);
  s.fade(0.6 + 0.4 * s.d1, () =>
    s.strokes(color, 0.9, (c) => {
      for (const side of [-1, 1]) {
        for (let k = -1; k <= 1; k++) {
          const droop = k * 3.4 + 3.4 * s.lag - 1.6 * s.happy + 1.4 * tremble * (k + 2);
          c.moveTo(side * 8.6, 1.6 + k * 1.7);
          c.quadraticCurveTo(side * 17, 0.6 + k * 2.4 + droop * 0.3, side * (25 - Math.abs(k) * 1.6), 2.6 + droop + 0.1 * k);
        }
      }
    }),
  );
}

export const seal: Character = {
  colors: {
    ...COMMON,
    headTop: "#56637A", headBottom: "#72819A", bodyTop: "#536076", bodyBottom: "#6E7D95",
    belly: "#F1ECE0", bellyMark: "#D6D1C6", wing: "#4A566A", wingTip: "#65748B", wingEdge: "#9EACC0",
    shadow: "#121A30", line: "#1A2030", lid: "#68768C", irisRim: "#0E0C0C", iris: "#3B2A22", pupil: "#060505",
    beak: "#1A2030", beakDark: "#10141E", nose: "#171B26", mouth: "#4A2430", feet: "#4A566A", crease: "#343F52",
    blush: "#F2A0A8", mark: "#3D4859", light: "#DDE3EC", inner: "#C8CED8",
  },
  head: SEAL_HEAD,
  body: SEAL_BODY,
  eye: { x: 14.4, y: -13, r: 9.4, tall: 1.04 },
  shoulder: { x: 21, y: 10 },
  bust: [38, -42, 19],
  signs: { bang: [46, -42], question: [-46, -42], z: [36, -42], dots: [40, -48], drop: [42, -28], voice: [44, -14], badge: -58 },
  limbsInFront: true,
  fluff: 0,
  blush: 0.3,
  // It has no feet to stroll on: a bound to each stride.
  glides: true,
  gait: { stride: 0.62, hold: 0.5, up: 5, bob: 0 },
  floats: (s) => bound(s)[0],
  sways: (s) => bound(s)[1],
  tail(s, C) {
    const { ctx } = s;
    // What a bound does to all of it: broad and low as it lands, long as it leaves the ground.
    const gives = bound(s)[2];
    if (gives !== 0) {
      ctx.translate(0, 51);
      ctx.scale(1 + 0.09 * gives, 1 - 0.11 * gives);
      ctx.translate(0, -51);
    }
    ballNow(s, true);
    // The two flippers it sits on: they spread as it lands.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * (1 + 0.1 * Math.max(0, gives)), 1);
      ctx.translate(0, 48);
      ctx.rotate(-0.1 * s.lag - 0.12 * Math.max(0, -gives));
      ctx.translate(0, -48);
      s.fill(SEAL_FLUKE, s.down2("seal/fluke", 42, 52, C.wingTip, C.wing));
      s.solid("seal/fluke", 14, 47, 12, C.shadow, 0.6, 0.3);
      s.fade(s.d1 * s.d2, () =>
        s.strokes(C.crease, 0.9, (c) => {
          for (const x of [15.4, 20]) {
            c.moveTo(x, 45.6);
            c.lineTo(x + 2.4, 50);
          }
        }),
      );
      ctx.restore();
    }
  },
  torso(s, C) {
    // The pale patch on its belly, soft at its edge; and the wet on its back is a light along its side.
    s.fill(SEAL_BELLY, s.down2("seal/belly", 3, 49, C.belly, C.bellyMark));
    s.model("belly", 0, 24, 22, C.shadow, 0.3, 0);
    s.fade(s.d1 * 0.5, () =>
      s.strokes("#C9D6E8", 1.6, (c) => {
        c.moveTo(-21.6, 8);
        c.quadraticCurveTo(-27, 20, -26.6, 33);
      }),
    );
  },
  limb(s, C, raise) {
    // A flipper: it lies along its side, and slaps down when it bounds.
    s.ctx.rotate(-0.5 * bound(s)[3]);
    s.fill(SEAL_FLIPPER, s.down2("seal/flipper", -4, 30, C.wing, C.wingTip));
    s.solid("seal/flipper", -3, 12, 18, C.shadow, 0.7, 0.4);
    s.fade(s.d1 * s.d2, () =>
      s.strokes(C.crease, 0.9, (c) => {
        for (const x of [-6, -2.6, 0.8]) {
          c.moveTo(x, 24.6);
          c.lineTo(x + 0.6, 28.4);
        }
      }),
    );
    void raise;
  },
  face(s, C) {
    // Two pale spots over each eye, where a seal has whiskers too.
    s.fade(s.d1 * 0.8, () => {
      for (const side of [-1, 1]) {
        for (const [x, y] of [[11.4, -26.4], [15.4, -27.4]] as const) {
          const f = s.facing(side * x);
          if (f > 0.1) s.dot(s.at(side * x), y + s.py - 1.2 * s.surprise, 1.1 * f, 1.1, C.light);
        }
      }
    });
  },
  out: 9,
  muzzle(s, C) {
    const wrinkle = tickles(s);
    s.fade(s.d1 * 0.16, () => s.dot(0, 3.6, 13.6, 8, C.shadow));
    s.fill(SEAL_MUZZLE, s.down2("seal/muzzle", -7, 9.6, "#F2F4F7", C.light));
    s.model("snout", 0, 0, 12, C.shadow, 0.45, 0.5);
    mouth(s, C, 4.6, 4.4);
    // A broad, dark nose, which wrinkles when it tickles.
    s.ctx.save();
    s.ctx.translate(0, -1 * wrinkle + (s.still ? 0 : 0.4 * wrinkle * Math.sin(s.t * 29)));
    s.fill(SEAL_NOSE, C.nose);
    s.fade(s.d1 * 0.7, () => s.dot(-1.6, -6.4, 1.5, 0.7, "#FFFFFF", -0.2));
    s.ctx.restore();
    // Where its whiskers grow.
    s.fade(s.d1 * s.d2 * 0.6, () => {
      for (const side of [-1, 1]) for (const [x, y] of [[6, 0.4], [8.4, 2.6], [6.4, 4.8]] as const) s.dot(side * x, y, 0.6, 0.6, C.mark);
    });
  },
  front(s) {
    sealWhiskers(s, "#F6F4EE");
  },
  rim(s) {
    ballNow(s, false);
  },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    // In the session's colour: a band round its neck.
    s.strokes(accent, Math.max(4.2, 1.9 * s.px), (c) => {
      c.moveTo(-15, y - 1.6);
      c.quadraticCurveTo(0, y + 3.6, 15, y - 1.6);
    });
  },
};

// ── The honey bee ───────────────────────────────────────────────────────────
// A forager: a round head with two feelers that swing by their weight, a collar of soft fur, amber and brown bands,
// and four wings that are a blur of light while it flies and lie folded when it rests. It does not stand: it hovers,
// with its legs hanging. What it has found it tells by dancing it.

const BEE_HEAD = new Outline(sym([0, -40], [11, -39.4], [23, -35], [31, -25], [33, -12], [28.6, 0], [19, 9], [8, 13.4], [0, 14]));
const BEE_BODY = new Outline(sym([0, -4], [12, -3], [20, 7], [23, 20], [20, 33], [12, 43], [4, 47.6], [0, 48]));
const BEE_BANDS = [sym([0, 14.6], [21.8, 13.2], [23.2, 20], [22.2, 24.4], [0, 26.4]), sym([0, 31], [20.4, 29.4], [18.6, 36], [16, 39], [0, 40.6])] as const;
const BEE_RUFF = sym([0, -4], [11, -4], [20, 0], [25, 6.4, 1], [19.6, 8], [18, 13.6, 1], [12, 11.4], [8, 16, 1], [3.6, 12.8], [0, 15.6, 1]);
/** A wing, from where it grows to our right: the long one in front, and the short one behind it. */
const BEE_WING = shape([0, 1], [6, -8], [21, -16], [35, -13.6], [40, -4.6], [33, 4], [14, 6]);
const BEE_WING_BACK = shape([0, 2], [8, -2], [22, -1], [29, 5], [25, 12], [12, 12.6], [2, 7]);
const BEE_ARM = shape([0, -3], [-3.6, -1], [-4.6, 9], [-4, 16], [-1, 19], [2.6, 16.4], [3, 8], [2.6, 0]);
const [GLASS, HONEY, WOOD] = ["#DDF1FF", "#F2A01E", "#B98450"] as const;
/** Where its arm hangs from, and how long it is: what it holds is at its end. */
const [BEE_SHOULDER, BEE_ARM_LONG, DIPPER_LONG] = [{ x: 17, y: 9 }, 15, 13] as const;

/** How much it is in the air, 0 (it has settled, its wings folded) to 1: asleep it sits, and a hand that strokes it brings it down a little. */
export const aloft = (s: Stage): number => (s.alone ? 1 : (1 - smooth(s.asleep)) * (1 - 0.5 * s.pet));

/** How hard its wings go, 0 folded .. 1 hovering .. 2 when a trick has it buzz (`Moves.own` above nought). */
export const buzzes = (s: Stage): number => aloft(s) * (1 + clamp(s.own, 0, 1));

/** Chance for a wing that is too fast to see: another for every picture, and none where nothing may move. */
export function flutter(s: Stage, n: number): number {
  if (s.still) return 0.5;
  const v = Math.sin((Math.floor(s.t * 60) + n * 17.3) * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** How much of its honey dipper is there (`Moves.other` above nought). */
export const dipperThere = (s: Stage): number => clamp(s.other, 0, 1);

/**
 * Where the end of the dipper in its right hand is, for an arm raised by `raise`: from the middle of the picture, with
 * how far it has gone aside and how high it hangs. What runs off it begins there.
 */
export function dipperEnd(s: Stage, raise: number): readonly [x: number, y: number] {
  const turn = 0.12 + 2.05 * clamp(raise, 0, 1.5);
  const long = BEE_ARM_LONG * (1 - 0.2 * Math.min(1, raise)) + DIPPER_LONG;
  return [BEE_SHOULDER.x + long * Math.sin(turn) + s.aside, BEE_SHOULDER.y + long * Math.cos(turn) - s.lift];
}

/** The dipper, hanging from nought: a wooden handle, and a grooved head with honey on it. */
function dipper(s: Stage, k: number): void {
  const { ctx } = s;
  ctx.save();
  ctx.scale(k, k);
  s.strokes(WOOD, 1.9, (c) => {
    c.moveTo(0, -2);
    c.lineTo(0, 8);
  });
  for (const [y, w] of [[8.4, 2.6], [10.6, 3.3], [12.8, 2.6]] as const) s.dot(0, y, w, 1.5, HONEY);
  s.fade(s.d1, () => s.dot(-1, 9.6, 0.9, 2.6, "#FFE9A8"));
  // What is about to run off it.
  s.dot(0, 14.6, 1.1, 1.7, HONEY);
  ctx.restore();
}

export const bee: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFD44C", headBottom: "#FFC030", bodyTop: "#FFC83A", bodyBottom: "#F0A21E",
    belly: "#FFF3CF", bellyMark: "#F2D79A", wing: "#4E3218", wingTip: "#3A2410", wingEdge: "#7A5630",
    shadow: "#5A2A08", line: "#3A220E", lid: "#F4B42C", irisRim: "#1E1206", iris: "#6A3E18", pupil: "#0E0803",
    beak: "#3A220E", beakDark: "#24160A", nose: "#3A220E", mouth: "#6A2A14", feet: "#3A2410", crease: "#24160A",
    blush: "#FF9077", mark: "#5A3A1C", light: "#FFF6DC", inner: GLASS,
  },
  head: BEE_HEAD,
  body: BEE_BODY,
  eye: { x: 13, y: -12.4, r: 8.6, tall: 1.06 },
  shoulder: BEE_SHOULDER,
  bust: [36, -60, 15],
  signs: { bang: [46, -38], question: [-46, -38], z: [40, -40], dots: [42, -46], drop: [41, -26], voice: [42, -12], badge: -66 },
  wears: { hat: { y: -38.6 }, flower: { x: 26, y: -30 } },
  limbsInFront: true,
  fluff: 0.5,
  blush: 0.5,
  hasTail: true,
  light: 1.3,
  // It has no feet on the ground: it leans into its way.
  glides: true,
  // Its wings: a picture more often than breath needs, while they go.
  flows: (s) => 24 * aloft(s),
  // So high it hovers, never quite still; a little higher when it is glad or buzzes, and down to sit when it sleeps.
  floats: (s) => aloft(s) * (8.4 + 1.5 * s.live * Math.sin(s.t * 2.3) + 3 * s.happy + 2 * s.surprise + 3 * clamp(s.own, 0, 1) - 3 * s.error - 2.4 * clamp((0.36 - s.vigor) / 0.26, 0, 1)),
  tail(s, C) {
    const { ctx } = s;
    const goes = buzzes(s);
    const fly = Math.min(1, goes);
    // Its legs: they hang, and come after it.
    s.strokes(C.feet, 2.2, (c) => {
      for (const side of [-1, 1]) {
        const swing = 2.6 * s.lag * side - 3.4 * s.pace + 1.4 * s.wag;
        c.moveTo(side * 7, 41);
        c.quadraticCurveTo(side * 8, 46, side * 8.6 + swing, 51.4);
        c.lineTo(side * 10.6 + swing, 52);
      }
    });
    // Its wings. Folded, they lie back along its sides; in the air they are where they were, are and will be, all at once.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 9, 6);
      ctx.scale(side, 1);
      for (const [form, rest, id] of [[BEE_WING_BACK, 0.75, 3], [BEE_WING, 0.5, 0]] as const) {
        if (fly < 0.98) {
          ctx.save();
          ctx.rotate(rest * (1 - fly) + 0.06 * s.lag);
          s.fade(0.62 * (1 - fly), () => {
            s.fill(form, GLASS);
            s.fade(s.d1, () => {
              ctx.strokeStyle = "#FFFFFF";
              ctx.lineWidth = 0.9;
              ctx.stroke();
            });
          });
          ctx.restore();
        }
        if (fly > 0.02) {
          const wide = 0.36 + 0.12 * (goes - 1);
          for (let i = 0; i < 3; i++) {
            ctx.save();
            ctx.rotate(-0.16 + wide * (i - 1));
            // Now one of them is brighter, now another: nothing of it goes anywhere.
            const shimmer = s.still ? 1 : 0.8 + 0.2 * Math.sin(s.t * 23 + 2.1 * (i + id));
            s.fade(fly * shimmer * (i === 1 ? 0.2 : 0.12), () => s.fill(form, i === 1 ? "#FFFFFF" : GLASS));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }
  },
  torso(s, C) {
    // Two brown bands, its end a shade darker, and the fur at its neck.
    for (const band of BEE_BANDS) s.fill(band, s.down2("bee/band", 12, 42, C.mark, "#3E2810"));
    s.model("bands", 0, 22, 24, C.shadow, 0.35, 0);
    s.dot(0, 46, 3.4, 2.4, "#3E2810");
    s.fill(BEE_RUFF, s.down2("bee/ruff", -4, 16, "#FFFFFF", C.light));
    s.model("ruff", 0, 4, 22, C.shadow, 0.3, 0.2);
    s.fade(s.d1 * s.d2 * 0.5, () =>
      s.strokes(C.bellyMark, 0.9, (c) => {
        for (const x of [-14, -7, 0, 7, 14]) {
          c.moveTo(x, 3);
          c.lineTo(x * 1.06, 8);
        }
      }),
    );
  },
  limb(s, C, _raise, side) {
    s.fill(BEE_ARM, s.down2("bee/arm", -3, 19, C.wing, C.wingTip));
    s.dot(-0.8, 18, 3.2, 3, C.feet);
    // What it has in its right hand.
    const there = dipperThere(s);
    if (side > 0 && there > 0.02) {
      s.ctx.translate(-0.8, 18.6);
      s.fade(Math.min(1, 2 * there), () => dipper(s, 0.5 + 0.5 * there));
    }
  },
  behind(s, C, head) {
    const { ctx } = s;
    // Two feelers, each with a bead at its end: up when it is alert, down when it is low, and always a moment behind its head.
    for (const side of [-1, 1]) {
      onCrown(s, head, side, 0.3, 2, () => {
        const lean = 0.34 - 0.3 * s.up + 0.7 * s.down + 0.9 * s.lag + s.twitch(side) * 0.8 + s.quiver + (s.still ? 0 : 0.04 * Math.sin(s.t * 2.1 + side));
        ctx.rotate(lean);
        s.strokes(C.feet, 1.9, (c) => {
          c.moveTo(0, 2);
          c.quadraticCurveTo(-1, -9, 3.6, -17);
        });
        s.dot(4.2, -18.4, 2.9, 2.9, C.wing);
        s.fade(s.d1, () => s.dot(3.4, -19.4, 0.9, 0.9, "#C9A77C"));
      });
    }
  },
  face(s, C) {
    // Paler where its face is: it is furred all over.
    s.fade(0.5, () => {
      const f = s.facing(0);
      if (f > 0.1) s.dot(s.at(0), -6 + s.py, 24 * f, 17, s.grad("bee/face", (c) => {
        const g = c.createRadialGradient(0, 0, 6, 0, 0, 24);
        g.addColorStop(0, `${C.belly}e0`);
        g.addColorStop(1, `${C.belly}00`);
        return g;
      }));
    });
  },
  out: 2,
  muzzle(s, C) {
    // A small mouth, and no nose to speak of.
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 1.4 + 1.4 * o, 2.6 + 0.6 * o, 0.8 + 3 * o, C.mouth);
      s.dot(0, 2.6 + 2.6 * o, 1.5, 1.4 * o, C.tongue);
      return;
    }
    const curl = 1.7 + 1.2 * s.happy - 1.6 * Math.min(1, Math.abs(s.slant));
    s.strokes(C.line, 1.25, (c) => {
      c.moveTo(-3.4, 0.6);
      c.quadraticCurveTo(0, 0.6 + 1.6 * curl, 3.4, 0.6);
    });
  },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    // In the session's colour: a ribbon under its collar of fur.
    s.strokes(accent, Math.max(3.6, 1.7 * s.px), (c) => {
      c.moveTo(-17, y + 1);
      c.quadraticCurveTo(0, y + 6.4, 17, y + 1);
    });
  },
};
