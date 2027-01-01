// The hats that came after the first eight, in the round (`HATS` in src/core/outfit.ts): a fes with its tassel, a
// kalpak, a yazma with its lace, a chef's hat, a graduation cap, a crown of flowers, a nightcap, a miner's helmet whose
// lamp burns at night, a rain hat that drips. Each does something by its own weight: what hangs on it swings, what
// is soft wobbles, a drop falls when it is shaken.
//
// Made as the first eight are (clothes.ts): the middle of the lower edge at 0, 0, 0, up as −y, the front towards +z.

import { clamp } from "../../core/anim";
import type { Outfit } from "../../core/outfit";
import type { Stage } from "../../baykus/stage";
import { fading, mixed, rgb, soft } from "../cast";
import { at, chain, size, turned } from "../figure";
import { profile } from "../relief";
import { ball, block, blown, join, limb, ring, rope, turn, type Solid, type V3 } from "../solids";
import type { M4, Stuff } from "../studio";
import { FLUFF, GLAZE, MATT, METAL, VINYL, type Bit, type Shown } from "./kit";

const { atan2, cos, sin, hypot, abs, max, min, PI } = Math;
const TAU = 2 * PI;

/** What is below its lower edge is in the head, and nobody sees it. */
const sunk = (below: number): Solid => (_x, y) => below - y;
/** Felt: dull, with a little of its nap showing. */
const FELT: Stuff = { skin: 2, size: 2.4, depth: 0.12, gloss: 0 };
/** Lambskin, in tight curls. */
const LAMB: Stuff = { skin: 2, size: 0.5, depth: 0.5, gloss: 0 };
const COTTON: Stuff = { ...MATT, gloss: 0.14 };

/** What a hat is told of the frame it is drawn in. */
export interface How {
  g: Stage;
  /** How far what hangs on it is behind the head (`Clothes.worn.sway`), 0 while everything holds still. */
  late: number;
  /** A drop that has let go of a rain hat: so far through its fall, 0 to 1; −1: none. */
  drip: number;
}

// ── The fes ─────────────────────────────────────────────────────────────────

const FES = 17;
const fesOf = blown(profile([-FES, 9.6], [-FES + 0.9, 11.2], [-8, 12.5], [0, 13.5], [3, 13.7]), -FES, 3);
const fes: { felt: Bit; tassel: Bit } = {
  felt: {
    form: { solid: join(0.5, fesOf, ball([0, -FES - 0.2, 0], 1.7, 1.3, 1.7)), under: sunk(2.2), from: [-17, -FES - 4, -17], to: [17, 6, 17], fine: 1.9, paint: (() => { const [red, deep, stalk] = [rgb("#C42436"), rgb("#7A1024"), rgb("#1C1622")]; return (x, y, z) => (y < -FES + 0.1 && hypot(x, z) < 2.1 ? stalk : mixed(red, deep, 0.5 * soft(y, -12, 3))); })() },
    stuff: FELT,
  },
  // Its tassel: from the middle of its top over the edge, and down its side.
  tassel: {
    form: {
      solid: join(0.5, rope([[0, -FES - 0.6, 0, 1], [4.6, -FES - 1.2, 2.4, 1], [8.6, -FES - 0.3, 5, 1], [10.4, -FES + 3.4, 6.4, 1], [11.2, -7.6, 7, 1.05]], 0.5), limb([11.2, -7.6, 7], [11.8, -0.6, 7.2], 1.5, 2.9)),
      from: [-3, -FES - 4, -3], to: [17, 4.5, 12.5], fine: 1, paint: (_x, y) => (y > -8.4 ? rgb("#2A3E9A") : rgb("#1C1622")), gives: (x, y) => clamp(max((x - 7.6) / 3.5, (y + FES - 1) / 6), 0, 1),
    },
    stuff: { ...MATT, gloss: 0.3 }, root: [8.8, -FES, 5.2], loose: [2.2, 0.14],
  },
};

// ── The kalpak ──────────────────────────────────────────────────────────────

