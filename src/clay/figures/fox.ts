// The fox, in the round.

import { fox as flat } from "../../baykus/beasts";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, within, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, join, limb, rope, type Solid } from "../solids";
import { arm, ear, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;

// A wide head with cheeks that end in points of fur, and a small sharp snout.
const skull = blown(profile([-42, 9], [-40, 20], [-34, 30], [-24, 35.5], [-13, 37.5], [-3, 35], [6, 26], [13, 15], [18, 6]), -42, 18, 0.84, 2.1);
const cheek = (side: number): Solid => join(2.5, limb([side * 27, -6, 8], [side * 42, 2.5, 3], 10, 1.6), limb([side * 24, 0, 9], [side * 34.5, 10.5, 5], 8.5, 1.4));
const snout = join(3, limb([0, -2, 24], [0, 1.6, 42], 11.5, 5.6), ball([0, 6, 32], 8.4, 5, 8));
const head = join(6, skull, cheek(1), cheek(-1), snout);

// The white of its face: two bays over the cheeks that meet on the snout.
const MASK = field(sym([0, -8], [4, -9], [9, -4], [17, -5], [27, -13], [40, -9], [44, 4], [32, 15], [14, 20], [0, 21]), 0.9);
const coat: Paint = fading(-44, 8, C.headTop, C.headBottom);

const white: Part = {
  on: "head",
  form: { solid: sheet(head, MASK, 0.9), under: head, from: [-46, -17, -3], to: [46, 24, 50], fine: 1.8, paint: fading(-10, 18, C.light, "#EFE0D0") },
  stuff: PLUSH,
};
const nose: Part = {
  on: "head", root: [0, -2.6, 46],
  form: { solid: join(1.5, ball([0, -2.9, 46.4], 4.2, 3, 3), ball([0, -1, 46.6], 2.4, 2.4, 2.4)), from: [-6, -8, 41], to: [6, 4, 51], fine: 1, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

const body = blown(profile([-12, 13], [-4, 19], [8, 23.4], [20, 27], [31, 28.6], [41, 26], [48, 18.5], [50.5, 12]), -12, 50.5, 0.86, 2.05, (y) => 2 * soft(y, 4, 32));
const BIB = field(sym([0, 0], [13, 3], [18, 12], [15.5, 24], [10, 35], [4, 42], [0, 44]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.6), under: body, from: [-22, -4, 8], to: [22, 48, 36], fine: 1.9, paint: fading(4, 42, C.belly, "#EBD9C6") },
  stuff: FUR,
};

// A brush as large as its body, with a white tip: it leaves low, sweeps out to the side and stands up.
const TAIL: readonly (readonly [number, number, number, number])[] = [[6, 41, -19, 4.6], [17, 43, -25, 9], [30, 38, -27, 12.6], [39, 26, -25, 13], [42.5, 12, -22, 9.4], [41, -1, -19, 2]];
const brush = rope(TAIL, 7);
const tail: Part = {
  on: "body", root: [6, 41, -19],
  form: {
    solid: brush, from: [-2, -7, -44], to: [56, 56, -8], fine: 2.5,
    paint: within(fading(-4, 46, C.headTop, C.wing), (_x, y) => y - 13.5, () => rgb(C.light), 3),
    gives: (x, y, z) => soft(Math.hypot(x - 6, y - 41, z + 19), 4, 52),
  },
  stuff: FUR,
  bend: ({ g }) => [0.5 * g.lag, 0.35 * g.wag, 1.25 * g.wag + 0.12 * g.up - 0.3 * g.down],
};

export const fox: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: white.form.solid, from: [-47, -46, -37], to: [47, 23, 52], fine: 2.4, paint: (x, y, z, nx, ny, nz) => mixed(mixed(coat(x, y, z, nx, ny, nz), rgb(C.headTop), 0.35 * soft(-nz, -0.1, 0.9)), rgb(C.light), soft(Math.abs(x), 36.5, 38.5)) }, stuff: FUR },
    white, nose,
    ear(C, { at: [22, -33, 4], tip: [32.5, -62, 1], wide: 12.5, outer: [C.mark, C.headTop] }),
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-33, -16, -30], to: [33, 55, 33], fine: 2.6, paint: fading(-12, 50, C.bodyTop, C.bodyBottom) }, stuff: FUR },
    bib, tail, arm(C, { long: 23, thick: 6.4, paw: 6.4 }), paw(C),
  ],
  head: join(0, head, white.form.solid),
  eye: eyeOf(C, { x: 14.8, y: -14.6, r: 9, tall: 1.03, tilt: 0.16, sunk: 0.3, ahead: 0.5 }, C.headBottom),
  mouth: mouthOf(C, { y: 3.9, wide: 4.4, tall: 5 }),
  cheeks: { x: 23, y: -1, r: 6.5, color: rgb(C.blush) },
  collar: { y: 15.5, r: 22, deep: 0.9 },
  shoulder: [21, 9, 6],
  foot: [11, 0, 11],
  headBall: [0, -12, 0, 29],
  bodyBall: [0, 26, 0, 24],
};
