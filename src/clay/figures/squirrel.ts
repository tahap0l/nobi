// The squirrel, in the round.

import { squirrel as flat } from "../../baykus/wild";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, join, limb, rope } from "../solids";
import { arm, ear, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const CREAM = rgb(C.light);

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

// ── Head ─────────────────────────────────────────────────────────────────────

// A small head with round cheeks and a short snout.
const skull = blown(profile([-38, 7], [-36.8, 16], [-32.6, 23.6], [-25, 28], [-15, 29.8], [-6, 28.6], [1, 24.6], [6, 17.5], [9, 10], [10.6, 5]), -38, 10.6, 0.88);
const snout = join(3, both(ball([4, 2.4, 27.6], 5.4, 4.6, 5.4)), ball([0, 5.4, 25.4], 4.6, 3.6, 4.6), limb([0, -4, 23], [0, -0.6, 29.6], 5, 3.6));
const head = join(5, skull, both(ball([13, 2, 14], 10, 8.4, 9.6)), snout);

// The cream of its chin and cheeks.
const MASK = field(sym([0, -6], [4.6, -4], [10.6, -1], [18.6, 1], [21.4, 5.6], [15, 9.8], [6, 11], [0, 11.2]), 0.8);
const mask: Part = {
  on: "head",
  form: { solid: sheet(head, MASK, 0.9), under: head, from: [-26, -12, 2], to: [26, 15, 36], fine: 1.5, paint: plain(C.light) },
  stuff: PLUSH,
};
// Red, with a pale ring round each eye.
const red = fading(-38, 8, C.headTop, C.headBottom);
const coat: Paint = (x, y, z, nx, ny, nz) =>
  mixed(red(x, y, z, nx, ny, nz), CREAM, z > 0 ? 0.5 * soft(Math.hypot(Math.abs(x) - 12.6, (y + 13.8) * 0.95), 12, 8.4) : 0);

const nose: Part = {
  on: "head", root: [0, -1, 31],
  form: { solid: ball([0, -1.4, 31.6], 3, 2.2, 2.2), from: [-5, -6, 27], to: [5, 3, 36], fine: 0.9, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.4 * g.mouth, 0], turn: [0, 0, 0.16 * g.twitch(1)] }),
};

/** What it carries it carries in its cheeks: as full as what it has in them (`Moves.own`). */
const pouch: Part = {
  on: "head", both: true,
  form: { solid: ball([15, 4, 18], 9.4, 8, 8.6), under: head, from: [2, -8, 6], to: [28, 16, 30], fine: 1.6, paint: plain(C.light) },
  stuff: PLUSH,
  moves: ({ g }) => (g.own > 0.02 ? { size: 0.7 + 0.4 * clamp(g.own), about: [12, 3, 14] } : null),
};

const whiskers: Part = {
  on: "head", both: true, root: [8, 3, 28],
  form: {
    solid: join(0, ...[-1, 0, 1].map((k) => limb([7.6, 3.2 + 1.3 * k, 28.6], [20.5, 2.2 + 3.4 * k, 25 - Math.abs(k)], 0.52, 0.36))),
    from: [5, -4, 21], to: [23, 9, 32], fine: 0.5, paint: plain(C.line), gives: (x) => soft(x, 8, 20),
  },
  stuff: { ...HORN, gloss: 0.2 }, loose: [6, 0.3],
  bend: ({ g }) => [0, 0.2 * g.lag, -0.18 * g.happy + 0.18 * g.down + 0.1 * g.quiver],
};

// Pointed ears, and the tufts that stand on them.
const EARS = ear(C, { at: [16.5, -30, 2], tip: [22.5, -50, 0], wide: 8.4, inner: C.inner, outer: [C.mark, C.headTop] });
const tufts: Part = {
  ...EARS,
  form: {
    solid: join(3, ...[[-2.2, -8], [0.5, -12.6], [2.8, -8.6]].map(([dx, dy]) => limb([22, -46.5, 0], [22.5 + dx, -50 + dy, -0.6], 3, 1))),
    from: [13, -66, -6], to: [32, -42, 6], fine: 1.1, paint: plain(C.mark), gives: () => 1,
  },
  stuff: FUR,
};

// ── Body ─────────────────────────────────────────────────────────────────────