const KALPAK = 19.5;
const kalpakOf = ((): Solid => {
  const body = blown(profile([-KALPAK, 15.6], [-KALPAK + 1.6, 18.6], [-13, 20.6], [-6, 22], [0, 22.5], [3.4, 21.6]), -KALPAK, 3.4);
  // Its top is folded in along its middle, from front to back.
  return (x, y, z) => body(x, y, z) + 2.6 * Math.exp(-((x / 5) ** 2)) * soft(-y, KALPAK - 4.5, KALPAK - 0.5);
})();
const kalpak: Bit = {
  form: { solid: kalpakOf, under: sunk(2.4), from: [-26, -KALPAK - 3, -26], to: [26, 7.5, 26], fine: 2.4, paint: (() => { const [fur, light, top] = [rgb("#2B2733"), rgb("#575062"), rgb("#8E1B2C")]; return (x, y, _z, _nx, ny) => (ny < -0.8 && abs(x) < 4 ? top : mixed(fur, light, 0.5 * soft(-y, 2, KALPAK))); })() },
  stuff: LAMB,
};

// ── The yazma ───────────────────────────────────────────────────────────────

const YAZMA = 15.6;
const cloth = blown(profile([-YAZMA, 3.6], [-14.6, 10.6], [-11.8, 16.4], [-7.4, 20.3], [-2.4, 22], [2, 22.4], [5, 21.6]), -YAZMA, 5, 1.04);
/** The lace along its edge, over the forehead and down to either ear: a row of small blossoms, each of its own colour. */
const LACE = Array.from({ length: 11 }, (_, i): V3 => { const a = ((i - 5) / 5) * 1.5; return [22.6 * sin(a), 3.2 - 0.5 * cos(a), 22.6 * cos(a) * 1.04]; });
const lace = join(0, ...LACE.map((p) => ball(p, 2.1, 1.9, 2.1)));
const OYA = ["#FF6F91", "#FFD66B", "#FFFFFF", "#B98AF0"].map(rgb);
/** Its flowers, printed all over it: where each is, round it and up. */
const PRINT = Array.from({ length: 16 }, (_, i) => [(i * 2.399) % TAU, -3.4 - ((i * 5.3) % 10.5)] as const);
const yazma: { cloth: Bit; ends: Bit } = {
  cloth: {
    form: {
      solid: join(0.6, cloth, lace), under: sunk(2.6), from: [-27, -YAZMA - 3, -27], to: [27, 9, 27], fine: 2.2,
      paint: (() => {
        const [ground, fold, petal, heart] = [rgb("#1FA6A0"), rgb("#0E5F68"), rgb("#FFF6E6"), rgb("#FF6F91")];
        return (x, y, z) => {
          const bead = LACE.findIndex((p) => hypot(x - p[0], y - p[1], z - p[2]) < 2.6);
          if (bead >= 0) return OYA[bead % OYA.length];
          const [a, r] = [atan2(x, z), hypot(x, z)];
          let far = 9;
          for (const [pa, py] of PRINT) { let d = a - pa; d -= TAU * Math.round(d / TAU); far = min(far, hypot(d * r, y - py)); }
          return far < 1 ? heart : far < 2.5 ? petal : mixed(ground, fold, 0.4 * soft(y, -9, 4));
        };
      })(),
    },
    stuff: COTTON,
  },
  // Tied at the nape: its two ends, which hang there and go after every turn of the head.
  ends: {
    form: {
      solid: join(1, ball([0, 2.2, -22.6], 3.4, 3, 2.6), limb([-1.5, 3.6, -23], [-7.4, 15, -24.6], 2, 3.2), limb([1.5, 3.6, -23], [6.4, 13, -25], 2, 3)),
      from: [-12.5, -2.5, -30], to: [11.5, 20, -18], fine: 1.35, paint: fading(2, 17, "#1FA6A0", "#0E5F68"), gives: (_x, y) => clamp((y - 4) / 10, 0, 1),
    },
    stuff: COTTON, root: [0, 3, -23], loose: [2.4, 0.16],
  },
};

// ── The chef's hat ──────────────────────────────────────────────────────────

