// The Van cat, in the round.

import { vancat as flat } from "../../baykus/beasts";
import { tone } from "../../baykus/parts";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, join, limb, rope } from "../solids";
import { arm, ear, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const AUBURN = rgb(C.mark);
const DEEP = rgb(tone(C.mark, -0.3));

// ── Head ─────────────────────────────────────────────────────────────────────

// A wide, soft head, widest at the cheeks, and a small muzzle: two pads and a chin.
const skull = blown(profile([-40, 9], [-38.6, 20], [-34, 29.5], [-25, 35.6], [-14, 38], [-5, 38.2], [3, 34], [9, 25], [13, 15], [15.6, 7]), -40, 15.6, 0.84);
const muzzle = join(3, both(ball([4.8, 1, 31.6], 6.4, 5.2, 6)), ball([0, 5.4, 29.6], 5, 4, 5));
const head = join(5, skull, muzzle);

// Auburn between its ears: a patch to either side of a white parting, over the top of the head and down the back of it.
const PATCH = field(shape([3, -47], [16, -48], [27, -39], [25.4, -29], [15.6, -26.4], [6.4, -31]), 0.8);
const white = fading(-40, 15, C.headTop, C.headBottom);
const coat: Paint = (x, y, z, nx, ny, nz) => {
  const front = soft(-PATCH(Math.abs(x), y), -1.2, 1.2);
  const back = soft(Math.abs(x), 2.5, 5) * (1 - soft(Math.hypot((Math.abs(x) - 14) / 13, (y + 34) / 15), 0.85, 1.05));
  return mixed(white(x, y, z, nx, ny, nz), AUBURN, z > 6 ? front : Math.max(front, back * soft(-z, -6, 4)));
};

const nose: Part = {
  on: "head", root: [0, -2.4, 37],
  form: { solid: join(1.2, ball([0, -2.9, 37.2], 3.5, 2.4, 2.4), ball([0, -1.3, 37.6], 1.9, 1.9, 1.9)), from: [-6, -8, 32], to: [6, 3, 42], fine: 0.9, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

// Whiskers: three a side, long and springy, grey so that they show before its white face. They lift when it is pleased.
const whiskers: Part = {
  on: "head", both: true, root: [10, 1.5, 33],
  form: {
    solid: join(0, ...[-1, 0, 1].map((k) => limb([9.5, 1.5 + 1.6 * k, 33.5], [32, -0.2 + 4.6 * k, 28.5 - 1.5 * Math.abs(k)], 0.66, 0.4))),
    from: [7, -8, 24], to: [35, 10, 37], fine: 0.55, paint: plain(tone(C.shadow, 0.42)), gives: (x) => soft(x, 10, 31),
  },
  stuff: { ...HORN, gloss: 0.2 }, loose: [5, 0.3],
  bend: ({ g }) => [0, 0.2 * g.lag, -0.18 * g.happy + 0.18 * g.down + 0.1 * g.quiver],
};

// ── Body ─────────────────────────────────────────────────────────────────────

const body = blown(profile([-12, 13], [-4, 19], [8, 24], [20, 28], [31, 30], [41, 28], [48, 19.5], [50.5, 12]), -12, 50.5, 0.86, 2, (y) => 2 * soft(y, 4, 32));
// The long fur of its chest, in points: white on white, so it is a form and no colour.
const BIB = field(sym([0, 2], [13, 5], [19, 14], [15, 21, 1], [14, 29], [8, 34, 1], [6, 40], [0, 46, 1]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.9), under: body, from: [-23, -3, 8], to: [23, 50, 38], fine: 1.9, paint: fading(2, 46, "#FFFFFF", "#F1EEFA") },
  stuff: FUR,
};

// A long plume of a tail, auburn with darker rings: out to the side, and up in an S to beside its ears.
const TAIL = [[8, 40, -20, 4.6], [24, 44, -25, 8], [40, 40, -26, 9.6], [48.5, 28, -24, 9.8], [44, 14, -22, 9.6], [49, 1, -20, 10], [46, -11, -19, 5.4]] as const;
const tail: Part = {
  on: "body", root: [8, 40, -20], trails: 1.45,
  form: {
    solid: rope(TAIL, 7), from: [0, -21, -40], to: [63, 57, -6], fine: 2.1,
    paint: ((base: Paint): Paint => (x, y, z, nx, ny, nz) =>
      mixed(base(x, y, z, nx, ny, nz), DEEP, 0.6 * soft(Math.sin((y + 0.25 * x) * 0.48), 0.3, 0.85) * soft(x, 24, 34)))(fading(-12, 44, C.mark, tone(C.mark, 0.24))),
    gives: (x, y, z) => soft(Math.hypot(x - 8, y - 40, z + 20), 4, 58),
  },
  stuff: FUR, loose: [2.2, 0.16],
  // Asleep it has it round itself.
  bend: ({ g }) => [0.5 * g.lag, 0.3 * g.wag - 0.5 * g.asleep, 1.1 * g.wag + 0.2 * g.asleep],
  moves: ({ g }) => ({ size: 1 + 0.12 * g.puff }),
};

export const vancat: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-43, -44, -37], to: [43, 20, 42], fine: 2.4, paint: coat }, stuff: PLUSH },
    nose, whiskers,
    ear(C, { at: [22.5, -30, 3], tip: [30, -56, 1], wide: 12.5, inner: C.inner, outer: [C.headBottom, C.headTop] }),
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-35, -16, -31], to: [35, 55, 34], fine: 2.7, paint: fading(-12, 50, C.bodyTop, C.bodyBottom) }, stuff: PLUSH },
    bib, tail, arm(C, { long: 23, thick: 6.6, paw: 6.6, from: 0.7 }), paw(C),
  ],
  head,
  // One eye amber and one blue; pupils that are slits in the light.
  eye: eyeOf(C, { x: 14.8, y: -12.6, r: 10, tall: 1.04, tilt: 0.12, slit: 0.55, right: rgb("#3FA6FF"), sunk: 0.3, ahead: 0.5 }, C.headBottom),
  mouth: mouthOf(C, { y: 3.2, wide: 4.6, tall: 4.8 }),
  cheeks: { x: 25, y: 1, r: 6.5, color: rgb(C.blush) },
  collar: { y: 12.5 },
  shoulder: [22, 9, 6],
  foot: [10.6, 0, 11],
  headBall: [0, -12, 0, 30],
  bodyBall: [0, 26, 0, 25],
};
