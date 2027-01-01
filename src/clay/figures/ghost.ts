// The ghost, in the round: old linen with somebody gentle in it. It is all of a piece, so all of it hangs on the head's
// bone: pearl above, thinner towards the hem, where what is behind it shows through, and a small light in it.

import { ghost as flat } from "../../baykus/figures";
import { shape } from "../../baykus/stage";
import { mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, cut, meet, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const LINEN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.14, glows: 0.1 };
/** The hem: the same linen, thinner the lower it hangs. */
const THIN: Stuff = { ...LINEN, clear: 0.62, fades: [20, 47] };

// ── The sheet ────────────────────────────────────────────────────────────────

const drape = blown(profile([-39, 6], [-37.6, 15], [-34.4, 24.4], [-28, 31], [-21, 34.4], [-3, 36.2], [12, 34.8], [25, 36], [36, 40], [49, 43]), -39, 49, 0.84, 2.1);
/** How low the hem hangs round it: eight folds, gathered up in the middle of its front. */
const hem = (x: number, z: number): number => 42 - 4.6 * Math.cos(8 * Math.atan2(x, z));
// Nobody is under it: it is hollow from below, as a sheet hangs.
const whole = cut(4, meet(3, drape, (x, y, z) => (y - hem(x, z)) * 0.7), ball([0, 53, 0], 31, 23, 25));
/** Where the linen begins to be thin. */
const WAIST = 15;
// The two overlap, where the lower one is not thin yet: no seam shows.
// Cut off square, both of them: an end that is rounded off would show as a groove round its waist.
// The upper part goes on a little way under the hem's top, a hair's breadth inside it: no gap between the two, and no flicker.
const above: Solid = (x, y, z) => Math.max(whole(x, y, z) + 0.9 * soft(y, WAIST - 2.5, WAIST + 1.5), y - WAIST - 4.5);
const below: Solid = (x, y, z) => Math.max(whole(x, y, z), WAIST + 1.5 - y);

const linen: Paint = (() => {
  const [top, mid, low, fold] = [rgb(C.headTop), rgb("#E6FAF2"), rgb(C.headBottom), rgb(C.crease)];
  return (x, y, z) => {
    const c = y < 0 ? mixed(top, mid, soft(y, -40, 0)) : mixed(mid, low, soft(y, 0, 46));
    // It hangs in folds, up from where the hem is gathered.
    return mixed(c, fold, 0.3 * soft(y, 20, 40) * soft(Math.cos(8 * Math.atan2(x, z)), 0.55, 1));
  };
})();

/** How far the hem is blown this frame: it never hangs quite still, and trails its way. */
const blows = ({ g }: Pose): V3 => [0.4 * g.lag + 0.05 * g.live * Math.sin(g.t * 2.1), 0, 0.045 * g.live * Math.sin(g.t * 1.15) - 0.42 * g.pace];
const hangs = (_x: number, y: number): number => soft(y, WAIST + 1, 46) ** 1.3;
const ROOT: V3 = [0, WAIST, 0];
/** A head on its own has no skirt and no arms. */
const whenWhole = ({ g }: Pose) => (g.alone ? null : {});

const skirt: Part = {
  on: "head", root: ROOT,
  form: { solid: below, beside: whole, from: [-47, 13, -40], to: [47, 51, 40], fine: 2.1, paint: linen, gives: hangs },
  stuff: THIN, loose: [1.8, 0.2], bend: blows, moves: whenWhole,
};

// It has been mended.
const PATCH = field(shape([-24.4, 17.4, 1], [-15, 15.4, 1], [-13.4, 25, 1], [-22.8, 27.2, 1]), 0.6);
const patch: Part = {
  on: "head", root: ROOT,
  form: { solid: sheet(whole, PATCH, 0.7), from: [-29, 11, 18], to: [-9, 32, 36], fine: 1.1, paint: plain(C.mark), gives: hangs },
  stuff: LINEN, loose: [1.8, 0.2], bend: blows, moves: whenWhole,
};