const BAND = 9;
const PUFF = 15.5;
const toque: { band: Bit; puff: Bit } = {
  band: { form: { solid: blown(() => 17.6, -BAND, 3.2), under: sunk(2.4), from: [-21, -BAND - 2.5, -21], to: [21, 7, 21], fine: 2.3, paint: fading(-BAND, 3, "#FFFFFF", "#D3DCEC") }, stuff: COTTON },
  // What stands on it: full as a loaf that has risen, in pleats, and as soft.
  puff: {
    form: {
      solid: ((): Solid => { const loaf = ball([1.4, -BAND - PUFF * 0.52, 0], 22, PUFF * 0.62, 22); return (x, y, z) => loaf(x, y, z) + 0.9 * cos(9 * atan2(x, z)) * soft(y, -BAND - PUFF + 2, -BAND - 2); })(),
      under: sunk(-BAND + 1.6), from: [-25, -BAND - PUFF - 3.5, -25], to: [27, -BAND + 3, 25], fine: 2.5,
      paint: (() => { const [white, shade] = [rgb("#FFFFFF"), rgb("#BFCBE0")]; return (x, y, z) => mixed(white, shade, 0.5 * soft(y, -BAND - 8, -BAND) + 0.28 * (0.5 - 0.5 * cos(9 * atan2(x, z)))); })(),
      gives: (_x, y) => clamp((-BAND - y) / PUFF, 0, 1),
    },
    stuff: COTTON, root: [0, -BAND, 0], loose: [2.1, 0.13],
  },
};

// ── The graduation cap ──────────────────────────────────────────────────────

const BOARD = 9.4;
const skull = blown(profile([-BOARD + 1, 11.6], [-6.4, 15], [-2, 16.8], [3.4, 17.2]), -BOARD + 1, 3.4);
/** Its board: square, a corner to the front. */
const board = turn(block([0, -BOARD, 0], 17.4, 1.15, 17.4, 0.9), [0, PI / 4, 0]);
const INK = "#23222E";
const mortar: { cap: Bit; tassel: Bit } = {
  cap: {
    form: { solid: join(0.5, skull, board, ball([0, -BOARD - 1.3, 0], 2.1, 1.2, 2.1)), under: sunk(2.4), from: [-26.5, -BOARD - 4.5, -26.5], to: [26.5, 7, 26.5], fine: 1.75, paint: (() => { const [ink, edge] = [rgb(INK), rgb("#4A4960")]; return (_x, y, _z, _nx, ny) => mixed(ink, edge, 0.6 * soft(-ny, 0.5, 0.95) * soft(-y, BOARD - 1, BOARD + 0.6)); })() },
    stuff: { ...MATT, gloss: 0.22 },
  },
  // From the button in its middle to the corner over one ear, and down from there.
  tassel: {
    form: {
      solid: join(0.5, rope([[0, -BOARD - 1.6, 0, 0.7], [8, -BOARD - 1.7, 6, 0.7], [15.6, -BOARD - 0.9, 11.6, 0.7], [17, -BOARD + 2.4, 12.6, 0.7], [17.2, -1.6, 12.8, 0.75]], 0.5), limb([17.2, -1.8, 12.8], [17.4, 4, 12.8], 1.2, 2.2)),
      from: [-3, -BOARD - 4.5, -3], to: [21.5, 8, 17.5], fine: 0.95, paint: () => rgb("#F2C25E"), gives: (x, y) => clamp(max((x - 14.5) / 3, (y + BOARD - 1.5) / 6), 0, 1),
    },
    stuff: METAL, root: [16, -BOARD - 0.6, 11.9], loose: [2, 0.12],
  },
};

// ── The crown of flowers ────────────────────────────────────────────────────

const ROUND = 19.6;
const BLOSSOMS = 8;
const bloomAt = (k: number): V3 => { const a = (k / BLOSSOMS) * TAU + 0.18; return [ROUND * sin(a), -2 - 0.7 * cos(2 * a), ROUND * cos(a)]; };
const blooms = Array.from({ length: BLOSSOMS }, (_, k) => ball(bloomAt(k), 5.2, 3.9, 5.2));
const twig: Solid = ((): Solid => { const r = ring([0, -1.2, 0], ROUND, 2.1, "y", 1.9); return (x, y, z) => r(x, y, z) - 0.8 * max(0, cos(27 * atan2(x, z))); })();
const PETALS = ["#FF7C93", "#FFD66B", "#FFFFFF", "#B98AF0", "#FF9A5C"].map(rgb);
const wreath: { ring: Bit; ribbons: Bit } = {
  ring: {
    form: {
      solid: join(0.7, twig, ...blooms), from: [-26, -8.5, -26], to: [26, 4, 26], fine: 1.75,
      paint: (() => {
        const [leaf, dark, heart] = [rgb("#5DB567"), rgb("#2F7A45"), rgb("#F6B422")];
        return (x, y, z) => {
          const k = blooms.findIndex((b) => b(x, y, z) < 0.6);
          if (k < 0) return mixed(leaf, dark, 0.5 + 0.5 * cos(13.5 * atan2(x, z)));
          const c = bloomAt(k);
          const out = hypot(x - c[0], z - c[2]) / (hypot(c[0], c[2]) || 1);
          // Its heart looks out of the ring, and up.
          return hypot(x - c[0] * 1.14, y - c[1] + 1.8, z - c[2] * 1.14) < 2.7 && out >= 0 ? heart : PETALS[k % PETALS.length];
        };
      })(),
    },
    stuff: { ...VINYL, gloss: 0.2 },
  },
  // Two ribbons where it is tied, behind: they go after the head.
  ribbons: {
    form: {
      solid: join(0.8, limb([-1.4, -0.5, -ROUND - 1], [-6.4, 15.5, -ROUND - 4], 1.7, 2.7), limb([1.4, -0.5, -ROUND - 1], [5.6, 12.6, -ROUND - 4.4], 1.7, 2.6)),
      from: [-11, -4, -ROUND - 9], to: [10, 20.5, -ROUND + 3], fine: 1.3, paint: fading(0, 16, "#FF7C93", "#D8456A"), gives: (_x, y) => clamp(y / 13, 0, 1),
    },
    stuff: { ...GLAZE, gloss: 0.4 }, root: [0, 0, -ROUND - 1], loose: [2.2, 0.15],
  },
};