const body = blown(profile([-8, 10.5], [-1, 15], [8, 19.4], [19, 22.6], [30, 23.6], [40, 21.6], [47.4, 15.6], [50.5, 10]), -8, 50.5, 0.88, 2, (y) => 1.8 * soft(y, 4, 32));
const BIB = field(sym([0, -3], [9.6, -1], [13.6, 9], [14.6, 22], [11, 36], [5, 44.6], [0, 46]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.3), under: body, from: [-18, -8, 6], to: [18, 50, 30], fine: 1.9, paint: fading(-2, 46, C.belly, C.bellyMark) },
  stuff: PLUSH,
};

// A tail as large as the rest of it: narrow where it grows, up behind its back, and curled over at the top, its bushy end free beside its ears.
const TAIL = [
  [8, 45, -16, 4.4], [19, 39, -21, 7.4], [26.5, 28, -24, 11], [30, 14, -25.5, 13], [31, 0, -26, 13.6], [32, -13, -25, 13.2],
  [35.5, -24.5, -23, 12.2], [43, -31.5, -21, 11], [51.5, -31, -20, 9.4], [56, -24.5, -20, 5.6],
] as const;
const brush = fading(-36, 46, "#F0975A", C.wing);
const tail: Part = {
  on: "body", root: [8, 45, -16], trails: 1.4,
  form: {
    solid: rope(TAIL, 8), from: [0, -48, -43], to: [66, 53, -6], fine: 2.6,
    // A pale edge down its outer side, where the long hair is lit from behind.
    paint: (x, y, z, nx, ny, nz) => mixed(brush(x, y, z, nx, ny, nz), CREAM, 0.5 * soft(nx, 0.6, 0.97) * soft(Math.hypot(x - 8, y - 45), 12, 30)),
    gives: (_x, y) => soft(-y, -40, 30) ** 1.5,
  },
  // So large a tail is heavy: it swings, and is soon at rest again.
  stuff: { ...FUR, size: 0.5, depth: 0.42 }, loose: [2.4, 0.4],
  // A second face: a hook when it wonders, and a blanket over it when it sleeps; its end comes after the rest of it.
  bend: ({ g }) => {
    const wonders = clamp(Math.max(g.question, 0.8 * g.thinking, 0.6 * g.error));
    const tired = clamp((0.36 - g.vigor) / 0.26);
    return [0.4 * g.lag + 0.34 * g.asleep + 0.12 * tired, 0.25 * g.wag - 0.55 * g.asleep, 0.7 * g.wag + 0.5 * g.quiver + 0.3 * wonders + 0.12 * tired - 0.1 * g.asleep];
  },
  // Every hair of it on end when it is alarmed.
  moves: ({ g }) => ({ size: 1 + 0.2 * clamp(Math.max(g.danger, g.scare, g.puff)) }),
};

// Small arms; its hands are before its breast when there is nothing for them to do.
const ARM = arm(C, { long: 18, thick: 5, paw: 5, sock: C.feet, from: 0.74 });
const arms: Part = {
  ...ARM,
  moves: (p, side) => {
    const rests = 1 - Math.min(1, 2 * p.arms[side < 0 ? 0 : 1].raise);
    return { turn: [-0.75 * rests, -0.5 * rests, 0.1 * rests] };
  },
};

export const squirrel: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: mask.form.solid, from: [-33, -42, -30], to: [33, 15, 36], fine: 2.2, paint: coat }, stuff: FUR },
    mask, nose, pouch, whiskers, EARS, tufts,
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-27, -12, -25], to: [27, 55, 28], fine: 2.5, paint: fading(-8, 50, C.bodyTop, C.bodyBottom) }, stuff: FUR },
    bib, tail, arms, paw(C, { wide: 8, long: 9.4 }),
  ],
  head: join(0, head, mask.form.solid),
  eye: eyeOf(C, { x: 12.6, y: -13.6, r: 8.9, tall: 1.06, tilt: 0.06, sunk: 0.3, ahead: 0.5 }, C.light),
  mouth: mouthOf(C, { y: 6, wide: 3.4, tall: 4 }),
  cheeks: { x: 19, y: -2, r: 5, color: rgb(C.blush) },
  collar: { y: 10 },
  shoulder: [17.5, 6, 5],
  foot: [10.4, 0, 10],
  headBall: [0, -13, 0, 25],
  bodyBall: [0, 27, 0, 21],
};
