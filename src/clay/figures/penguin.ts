// The penguin, in the round.

import { penguin as flat } from "../../baykus/birds";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, front, join, limb, rope, type Solid } from "../solids";
import type { Stuff } from "../studio";
import { CLAY, eyeOf, HORN } from "./common";

const C = flat.colors;
/** Its coat: short, dense and wet, so that it shines. */
const SLEEK: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.42 };
const SNOW: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.2 };

// ── Head ─────────────────────────────────────────────────────────────────────

const skull = blown(
  profile([-43.8, 8], [-42.4, 18], [-38.5, 26], [-32, 31.6], [-24, 34.6], [-15, 35.7], [-6, 34.6], [1, 31.8], [7, 27.4], [12, 20.5], [16.5, 8]),
  -43.8, 16.5, (y) => 0.95 + 0.2 * soft(y, -6, 14), 2.05, (y) => 2 + 2.5 * soft(y, -12, 12),
);
// The white of its face, with a point down into it between the eyes; and a warm blaze on either cheek behind it.
const FACE = field(sym([0, -25, 1], [6, -33], [18, -33.4], [28.6, -25], [29.6, -10], [21, 4], [9, 11], [0, 13]), 0.9);
const BLAZE = field(shape([23, -21], [29.6, -22], [32.4, -11], [29.4, 2.5], [18, 11.6], [15, 5], [25, -6]), 0.7);
const blaze: Part = {
  on: "head",
  form: { solid: sheet(skull, (x, y) => BLAZE(Math.abs(x), y), 0.8, false, 2.5), under: skull, from: [-36, -26, 6], to: [36, 16, 40], fine: 1.5, paint: fading(-20, 11, C.mark, "#FFE9B0") },
  stuff: SNOW,
};
const cheeked = join(0, skull, blaze.form.solid);
const face: Part = {
  on: "head",
  form: {
    solid: sheet(cheeked, FACE, 1.3), under: cheeked, from: [-34, -38, 8], to: [34, 17, 44], fine: 1.8,
    // A little blue where it turns away, as snow is in the shade.
    paint: (() => { const [white, shade] = [rgb(C.light), rgb("#C9D6EE")]; return (x, y): Rgb => mixed(white, shade, 0.3 * soft(-FACE(x, y), -5, -0.5)); })(),
  },
  stuff: SNOW,
};
const masked = join(0, cheeked, face.form.solid);
const head: Part = {
  on: "head",
  form: { solid: skull, under: face.form.solid, from: [-40, -48, -38], to: [40, 21, 42], fine: 2.5, paint: fading(-44, 16, "#16233E", "#253A60") },
  stuff: SLEEK,
};

const EYE = { x: 14, y: -14, r: 9.6 };
const BEAK_Y = -1.5;
const FACE_Z = front(masked, 0, BEAK_Y);
/** Broader than it is high. */
const broad = (s: Solid): Solid => (x, y, z) => s(x * 0.68, y, z);
const beakTop: Part = {
  on: "head", root: [0, BEAK_Y - 2, FACE_Z - 2],
  form: {
    solid: broad(rope([[0, BEAK_Y - 1.6, FACE_Z - 3, 5.2], [0, BEAK_Y - 0.2, FACE_Z + 3.6, 3.9], [0, BEAK_Y + 1.8, FACE_Z + 8.4, 1.5]], 2.5)),
    from: [-11, BEAK_Y - 10, FACE_Z - 11], to: [11, BEAK_Y + 8, FACE_Z + 13], fine: 1.1, paint: fading(BEAK_Y - 6, BEAK_Y + 3, "#FFC060", C.beak),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [-0.2 * g.mouth, 0, 0] }),
};
const beakLow: Part = {
  on: "head",
  form: {
    solid: broad(rope([[0, BEAK_Y + 1.8, FACE_Z - 2.5, 4.2], [0, BEAK_Y + 3, FACE_Z + 3, 3], [0, BEAK_Y + 3.6, FACE_Z + 6.4, 1.2]], 2)),
    from: [-9, BEAK_Y - 4, FACE_Z - 9], to: [9, BEAK_Y + 9, FACE_Z + 10], fine: 1.1, paint: plain(C.beakDark),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [0.8 * g.mouth, 0, 0], about: [0, BEAK_Y + 1, FACE_Z - 3] }),
};
const maw: Part = {
  on: "head",
  form: { solid: ball([0, BEAK_Y + 1.8, FACE_Z + 0.4], 4.6, 3, 2.8), from: [-7, BEAK_Y - 3, FACE_Z - 4], to: [7, BEAK_Y + 7, FACE_Z + 6], fine: 1, paint: plain(C.mouth) },
  stuff: CLAY,
  moves: ({ g }) => (g.mouth > 0.04 ? { at: [0, 2.2 * g.mouth, 0.5], size: 0.7 + 0.5 * g.mouth, about: [0, BEAK_Y + 2, FACE_Z] } : null),
};