// ── The nightcap ────────────────────────────────────────────────────────────

/** Where it goes: up from its cuff, and over to one side, where its bobble hangs. */
const TAIL: readonly (readonly [number, number, number, number])[] = [[0, -5, 0, 19.6], [2.4, -13, -1, 14.4], [8.4, -19.6, -2, 9.6], [16.5, -21.8, -2.6, 6.4], [24, -18.4, -3, 4.2], [28.6, -11, -3, 3]];
const BOBBLE: V3 = [29.6, -5.2, -3];
const STRIPES = 7;
const nightcap: { cuff: Bit; tail: Bit } = {
  cuff: { form: { solid: blown(profile([-7.5, 21.4], [-6.2, 24.2], [-2.6, 25], [0.6, 24.6], [2.4, 23], [3.6, 20.8]), -7.5, 3.6), under: sunk(2.4), from: [-28.5, -10.5, -28.5], to: [28.5, 7.5, 28.5], fine: 2.5, paint: fading(-7, 3.5, "#FFFFFF", "#CBD5EA") }, stuff: FLUFF },
  tail: {
    form: {
      solid: join(1.2, rope(TAIL, 3), ball(BOBBLE, 5.2)), under: sunk(-4.2), from: [-22.5, -32, -24], to: [37.5, 2.5, 23], fine: 2.2,
      paint: (() => {
        const [blue, deep, white] = [rgb("#3E6FD8"), rgb("#1E3A8A"), rgb("#FFFFFF")];
        // Stripes across it, all the way along.
        return (x, y, z) => {
          if (hypot(x - BOBBLE[0], y - BOBBLE[1], z - BOBBLE[2]) < 5.6) return white;
          const along = x < 8.4 ? (-5 - y) / 14.6 * 0.42 : 0.42 + 0.58 * clamp((x - 8.4) / 20.2, 0, 1);
          return (along * STRIPES) % 1 < 0.5 ? mixed(blue, deep, 0.35 * soft(y, -18, -5)) : white;
        };
      })(),
      gives: (x) => clamp((x - 6) / 20, 0, 1) ** 1.2,
    },
    stuff: { skin: 2, size: 1.5, depth: 0.2, gloss: 0 }, root: [7, -18.6, -2], loose: [1.7, 0.13],
  },
};

// ── The miner's helmet ──────────────────────────────────────────────────────

