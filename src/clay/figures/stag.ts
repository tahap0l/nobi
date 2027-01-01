// The stag, in the round.

import { stag as flat } from "../../baykus/wild";
import { tone } from "../../baykus/parts";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, join, limb, rope, type Solid, type V3 } from "../solids";
import { arm, CLAY, ear, eyeOf, FUR, HORN, mouthOf, PLUSH } from "./common";

const C = flat.colors;
const LIGHT = rgb(C.light);
const MARK = rgb(C.mark);

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

// ── Head ─────────────────────────────────────────────────────────────────────

// Wide at the eyes and narrow below them, with a long soft muzzle that comes forward and down.
const skull = blown(profile([-40, 8], [-38.8, 17], [-35, 24.6], [-27, 30.6], [-16, 33], [-6, 30.4], [2, 24], [8, 17], [12, 11], [15, 6]), -40, 15, 0.86);
const muzzle = join(4, limb([0, -5, 20], [0, 9, 35.5], 12.4, 9), ball([0, 13.4, 32.5], 8.4, 6.6, 8.4));
const head = join(6, skull, muzzle);

// Darker down its forehead, pale round its eyes and up from its mouth; its lips are the palest of it.
const BLAZE = field(sym([0, -42], [7, -42], [6.6, -34], [4.6, -26], [3, -16], [0, -8]), 0.9);
const brown = fading(-40, 16, C.headTop, C.headBottom);
const coat: Paint = (x, y, z, nx, ny, nz) => {
  let c = brown(x, y, z, nx, ny, nz);
  if (z < 0) return c;
  c = mixed(c, MARK, 0.4 * soft(-BLAZE(x, y), -2, 2));
  c = mixed(c, LIGHT, 0.42 * soft(Math.hypot(Math.abs(x) - 15.4, y + 16.4), 12.6, 8.6));
  c = mixed(c, LIGHT, 0.6 * soft(y, 0, 16) * soft(-Math.abs(x), -13, -7) * soft(z, 18, 26));
  return mixed(c, LIGHT, soft(y, 10.5, 13) * soft(z, 24, 29));
};

