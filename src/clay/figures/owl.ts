// The owl, in the round.

import { owl as flat } from "../../baykus/birds";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, pressed, profile, sheet } from "../relief";
import { ball, blown, join, limb, rope, type Solid } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const DOWN: Stuff = { skin: 1, size: 8.5, depth: 0.55, gloss: 0 };
const CLAY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.08 };
const HORN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.62 };

// ── Head ─────────────────────────────────────────────────────────────────────

const DISC = field(sym([0, -28.5], [6, -36], [19, -39], [33, -31.5], [35.4, -14], [28, 1], [15, 6], [6, 8], [0, 12.6]), 0.8);
const skull = blown(profile([-42.5, 9], [-41, 20], [-36, 30.5], [-28, 37.5], [-18, 40.4], [-8, 39.6], [2, 34.5], [9, 26], [14, 15], [15.8, 7]), -42.5, 15.8, 0.9, 2.15);
/** The brow: from over the beak up and out into the tufts, as an owl scowls. */
const brow = (side: number): Solid => rope([[side * 1.5, -27, 33.5, 2.2], [side * 11, -36.5, 29, 3.8], [side * 23, -41.5, 20, 5], [side * 31, -44, 11, 4.4]], 4);
const face = pressed(skull, DISC, 3.6, 1.2, 8);
const head = join(5, face, brow(1), brow(-1), ball([0, -3, 31], 5.5, 6, 4.5));

const headPaint: Paint = (() => {
  const base = fading(-46, 14, C.headTop, C.headBottom);
  const dark = rgb(C.mark);
  const pale = rgb(C.wingEdge);
  return (x, y, z, nx, ny, nz) => {
    // Darker round the disc, paler where the brow catches the light.
    const e = z > 0 ? DISC(x, y) : 9;
    let c = mixed(base(x, y, z, nx, ny, nz), dark, 0.9 * soft(-e, -5, -2.5));
    c = mixed(c, pale, 0.34 * soft(-ny, 0.45, 0.95) * soft(z, 6, 22));
    return c;
  };
})();

const disc: Part = {
  on: "head",
  form: {
    solid: sheet(head, DISC, 1.3), under: head, from: [-38, -42, 4], to: [38, 18, 44], fine: 1.7,
    paint: (() => {
      const [light, warm, deep] = [rgb(C.light), rgb("#E9C08A"), rgb("#B97A45")];
      return (x, y) => {
        // Warmer towards the beak and round the eyes, as breath and shade make it.
        const eye = Math.min(Math.hypot(x - 14, y + 15), Math.hypot(x + 14, y + 15));
        const c = mixed(light, warm, 0.75 * soft(-eye, -19, -10) + 0.35 * soft(-Math.abs(x), -9, 0));
        return mixed(c, deep, 0.3 * soft(-DISC(x, y), -0.5, -4) * 0 + 0.5 * soft(-eye, -13, -10.5));
      };
    })(),
  },
  stuff: { ...CLAY, gloss: 0 },
};

const tuft: Part = {
  on: "head", both: true, root: [26, -37, 6],
  form: {
    solid: rope([[24.5, -33, 7, 7.4], [29, -43, 6, 6.2], [32.5, -53, 4, 3.4], [33.5, -61, 2, 0.9]], 5), from: [12, -66, -6], to: [44, -22, 18], fine: 1.7,
    paint: (() => {
      const base = fading(-62, -34, "#4A2A18", C.headTop);
      const inner = rgb("#B98450");
      return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), inner, 0.75 * soft(nz, 0.55, 0.95) * soft(-y, 38, 46) * soft(y, -60, -52));
    })(),
    gives: (_x, y) => Math.min(1, Math.max(0, (-36 - y) / 24)),
  },
  stuff: DOWN,
  bend: ({ g }, side) => {
    const twitch = g.twitch(side);
    return [0.22 * g.up + 0.5 * g.down + 0.3 * g.lag, 0, -0.34 * g.up + 1.15 * g.down + twitch * 0.8 + g.quiver * side];
  },
  moves: ({ g }, side) => ({ turn: [0, 0, -0.1 * g.up + 0.35 * g.down + 0.35 * g.twitch(side)], size: 1 + 0.12 * g.up - 0.08 * g.down }),
};

const BEAK_AT = -6;
const beakTop: Part = {
  on: "head", root: [0, BEAK_AT - 4, 30],
  form: {
    solid: rope([[0, BEAK_AT - 5, 33, 3.6], [0, BEAK_AT - 2, 37.6, 4.3], [0, BEAK_AT + 2.6, 40, 2.9], [0, BEAK_AT + 7.4, 39.4, 0.8]], 3), from: [-8, -18, 26], to: [8, 6, 47], fine: 1.05,
    paint: fading(BEAK_AT - 6, BEAK_AT + 8, "#F3A955", C.beakDark),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [-0.2 * g.mouth, 0, 0] }),
};
const beakLow: Part = {
  on: "head",
  form: {
    solid: rope([[0, BEAK_AT + 1, 33, 3.2], [0, BEAK_AT + 4, 36.4, 2.6], [0, BEAK_AT + 5.8, 37.6, 1]], 2), from: [-6, -10, 26], to: [6, 6, 42], fine: 1.05,
    paint: plain(C.beakDark),
  },
  stuff: HORN,
  moves: ({ g }) => ({ turn: [0.85 * g.mouth, 0, 0], about: [0, BEAK_AT, 30] }),
};
/** What is in an open beak. */
const maw: Part = {
  on: "head",
  form: { solid: ball([0, BEAK_AT + 2.6, 33.6], 3.4, 3.6, 2.6), from: [-5, -9, 29], to: [5, 2, 38], fine: 1, paint: plain(C.mouth) },
  stuff: CLAY,
  moves: ({ g }) => (g.mouth > 0.04 ? { at: [0, 2.6 * g.mouth, 0.6], size: 0.7 + 0.5 * g.mouth, about: [0, BEAK_AT + 2, 33] } : null),
};