const SHELL = 15.8;
const LAMP: V3 = [0, -8.4, 21.4];
const shell = ((): Solid => {
  const dome = blown(profile([-SHELL, 5.6], [-14.8, 12.4], [-11.4, 18], [-6.4, 21.2], [-1.4, 22.4], [2.6, 22.6]), -SHELL, 3);
  // A rib over its top from front to back, and a rim all round that is a peak in front.
  const rim: Solid = (x, y, z) => { const [a, r] = [atan2(x, z), hypot(x, z)]; const [u, v] = [r - 24.4 - 4.4 * max(0, cos(a)) ** 3 + 1, abs(y - 0.6 + 0.12 * (r - 22)) - 1.25 + 1]; return hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - 1; };
  return join(1.2, (x, y, z) => dome(x, y, z) - 1.1 * Math.exp(-((x / 2.6) ** 2)) * soft(-y, 3, 8), rim);
})();
const housing = limb([LAMP[0], LAMP[1], LAMP[2] - 3.5], [LAMP[0], LAMP[1], LAMP[2] + 2.6], 4.7, 5.3);
const lens = ball([LAMP[0], LAMP[1], LAMP[2] + 3.1], 4.3, 4.3, 1.6);
const helmet: { shell: Bit; lamp: Bit; dark: Bit; lit: Bit; beam: Bit } = {
  shell: { form: { solid: shell, under: sunk(2.4), from: [-31, -SHELL - 4, -27.5], to: [31, 6.5, 32], fine: 2.5, paint: (() => { const [main, deep, band] = [rgb("#F07A22"), rgb("#A8440E"), rgb("#FFF3DC")]; return (x, y) => (abs(x) < 2.4 && y < -9 ? band : mixed(main, deep, 0.5 * soft(y, -10, 3))); })() }, stuff: { ...VINYL, gloss: 0.5 } },
  lamp: { form: { solid: housing, under: lens, from: [-7.5, LAMP[1] - 7.5, LAMP[2] - 10], to: [7.5, LAMP[1] + 7.5, LAMP[2] + 9], fine: 1.3, paint: fading(LAMP[1] - 5, LAMP[1] + 5, "#5A6480", "#2A3048") }, stuff: METAL },
  // Its glass: dull by day; at night it burns, and throws a little light ahead.
  dark: { form: { solid: lens, from: [-6.5, LAMP[1] - 6.5, LAMP[2] - 0.5], to: [6.5, LAMP[1] + 6.5, LAMP[2] + 6.5], fine: 1.15, paint: fading(LAMP[1] - 4, LAMP[1] + 4, "#E8EEF8", "#9AA8C4") }, stuff: { ...GLAZE, gloss: 0.9 } },
  lit: { form: { solid: lens, from: [-6.5, LAMP[1] - 6.5, LAMP[2] - 0.5], to: [6.5, LAMP[1] + 6.5, LAMP[2] + 6.5], fine: 1.15, paint: () => [2.6, 2.2, 1.2] }, stuff: { ...GLAZE, glows: 1 } },
  beam: { form: { solid: ball([LAMP[0], LAMP[1], LAMP[2] + 3], 10.5), from: [-13.5, LAMP[1] - 13.5, LAMP[2] - 10], to: [13.5, LAMP[1] + 13.5, LAMP[2] + 16], fine: 3, paint: () => rgb("#FFD98A") }, stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1, clear: 0.62 } },
};
/** Where its lamp is, and the light it gives, for the studio to know of before the figure is drawn. */
export const LAMPLIGHT = { at: [LAMP[0], LAMP[1], LAMP[2] + 8] as V3, light: [1.5, 1.15, 0.6] as V3, reach: 46 };

// ── The rain hat ────────────────────────────────────────────────────────────

const OIL = 15.4;
/** How far its brim stands out that way round: short in front, long behind, where the rain runs off. */
const brimAt = (a: number): number => 27 + 4.2 * (1 - cos(a));
const oilskin = ((): Solid => {
  const dome = blown(profile([-OIL, 5], [-14.4, 11.6], [-11, 17.2], [-6.2, 20.6], [-1.4, 22], [2.8, 22.4]), -OIL, 3);
  const brim: Solid = (x, y, z) => { const [a, r] = [atan2(x, z), hypot(x, z)]; const [u, v] = [r - brimAt(a) + 1.1, abs(y - 1.4 - 0.2 * (r - 21)) - 1.3 + 1.1]; return hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - 1.1; };
  return join(2.2, dome, brim);
})();
/** Where drops hang on its brim: two that stay, and the one that falls when it is shaken. */
const DROPS = [-0.62, 0.74, 2.5].map((a): V3 => { const r = brimAt(a) - 0.6; return [r * sin(a), 2.6 + 0.2 * (r - 21), r * cos(a)]; });
const drop: Bit = {
  form: { solid: join(0.6, ball([0, 2.5, 0], 1.45, 1.8, 1.45), limb([0, 0, 0], [0, 2, 0], 0.5, 1)), from: [-3.5, -2, -3.5], to: [3.5, 6.5, 3.5], fine: 0.8, paint: fading(0, 4.5, "#E6F6FF", "#8FD0FF"), gives: (_x, y) => clamp(y / 2, 0, 1) },
  stuff: { ...GLAZE, gloss: 0.95 }, root: [0, 0, 0], loose: [3.2, 0.2],
};
const rainhat: Bit = {
  form: { solid: oilskin, under: sunk(2.6), from: [-37, -OIL - 3.5, -37], to: [37, 10.5, 32], fine: 2.6, paint: (() => { const [main, deep, light] = [rgb("#FFD02E"), rgb("#D9900E"), rgb("#FFE98A")]; return (x, y, z, _nx, ny) => (hypot(x, z) > 23.5 ? mixed(main, deep, soft(ny, 0, 0.7)) : mixed(light, main, soft(y, -14, -4))); })() },
  stuff: { ...GLAZE, gloss: 0.6 },
};

