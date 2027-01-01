// The canary, in the round.

import { canary as flat } from "../../baykus/birds";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, front, join, rope, turn, type Solid, type V3 } from "../solids";
import { CLAY, DOWN, eyeOf, HORN, plume, QUILL, talons, wing } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Down as a chick has it: small and soft. */
const FLUFF = { ...DOWN, size: 11, depth: 0.09 };

// ── Head ─────────────────────────────────────────────────────────────────────

// All head: a ball with full cheeks, its face low in it.
const ballOf = blown(
  profile([-40.3, 8], [-39, 17], [-35.5, 24.5], [-30, 29.6], [-22, 33.4], [-12, 35.2], [-3, 34.4], [4, 31.4], [10, 26], [15, 17], [18.2, 7]),
  -40.3, 18.2, 0.96, 2.05, (y) => 2 + 1.5 * soft(y, -12, 10),
);
const skull = join(8, ballOf, both(ball([19, 5, 18], 11, 9, 10)));
const EYE = { x: 14.4, y: -10.4, r: 9.8 };
const BEAK_Y = 2;
const FACE_Z = front(skull, 0, BEAK_Y);

// A small beak, as a seed-eater has it: short, and as high as it is long.
const beakTop: Part = {
  on: "head", root: [0, BEAK_Y - 1.5, FACE_Z - 2],
  form: {
    solid: ((s: Solid): Solid => (x, y, z) => s(x * 0.78, y, z))(rope([[0, BEAK_Y - 1.4, FACE_Z - 2.5, 5.4], [0, BEAK_Y + 0.2, FACE_Z + 3.4, 4], [0, BEAK_Y + 2.4, FACE_Z + 7.6, 1.5]], 2.5)),
    from: [-9, BEAK_Y - 10, FACE_Z - 11], to: [9, BEAK_Y + 8, FACE_Z + 12], fine: 1.05, paint: fading(BEAK_Y - 6, BEAK_Y + 4, "#FFB45C", C.beak),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [-0.22 * g.mouth, 0, 0] }),
};
const beakLow: Part = {
  on: "head",
  form: {
    solid: ((s: Solid): Solid => (x, y, z) => s(x * 0.78, y, z))(rope([[0, BEAK_Y + 2.2, FACE_Z - 2, 4.2], [0, BEAK_Y + 3.6, FACE_Z + 2.8, 3], [0, BEAK_Y + 4.2, FACE_Z + 5.6, 1.2]], 2)),
    from: [-7, BEAK_Y - 4, FACE_Z - 8], to: [7, BEAK_Y + 9, FACE_Z + 9], fine: 1.05, paint: plain(C.beakDark),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [0.85 * g.mouth, 0, 0], about: [0, BEAK_Y + 1.5, FACE_Z - 3] }),
};
/** What is in an open beak. */
const maw: Part = {
  on: "head",
  form: { solid: ball([0, BEAK_Y + 2.2, FACE_Z + 0.6], 3.6, 3.2, 2.8), from: [-6, BEAK_Y - 3, FACE_Z - 4], to: [6, BEAK_Y + 8, FACE_Z + 6], fine: 1, paint: plain(C.mouth) },
  stuff: CLAY,
  moves: ({ g }) => (g.mouth > 0.04 ? { at: [0, 2.2 * g.mouth, 0.5], size: 0.7 + 0.5 * g.mouth, about: [0, BEAK_Y + 2, FACE_Z] } : null),
};

// Three plumes on its crown: they stand up when it is alert, and lie down when it is low or has a hat on.
const CREST: V3 = [0, -39.6, -2];
const LEAN = 0.22;
const feather = (long: number, z: number): Solid => plume([CREST[0], CREST[1] + 3], [CREST[0] + 0.6, CREST[1] - long + 1.6], 4.4, z, 5.2, 0.3, 0.72);
/** How far its crest is up, and down, whatever it has on. */
const risen = ({ g }: Pose): [up: number, down: number] => [g.up * (1 - g.hat), g.down + (1 - g.down) * g.hat];
const plumeOf = (solid: Solid, long: number, color: Paint, pair: boolean, spread: number): Part => ({
  on: "head", root: CREST, both: pair, loose: [4.5, 0.4],
  form: { solid, from: [CREST[0] - 12, CREST[1] - long - 4, CREST[2] - 9], to: [CREST[0] + 22, CREST[1] + 8, CREST[2] + 8], fine: 1.3, paint: color, gives: (x, y) => unit(Math.hypot(x - CREST[0], y - CREST[1]) / long) },
  stuff: QUILL,
  bend: ({ g }, side) => [0.5 * g.lag, 0, side * (g.quiver + g.flick * (pair ? 0.6 : 1))],
  moves: (p, side) => {
    const [up, down] = risen(p);
    // The outer ones stand away from the middle one, less when they are up and more when they droop; all of them lean a little to its left.
    return { turn: [-0.18 - 0.5 * down, 0, spread * (0.5 - 0.2 * up + 0.34 * down) + side * (LEAN + 0.6 * down)], size: [1, (1 + 0.36 * up - 0.26 * down), 1] };
  },
});
const crestMid = plumeOf(feather(21, CREST[2] + 1), 21, fading(CREST[1] - 20, CREST[1], "#FFE36A", C.headTop), false, 0);
const crestSide = plumeOf(feather(17.6, CREST[2] - 1.2), 17.6, fading(CREST[1] - 17, CREST[1], C.wingTip, C.mark), true, 1);

