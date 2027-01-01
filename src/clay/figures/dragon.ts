// The dragon, in the round.

import { dragon as flat } from "../../baykus/others";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, front, join, limb, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { CLAY, eyeOf, HORN, mouthOf, paw, plume } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Its hide: smooth, with a little light on it. */
const HIDE: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.22 };
const [DEEP, PALE, SAIL, CREAM] = [rgb(C.wing), rgb(C.light), rgb(C.wingEdge), rgb(C.belly)];

/** A plate that stands on edge along the middle of a back: from `a` to `b` in the plane of y and z. */
const plate = (a: readonly [y: number, z: number], b: readonly [y: number, z: number], wide: number, thick = 3.4): Solid => {
  const flat2 = plume([a[1], a[0]], [b[1], b[0]], wide, 0, thick, 0.25, 0.95);
  return (x, y, z) => flat2(z, y, x);
};

// ── Head ─────────────────────────────────────────────────────────────────────

const dome = blown(
  profile([-39.8, 8], [-38.4, 18], [-34.5, 26.5], [-28, 32.4], [-20, 35.6], [-12, 36.6], [-4, 35.4], [3, 32], [8.5, 27], [13, 19], [15.5, 8]),
  -39.8, 15.5, (y) => 0.93 + 0.12 * soft(y, -6, 12), 2.05, (y) => 1.5 + 1.5 * soft(y, -10, 10),
);
// A broad snout with two nostrils on it.
const snout = join(2, ball([0, 1, 27], 14.4, 9.6, 13), both(ball([4.8, -5.4, 35.4], 3.2, 2.6, 3)));
const skull = join(5, dome, snout);
const EYE = { x: 15, y: -15, r: 9.8 };
const head: Part = {
  on: "head",
  form: {
    solid: skull, from: [-41, -44, -38], to: [41, 20, 45], fine: 2.5,
    paint: (() => { const base = fading(-40, 15, C.headTop, C.headBottom); return (x, y, z, nx, ny, nz): Rgb => mixed(base(x, y, z, nx, ny, nz), PALE, soft(-snout(x, y, z), -2.4, 0.4)); })(),
  },
  stuff: HIDE,
};

/** Its nostrils: dark, and aglow when it is cross or has its mouth open. */
const nostril: Part = {
  on: "head", both: true,
  form: { solid: ball([4.9, -5.6, front(skull, 4.9, -5.6) - 0.5], 1.8, 1.3, 1.4), from: [1, -9, 33], to: [9, -2, 42], fine: 0.8, paint: plain(C.nose) },
  stuff: { ...CLAY, glows: 0.9 },
  tint: ({ g }) => [1, 0.45, 0.08, 0.95 * unit(Math.max(g.danger, 1.4 * g.mouth * (1 - 0.5 * g.speaks)))],
};
/** Two small teeth that show over its lip. */
const fang: Part = {
  on: "head", both: true,
  form: { solid: limb([4.8, 4.6, front(skull, 4.8, 5.4) - 0.6], [4.5, 8.2, front(skull, 4.8, 6.6) - 0.2], 1.5, 0.5), from: [1, 1, 32], to: [9, 12, 44], fine: 0.8, paint: plain("#FFFFFF") },
  stuff: { ...CLAY, gloss: 0.4 },
  shows: ({ g }) => 1 - unit(6 * g.mouth),
};
/** Cross, it lets off steam through its nose. */
const steam: Part = {
  on: "head", both: true,
  form: { solid: ball([0, 0, 0], 3.2), from: [-6, -6, -6], to: [6, 6, 6], fine: 1.5, paint: plain("#E8ECF4") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, clear: 0.3 },
  moves: ({ g }) => {
    if (g.danger < 0.05 || g.still) return null;
    const q = (g.t / 1.1) % 1;
    return { at: [7 + 11 * q, -7 - 9 * q, 40 + 3 * q], size: 0.6 + 1.3 * q };
  },
  shows: ({ g }) => { const q = (g.t / 1.1) % 1; return g.danger * 0.7 * (1 - q) * Math.min(1, q * 6); },
};
/** What comes out of its mouth when that is open: a little fire, less of it when it only speaks. */
const fire: Part = {
  on: "head",
  form: {
    solid: join(2, ball([0, 6, 43], 4.4, 4, 4.4), limb([0, 7, 44], [0, 12.5, 56], 3.6, 0.8)), from: [-8, 0, 36], to: [8, 17, 61], fine: 1.3,
    paint: (_x, _y, z): Rgb => mixed([2, 1.7, 0.7], [1.6, 0.42, 0.05], soft(z, 43, 54)),
  },
  stuff: { ...CLAY, glows: 1 },
  moves: ({ g }) => {
    const much = g.mouth * (1 - 0.5 * g.speaks);
    return much < 0.05 ? null : { size: [much * (1 + 0.1 * Math.sin(g.t * 40)), much, much * (1 + 0.14 * Math.sin(g.t * 31))], about: [0, 5, 40] };
  },
};

