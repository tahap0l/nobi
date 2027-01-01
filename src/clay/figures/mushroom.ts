// The mushroom, in the round: a pale stem with a face, and a slouch hat of a cap that sits loose on it: it tips, bobs,
// and slips over its eyes. Raised flecks on the cap, gills beneath it, a ruffle round its neck, and the leaf that
// fell on it once.

import { mushroom as flat } from "../../baykus/things";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { profile } from "../relief";
import { ball, blown, join, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { under as onto } from "../things/seat";
import { eyeOf, halves, studs } from "./common";

const C = flat.colors;
const { sin, cos, min, max, atan2, hypot } = Math;
/** Soft and dry, as a mushroom's flesh. */
const FLESH: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.04 };
/** The cap's skin: smooth, and a little moist. */
const CAP: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.38 };

// ── Stem and bulb ────────────────────────────────────────────────────────────

const STEM = sym([0, -36], [15, -36], [26, -31], [31.4, -16], [31.2, 1], [26, 12], [15, 17], [0, 17.8]);
const BULB = sym([0, 8], [15, 9], [24, 15], [30.4, 27], [31.4, 39], [25, 48.6], [11, 51], [0, 51]);
const stem = blown(halves(STEM), -36, 17.8, 0.9, 2.1);
const bulb = blown(halves(BULB), 8, 51, 0.92, 2.1);

// ── The cap ──────────────────────────────────────────────────────────────────

const [RIM, DEEP] = [-18.6, 0.93] as const;
const wide = profile([-65, 3], [-62.5, 13], [-58, 21.5], [-52, 29], [-45, 35.6], [-38, 41], [-30, 45.4], [-24, 48], [-21, 49.2], [RIM, 47.6]);
/** Its top leans to one side, as a hat that has been worn for long. */
const slouch = (y: number) => -7 * soft(-y, 34, 66);
const dome = blown(wide, -65, RIM, DEEP, 2.05);
const cap: Solid = (x, y, z) => dome(x - slouch(y), y, z);

/** How low it is pulled, and how it sits: it bobs when the mushroom is glad, jumps when it is startled, comes down over a frown, and slips right over its eyes (`Stage.own`). */
const low = ({ g }: Pose): number => 4 * g.danger + 4.4 * g.down + 3 * g.asleep - 2.6 * g.up - 5 * g.surprise - 1.6 * g.happy + 5 * g.lag + 28.4 * g.own;
const sits = (p: Pose): Move => {
  const { g } = p;
  const own = max(0, g.own);
  return {
    at: [0, low(p), 2 * own],
    // It wobbles with whatever moves it; slipping, it tips forward over its face; lifted, it tips back.
    turn: [0.16 * own + 0.5 * min(0, g.own) + 0.06 * g.asleep, 0, -0.045 + 0.42 * g.wag + 0.6 * g.quiver + 0.24 * g.flick + 0.05 * g.down],
    size: [1 + 0.05 * g.lag, 1 - 0.1 * g.lag, 1 + 0.05 * g.lag], about: [0, -24, 0],
  };
};

const capPaint: Paint = (() => {
  const [top, mid, deep, rim, pale] = [rgb("#A2487F"), rgb("#873468"), rgb("#6A2450"), rgb("#8E3F70"), rgb(C.light)];
  return (x, y, z) => {
    // From where the light is on it, out and down; its rim curls a little and is paler there.
    const far = hypot(x + 6, (y + 56) * 1.2, (z - 8) * 0.6) / 54;
    let c = mixed(top, mid, soft(far, 0.08, 0.55));
    c = mixed(c, deep, soft(far, 0.55, 0.86));
    c = mixed(c, rim, soft(far, 0.86, 1.05));
    return mixed(c, pale, 0.9 * soft(y, RIM - 3.2, RIM - 1.2));
  };
})();

