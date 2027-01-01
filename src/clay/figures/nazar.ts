// The nazar, in the round: the bead against the evil eye. Poured glass, ring on ring, and the rings are one great eye:
// on its face one that looks, on its back one of glass alone, as such a bead has it. It hangs on a cord; its arms are
// beads on a string, its body a melon bead.

import { nazar as flat } from "../../baykus/things";
import { fading, mixed, rgb, soft, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { sheet, type Field } from "../relief";
import { ball, join, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { either, hoop } from "./common";

const C = flat.colors;
/** Glass that light doesn't go through: all its shine is on it. */
const GLASS: Stuff = { skin: 0, size: 1, depth: 0, gloss: 1 };
const CORD: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.1 };
const [gold, goldDark, white] = [rgb("#F4C660"), rgb("#B07A26"), rgb(C.light)];

// ── The bead ─────────────────────────────────────────────────────────────────

/** Where the bead's middle is, and where its eye: a hand's pouring is never quite in the middle. */
const MID: V3 = [0, -14.4, 0];
const EYE: readonly [number, number] = [0, -18.6];
// A thick disc with a round rim, fuller in its middle on both sides.
const puck: Solid = (x, y, z) => {
  const [a, b] = [Math.hypot(x, y - MID[1]) - 37.2 + 10, Math.abs(z) - 11.5 + 10];
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 10;
};
const disc = join(9, puck, ball(MID, 30, 30, 15.5));
/** The gold the cord goes through. */
const eyelet = ball([0, -53.4, 0], 4.5);
const bead = join(0.8, disc, eyelet);

const round = (r: number): Field => (x, y) => Math.hypot(x - EYE[0], y - EYE[1]) - r;
// Each ring is a drop of glass on the one before. In front the white one carries the eye; behind, all of them are glass.
const ringFront = sheet(disc, round(25.4), 1);
const back1 = sheet(disc, round(25.4), 1, true);
const back2 = sheet(join(0, disc, back1), round(17.6), 0.9, true);
const back3 = sheet(join(0, disc, back1, back2), round(8.6), 0.8, true);
const rings = either(ringFront, join(0, back1, back2, back3));
const ringPaint: Paint = (() => {
  const [iris, pupil, rim] = [rgb(C.iris), rgb(C.pupil), rgb("#1B4FC0")];
  return (x, y, z) => {
    const far = Math.hypot(x - EYE[0], y - EYE[1]);
    if (z > 0) return mixed(white, rgb("#C9DCF7"), soft(far, 20, 26) * 0.22);
    // Each colour runs a little way out over the step it lies on, as poured glass does: a wall has too few corners for an edge.
    if (far < 12) return mixed(pupil, iris, soft(far, 8.8, 10.4));
    return far < 19 ? mixed(iris, rim, soft(far, 17.6, 19)) : mixed(rim, white, soft(far, 19, 20.6));
  };
})();

const headPaint: Paint = (() => {
  const deep = fading(-52, 23, C.headTop, C.headBottom);
  const through = rgb("#5FA0FF");
  const base: Paint = (x, y, z, nx, ny, nz) => {
    // Light goes through glass and gathers on the far side of it.
    const k = 0.5 * (1 - soft(Math.hypot(x - 14, y - 4), 6, 30));
    return mixed(deep(x, y, z, nx, ny, nz), through, k);
  };
  // The eyelet is gold from where it stands out of the glass.
  return (x, y, z, nx, ny, nz) => (y < -49 ? mixed(mixed(gold, goldDark, soft(y, -57, -50)), base(x, y, z, nx, ny, nz), soft(y, -51.6, -49.6)) : base(x, y, z, nx, ny, nz));
})();

const head: Part = {
  on: "head",
  form: { solid: bead, under: rings, from: [-41, -61.5, -19.5], to: [41, 26.5, 19.5], fine: 2.3, paint: headPaint },
  stuff: GLASS,
};
const eyeRings: Part = {
  on: "head",
  form: { solid: rings, under: disc, from: [-30.5, -48, -21], to: [30.5, 11, 21], fine: 1.3, paint: ringPaint },
  stuff: GLASS,
};

// The cord it hangs by: a loop, which swings.
const KNOT: V3 = [0, -56.6, 0];
/** A drop of a loop, narrow where it is tied. */
const LOOP = Array.from({ length: 14 }, (_, i): V3 => {
  const a = (i / 14) * 2 * Math.PI;
  return [5.6 * Math.sin(a) * (0.62 + 0.38 * Math.sin(a / 2)), -63.4 + 6.8 * Math.cos(a), 0];
});
const cord: Part = {
  on: "head", root: KNOT,
  form: {
    solid: hoop(LOOP, 1.45),
    from: [-10, -74.5, -4.5], to: [10, -52, 4.5], fine: 1.1, paint: fading(-70, -56, "#E8C98A", C.mark), gives: (_x, y) => soft(-y, 56, 69),
  },
  stuff: CORD, loose: [1.8, 0.2],
  bend: ({ g }) => [0, 0, 0.5 * g.lag + g.quiver + 0.7 * g.flick + 1.1 * g.down],
  moves: ({ g }) => ({ size: [1, 1 + 0.12 * g.up, 1], about: KNOT }),
};

// ── The melon bead it stands on, and the beads it has for arms ───────────────

const FLUTES = 10;
const BELLY: V3 = [0, 33, 0];
const round2 = ball(BELLY, 20.6, 14, 17.6);
/** How deep in a flute a place is: 1 on its ridge, −1 in its groove. */
const flute = (x: number, z: number): number => Math.cos(FLUTES * Math.atan2(x, z));
const melon: Solid = (x, y, z) => round2(x, y, z) - 0.75 * flute(x, z) * Math.max(0, 1 - ((y - BELLY[1]) / 13) ** 2);
const body: Part = {
  on: "body",
  form: {
    solid: melon, from: [-24.5, 15.5, -21.5], to: [24.5, 50.5, 21.5], fine: 2,
    paint: (() => {
      const glass = fading(20, 47, C.bodyTop, C.bodyBottom);
      return (x, y, z, nx, ny, nz) => mixed(glass(x, y, z, nx, ny, nz), rgb(C.belly), 0.22 * soft(-flute(x, z), 0.3, 1));
    })(),
  },
  stuff: GLASS,
};

/** Where the hand hangs on its string. */
const HAND: V3 = [1.6, 28, 2];
// Beads on a string: gold, turquoise, gold, and a little nazar for a hand. Made for your right.
const string = join(0.6,
  rope([[0, 0, 0, 1.15], [1.2, 12, 0.8, 1.15], [HAND[0], HAND[1] - 4, HAND[2], 1.15]], 1),
  ball([0.4, 4.4, 0.3], 2.7), ball([1.2, 12, 0.8], 5, 4.6, 5), ball([1.5, 19.4, 1.4], 2.9), ball(HAND, 7, 7, 6),
);
const arm: Part = {
  on: "limb", both: true, root: [0, 1, 0],
  form: {
    solid: string, from: [-8.5, -4, -8], to: [11.5, 38, 11], fine: 1.3,
    paint: (() => {
      const [blue, turquoise, iris, thread] = [rgb(C.wing), rgb(C.bodyTop), rgb(C.iris), rgb(C.mark)];
      return (x, y, _z, _nx, _ny, nz) => {
        if (y > HAND[1] - 7.6) {
          // Its palm and its back are eyes as well.
          const far = Math.hypot(x - HAND[0], y - HAND[1]) + 6 * (1 - Math.abs(nz));
          return far < 3.6 ? mixed(iris, white, soft(far, 2.4, 3.6)) : mixed(white, blue, soft(far, 4.8, 6.2));
        }
        if (Math.abs(y - 12) < 5.2) return mixed(turquoise, thread, soft(Math.abs(y - 12), 4.2, 5.2));
        return Math.abs(y - 4.4) < 3 || Math.abs(y - 19.4) < 3.2 ? gold : thread;
      };
    })(),
    gives: (_x, y) => Math.max(0, y / 30) ** 1.2,
  },
  stuff: GLASS, loose: [1.8, 0.2],
  bend: ({ g, arms }, side) => {
    const a = arms[side < 0 ? 0 : 1];
    return [0.3 * g.lag - 0.3 * a.fore, 0, 0.14 * g.live * Math.sin(g.t * 1.9 + side) + 0.2 * Math.min(1, a.raise) + 0.3 * a.wave];
  },
};

const foot: Part = {
  on: "foot", both: true,
  form: { solid: ball([0, -5.8, 0.6], 6.4, 5.8, 6.8), from: [-9.5, -14.5, -9.5], to: [9.5, 3, 10.5], fine: 1.6, paint: fading(-11, 0, C.wing, C.shadow) },
  stuff: GLASS,
};

const LID = rgb(C.lid ?? C.headTop);

export const nazar: Figure = {
  parts: [head, eyeRings, cord, body, arm, foot],
  head: join(0, disc, ringFront),
  eye: {
    x: EYE[0], y: EYE[1], r: 15.6, single: true, sunk: 0.06, ahead: 1, flat: 0.7,
    iris: rgb(C.iris), rim: rgb("#1B4FC0"), pupil: rgb(C.pupil), lid: LID, face: LID, line: rgb(C.line),
  },
  mouth: { y: 12.4, wide: 5.6, tall: 5, thick: 0.8, curl: 2.4, two: 0, line: rgb(C.beak), inside: rgb(C.mouth), tongue: rgb("#E8708A") },
  cheeks: { x: 25, y: 5.6, r: 5, color: rgb(C.blush) },
  collar: { y: 21.4, r: 12.5, deep: 0.9, thick: 2.2 },
  shoulder: [24.5, 13, 0],
  hand: HAND,
  // Its eye goes almost up to its crown: glasses that are pushed up go further up than on others.
  wears: { shades: { turn: [1.08, 0, 0] } },
  foot: [10, 0, 2],
  headBall: [0, -14.4, 0, 30],
  bodyBall: [0, 33, 0, 17],
};
