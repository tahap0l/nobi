// The cloud, in the round: a heap of puffs on two small ones for feet. Its weather is its mood: the sun looks out from
// behind it when it is glad and the moon when it sleeps, it rains when something went wrong, and in danger it is a storm.

import { cloud as flat } from "../../baykus/figures";
import type { Stage } from "../../baykus/stage";
import { mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { ball, cut, join, limb, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const MIST: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.04 };
/** What shines in the sky behind it. */
const LIGHT: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.3, glows: 0.8 };

/** How much of a storm it is: all of one in danger, half of one over a "no". */
const storm = (g: Stage): number => Math.min(1, Math.max(g.red, 0.5 * g.error));
const FOUL: Rgb = rgb("#5A6784");
/** Every puff of it goes grey with the storm. */
const dark = ({ g }: Pose): readonly [number, number, number, number] => [FOUL[0], FOUL[1], FOUL[2], 0.9 * storm(g)];

// Its puffs: where, and how big. The big one in front has the face; those behind make it full from every side.
const PUFFS: readonly (readonly [number, number, number, number])[] = [
  [0, 5, 4, 29], [17, -14.6, -5, 17.6], [-10.6, -21.4, -3, 21.4], [35.4, 4.4, 0, 14], [-32.6, 1.6, 1, 16.4],
  [36.4, 20.6, 3, 12.4], [-36, 19.8, 3, 13], [21.6, 23.4, 10, 13.4], [-20.6, 23, 10, 14], [0.6, 24.6, 13, 13.2],
  [14, -2, -22, 19], [-16, 3, -20, 19], [2, 21, -17, 16], [-24, 20, -10, 13], [25, 20, -10, 13],
];
const heap = join(5.5, ...PUFFS.map(([x, y, z, r], i) => ball([x, y, z], r, r, i ? r : 28)));
const sky: Paint = (() => {
  const [top, mid, low, deep] = [rgb("#FFFFFF"), rgb("#F6FAFF"), rgb("#CFE2FA"), rgb("#7FB1EE")];
  return (_x, y, _z, _nx, ny) => {
    const c = y < 8 ? mixed(top, mid, soft(y, -40, 8)) : mixed(mid, low, soft(y, 8, 38));
    // Blue under every puff, as a cloud is that has the sky's light above it.
    return mixed(c, deep, 0.72 * soft(ny, 0.1, 0.95));
  };
})();

const breathes = ({ g }: Pose) => ({ size: 1 + 0.05 * g.puff + 0.012 * g.breath, about: [0, 22, 0] as V3 });

// An arm: two puffs more, from the heap down. Made for your right.
const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0],
  form: {
    solid: join(3.5, ball([1, 3, 0], 7), ball([4, 12.5, 1], 8.4), ball([3, 21, 2.4], 7)), from: [-9.5, -7.5, -11], to: [16, 31.5, 13], fine: 1.9, paint: sky,
    gives: (_x, y) => Math.max(0, y / 26) ** 1.3,
  },
  stuff: MIST, tint: dark,
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.2 * g.lag - 0.3 * a.fore, 0, 0.05 * g.live * Math.sin(g.t * 1.5) + 0.18 * Math.min(1, a.raise) + 0.3 * a.wave]; },
};

const foot: Part = {
  on: "foot", both: true,
  form: { solid: join(3, ball([0, -8, 0], 10.4, 8.4, 10.5), ball([0, -6, 6], 7.6, 6, 6.4)), from: [-13.5, -20, -14], to: [13.5, 3, 16], fine: 1.9, paint: sky },
  stuff: MIST, tint: dark,
};

// ── Its weather ──────────────────────────────────────────────────────────────

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

// The sun, with its rays: it comes out from behind it, and turns.
const SUN: V3 = [0, 0, -27];
// Ten rays, and one of them looked at: all of them are that one, turned.
const ray = limb([17, 0, -27], [22.4, 0, -27], 2.1, 1.5);
const rays: Solid = (x, y, z) => {
  const a = Math.atan2(y, x);
  const by = a - Math.round(a / (Math.PI / 5)) * (Math.PI / 5);
  const far = Math.hypot(x, y);
  return ray(far * Math.cos(by), far * Math.sin(by), z);
};
const shines = (g: Stage): number => Math.max(g.happy, g.finished) * (1 - g.love);
const sun: Part = {
  on: "head", root: SUN,
  form: {
    solid: join(0, ball(SUN, 14, 14, 5.5), rays), from: [-27, -27, -35], to: [27, 27, -19], fine: 1.6,
    paint: (x, y) => mixed(rgb("#FFE06B"), rgb("#FFB52B"), soft(Math.hypot(x, y), 8, 16)),
  },
  stuff: LIGHT,
  shows: ({ g }) => shines(g),
  moves: ({ g }) => ({ at: [lerp(16, 33, shines(g)), lerp(-4, -28, shines(g)), 0], turn: [0, 0, g.still ? 0.2 : g.t * 0.35] }),
};