/** Darker flecks all round it: how far round, how high, how big. */
const FLECKS = [
  [0.1, -50, 1.1], [1.5, -52, 1], [2.9, -50.6, 1.1], [4.5, -52, 1], [-0.5, -42, 1.3], [0.62, -41, 1.2], [1.7, -42.6, 1.3], [2.8, -41, 1.2],
  [3.9, -42.4, 1.3], [5, -41.6, 1.2], [-1.05, -31.6, 1.5], [0.05, -30.6, 1.4], [1.05, -32, 1.5], [2.05, -31, 1.4], [3.1, -32, 1.5], [4.15, -30.8, 1.4],
] as const;
const onCap = (phi: number, y: number): V3 => [slouch(y) + wide(y) * sin(phi), y, wide(y) * DEEP * cos(phi)];
const flecks = studs(cap, FLECKS.map(([phi, y, big]) => [...onCap(phi, y), 2.7 * big] as const), 0.3);

/** The underside: gills that all run to the stem. */
const under = blown(profile([RIM - 1.5, 46.5], [RIM + 1.4, 41], [RIM + 4.6, 30], [RIM + 6.6, 22]), RIM - 1.5, RIM + 6.6, DEEP, 2.05);
const GILLS = 36;
const gilled: Solid = (x, y, z) => { const d = under(x, y, z); return d > 3 || d < -3 ? d : d - 0.6 * cos(GILLS * atan2(x, z)) * soft(hypot(x, z), 20, 30) * soft(-hypot(x, z), -45.5, -40); };
const gills: Part = {
  on: "head", loose: 0, moves: sits,
  form: {
    solid: gilled, under: cap, from: [-50, RIM - 5, -47], to: [50, RIM + 10, 47], fine: 1.75,
    paint: (() => {
      const [outer, inner, line] = [rgb("#B9789C"), rgb(C.inner), rgb("#A65C86")];
      return (x, _y, z) => mixed(mixed(inner, outer, soft(hypot(x, z), 22, 44)), line, 0.55 * soft(-cos(GILLS * atan2(x, z)), 0.1, 0.9));
    })(),
  },
  stuff: FLESH,
};

/** The leaf: it lies on the cap to your right, and never was shaken off. */
const LEAF_AT = onCap(0.62, -45.5);
const leaf: Part = {
  on: "head", loose: 0, moves: sits,
  form: {
    solid: ((): Solid => {
      const blade = ball([0, 0, 0], 4.9, 9.6, 2);
      const [c, s] = [cos(1.02), sin(1.02)];
      // Laid on the slope of the cap, its point up and out.
      return (x, y, z) => { const [dx, dy, dz] = [x - LEAF_AT[0] - 1.2, y - LEAF_AT[1] + 1, z - LEAF_AT[2] - 1.2]; return blade(dx * c + dy * s, (dy * c - dx * s) * 0.86 + dz * 0.5, dz * 0.86 - (dy * c - dx * s) * 0.5 - 0.02 * (dx * c + dy * s) ** 2); };
    })(),
    from: [LEAF_AT[0] - 12, LEAF_AT[1] - 12, LEAF_AT[2] - 10], to: [LEAF_AT[0] + 13, LEAF_AT[1] + 12, LEAF_AT[2] + 12], fine: 1.05,
    paint: fading(LEAF_AT[1] - 8, LEAF_AT[1] + 8, "#FFC94F", "#D98A1E"),
  },
  stuff: FLESH,
};

// ── What is round its neck, its arms and its feet ────────────────────────────