const horn: Part = {
  on: "head", both: true, root: [17.5, -34, 2],
  form: { solid: rope([[17, -33, 2, 5.4], [21.5, -45, 0.5, 4.3], [25.6, -55, -2.4, 2.8], [27, -62, -6, 1]], 3), from: [8, -67, -12], to: [33, -26, 10], fine: 1.3, paint: fading(-62, -34, "#FFFBE6", "#CDB26A") },
  stuff: { ...HORN, gloss: 0.4 },
  moves: ({ g }) => ({ size: [1, 1 + 0.08 * g.up, 1], turn: [0, 0, 0.4 * g.quiver] }),
};

// Webbed fins for ears: three ribs with a skin between them.
const FIN = field(shape([-2, -9], [6, -12], [16.4, -15.4, 1], [13.6, -6.6], [20.6, -1, 1], [13, 2], [14, 10.4, 1], [5, 9], [-2, 8]), 0.5);
const WEB = field(shape([0, -5.4], [6, -7.6], [13, -10.6, 1], [10, -4], [15, -0.8, 1], [9.4, 0.8], [10, 6.4, 1], [4, 5], [0, 4.4]), 0.5);
const FIN_AT: V3 = [32.5, -15, -2];
const fin: Part = {
  on: "head", both: true, root: FIN_AT, loose: [4, 0.4],
  form: {
    solid: (x, y, z) => { const [e, f] = [FIN(x - FIN_AT[0], y - FIN_AT[1]) + 1.2, Math.abs(z - FIN_AT[2]) - 1.9 + 1.2]; return Math.hypot(Math.max(e, 0), Math.max(f, 0)) + Math.min(Math.max(e, f), 0) - 1.2; },
    from: [FIN_AT[0] - 6, FIN_AT[1] - 20, FIN_AT[2] - 6], to: [FIN_AT[0] + 25, FIN_AT[1] + 15, FIN_AT[2] + 6], fine: 0.95,
    paint: (x, y): Rgb => mixed(DEEP, rgb(C.inner), soft(-WEB(x - FIN_AT[0], y - FIN_AT[1]), -0.6, 0.6)),
    gives: (x) => unit((x - FIN_AT[0]) / 18),
  },
  stuff: HIDE,
  bend: ({ g }) => [0, 0.5 * g.lag, 0],
  moves: ({ g }, side) => ({ turn: [0, -0.35, -0.12 - 0.36 * g.up + 0.7 * g.down - g.quiver - 0.8 * g.twitch(side)] }),
};

/** Plates down the middle of its head, which stand up with it. */
const comb: Part = {
  on: "head", root: [0, -38, 0],
  form: {
    solid: join(0.5, plate([-37, 9], [-49, 7], 4.2), plate([-38.6, -1], [-52.5, -4], 4.8), plate([-37, -11], [-48.5, -16], 4.2), plate([-31, -21], [-40, -28], 3.8), plate([-22, -28], [-29, -36], 3.4),
      // And one to either side of the first, as a small crown.
      plume([7, -35], [8.6, -46.5], 3.6, 5, 3.4, 0.25, 0.95), plume([-7, -35], [-8.6, -46.5], 3.6, 5, 3.4, 0.25, 0.95)),
    from: [-15, -57, -41], to: [15, -16, 15], fine: 1.3, paint: fading(-52, -30, "#FFC48A", C.inner),
  },
  stuff: HIDE,
  moves: ({ g }) => ({ size: [1, 1 + 0.3 * g.up - 0.2 * g.down, 1 + 0.1 * g.up], about: [0, -30, -8] }),
};