const head: Part = {
  on: "head",
  form: { solid: skull, from: [-40, -45, -38], to: [40, 22, 42], fine: 2.5, paint: fading(-42, 10, "#FFCB1E", "#FFDD50") },
  stuff: FLUFF,
};

// ── Body ─────────────────────────────────────────────────────────────────────

// Small and round under all that head.
const trunk = blown(
  profile([-5.8, 12], [-2, 19.5], [4, 26], [11, 30.4], [19, 32.6], [27, 32.8], [35, 30.8], [41, 27], [46, 21], [49.4, 13], [50.2, 9]),
  -5.8, 50.2, (y) => 0.8 + 0.1 * soft(y, 8, 34), 2.05, (y) => -2 + 4 * soft(y, 8, 36),
);
const BIB = field(sym([0, 10], [12, 12], [21, 24], [19, 39], [9, 47.6], [0, 48.4]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(trunk, BIB, 1.2), under: trunk, from: [-25, 6, 8], to: [25, 53, 36], fine: 2, paint: fading(12, 48, "#FFF0A8", "#FFE384") },
  stuff: FLUFF,
};
const body: Part = {
  on: "body",
  form: { solid: trunk, under: bib.form.solid, from: [-37, -10, -34], to: [37, 55, 36], fine: 2.7, paint: fading(-6, 50, "#FFCE26", "#FFDF5A") },
  stuff: FLUFF,
};

// Its tail: two feathers, one over the other, cocked out to its left and a little back.
const TAIL: V3 = [11, 40, -13];
const tail: Part = (() => {
  // Each lies out to the side as it was drawn, and then the two of them are turned to the back.
  const quill = (lean: number, z: number): Solid => turn(turn(plume([TAIL[0], TAIL[1] - 2], [TAIL[0] + 0.4, TAIL[1] + 21.6], 4.3, z, 3.4, 0.5, 0.8), [0, 0, lean - 1.32], TAIL), [0, 0.62, 0], TAIL);
  const [over, under] = [quill(-0.1, TAIL[2] + 0.9), quill(0.3, TAIL[2] - 0.9)];
  const far = (x: number, y: number, z: number): number => Math.hypot(x - TAIL[0], y - TAIL[1], z - TAIL[2]);
  const [light, dark] = [rgb(C.wingTip), rgb(C.wing)];
  return {
    on: "body", root: TAIL, loose: [3.5, 0.3],
    form: {
      solid: join(0.5, over, under), from: [TAIL[0] - 8, TAIL[1] - 14, TAIL[2] - 26], to: [TAIL[0] + 30, TAIL[1] + 16, TAIL[2] + 9], fine: 1.5,
      // The upper one is the paler; both deepen towards their tips.
      paint: (x, y, z): Rgb => mixed(over(x, y, z) < under(x, y, z) ? light : mixed(light, dark, 0.6), dark, 0.5 * soft(far(x, y, z), 12, 25)),
      gives: (x, y, z) => soft(far(x, y, z), 3, 25),
    },
    stuff: QUILL,
    bend: ({ g }) => [0.2 * g.lag, 0.8 * g.wag, 0.5 * g.wag],
  };
})();

// Small wings, yellow deepening to orange, with a pale bar across them; paler below.
const wings = wing((() => {
  const [light, deep, bar, pale] = [rgb(C.wingTip), rgb(C.wing), rgb(C.light), rgb(C.wingEdge)];
  return ({ row, which, along, across, under }): Rgb => {
    const above = row === 2 ? light : row === 1 ? mixed(mixed(light, deep, 0.5 * along), bar, 0.85 * soft(along, 0.66, 0.9)) : mixed(light, deep, 0.35 + 0.65 * along);
    const lead = Math.max(soft(which, 0.3, 0.1), soft(across, 0.28, 0.58));
    const below = row === 2 ? pale : mixed(mixed(pale, light, row === 1 ? 0.2 : 0.3 + 0.4 * along), deep, 0.85 * lead);
    return mixed(above, below, under);
  };
})(), { long: 27, wide: 4.8, feathers: 5, fan: 1.5, taper: 0.3, shuts: 0.74, grows: 0.2, fine: 1.4 });

export const canary: Figure = {
  parts: [
    body, bib, tail, wings, talons(C, { long: 8, thick: 2.7, spread: 5.4, leg: 5, claws: false }),
    head, crestSide, crestMid, beakLow, maw, beakTop,
  ],
  head: skull,
  eye: { ...eyeOf(C, { ...EYE, sunk: 0.17, ahead: 0.78 }), face: rgb(C.lid) },
  cheeks: { x: 23, y: 3.4, r: 6.6, color: rgb(C.blush) },
  collar: { y: 15 },
  shoulder: [29, 13, 0],
  foot: [9, 0, 12],
  headBall: [0, -11, 2, 33],
  bodyBall: [0, 26, 0, 27],
};