const nose: Part = {
  on: "head", root: [0, 5, 42],
  form: { solid: join(1.6, ball([0, 4.6, 42.6], 5.6, 3.8, 3.4), ball([0, 7, 43], 3, 2.8, 2.6)), from: [-9, -2, 36], to: [9, 13, 49], fine: 1.1, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

// Two ears that stand out below the antlers and never agree on where to listen.
const EAR = ear(C, { at: [29, -27, 0], tip: [47, -36.5, -1], wide: 8.4, inner: C.inner, outer: [C.mark, C.headTop], up: 0.5, down: 0.9 });
const ears: Part = {
  ...EAR,
  bend: (p, side) => {
    const { g } = p;
    const [x, y, z] = EAR.bend!(p, side);
    // The one on the side it looks to goes there, the other stays with whoever is in front of it; asleep, one stays up: it still hears.
    const towards = clamp(side * g.gazeX);
    const wakes = side > 0 ? 0.75 * g.asleep * g.down : 0;
    // And what a trick does with them (`Moves.own`): the one forward, the other back.
    return [x, y - 0.5 * towards - 0.7 * side * g.own, z - 0.3 * towards + 0.12 * clamp(-side * g.gazeX) - 0.45 * wakes - 0.25 * side * g.own];
  },
};

// ── Antlers ──────────────────────────────────────────────────────────────────

/** Bone: dark and rough where it grows out of the head, paler and polished towards its points. */
const BONE = ["#5E4226", "#A88456", "#F1E2BC"].map(rgb);
const BURR: V3 = [11, -36.5, 2];
// A beam that sweeps out and then up, and three tines that stand on it: the first of them comes forward over the brow.
const beam = rope([[11, -36, 2, 5.4], [21.5, -41, 0.5, 4.8], [30.5, -47.6, -1, 4], [36.9, -56.3, -1, 3.1], [40.2, -66.4, 0.5, 1.9]], 2.5);
const tine = (from: V3, to: V3): Solid => limb(from, to, 3.2, 1.6);
const antler = join(2.2, beam, ball(BURR, 5.6, 3.6, 5), tine([18, -39.3, 1.5], [15.4, -48, 8]), tine([28.9, -46.1, -0.5], [30.7, -60.4, 1]), tine([37, -56.8, -1], [36.2, -68.4, -2.5]));
const bone: Paint = (x, y, z) => {
  const far = Math.hypot(Math.abs(x) - BURR[0], y - BURR[1], z - BURR[2]);
  // Its points alone are pale: the rest is the brown that stands on a light ground too.
  const tip = Math.max(soft(-y, 58, 68), soft(far, 9, 14) * soft(-(y + 0.5 * (Math.abs(x) - 11)), 44, 50) * soft(z, 3, 7));
  return mixed(mixed(BONE[0], BONE[1], soft(far, 2, 22)), BONE[2], 0.85 * tip);
};
const horn = { ...HORN, gloss: 0.4 };
/** They are bone: they go with the head and give only a little on a hop. */
const sways = ({ g }: { g: { lag: number } }): V3 => [0, 0, 0.1 * g.lag];
const antlers: Part = {
  on: "head", both: true, root: BURR, loose: 0,
  form: { solid: antler, under: skull, from: [4, -73, -7], to: [45, -30, 13], fine: 1.2, paint: bone, gives: (_x, y) => soft(-y, 38, 66) },
  stuff: horn,
  bend: sways,
};
/** The left one has a point more than the right. */
const fourth: Part = {
  on: "head", root: [-BURR[0], BURR[1], BURR[2]], loose: 0,
  form: { solid: tine([-38.2, -59.2, -0.6], [-45.4, -65.4, 1.5]), from: [-50, -70, -5], to: [-34, -55, 6], fine: 1.1, paint: bone, gives: (_x, y) => soft(-y, 38, 66) },
  stuff: horn,
  bend: ({ g }) => [0, 0, -0.1 * g.lag],
};

/** The lights of the long nights, wound along both beams: what each of them is like, in turn. */
const BULBS = ["#FFD98A", "#FF7A6B", "#FFF1C4", "#7EE0B0"].map(rgb);
const HUNG: readonly V3[] = [[19.1, -39.7, 1], [26.4, -44, -0.5], [32.5, -49.6, -1], [36.9, -56.3, -1], [39.6, -63.8, 0.2]];
const bulbs = [-1, 1].flatMap((side) => HUNG.map(([x, y, z], i) => ({ at: [side * (x + 0.6), y + 4.6, z + 3.4] as V3, color: BULBS[((side < 0 ? 0 : 2) + i) % BULBS.length] })));
const shines = ({ g }: { g: { lights: boolean; asleep: number } }): number => (g.lights ? 1 - g.asleep : 0);
const lights: Part = {
  on: "head",
  form: {
    solid: join(0, ...bulbs.map(({ at }) => ball(at, 2.5, 3, 2.5))), from: [-46, -66, -5], to: [46, -30, 10], fine: 1.1,
    paint: (x, y, z) => bulbs.reduce<[number, Rgb]>((near, b) => { const d = Math.hypot(x - b.at[0], y - b.at[1], z - b.at[2]); return d < near[0] ? [d, b.color] : near; }, [99, BULBS[0]])[1],
  },
  stuff: { ...CLAY, gloss: 0.7, glows: 0.85 },
  shows: shines,
};
const wire: Part = {
  on: "head", both: true,
  form: {
    solid: rope([[12, -35, 6, 0.8], ...HUNG.flatMap(([x, y, z]): [number, number, number, number][] => [[x + 2.6, y + 5.6, z + 4.4, 0.8], [x + 0.6, y + 2.4, z + 3.4, 0.8]])], 0.5),
    from: [9, -66, -3], to: [45, -30, 10], fine: 0.62, paint: plain("#2E2418"),
  },
  stuff: CLAY,
  shows: shines,
};

// ── Body ─────────────────────────────────────────────────────────────────────

// Slim under the chin, so that it has a neck; and the shaggy mane of a stag round its pale throat.
const body = blown(profile([-12, 11.5], [-4, 16], [8, 21.4], [20, 25.6], [31, 27.4], [41, 25], [48, 18], [50.5, 12]), -12, 50.5, 0.88, 2, (y) => 2 * soft(y, 4, 32));
const BIB = field(sym([0, 1], [11, 3], [15.6, 11], [11.6, 17, 1], [12, 24], [7, 27.6, 1], [5.6, 33], [0, 39, 1]), 0.9);
const MANE = field(sym([0, -6], [15, -6], [24.6, 4], [26.6, 13, 1], [22, 13.6], [24, 21.6, 1], [18.6, 21], [19, 29, 1], [13.4, 27.6], [12, 35, 1], [7, 33], [4.6, 40, 1], [0, 37.6]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.6), under: body, from: [-19, -3, 8], to: [19, 43, 34], fine: 1.8, paint: fading(2, 40, C.belly, C.bellyMark) },
  stuff: FUR,
};
const flank = fading(-12, 50, C.bodyTop, C.bodyBottom);
const hide: Paint = (x, y, z, nx, ny, nz) => mixed(flank(x, y, z, nx, ny, nz), MARK, 0.5 * (z > 0 ? soft(-MANE(x, y), -2, 2) : 1 - soft(y, 6, 22)));

// Its scut: short, brown above and white underneath, and up when something alarms it.
const scut: Part = {
  on: "body", root: [0, 35, -24],
  form: {
    solid: rope([[0, 35, -22, 4.4], [0, 40, -25.6, 4.8], [0, 45.5, -25, 3]], 3), from: [-8, 28, -36], to: [8, 51, -18], fine: 1.4,
    paint: (_x, _y, _z, _nx, ny, nz) => mixed(rgb("#FFFFFF"), rgb(C.bodyTop), soft(-nz, 0.1, 0.6) * soft(-ny, -0.7, 0.2)),
    gives: (_x, y) => soft(y, 35, 45),
  },
  stuff: FUR,
  moves: ({ g }) => {
    const up = clamp(Math.max(g.danger, g.scare, 0.7 * g.surprise));
    const white = clamp(Math.max(up, -1.3 * g.wag));
    return { turn: [1.5 * white, 0, 1.2 * g.wag], size: [1 + 0.2 * white, 1 + 0.4 * white, 1 + 0.2 * white] };
  },
};

// Cloven hooves.
const hoof: Part = {
  on: "foot", both: true,
  form: {
    solid: join(0.5, ...[-1, 1].map((k) => join(1.5, ball([k * 3, -3.8, 2.5], 3.5, 4.2, 6.4), ball([k * 2.6, -5, -3], 3.4, 4, 4)))),
    from: [-9, -11, -10], to: [9, 2, 12], fine: 1.3, paint: fading(-9, 0, C.feet, "#1E1410"),
  },
  stuff: { ...CLAY, gloss: 0.42 },
};

export const stag: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-37, -44, -33], to: [37, 24, 46], fine: 2.4, paint: coat }, stuff: PLUSH },
    nose, ears, antlers, fourth, lights, wire,
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-31, -16, -29], to: [31, 55, 32], fine: 2.6, paint: hide }, stuff: PLUSH },
    bib, scut, arm(C, { long: 23, thick: 6, paw: 5.8, sock: C.feet, from: 0.8 }), hoof,
  ],
  head,
  eye: eyeOf(C, { x: 15.4, y: -15.6, r: 8.9, tall: 1.06, tilt: -0.05, sunk: 0.3, ahead: 0.5 }, tone(C.headBottom, 0.22)),
  mouth: mouthOf(C, { y: 14.6, wide: 3.8, tall: 4.4 }),
  cheeks: { x: 24, y: -3, r: 6, color: rgb(C.blush) },
  collar: { y: 11 },
  shoulder: [21, 9, 6],
  foot: [10, 0, 10],
  headBall: [0, -13, 0, 29],
  bodyBall: [0, 26, 0, 24],
};