// ── Body ─────────────────────────────────────────────────────────────────────

const trunk = blown(
  profile([-13.5, 12], [-9, 16], [-3, 21], [5, 25.8], [14, 29.6], [23, 31.6], [31, 32], [38, 30.6], [44, 27], [48.4, 20], [51, 12]),
  -13.5, 51, (y) => 0.8 + 0.1 * soft(y, 4, 32), 2.05, (y) => -2 + 4 * soft(y, 4, 34),
);
// Plates down its back, smaller towards its tail.
const ridge = join(0.5, plate([2, -19], [-4, -30], 4), plate([13, -24], [9, -36], 4.4), plate([25, -26.5], [23, -38], 4.2), plate([36, -25], [37, -35], 3.6));
const BELLY = field(sym([0, 2], [12, 5], [18.6, 18], [18.4, 36], [10, 48], [0, 49.4]), 0.8);
const belly: Part = {
  on: "body",
  form: {
    solid: sheet(trunk, BELLY, 1.5), under: trunk, from: [-23, -2, 8], to: [23, 54, 38], fine: 1.5,
    // Its plates: one under the other, each with a darker edge.
    paint: (() => { const mark = rgb(C.bellyMark); return (x, y): Rgb => mixed(CREAM, mark, 0.8 * soft(Math.abs(((y - 0.014 * x * x + 0.5) % 7 + 7) % 7 - 3.5), 2.1, 3.4) * soft(y, 12, 17)); })(),
  },
  stuff: HIDE,
};
const body: Part = {
  on: "body",
  form: {
    solid: trunk, under: belly.form.solid, from: [-37, -18, -34], to: [37, 56, 36], fine: 2.7,
    paint: fading(-13, 51, C.bodyTop, C.bodyBottom),
  },
  stuff: HIDE,
};
/** Little arms, resting on its belly, with three claws. */
const arm: Part = {
  on: "body", both: true, root: [20, 20, 14],
  form: {
    solid: join(1, limb([20.5, 19, 13], [13.6, 30, 24.5], 4.2, 3.6), ...[-1, 0, 1].map((k) => limb([13 + k * 2, 31.4, 25.6], [12.2 + k * 2.6, 34.4, 28], 1.5, 0.7))),
    from: [5, 11, 6], to: [28, 40, 33], fine: 1.2,
    paint: (() => { const skin = rgb(C.wingTip); const claw = rgb(C.claw); return (_x, y, z): Rgb => mixed(skin, claw, soft(y + 0.6 * z, 48, 49.6)); })(),
  },
  stuff: HIDE,
  moves: ({ g }) => ({ turn: [0, 0, 0.3 * g.happy - 0.12 * g.up] }),
};

// A thick tail that comes round its left side and stands up there, with a spade at its end.
const TAIL: readonly (readonly [number, number, number, number])[] = [[5, 39, -18, 9], [20, 42, -25, 8], [36, 40.5, -26, 6.6], [47, 31, -23, 5], [51, 19, -20, 3.8], [51, 8, -18, 3]];
const spade: Solid = (() => { const one = plume([51, 12], [51.5, -9], 7.4, -18, 4.4, 0.16, 0.5); return one; })();
const whip = join(1.5, rope(TAIL, 6), spade);
const tail: Part = {
  on: "body", root: [5, 39, -18], loose: [2, 0.16],
  form: {
    // The plates of its back are cast with it: they are as fine, and stand still.
    solid: join(0, whip, ridge), from: [-8, -16, -43], to: [63, 55, -4], fine: 1.7,
    paint: (() => {
      const base = fading(6, 48, C.headBottom, C.bodyTop);
      const spine = rgb(C.inner);
      return (x, y, z, nx, ny, nz): Rgb => (ridge(x, y, z) < whip(x, y, z) ? spine : mixed(base(x, y, z, nx, ny, nz), SAIL, soft(y, 9.5, 6.5)));
    })(),
    gives: (x, y, z) => (ridge(x, y, z) < whip(x, y, z) ? 0 : soft(Math.hypot(x - 5, y - 39, z + 18), 4, 56)),
  },
  stuff: HIDE,
  bend: ({ g }) => [0.4 * g.lag, 0.3 * g.wag, 1.1 * g.wag + 0.1 * g.up - 0.25 * g.down],
};