/** A ruffle: the ring a mushroom keeps of the veil it grew under. It has the session's colour when there is one. */
const FOLDS = 9;
const skirt = blown(profile([9.6, 24], [12.4, 29.2], [16, 31.4], [20, 30.4], [24.6, 24]), 9.6, 24.6, 0.93, 2.05);
const ruffled: Solid = (x, y, z) => { const d = skirt(x, y, z); return d > 4 || d < -4 ? d : d - 1.5 * cos(FOLDS * atan2(x, z)) * soft(y, 12, 21); };
const ruffle: Part = {
  on: "body", loose: 0,
  form: {
    solid: ruffled, under: join(0, stem, bulb), from: [-37, 5, -36], to: [37, 30, 36], fine: 1.8,
    paint: (() => {
      const [a, b, fold] = [rgb("#C983A9"), rgb("#EBBBD2"), rgb("#5A2346")];
      return (x, y, z) => mixed(mixed(a, b, soft(y, 10, 25)), fold, 0.25 * soft(-cos(FOLDS * atan2(x, z)), 0.3, 1));
    })(),
  },
  stuff: FLESH,
  tint: ({ accent }) => (accent ? [accent[0], accent[1], accent[2], 0.92] : [0, 0, 0, 0]),
};

const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0],
  form: {
    solid: rope([[0, 0, 0, 5.4], [2.2, 9, 1, 5.9], [2.6, 17.5, 2, 6]], 3), from: [-9, -9, -9], to: [13, 28, 12], fine: 1.7,
    paint: fading(-4, 22, C.wing, C.wingTip), gives: (_x, y) => max(0, y / 20) ** 1.3,
  },
  stuff: FLESH,
  bend: ({ arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [-0.25 * a.fore, 0, 0.18 * min(1, a.raise) + 0.3 * a.wave]; },
};
const nub: Part = {
  on: "foot", both: true, loose: 0,
  form: { solid: ball([0, -4.4, 1.5], 8.4, 4.6, 8.8), from: [-11, -12, -10], to: [11, 2, 13], fine: 1.8, paint: fading(-8, 0, C.feet, C.crease) },
  stuff: FLESH,
};

/** A place on the cap's slope, to the left and a little to the front, and how it leans there. */
const SLOPE = (([x, z]: readonly [number, number]) => ({ at: [x, onto(cap, x, z) + 1.6, z] as V3, size: 0.74, turn: [0.3, 0, -0.55] as V3 }))([-23, 9]);

export const mushroom: Figure = {
  parts: [
    {
      on: "head", form: { solid: stem, from: [-35, -40, -32], to: [35, 22, 32], fine: 2.6, paint: fading(-36, 18, C.headTop, C.headBottom) }, stuff: FLESH,
      // What is under the cap stays under it when that slips.
      moves: ({ g }) => ({ size: [1, 1 - 0.55 * max(0, g.own), 1], about: [0, 17.8, 0] }),
    },
    { on: "head", loose: 0, moves: sits, form: { solid: cap, under: flecks, from: [-56, -69, -50], to: [53, RIM + 4, 50], fine: 2.7, paint: capPaint }, stuff: CAP },
    { on: "head", loose: 0, moves: sits, form: { solid: flecks, under: cap, from: [-50, -58, -46], to: [48, -24, 46], fine: 1.25, paint: plain("#5C1D46") }, stuff: CAP },
    gills, leaf,
    { on: "body", form: { solid: bulb, under: ruffled, from: [-35, 4, -33], to: [35, 55, 33], fine: 2.6, paint: fading(8, 51, C.bodyTop, C.bodyBottom) }, stuff: FLESH },
    ruffle, arm, nub,
  ],
  head: stem,
  eye: eyeOf(C, { x: 14.2, y: -5.4, r: 9.8, sunk: 0.26, ahead: 0.45, face: rgb(C.headBottom) }),
  mouth: { y: 6.6, wide: 4, tall: 5.2, thick: 0.95, two: 0, curl: 1.5, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 21.4, y: 7.6, r: 5.6, color: rgb(C.blush) },
  shoulder: [27, 20, 3],
  foot: [11.5, 0, 17],
  // Nothing is on its head but the cap, which ends close under the window's edge: what it puts on hangs on the slope of that.
  wears: { hat: SLOPE, crown: { ...SLOPE, size: 0.66 } },
  crown: sits,
  headBall: [0, -30, 0, 44],
  bodyBall: [0, 30, 0, 29],
};
