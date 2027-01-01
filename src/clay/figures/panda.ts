// The panda, in the round.

import { panda as flat } from "../../baykus/beasts";
import { tone } from "../../baykus/parts";
import { shape } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft } from "../cast";
import type { Figure, Part } from "../figure";
import { field, pressed, profile, sheet } from "../relief";
import { ball, blown, both, cut, join, meet, swell } from "../solids";
import { arm, eyeOf, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
// Under a lamp a black goes grey: it is laid on deeper than it was drawn.
const INK = tone(C.mark, -0.5);
const BLACK = rgb(INK);
const DARK = { ...C, wing: INK, wingTip: tone(C.wingTip, -0.45), feet: tone(C.feet, -0.45), crease: tone(C.crease, -0.3) };

// ── Head ─────────────────────────────────────────────────────────────────────

// A big round head, widest low at the cheeks, with a short muzzle.
const skull = blown(profile([-42.4, 8], [-40.6, 18], [-36, 27], [-28, 34.6], [-17, 38.6], [-6, 39.2], [3, 35.6], [10, 27], [14.5, 17], [18, 8]), -42.4, 18, 0.85);
const muzzle = join(3, ball([0, 1.6, 31.5], 11, 8, 8), ball([0, -2, 34], 6, 5, 5));
// The patches round its eyes lie a little in the face, as if pressed in with a thumb: the eyes sit deep in them.
const PATCH = field(shape([7, -20], [12, -28.6], [20.6, -27.4], [26.6, -18], [26, -6.6], [18.6, -1], [10.6, -4], [6.6, -11]), 0.7);
const patch = (x: number, y: number): number => PATCH(Math.abs(x), y);
const head = join(5, pressed(skull, patch, 1.7, 0.5, 5), muzzle);

// Each is a sheet of its own, finer than the head: its edge is what one looks at.
const patches: Part = {
  on: "head", both: true,
  form: { solid: sheet(head, PATCH, 1, false, 3), under: head, from: [2, -34, 14], to: [32, 5, 44], fine: 1.1, paint: plain(INK) },
  stuff: PLUSH,
};

const nose: Part = {
  on: "head", root: [0, -2.4, 39],
  form: { solid: join(1.4, ball([0, -2.8, 39.2], 4.6, 3, 2.8), ball([0, -0.8, 39.6], 2.4, 2.4, 2.2)), from: [-7, -8, 34], to: [7, 4, 45], fine: 1, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

// Round black ears on the corners of its head.
const EAR = [29.5, -37.5, 2] as const;
const hollow = ball([EAR[0] - 0.5, EAR[1] + 1.5, EAR[2] + 7.4], 8, 7.8, 5.4);
const ears: Part = {
  on: "head", both: true, root: [26, -30, 2],
  form: {
    solid: cut(1.6, ball(EAR, 12.6, 12.2, 6.2), hollow), from: [12, -55, -9], to: [47, -21, 14], fine: 1.5,
    paint: (x, y, z, _nx, _ny, nz) => mixed(BLACK, rgb(C.inner), 0.8 * soft(hollow(x, y, z), 1.3, 0.1) * soft(nz, -0.15, 0.25)),
    gives: (_x, y) => Math.min(1, Math.max(0, (-29 - y) / 17)),
  },
  stuff: PLUSH,
  bend: ({ g }, side) => [0.25 * g.down + 0.4 * g.lag, 0, 0.14 * g.down - 0.1 * g.up + 0.7 * g.twitch(side) + g.quiver * side],
  moves: ({ g }) => ({ at: [0, -1.8 * g.up + 2.6 * g.down, 0] }),
};

// ── Body ─────────────────────────────────────────────────────────────────────

// Round all over, with a belly that comes to the front, and a stub of a tail.
const trunk = blown(profile([-12, 17], [-4, 24], [8, 30], [20, 34.4], [31, 35.6], [41, 32], [48, 22], [50.5, 14]), -12, 50.5, 0.88, 2, (y) => 2.6 * soft(y, 4, 34));
const body = join(3, trunk, ball([0, 40, -27.5], 6.4, 6, 5));
// Black over its shoulders and chest: a band of its own on the body, lower at its sides than in the middle.
const band: Part = {
  on: "body",
  form: {
    solid: meet(1.2, swell(trunk, 0.9), (x, y) => y - 22 - 0.1 * Math.abs(x) + 0.0045 * x * x), under: trunk,
    from: [-40, 2, -36], to: [40, 30, 38], fine: 1.9, paint: plain(INK),
  },
  stuff: PLUSH,
};

export const panda: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: both(patches.form.solid), from: [-43, -46, -37], to: [43, 22, 45], fine: 2.4, paint: fading(-42, 18, C.headTop, C.headBottom) }, stuff: PLUSH },
    patches, nose, ears,
    { on: "body", form: { solid: body, under: band.form.solid, from: [-40, -16, -39], to: [40, 55, 38], fine: 2.8, paint: fading(-12, 50, C.bodyTop, C.bodyBottom) }, stuff: PLUSH },
    band,
    arm(DARK, { long: 24, thick: 8, paw: 7.8, from: 2 }),
    paw(DARK, { wide: 9, long: 10, high: 5.8 }),
  ],
  head,
  // Its lids are as black as the patches they close in.
  eye: eyeOf(C, { x: 15.4, y: -13.4, r: 8.6, sunk: 0.28, ahead: 0.5, lid: rgb(tone(C.mark, -0.35)) }, INK),
  mouth: mouthOf(C, { y: 4, wide: 4.6, tall: 4.6 }),
  cheeks: { x: 27, y: 3, r: 6.5, color: rgb(C.blush) },
  collar: { y: 14 },
  shoulder: [27.5, 9, 6],
  foot: [12.5, 0, 12],
  headBall: [0, -12, 0, 31],
  bodyBall: [0, 26, 0, 30],
};