// The moon, and two stars, for when it sleeps.
const moon: Part = {
  on: "head",
  form: {
    solid: join(0, cut(1.2, ball([0, 0, -27], 14, 14, 4.6), ball([6, -3.4, -27], 11.8, 11.8, 9)), ball([-19, -17, -27], 2.2, 2.2, 1.8), ball([3, -24, -27], 1.8, 1.8, 1.6)),
    from: [-25, -30, -35], to: [18, 18, -19], fine: 1.3, paint: plain("#FFE08A"),
  },
  stuff: LIGHT,
  shows: ({ g }) => g.asleep,
  moves: ({ g }) => ({ at: [lerp(-20, -35.6, g.asleep), lerp(-6, -29, g.asleep), 0] }),
};

// A rainbow behind it, for love.
const BOW = ["#FF7C8E", "#FFB057", "#FFE066", "#7FE0A4", "#79B8FF"].map(rgb);
const rainbow: Part = {
  on: "head",
  form: {
    solid: (x, y, z) => {
      const [a, b, c] = [Math.abs(Math.hypot(x, y - 8) - 49.8) - 9 + 1.2, Math.abs(z + 28) - 2.6 + 1.2, y - 8 + 1.2];
      return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 1.2;
    },
    from: [-63, -55, -34.5], to: [63, 12, -21.5], fine: 1.8,
    paint: (x, y) => { const k = (58.8 - Math.hypot(x, y - 8)) / 3.6; return BOW[Math.max(0, Math.min(4, Math.floor(k)))]; },
  },
  stuff: { ...LIGHT, glows: 0.6 },
  shows: ({ g }) => 0.9 * g.love,
};

// Rain: a handful of drops that fall out of it, and the same again half a beat later.
const DROPS: readonly V3[] = [[7, 32, 12], [20, 37, 4], [33, 30, 9], [41, 35, -4], [13, 41, -8], [27, 43, 14]];
const rain: Part = {
  on: "head", both: true,
  form: { solid: join(0, ...DROPS.map(([x, y, z]) => limb([x, y - 2.6, z], [x, y, z], 0.8, 2))), from: [2, 24, -14], to: [46, 49, 20], fine: 0.9, paint: plain("#4F9BEA") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.9, glows: 0.25 },
  shows: ({ g }, side) => { const u = fall(g, side); return g.error * Math.min(1, u * 6) * Math.min(1, (1 - u) * 6); },
  moves: ({ g }, side) => ({ at: [0, -6 + 16 * fall(g, side) ** 2, 0] }),
};
/** How far its drops have fallen, 0 to 1, each side in its turn. */
const fall = (g: Stage, side: number): number => (g.still ? (side > 0 ? 0.35 : 0.7) : (g.t * 0.95 + (side > 0 ? 0 : 0.5)) % 1);

// Lightning: on one side and then on the other.
const bolt: Part = {
  on: "head", both: true,
  form: { solid: rope([[43, 27, 6, 2.6], [36.5, 38, 6, 2.2], [42, 39.5, 6, 2.2], [37, 52, 6, 0.9]], 0.8), from: [30, 21, 0], to: [49, 57, 12], fine: 1.2, paint: (_x, y) => mixed(rgb("#FFF3B0"), rgb("#FFC928"), soft(y, 28, 46)) },
  stuff: { ...LIGHT, glows: 1 },
  shows: ({ g }, side) => (side === (g.still || g.shocks % 2 ? 1 : -1) ? (g.still ? g.danger : Math.min(1, g.shock * 1.7)) : 0),
};

export const cloud: Figure = {
  parts: [
    {
      on: "head", root: [0, 22, 0], stuff: MIST, tint: dark, loose: [1.5, 0.3], moves: breathes,
      form: { solid: heap, from: [-53, -47, -45], to: [53, 42, 38], fine: 2.9, paint: sky, gives: (_x, y) => 0.5 * Math.max(0, (16 - y) / 60) ** 1.5 },
      bend: ({ g }) => [0.25 * g.lag - 0.1 * g.up + 0.12 * g.down, 0, -0.12 * g.pace],
    },
    sun, moon, rainbow, rain, bolt, arm, foot,
  ],
  head: heap,
  eye: {
    // The puff its face is on is round: its eyes lie as it does there, or their inner halves would be in it.
    x: 14.8, y: -1.4, r: 9.8, sunk: 0.22, ahead: 0.12,
    iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: rgb("#C3D2E8"), face: rgb("#EEF4FC"), line: rgb(C.line),
  },
  mouth: { y: 13.4, wide: 4.5, tall: 5.4, thick: 0.72, curl: 2.5, two: 0, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 25.5, y: 8, r: 5.6, color: rgb(C.blush) },
  collar: { y: 22, r: 44, deep: 0.74, thick: 2.6, z: -3 },
  shoulder: [39, 11, 2],
  foot: [14, 0, 6],
  headBall: [0, 0, 0, 0],
  bodyBall: [0, 20, 0, 0],
};
