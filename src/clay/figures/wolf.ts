// The wolf, in the round.

import { wolf as flat } from "../../baykus/beasts";
import { tone } from "../../baykus/parts";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, within, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, join, limb, rope, type Solid } from "../solids";
import { arm, ear, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const MARK = rgb(C.mark);
const DEEP = mixed(MARK, rgb(C.shadow), 0.3);

// A broad head, a blunt snout under it, and a ruff that stands out behind the jaw.
const skull = blown(profile([-43.4, 8], [-42, 19], [-37, 28.5], [-28, 33.6], [-17, 35.4], [-7, 34.6], [1, 30], [8, 23], [13.5, 14], [17.5, 6]), -43.4, 17.5, 0.86, 2.1);
const snout = join(3.5, limb([0, -3, 23], [0, 0.6, 40.5], 13, 7.4), ball([0, 6.6, 31], 9.6, 5.4, 9));
// Full cheeks under the eyes: the white of its face lies on them.
const head = join(6, skull, both(ball([15, 2, 17], 12.5, 10.5, 11)), snout);

// The white of its face comes up between the eyes on either side of the blaze, and in a bay over each cheek.
const MASK = field(sym([0, -9], [5, -13], [11, -6.4], [24, -6], [33, -12.4], [42, -10], [40, 12], [18, 21], [0, 22]), 0.9);
// The dark of its brow: wide between the ears, down to a point between the eyes. Behind, it runs down the neck.
const BLAZE = field(sym([0, -47], [25, -47], [19, -35], [8.4, -27], [3.8, -15], [0, -8]), 0.9);
/** How dark the coat is at a place of the head, 0 to 1. */
const dark = (x: number, y: number, z: number): number => {
  const front = soft(-BLAZE(x, y), -1.8, 1.8);
  const back = soft(-Math.abs(x), -25, -7) * (1 - soft(y, -2, 17));
  return back + (front - back) * soft(z, -6, 6);
};

const white: Part = {
  on: "head",
  form: { solid: sheet(head, MASK, 0.9), under: head, from: [-40, -17, -3], to: [40, 24, 50], fine: 1.8, paint: fading(-10, 18, C.light, "#E9EDF3") },
  stuff: PLUSH,
};
const nose: Part = {
  on: "head", root: [0, -3.6, 45],
  form: { solid: join(1.6, ball([0, -4, 45.4], 5, 3.5, 3.4), ball([0, -1.8, 45.8], 2.8, 2.7, 2.6)), from: [-8, -11, 40], to: [8, 4, 52], fine: 1, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

// The ruff behind its jaw, swept back, in three points a side: it spreads when the wolf bristles and comes after it on a hop.
const ruff: Part = {
  on: "head", both: true, root: [24, -2, 2],
  form: {
    solid: join(3.2,
      rope([[30.5, -13, -3, 6.4], [32.5, -1, -4, 7], [26, 10, -4, 6.6]], 5),
      limb([33, -12.5, -4], [45, -8.4, -12], 6.8, 2.1), limb([34, -1, -5], [46, 4, -14.5], 7, 2.1), limb([28.5, 9.5, -5], [40, 15.4, -12], 6.4, 2.1),
    ),
    under: head, from: [16, -24, -23], to: [52, 23, 8], fine: 1.7,
    paint: (x) => mixed(mixed(rgb(C.headBottom), MARK, 0.22), rgb(C.wingEdge), soft(x, 36, 47)),
    gives: (x) => soft(x, 30, 46),
  },
  stuff: FUR,
  bend: ({ g }) => [0.5 * g.lag, 0, 0.5 * g.lag + 0.12 * g.down - 0.1 * g.up + g.quiver],
  moves: ({ g }) => ({ at: [0, 1.4 * g.lag, 0], size: [1 + 0.1 * g.puff, 1 + 0.04 * g.puff, 1], about: [0, -2, 2] }),
};

/** A pale spot over each eye: it goes up when the wolf is startled, and down with a frown. */
const SPOT = field(shape([5.4, -28.2], [7.6, -30.6], [11.2, -32], [13.6, -30.8], [13, -28.4], [9.6, -27.2], [6.6, -26.6]), 0.5);
const brow: Part = {
  on: "head", both: true,
  form: { solid: sheet(head, SPOT, 0.7, false, 3), from: [2, -36, 18], to: [17, -22, 36], fine: 1.1, paint: plain(C.light) },
  stuff: PLUSH,
  moves: ({ g }) => ({ at: [0, -1.6 * g.surprise + 1.4 * g.slant, 0], turn: [0, 0, -0.25 * g.slant], about: [9.4, -29.4, 30] }),
};

// Lit from a lamp a grey goes pale: it is laid on deeper than it was drawn.
const grey = fading(-44, 12, C.headTop, C.headBottom);
const coat: Paint = (x, y, z, nx, ny, nz) => mixed(mixed(grey(x, y, z, nx, ny, nz), MARK, 0.3), DEEP, 0.9 * dark(x, y, z));

const body = blown(profile([-12, 14.5], [-4, 21], [8, 26], [20, 29.6], [31, 31], [41, 28], [48, 20], [50.5, 13]), -12, 50.5, 0.86, 2.05, (y) => 2 * soft(y, 4, 32));
// The long fur of its chest, in points.
const BIB = field(sym([0, 2], [15, 4], [22, 13], [17.4, 19.6, 1], [18, 27], [11.6, 30.4, 1], [10, 37], [5, 38, 1], [0, 46, 1]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.7), under: body, from: [-25, -3, 8], to: [25, 50, 38], fine: 1.9, paint: fading(4, 44, C.belly, "#E4E8EF") },
  stuff: FUR,
};

// Darker down its back.
const flank = fading(-12, 50, C.bodyTop, C.bodyBottom);
const back: Paint = (x, y, z, nx, ny, nz) => mixed(flank(x, y, z, nx, ny, nz), MARK, 0.26 + 0.44 * soft(-z, 4, 22) * (1 - soft(y, 22, 46)));

// A bushy tail: it leaves low, goes out to the side and stands up, its tip white.
const TAIL = [[7, 41, -20, 5], [18, 44, -26, 9.6], [31, 40.5, -28, 13.2], [40.5, 29.5, -26, 13.6], [44.5, 16.5, -23, 10.4], [43.5, 4, -20, 2.2]] as const;
// The white of its tip ends in points, as long hair does.
const tip: Solid = (x, y, z) => y - 14 - 2.6 * Math.cos(4 * Math.atan2(z + 22, x - 44));
const tail: Part = {
  on: "body", root: [7, 41, -20],
  form: {
    solid: rope(TAIL, 7), from: [-2, -3, -46], to: [60, 58, -8], fine: 2.5,
    paint: within(fading(4, 46, C.bodyTop, tone(C.mark, -0.1)), tip, () => rgb(C.light), 2),
    gives: (x, y, z) => soft(Math.hypot(x - 7, y - 41, z + 20), 4, 52),
  },
  stuff: FUR,
  // Asleep it has it round itself.
  bend: ({ g }) => [0.5 * g.lag, 0.35 * g.wag - 0.55 * g.asleep, 1.25 * g.wag + 0.1 * g.up - 0.3 * g.down + 0.2 * g.asleep],
  // Every hair of it stands up with the rest.
  moves: ({ g }) => ({ size: 1 + 0.07 * g.puff }),
};

// Broad at the root and thick enough at the rim for a finer mesh than an ear usually has: they are what one sees of it first.
const EAR = ear(C, { at: [22.5, -34, 3], tip: [31, -63, 0], wide: 14.5, deep: 0.6, round: 2.5, outer: [tone(C.mark, -0.3), C.headTop] });
const ears: Part = { ...EAR, form: { ...EAR.form, fine: 1.35 } };

export const wolf: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: white.form.solid, from: [-40, -47, -35], to: [40, 22, 51], fine: 2.4, paint: coat }, stuff: FUR },
    white, nose, brow, ruff, ears,
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-35, -16, -31], to: [35, 55, 34], fine: 2.6, paint: back }, stuff: FUR },
    bib, tail, arm(C, { long: 23, thick: 6.8, paw: 6.8, from: 0.7 }), paw(C),
  ],
  head: join(0, head, white.form.solid),
  eye: eyeOf(C, { x: 14.2, y: -15.6, r: 9.3, tall: 1.02, tilt: 0.14, sunk: 0.3, ahead: 0.5 }, C.headBottom),
  mouth: mouthOf(C, { y: 4.4, wide: 4.8, tall: 5 }),
  cheeks: { x: 23, y: -1, r: 6.5, color: rgb(C.blush) },
  // Where its body is widest under the chin: it shows there, over the fur of its chest.
  collar: { y: 17, r: 29.5, deep: 0.863, z: 1.6 },
  shoulder: [23.5, 9, 6],
  foot: [11, 0, 11],
  headBall: [0, -13, 0, 29],
  bodyBall: [0, 26, 0, 26],
};