// ── Putting them on ─────────────────────────────────────────────────────────

/** Draws one of them where `bone` has it. */
export function laterHat(piece: Outfit, shown: Shown, bone: M4, fade: number, { g, late, drip }: How): boolean {
  const after: V3 = [0.5 * g.lag, 0, 0.7 * late];
  if (piece === "fes") {
    shown.bit(fes.felt, bone, fade);
    shown.bit(fes.tassel, bone, fade, undefined, after, "tassel");
  } else if (piece === "kalpak") {
    // Asleep, it slips down over its brow.
    const nods = g.still ? 0 : g.asleep;
    shown.bit(kalpak, chain(bone, at(0, 1.6 * nods, 1.2 * nods), turned([0.16 * nods, 0, 0])), fade);
  } else if (piece === "yazma") {
    shown.bit(yazma.cloth, bone, fade);
    shown.bit(yazma.ends, bone, fade, undefined, [0.5 * g.lag, 0, 0.8 * late], "yazma");
  } else if (piece === "toque") {
    shown.bit(toque.band, bone, fade);
    shown.bit(toque.puff, bone, fade, undefined, [0.5 * g.lag, 0, 0.55 * late], "puff");
  } else if (piece === "mortar") {
    // Worn a little to the front, so that its board is seen from above.
    const tipped = chain(bone, turned([0.2, 0, 0]));
    shown.bit(mortar.cap, tipped, fade);
    shown.bit(mortar.tassel, tipped, fade, undefined, after, "tassel");
  } else if (piece === "wreath") {
    shown.bit(wreath.ring, bone, fade);
    shown.bit(wreath.ribbons, bone, fade, undefined, [0.5 * g.lag, 0, 0.8 * late], "ribbons");
  } else if (piece === "nightcap") {
    shown.bit(nightcap.cuff, bone, fade);
    // Its end hangs lower the sleepier it is.
    shown.bit(nightcap.tail, bone, fade, undefined, [0.4 * g.lag, 0, 0.6 * late + 0.22 * (g.still ? 0 : g.asleep)], "nightcap");
  } else if (piece === "helmet") {
    shown.bit(helmet.shell, bone, fade);
    shown.bit(helmet.lamp, bone, fade);
    const burns = clamp(g.night, 0, 1);
    if (burns < 0.98) shown.bit(helmet.dark, bone, fade);
    if (burns > 0.02) {
      shown.bit(helmet.lit, bone, fade * burns);
      shown.bit(helmet.beam, bone, fade * 0.5 * burns);
    }
  } else if (piece === "rainhat") {
    shown.bit(rainhat, bone, fade);
    DROPS.forEach((to, i) => {
      // The last of them lets go when it is shaken, falls, and another gathers where it hung.
      const falls = i === 2 && drip >= 0;
      const k = falls ? (drip < 0.7 ? 1 : (drip - 0.7) / 0.3) : 1;
      const down = falls && drip < 0.7 ? 46 * (drip / 0.7) ** 2 : 0;
      shown.bit(drop, chain(bone, at(to[0], to[1] + down, to[2]), size(k, k, k)), fade * (falls && drip < 0.7 ? 1 - 0.5 * (drip / 0.7) : 1), undefined, [0.4 * g.lag, 0, 0.5 * late], `drop${i}`);
    });
  } else return false;
  return true;
}

/** Every one of them, by its name: for a sheet of them, and for whoever counts their corners. */
export const laterHats = (): Record<string, Bit[]> => ({
  fes: Object.values(fes), kalpak: [kalpak], yazma: Object.values(yazma), toque: Object.values(toque), mortar: Object.values(mortar), wreath: Object.values(wreath),
  nightcap: Object.values(nightcap), helmet: Object.values(helmet), rainhat: [rainhat, drop],
});
