// The balloon, in the round: silk sewn of twelve gores that the warm air rounds, a face on the one in front, and under
// its throat a burner and a basket on four ropes, which swing by their own weight.

import { ENVELOPE, GORES, SILK, THROAT, balloon as flat, bowOf, burnOf, dawnOf, goreOf, sandOf } from "../../baykus/treats";
import { mixed, rgb, soft, type Paint } from "../cast";
import type { Stage } from "../../baykus/stage";
import type { Figure, Flat, Part } from "../figure";
import { ball, block, cut, join, limb, rope, turned, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf } from "./common";

const C = flat.colors;
const STEP = (Math.PI * 2) / GORES;
/** Silk: thin, a little shiny, and the light of the burner comes through it. */
const SILKEN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.2, glows: 0.1 };
const WICKER: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.05 };

/** How far round from its face a place is, and how far that is from the middle of its gore, 0 at the seam to 1. */
const round = (x: number, z: number): readonly [at: number, full: number] => {
  const a = Math.atan2(x, z);
  return [a, Math.abs(Math.cos((a / STEP) * Math.PI))];
};
const smooth = turned(ENVELOPE.map(([r, y]) => [r, y] as const));
// Each gore bulges between its seams, most where it is widest, and not at all at the crown and the throat.
/** How far a place is out of its face: below 1 inside the plain oval it is on. */
const offFace = (x: number, y: number, z: number): number => (z > 0 ? Math.hypot(x / 24.2, (y + 1) / 16.4) : 9);
// Where its face is it is smooth, for its eyes to lie in.
const silk: Solid = (x, y, z) => smooth(x, y, z) - 2.3 * (round(x, z)[1] - 0.6) * soft(y, -37, -24) * soft(y, 31, 16) * soft(offFace(x, y, z), 0.85, 1.2);
const envelope = cut(1.4, silk, ball([0, THROAT + 2, 0], 6.6, 7.4, 6.6));

const painted: Paint = (() => {
  const gores = Array.from({ length: GORES }, (_, i) => rgb(goreOf(i)));
  const [cream, gold, band, deep] = [rgb(SILK.cream), rgb(SILK.gold), rgb(SILK.band), rgb("#B4561E")];
  return (x, y, z) => {
    const [a, full] = round(x, z);
    // Dyed silk: each gore its colour, and at the seams the one runs a little into the next.
    const at = a / STEP;
    const i = Math.round(at);
    const next = gores[(i + (at > i ? 1 : -1) + GORES) % GORES];
    let c = mixed(gores[(i + GORES) % GORES], next, 0.5 * soft(full, 0.3, 0));
    c = mixed(c, band, 0.16 * soft(full, 0.3, 0));
    c = mixed(c, deep, 0.2 * soft(y, 4, 32));
    // A woven band below its face, as on a kilim: gold, with a red lozenge on every gore.
    const inBand = soft(y, 16.4, 18) * soft(y, 25, 23.4);
    if (inBand > 0) c = mixed(c, mixed(gold, band, 0.85 * soft(Math.abs(y - 20.7) / 2.6 + (1 - full) * 2.2, 1.25, 0.75)), inBand);
    // Where its face is the silk is plain, with a hem of gold.
    const d = offFace(x, y, z);
    c = mixed(c, gold, soft(d, 1.13, 1.04));
    c = mixed(c, cream, soft(d, 1.02, 0.9));
    return mixed(c, gold, soft(y, -36.4, -37.4));
  };
})();

const sag = (g: Parameters<typeof burnOf>[0]): number => Math.max(0, Math.min(1, g.asleep + 0.35 * g.error));
const body: Part = {
  on: "head",
  form: { solid: envelope, from: [-38, -42, -38], to: [38, 36, 38], fine: 1.75, paint: painted },
  stuff: SILKEN,
  // Asleep the air has gone out of it a little.
  moves: ({ g }) => (sag(g) > 0.01 ? { size: [1 + 0.05 * sag(g), 1 - 0.13 * sag(g), 1 + 0.05 * sag(g)], about: [0, THROAT, 0] } : {}),
  glows: ({ g }) => Math.min(0.9, 0.06 + 0.62 * burnOf(g) + 0.3 * dawnOf(g)),
  // The sun comes up in it, from the first red to gold; else only the warmth of its own fire.
  tint: ({ g }) => {
    const dawn = dawnOf(g);
    if (dawn > 0.01) { const k = soft(dawn, 0.35, 0.85); return [1, 0.35 + 0.48 * k, 0.24 + 0.18 * k, 0.6 * Math.min(1, dawn * 2.5)]; }
    const burn = burnOf(g);
    return burn > 0.15 ? [1, 0.8, 0.42, Math.min(0.42, 0.34 * burn)] : null;
  },
};