// A small light in it, in the colour of what goes on; it shows through the hem, most at night.
const glow: Part = {
  on: "head",
  form: { solid: ball([0, 29, 0], 10, 9, 9), from: [-14, 16, -13], to: [14, 42, 13], fine: 2.4, paint: plain("#F2FFF9") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1 },
  tint: ({ tint }) => [tint[0], tint[1], tint[2], 0.7],
  shows: ({ g }) => Math.min(1, 0.16 + 0.55 * g.glow.a + 0.4 * g.night) * (0.88 + 0.12 * g.live * Math.sin(g.t * 2.3)),
  moves: whenWhole,
};

// The curl on top: it leans with every move, stands up when it listens and wilts when it is low.
const TUFT: V3 = [1, -36, 0];
const curl: Part = {
  on: "head", root: TUFT,
  form: {
    solid: rope([[0.5, -31, 0, 15], [2.5, -42, 0, 7.4], [6, -49, 0, 4.2], [10.5, -53.5, 0, 2.4], [15, -55, 0, 1.5]], 4), from: [-18, -61, -19], to: [21, -13, 19], fine: 1.7,
    paint: (_x, y) => mixed(rgb(C.headTop), rgb(C.bodyTop), soft(y, -40, -56)), gives: (_x, y) => soft(-y, 36, 55),
  },
  stuff: LINEN, loose: [2.6, 0.18],
  bend: ({ g }) => [0.4 * g.lag, 0, 0.1 * g.live * Math.sin(g.t * 1.9) + 0.5 * g.down - 0.5 * g.up + 0.6 * g.flick + 1.2 * g.quiver - 0.9 * g.pace],
  // Under a hat that is pulled over it, it lies down.
  moves: ({ g }) => ({ size: [1 - 0.45 * g.hat, (1 + 0.25 * g.up - 0.2 * g.down) * (1 - 0.74 * g.hat), 1 - 0.45 * g.hat] }),
};

// Two corners of the cloth, without a bone in them. They hang on the head's bone as all of it does, and go as limbs go.
const SHOULDER: V3 = [27.4, 9, 2];
const sleeve: Solid = rope([[27, 8, 2, 8], [34.5, 15, 3, 8], [39, 24, 4, 6.4], [40.5, 33, 4.6, 4.2]], 4);
const arm: Part = {
  on: "head", both: true, root: SHOULDER,
  form: {
    solid: sleeve, under: whole, from: [15, -4, -10], to: [49, 41, 16], fine: 1.8,
    paint: (_x, y) => mixed(rgb(C.wing), rgb(C.wingTip), soft(y, 12, 34)), gives: (_x, y) => soft(y, 12, 34),
  },
  stuff: LINEN, loose: [2, 0.2],
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.5 * g.lag, 0, 0.14 * g.live * Math.sin(g.t * 1.9 + side * 1.2) + 0.25 * Math.min(1, a.raise)]; },
  moves: ({ g, arms }, side) => {
    if (g.alone) return null;
    const a = arms[side < 0 ? 0 : 1];
    const r = Math.max(0, Math.min(1.5, a.raise));
    return { turn: [0.22 * Math.sin(Math.min(r, 1) * Math.PI) - 1.25 * a.fore, -0.9 * a.fore, -(r * 2.05 + a.wave)] };
  },
};

export const ghost: Figure = {
  parts: [
    { on: "head", form: { solid: above, beside: whole, from: [-42, -43, -36], to: [42, 31.5, 36], fine: 2.6, paint: linen }, stuff: LINEN },
    curl, arm, patch, glow, skirt,
  ],
  head: whole,
  eye: {
    x: 13.8, y: -13.4, r: 9.4, tall: 1.14, sunk: 0.26, ahead: 0.5,
    iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: rgb(C.lid), face: rgb("#DDF6EC"), line: rgb(C.line),
  },
  mouth: { y: 2.2, wide: 3.9, tall: 5.4, thick: 0.7, curl: 2.3, two: 0, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 24, y: -3.4, r: 5.6, color: rgb(C.blush) },
  collar: { y: 10, r: 35.6, deep: 0.84, thick: 2 },
  shoulder: SHOULDER,
  foot: [10, 0, 0],
  headBall: [0, -4, 0, 0],
  bodyBall: [0, 26, 0, 0],
};