// ── Body ─────────────────────────────────────────────────────────────────────

const BIB = field(sym([0, 0], [14, 4], [23, 18], [23, 35], [14, 48], [0, 50.5]), 0.9);
const body = blown(profile([-12, 16], [-4, 23], [6, 29], [18, 33.6], [29, 35], [38, 33], [45, 27], [49.5, 18], [50.5, 13]), -12, 50.5, (y) => 0.86 + 0.06 * soft(y, 0, 34), 2.1, (y) => 2.2 * soft(y, 2, 30));
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.4), under: body, from: [-27, -4, 8], to: [27, 54, 40], fine: 2, paint: fading(2, 50, C.belly, "#CF9E62") },
  stuff: { ...DOWN, size: 8.2, depth: 0.5, marks: 0.55 },
};

/** A wing at rest, from its shoulder down, its broad side to you: a round shoulder, short feathers over long ones, each a step behind the last. */
const quill = (x: number, y: number, z: number, r: number, from = 6.5): Solid => {
  const s = rope([[1, 6, z, from], [x * 0.72 + 0.3, y * 0.66, z, r + 0.9], [x, y, z, r * 0.62]], 2);
  return (a, b, c) => s(a, b, z + (c - z) * 1.9);
};
const wingSolid = join(2.2,
  (x, y, z) => ball([1, 6, 0], 10.4, 11.6, 11)(x, y, z * 1.7),
  join(0.35, quill(8.6, 25, -1.6, 6), quill(4.4, 33, -0.8, 6.2), quill(-1, 36, 0, 6), quill(-6, 31.5, 0.8, 5.2)),
);
const wing: Part = {
  on: "limb", both: true, root: [0, 4, 0],
  form: {
    solid: wingSolid, from: [-16, -10, -10], to: [20, 44, 10], fine: 1.7,
    paint: (() => {
      const base = fading(-4, 32, C.wing, C.wingTip);
      const edge = rgb(C.wingEdge);
      return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), edge, 0.6 * soft(Math.hypot(x * 0.9, y - 6), 20, 31));
    })(),
    gives: (_x, y) => Math.max(0, (y - 4) / 28) ** 1.4,
  },
  stuff: { ...DOWN, skin: 3, size: 6.4, depth: 0.4 },
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag - 0.18 * Math.min(1, a.raise), 0, 0.22 * Math.min(1, a.raise) + 0.35 * a.wave]; },
};

const tail: Part = {
  on: "body", root: [0, 34, -24],
  form: {
    solid: join(1.5, ...[-1, 0, 1].map((k): Solid => { const s = limb([k * 4, 32, -23], [k * 8.5, 46.5 - Math.abs(k) * 1.5, -37], 6, 4); return s; })), from: [-17, 22, -45], to: [17, 53, -14], fine: 2.2,
    paint: fading(28, 50, C.bodyTop, C.wingEdge), gives: (_x, y, z) => soft(-z, 22, 38) * (y > 20 ? 1 : 0),
  },
  stuff: DOWN,
  bend: ({ g }) => [0.25 * g.lag, 1.2 * g.wag, 0],
};

const foot: Part = {
  on: "foot", both: true,
  form: {
    solid: join(1.6, ...[-1, 0, 1].map((k) => limb([k * 2, -4, -3], [k * 6.2, -2.7, 9 - Math.abs(k) * 2], 3.3, 3)), limb([0, -3, -3], [0, -2, -8], 2.6, 2)),
    from: [-13, -11, -13], to: [13, 2, 15], fine: 1.5, paint: fading(-7, 1, C.feet, C.crease),
  },
  stuff: { ...CLAY, gloss: 0.3 },
};

export const owl: Figure = {
  parts: [
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-40, -17, -36], to: [40, 55, 40], fine: 2.9, paint: fading(-12, 50, C.bodyTop, C.bodyBottom) }, stuff: DOWN },
    bib, tail, wing, foot,
    { on: "head", form: { solid: head, under: disc.form.solid, from: [-45, -53, -41], to: [45, 20, 47], fine: 2.5, paint: headPaint }, stuff: DOWN },
    disc, tuft, beakLow, maw, beakTop,
  ],
  head: join(0, head, disc.form.solid),
  eye: {
    x: 14.6, y: -15, r: 11.2, sunk: 0.24, ahead: 0.5,
    iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: rgb(C.lid), face: mixed(rgb(C.light), rgb("#E9C08A"), 0.5), line: rgb(C.line),
  },
  collar: { y: 11 },
  shoulder: [29.5, 8, 3],
  folds: 0.95,
  foot: [12, 0, 15],
  // Its brow stands up before whatever is put on its head: a hat sits higher and a little further to the front, so that all of it is seen.
  wears: { hat: { by: [0, -6, 4.5] }, bow: { by: [0, -3, 3] } },
  headBall: [0, -14, 0, 31],
  bodyBall: [0, 24, 0, 28],
};