const CORNERS: readonly V3[] = [[-8.6, 40.6, 6.2], [8.6, 40.6, 6.2], [-8.6, 40.6, -6.2], [8.6, 40.6, -6.2]];
const basket = cut(1.2, block([0, 45.6, 0], 9.8, 5.5, 7.6, 2.4), block([0, 42.4, 0], 7.8, 5.2, 5.6, 1.6));
const hung = join(
  1.2, basket,
  ...CORNERS.map(([x, y, z]) => limb([x * 0.74, THROAT - 1.4, z * 0.72], [x, y, z], 0.95)),
  rope([[-6.9, 35.4, 0, 0.9], [6.9, 35.4, 0, 0.9]], 1), rope([[0, 35.4, -5, 0.9], [0, 35.4, 5, 0.9]], 1), block([0, 35.2, 0], 2.5, 1.5, 2.5, 1),
);
const gondola: Part = {
  on: "body", root: [0, THROAT, 0],
  form: {
    solid: hung, from: [-13, 29, -11], to: [13, 53, 11], fine: 1.05,
    paint: (() => {
      const [ropeC, wick, wickDeep, rim, iron] = [rgb(SILK.rope), rgb(SILK.wicker), rgb(SILK.wickerDeep), rgb(SILK.rim), rgb("#C9A25A")];
      return (x, y, z, nx, _ny, nz) => {
        if (y < 39.2) return Math.abs(x) < 3.6 && Math.abs(z) < 3.6 && y > 32.6 ? iron : ropeC;
        // Wicker: rows that go over one stake and under the next.
        const along = Math.abs(nz) > Math.abs(nx) ? x : z;
        const woven = 0.5 + 0.5 * Math.sin(2.5 * y) * Math.sign(Math.sin(1.7 * along));
        return mixed(mixed(wick, wickDeep, 0.25 + 0.5 * woven), rim, soft(y, 42.2, 41.4));
      };
    })(),
    gives: (_x, y) => Math.max(0, Math.min(1, (y - THROAT) / 8)),
  },
  stuff: WICKER,
  loose: [0.95, 0.1],
  // Its bow: the basket tips its rim to you.
  bend: ({ g }) => [0.5 * bowOf(g), 0, 0],
};

const flame: Part = {
  on: "body",
  form: { solid: ball([0, 31.4, 0], 2.5, 4.4, 2.5), from: [-4, 26, -4], to: [4, 37, 4], fine: 0.9, paint: (_x, y) => mixed(rgb("#FFFBE6"), rgb(SILK.flame), soft(y, 33, 29)) },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1 },
  shows: ({ g }) => Math.min(1, burnOf(g) * 6),
  // A pull on the burner is seen: the flame goes up into the throat, three times as long and twice as wide.
  moves: ({ g }) => { const b = burnOf(g); return { size: [0.8 + 1.3 * b, 0.5 + 2.3 * b, 0.8 + 1.3 * b], about: [0, 35, 0] }; },
};

/** A rope with a sandbag for a hand: it hangs from 0, 0, 0, and swings. */
const arm: Part = {
  on: "limb", both: true, root: [0, 0.5, 0],
  form: {
    solid: join(1.2, rope([[0, 0, 0, 1.1], [0.5, 7, 0.6, 1], [0.8, 13.4, 1.1, 1]], 1), ball([0.8, 17.6, 1.2], 3.9, 4.7, 3.9), ball([0.8, 13.2, 1.2], 1.9, 1, 1.9)),
    from: [-5, -2, -5], to: [7, 24, 7], fine: 1,
    paint: (() => { const [a, b, tie] = [rgb(SILK.rope), rgb(SILK.bag), rgb(SILK.wickerDeep)]; return (_x, y) => mixed(mixed(a, tie, soft(y, 12, 13)), b, soft(y, 13.8, 14.6)); })(),
    gives: (_x, y) => Math.max(0, Math.min(1, y / 16)),
  },
  stuff: { skin: 2, size: 1.6, depth: 0.08, gloss: 0 },
  loose: [1.25, 0.12],
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag - 0.3 * a.fore, 0, 0.25 * a.wave]; },
  // The one the sand runs out of gets lighter.
  moves: ({ g }, side) => (side > 0 && sandOf(g) > 0.01 ? { size: 1 - 0.28 * sandOf(g), about: [0.8, 13, 1.2] } : {}),
};

/** The burner's light, drawn flat over the picture: a flame between four ropes is small, and what is seen of a pull on it is its glare. */
function glare(s: Stage, { aside, lift, headDy }: Flat): void {
  const b = burnOf(s) * (1 - s.asleep);
  if (b < 0.16 || s.d1 <= 0.01) return;
  const { ctx } = s;
  const [x, y, r] = [aside, 31 + headDy - lift, 7 + 13 * Math.min(1, b)];
  const light = ctx.createRadialGradient(x, y, 0.5, x, y, r);
  light.addColorStop(0, "rgba(255, 246, 214, 0.95)");
  light.addColorStop(0.35, "rgba(255, 190, 90, 0.55)");
  light.addColorStop(1, "rgba(255, 150, 60, 0)");
  ctx.save();
  ctx.globalAlpha = Math.min(1, (b - 0.16) * 2.4) * s.d1;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(x, y, 0.8 * r, r, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

export const balloon: Figure = {
  over: glare,
  parts: [body, gondola, flame, arm],
  head: envelope,
  // It lies on the silk: flat, or at three quarters the far one would stand off it as a disc.
  eye: { ...eyeOf(C, { x: flat.eye.x, y: flat.eye.y, r: 8.2, sunk: 0.04, ahead: 0.12 }, SILK.cream), flat: 0.4 },
  mouth: { y: 8.6, wide: 5, tall: 5.6, two: 0, curl: 1.9, thick: 0.7, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 21.6, y: 4.4, r: 6, color: rgb(C.blush) },
  collar: { y: 28.6, r: 12, thick: 2.2 },
  shoulder: [30.4, flat.shoulder.y, 3],
  foot: [0, 0, 0],
  headBall: [0, -4, 0, 36],
  bodyBall: [0, 45, 0, 11],
  whole: "hangs",
  wears: { hat: { at: [0, -38.6, 0] }, flower: { at: [17, -34, 13] }, bow: { at: [-15, -35.4, 10] }, shades: { at: [0, flat.eye.y, 36] } },
};