// ── Body ─────────────────────────────────────────────────────────────────────

// A pear that stands on its broad end, with a stub of a tail behind.
const trunk = blown(
  profile([-11.5, 14], [-7, 20], [-1, 25.4], [6, 29.6], [14, 32.8], [22, 34.3], [30, 34.5], [38, 32.8], [44, 28.6], [48.4, 21], [50.6, 12]),
  -11.5, 50.6, (y) => 0.78 + 0.12 * soft(y, 4, 32), 2.05, (y) => -2 + 4 * soft(y, 4, 34),
);
const BELLY = field(sym([0, -2], [17, 2], [26, 18], [26.4, 37], [17, 48], [0, 50]), 0.9);
const belly: Part = {
  on: "body",
  form: {
    solid: sheet(trunk, BELLY, 1.3), under: trunk, from: [-31, -6, 4], to: [31, 54, 40], fine: 2,
    paint: (() => { const [white, shade] = [rgb(C.belly), rgb(C.bellyMark)]; return (x, y): Rgb => mixed(white, shade, 0.4 * soft(-BELLY(x, y), -6, -0.5)); })(),
  },
  stuff: SNOW,
};
const body: Part = {
  on: "body",
  form: { solid: trunk, under: belly.form.solid, from: [-39, -16, -36], to: [39, 55, 38], fine: 2.8, paint: fading(-12, 50, "#1A2946", "#2A4068") },
  stuff: SLEEK,
};
const tail: Part = {
  on: "body", root: [0, 42, -25],
  form: {
    solid: ((s: Solid): Solid => (x, y, z) => s(x * 0.6, y, z))(limb([0, 41, -24], [0, 48.4, -36], 5.6, 1.5)), from: [-13, 32, -42], to: [13, 54, -16], fine: 1.7,
    paint: plain(C.wing), gives: (_x, _y, z) => soft(-z, 26, 37),
  },
  stuff: SLEEK,
  bend: ({ g }) => [0.2 * g.lag, 1.1 * g.wag, 0],
};

// A flipper: stiff, flat and pointed, dark outside and pale inside. It hangs from 0,0,0 with its broad side to you.
const flipper: Part = (() => {
  const blade = rope([[-0.5, 1, 0, 6.4], [-2.8, 13, 0, 8.6], [-3.6, 25, 0, 6.4], [-4.2, 34, 0, 2.2]], 3);
  const solid: Solid = (x, y, z) => blade(x, y, z * 2.6) * 0.75;
  const [dark, tip, edge, pale] = [rgb("#16233E"), rgb("#27406A"), rgb(C.wingEdge), rgb("#DCE6F6")];
  return {
    on: "limb", both: true, root: [0, 3, 0], loose: [4, 0.5],
    form: {
      solid, from: [-16, -9, -7], to: [12, 41, 7], fine: 1.4,
      paint: (x, y, _z, _nx, _ny, nz): Rgb => mixed(mixed(mixed(dark, tip, soft(y, 0, 34)), edge, 0.5 * soft(x, -5.5, -9.5)), pale, soft(-nz, 0.25, 0.7)),
      gives: (_x, y) => Math.max(0, (y - 4) / 30) ** 1.3,
    },
    stuff: SLEEK,
    bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag - 0.15 * Math.min(1, a.raise), 0, 0.16 * Math.min(1, a.raise) + 0.3 * a.wave]; },
  };
})();

// Big webbed feet.
const foot: Part = {
  on: "foot", both: true,
  form: {
    solid: join(1.6,
      ...[-1, 0, 1].map((k) => limb([k * 2.4, -3.6, -4], [k * 9.4, -2.4, 12 - Math.abs(k) * 1.8], 3.3, 2.7)),
      ((web: Solid): Solid => (x, y, z) => web(x, -1.8 + (y + 1.8) * 2.2, z) * 0.6)(ball([0, -1.8, 4], 10.4, 4, 9.4)),
    ),
    from: [-17, -10, -10], to: [17, 2, 18], fine: 1.5, paint: fading(-7, 0, C.feet, C.crease),
  },
  stuff: { ...CLAY, gloss: 0.32 },
};

export const penguin: Figure = {
  parts: [body, belly, tail, flipper, foot, head, blaze, face, beakLow, maw, beakTop],
  head: masked,
  eye: { ...eyeOf(C, { ...EYE, sunk: 0.2, ahead: 0.7 }), face: rgb(C.lid) },
  cheeks: { x: 22.5, y: -1, r: 6.4, color: rgb(C.blush) },
  collar: { y: 14 },
  shoulder: [30.5, 10, 1],
  folds: 1.15,
  foot: [11.4, 0, 14],
  headBall: [0, -14, 2, 32],
  bodyBall: [0, 25, 0, 29],
};