// Small wings on its back: three fingers with a skin between them. Folded at rest, spread as they go up.
const FINGERS: readonly (readonly [way: number, long: number])[] = [[-0.45, 33], [0.2, 42], [0.85, 40]];
const [FIRST, SPAN] = [-0.45, 1.3];
const wing: Part = (() => {
  const at = (way: number, far: number): V3 => [Math.sin(way) * far, 2 + Math.cos(way) * far, 0];
  const bones = join(1.5, ball([0, 2, 0], 5), ...FINGERS.map(([way, long], i) => limb(at(way, 0), at(way, long), i === 0 ? 4 : 3.3, 1.5)));
  /** How far out the skin reaches in a direction: to the fingers' ends, and drawn in between them. */
  const reach = (way: number): number => {
    const i = way < FINGERS[1][0] ? 0 : 1;
    const t = unit((way - FINGERS[i][0]) / (FINGERS[i + 1][0] - FINGERS[i][0]));
    return FINGERS[i][1] + (FINGERS[i + 1][1] - FINGERS[i][1]) * t - 6.5 * Math.sin(Math.PI * t) - 1;
  };
  const skin: Solid = (x, y, z) => {
    const [way, far] = [Math.atan2(x, y - 2), Math.hypot(x, y - 2)];
    const edge = Math.max(far - reach(Math.max(FIRST, Math.min(FIRST + SPAN, way))), (way - FIRST - SPAN) * far, (FIRST - way) * far) + 1.2;
    const f = Math.abs(z + 0.4) - 1.5 + 1.2;
    return Math.hypot(Math.max(edge, 0), Math.max(f, 0)) + Math.min(Math.max(edge, f), 0) - 1.2;
  };
  const [bone, dark] = [rgb(C.wing), rgb("#C9733A")];
  return {
    on: "limb", both: true, root: [0, 2, 0], loose: [4, 0.45],
    form: {
      solid: join(0.8, bones, skin), from: [-24, -7, -8], to: [39, 49, 8], fine: 1.5,
      paint: (x, y, z): Rgb => mixed(mixed(SAIL, dark, 0.7 * soft(Math.hypot(x, y - 2), 16, 40)), bone, soft(bones(x, y, z) - skin(x, y, z), 0.6, -0.4)),
      gives: (x, y) => unit((Math.atan2(x, y - 2) - FIRST) / SPAN) * soft(Math.hypot(x, y - 2), 3, 9),
    },
    stuff: HIDE,
    // Half shut at rest: the skin lies in folds between its fingers.
    bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag, 0, 0.42 * SPAN * (1 - soft(Math.max(0, a.raise) * (1 - unit(a.fore)), 0.05, 0.5))]; },
    // Spread they are larger; and at the top of a beat they stay out to the side, where the head does not hide them.
    moves: ({ arms }, side) => { const r = Math.max(0, arms[side < 0 ? 0 : 1].raise); return { turn: [0, 0, 0.62 * soft(r, 0.35, 1)], size: 0.78 + 0.5 * soft(r, 0.1, 0.6) }; },
  };
})();

export const dragon: Figure = {
  parts: [body, belly, arm, tail, wing, paw(C, { wide: 8.4, long: 9.6 }), head, horn, fin, comb, nostril, fang, fire, steam],
  head: skull,
  eye: { ...eyeOf(C, { ...EYE, tall: 1.04, tilt: 0.16, slit: 0.95, sunk: 0.24, ahead: 0.5 }, C.headBottom), line: rgb(C.line) },
  mouth: mouthOf(C, { y: 4.6, wide: 7.6, tall: 5, two: 0, curl: 2.4 }),
  collar: { y: 14 },
  shoulder: [27, 6, -10],
  foot: [12, 0, 12],
  headBall: [0, -13, 1, 32],
  bodyBall: [0, 25, 0, 27],
};
