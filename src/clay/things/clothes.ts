// What a mascot wears on its head, in the round: the first eight pieces of src/core/outfit.ts and the hats it knits
// itself (those that came after them are in hats.ts, and what is worn on the body in garments.ts). They are
// the pieces the drawn mascots have (src/baykus/clothes.ts says what is on, how far, and in which colours); here each
// is a small thing of clay that sits on the head it is put on, goes with it a beat late, and throws its shadow.
//
// Every piece is made once, with the middle of its lower edge at 0, 0, 0, up as −y and its front towards +z. Where
// that comes to lie is worked out from the head's own solid (seat.ts).

import { clamp, lerp, seg } from "../../core/anim";
import type { Outfit } from "../../core/outfit";
import type { Character } from "../../baykus/cast";
import { ASIDE, CLOTH, CONE, COVERS, FELT, GOLD, HALF, HIGH, PAPER, PETALS, PUSHED, RIM, SILK, STONES, WOOL as YARN, bigger, give, lensOf, seatOf, type Seat, type Silk } from "../../baykus/clothes";
import { YARNS } from "../../baykus/pastimes";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, rgb, soft, type Form, type Paint, type Rgb } from "../cast";
import { at, chain, moved, size, turned, type Figure, type Pose } from "../figure";
import { field, profile } from "../relief";
import { solidOf } from "../reach";
import { ball, blown, both, cut, front, join, limb, rope, type Solid, type V3 } from "../solids";
import type { M4, Stuff } from "../studio";
import { laterHat, laterHats } from "./hats";
import { dyed, FLUFF, GLAZE, MATT, METAL, tintOf, VINYL, WOOL, type Bit, type Shown, type Tint } from "./kit";
import { spectacles } from "./props";
import { crownOf, eyeFront, looking, ringOn, spotOn, under, wide } from "./seat";

const { atan2, cos, sin, hypot, abs, max, min, PI } = Math;
const TAU = 2 * PI;

/** What is below its lower edge is in the head, and nobody sees it. */
const sunk = (below: number): Solid => (_x, y) => below - y;

/** `n` places spread evenly over a ball. */
function scattered(n: number): V3[] {
  const all: V3[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    all.push([r * cos(2.39996 * i), y, r * sin(2.39996 * i)]);
  }
  return all;
}

// ── The beanie ──────────────────────────────────────────────────────────────

const TALL = 17.4;
const dome = blown(profile([-TALL, 3.2], [-16.5, 9.6], [-13.8, 15.8], [-9.6, 20.2], [-4.6, 22.1], [0, 22.3], [3.4, 21.4]), -TALL, 3.4);
const cuff = blown(profile([-7.8, 21.4], [-6.6, 24.1], [-3.2, 25.2], [0.2, 24.8], [2, 23.2], [3.4, 20.8]), -7.8, 3.4);
/** Turned up, in ribs. */
const RIBS = 14;
const ribbed: Solid = (x, y, z) => cuff(x, y, z) - 0.6 * cos(RIBS * atan2(x, z));

interface Wool { main: string; dark: string; cuff: string; yarn: string; fluff: string }

/** Knitted into it: a zigzag all the way round, and a stitch over every peak. Bold, so that it is one at every size. */
const PEAKS = 9;
function knitted(C: Wool): Paint {
  const [main, dark, band, yarn] = [rgb(C.main), rgb(C.dark), rgb(C.cuff), rgb(C.yarn)];
  return (x, y, z) => {
    const a = atan2(x, z);
    if (cuff(x, y, z) < 0.8) return mixed(band, dark, 0.45 * (0.5 - 0.5 * cos(RIBS * a)) + 0.25 * soft(y, -1, 3));
    const u = (((a / TAU) * PEAKS) % 1 + 1) % 1;
    const zig = -10 + 2.5 * (2 * abs(2 * u - 1) - 1);
    const line = 1 - soft(abs(y - zig), 1.1, 2);
    // Over every peak, where the hat is narrower.
    const far = (u > 0.5 ? u - 1 : u) * ((TAU * hypot(x, z)) / PEAKS);
    const stitch = 1 - soft(hypot(far / 1.7, (y + 14.6) / 2), 0.8, 1.25);
    return mixed(mixed(main, dark, 0.3 * soft(y, -11, -5)), yarn, max(line, stitch));
  };
}

const POM: V3 = [0, -TALL - 3.8, -1];
const pompom = join(2, ball(POM, 5.6), ...scattered(9).map(([x, y, z]) => ball([POM[0] + 4.2 * x, POM[1] + 4.2 * y, POM[2] + 4.2 * z], 3.4)));

function beanieOf(C: Wool): { hat: Form; pom: Form } {
  const [yarn, fluff] = [rgb(C.yarn), rgb(C.fluff)];
  return {
    hat: { solid: join(0.9, dome, ribbed), under: sunk(2.4), from: [-30.5, -TALL - 4, -30.5], to: [30.5, 7.5, 30.5], fine: 2.25, paint: knitted(C) },
    pom: { solid: pompom, from: [-11, POM[1] - 10.5, POM[2] - 10.5], to: [11, POM[1] + 10.5, POM[2] + 10.5], fine: 2, paint: (_x, y) => mixed(yarn, fluff, 0.5 * soft(y, POM[1] - 2, POM[1] + 7)), gives: () => 1 },
  };
}

const beanies = new Map<string, { hat: Bit; pom: Bit }>();
/** The hat it has anyway, in one of its two colours, or one it knitted itself. They are one hat in many colours. */
function beanie(dye: 0 | 1, yarn: number | null): { hat: Bit; pom: Bit } {
  const key = yarn === null ? `w${dye}` : `y${yarn % YARNS.length}`;
  let it = beanies.get(key);
  if (!it) {
    const C = yarn === null ? YARN[dye] : YARNS[yarn % YARNS.length];
    const first = beanies.values().next().value;
    const forms = beanieOf(C);
    // Cast once: every other one is the first in other wool.
    const [hat, pom] = first ? [dyed(first.hat.form, forms.hat.paint), dyed(first.pom.form, forms.pom.paint)] : [forms.hat, forms.pom];
    beanies.set(key, (it = { hat: { form: hat, stuff: WOOL }, pom: { form: pom, stuff: FLUFF, root: [0, -TALL + 0.5, -0.6], loose: [2.6, 0.22] } }));
  }
  return it;
}

// ── The paper cone ──────────────────────────────────────────────────────────

const POINT = CONE.H;
const cone = join(0.5, ((): Solid => { const s = limb([0, 3, 0], [0, -POINT + 1, 0], 12.5, 1.1); return (x, y, z) => s(x, y, z); })(), ball([0, -POINT + 0.6, 0], 1.5));
/** Crêpe paper round its edge, in folds. */
const frill: Solid = (x, y, z) => {
  const a = atan2(x, z);
  return hypot(hypot(x, z) - 12.2 - 0.9 * cos(10 * a), (y + 0.1 - 0.8 * cos(10 * a + 1.3)) * 0.8) - 2.1;
};
/** The streamers at its tip, one to each side and one to the back: each in a colour of its own. */
const CURLS = [0.4, 2.5, 4.6].map((a): Solid => {
  const [dx, dz] = [sin(a), cos(a)];
  return rope([[0, -POINT + 0.4, 0, 1.4], [dx * 3.4, -POINT - 3.4, dz * 3.4, 1.45], [dx * 7.4, -POINT - 0.6, dz * 7.4, 1.35]], 1.4);
});

function partyMade(dye: 0 | 1): { cone: Bit; frill: Bit; curls: Bit } {
  const C = PAPER[dye];
  const [main, band, shade] = [rgb(C.main), rgb(C.band), rgb(C.shade)];
  const strands = [rgb(C.band), rgb(C.frill), rgb("#4FD0C7")];
  return {
    cone: {
      form: {
        solid: cone, under: sunk(2.2), from: [-16, -POINT - 3.5, -16], to: [16, 6.5, 16], fine: 1.9,
        // Two ribbons that run up round it.
        paint: (x, y, z) => {
          const turns = (-y / POINT) / 0.36 - atan2(x, z) / TAU;
          const ribbon = 1 - soft(abs((((turns % 1) + 1) % 1) - 0.5), 0.17, 0.3);
          return mixed(mixed(main, shade, 0.16 * soft(y, -8, 2)), band, ribbon);
        },
      },
      stuff: { ...VINYL, gloss: 0.3 },
    },
    frill: { form: { solid: frill, under: join(0, (x, y, z) => cone(x, y, z) - 1, sunk(2.4)), from: [-19, -6, -19], to: [19, 6, 19], fine: 1.6, paint: fading(-2.5, 2.5, C.frill, dye ? "#2E9A92" : "#E0527A") }, stuff: MATT },
    curls: {
      form: {
        solid: join(0, ...CURLS), from: [-12, -POINT - 8, -12], to: [12, -POINT + 4.5, 12], fine: 0.95,
        paint: (x, y, z) => strands[CURLS.reduce((best, curl, i) => (curl(x, y, z) < CURLS[best](x, y, z) ? i : best), 0)],
        gives: (x, y, z) => clamp(hypot(x, y + POINT, z) / 8, 0, 1),
      },
      stuff: { ...VINYL, gloss: 0.5 }, root: [0, -POINT + 0.4, 0], loose: [2.4, 0.18],
    },
  };
}

// ── The crown ───────────────────────────────────────────────────────────────

const POINTS = GOLD.points;
const PEAK = GOLD.band + GOLD.tall;
/** How wide it is at a height: it opens a little towards its points. */
const girth = (y: number): number => GOLD.W * (1 + 0.16 * clamp(-y / PEAK, 0, 1));
/** How high its upper edge is round it: five points with hollow sides. */
const edge = (a: number): number => -GOLD.band - 0.8 - (GOLD.tall - 0.8) * (0.5 + 0.5 * cos(POINTS * a)) ** 2.1;
const WALL = 1.45;
const circlet: Solid = (x, y, z) => {
  const [a, r] = [atan2(x, z), hypot(x, z)];
  const inWall = abs(r - girth(y) + WALL) - WALL + 0.5;
  // Where its edge is steep, the way to it is shorter than straight up.
  const steep = (edge(a + 0.02) - edge(a - 0.02)) / (0.04 * max(r, 4));
  const inHigh = max((edge(a) - y) / hypot(1, steep), y - 2.4) + 0.5;
  return hypot(max(inWall, 0), max(inHigh, 0)) + min(max(inWall, inHigh), 0) - 0.5;
};
const around = (k: number, y: number, out = 0): V3 => { const a = (k / POINTS) * TAU; const r = girth(y) - WALL + out; return [r * sin(a), y, r * cos(a)]; };
const tips = Array.from({ length: POINTS }, (_, k) => ball(around(k, -PEAK - 0.5), 2.4));
const stones = Array.from({ length: POINTS }, (_, k) => ball(around(k, -GOLD.band * 0.5, WALL - 0.1), 2.6));

const crown: Bit = {
  form: {
    solid: join(0.5, circlet, ...tips, ...stones), from: [-20.5, -PEAK - 6.5, -20.5], to: [20.5, 6, 20.5], fine: 1.6,
    paint: (() => {
      const gold = fading(-PEAK, 2, "#FFE894", "#E9981E");
      const [inside, pearl] = [rgb("#B97818"), rgb("#FFF3C4")];
      const gems = STONES.map((c) => rgb(c));
      return (x, y, z, nx, ny, nz) => {
        const k = stones.findIndex((s) => s(x, y, z) < 0.25);
        if (k >= 0) return gems[k];
        if (tips.some((s) => s(x, y, z) < 0.3)) return pearl;
        // Its inside is in its own shade.
        const r = hypot(x, z) || 1;
        return mixed(gold(x, y, z, nx, ny, nz), inside, 0.8 * soft(-(nx * x + nz * z) / r, 0.2, 0.7));
      };
    })(),
  },
  stuff: METAL,
};

// ── The cap ─────────────────────────────────────────────────────────────────

const CAP = 17.5;
const capDome = blown(profile([-CAP, 3], [-16.7, 9], [-14.6, 15.2], [-11, 19.7], [-6, 21.8], [0, 22.2], [3.4, 21.2]), -CAP, 3.4);
/** Six panels, sewn: a seam is a shallow fold. */
const seam = (x: number, z: number): number => (1 - abs(sin(3 * (atan2(x, z) - 0.52)))) ** 3;
const panelled: Solid = (x, y, z) => capDome(x, y, z) + 0.6 * seam(x, z) * soft(y, -16.5, -12);
const button = ball([0, -CAP - 0.2, 0], 3.3, 2.4, 3.3);
/** The visor: a tongue that leaves the cap a little above its edge and goes down as it goes out, more at its corners: its top shows from the front. Thick, as a toy's is. */
const visor: Solid = (x, y, z) => {
  const [b, r] = [atan2(x, z), hypot(x, z)];
  const out = 20.5 + 15.5 * Math.sqrt(max(0, 1 - abs(b / 0.95) ** 2.6));
  const flat = abs(y + 3.4 - 0.27 * (r - 21) - 2.2 * (b / 0.95) ** 2) - 1.6 + 0.9;
  const plan = max(r - out, abs(b) > 0.95 ? (abs(b) - 0.95) * r : -9) + 0.9;
  return hypot(max(plan, 0), max(flat, 0)) + min(max(plan, flat), 0) - 0.9;
};

function capMade(dye: 0 | 1): { dome: Bit; visor: Bit } {
  const C = CLOTH[dye];
  const [main, dark, peak, peakDark, brim] = [rgb(C.main), rgb(C.dark), rgb(C.visor), rgb(C.visorDark), rgb(C.brim)];
  return {
    dome: {
      form: {
        solid: join(0.6, panelled, button), under: sunk(2.4), from: [-27, -CAP - 7, -27], to: [27, 7.5, 27], fine: 2.5,
        paint: (x, y, z) => (button(x, y, z) < 0.5 ? peak : mixed(mixed(main, dark, C.depth * 0.5 * soft(y, -12, 2)), dark, 0.45 * seam(x, z) ** 1.4 * soft(y, -17, -14))),
      },
      stuff: { ...MATT, gloss: 0.16 },
    },
    visor: {
      form: { solid: visor, under: capDome, from: [-30.5, -8, 4.5], to: [30.5, 9, 41.5], fine: 1.9, paint: (x, _y, z, _nx, ny) => mixed(mixed(peak, peakDark, 0.3 * soft(hypot(x, z), 24, 37)), brim, soft(ny, 0.15, 0.6)) },
      stuff: { ...VINYL, gloss: 0.34 },
    },
  };
}

// ── The beret ───────────────────────────────────────────────────────────────

/** Pulled to one side, where it hangs over its band. */
const felt = ((): Solid => {
  const puff = ball([0, 0, 0], 27.5, 9.4, 24.5);
  const [c, s] = [cos(0.2), sin(0.2)];
  return (x, y, z) => { const [px, py] = [x - 7.5, y + 7.6]; return puff(px * c + py * s, py * c - px * s, z + 1); };
})();
const band = blown(() => 19, -7, 3.2);
const stalk = limb([2.2, -15.2, -0.5], [3.8, -19.4, -0.5], 2.4, 2.1);

function beretMade(dye: 0 | 1): Bit {
  const C = FELT[dye];
  const [main, dark, strap] = [rgb(C.main), rgb(C.dark), rgb(C.band)];
  return {
    form: {
      solid: join(0.8, join(4, felt, band), stalk), under: sunk(2.4), from: [-26, -23.5, -30], to: [40.5, 8, 28], fine: 2.2,
      paint: (x, y, z) => mixed(mixed(main, dark, 0.32 * soft(y, -10, 2)), strap, soft(y, -1.9, -0.9) * soft(-hypot(x, z), -21.5, -20)),
    },
    stuff: { skin: 2, size: 2.4, depth: 0.12, gloss: 0 },
  };
}

// ── The blossom ─────────────────────────────────────────────────────────────

const PETAL = Array.from({ length: 8 }, (_, i): Solid => {
  const [c, s] = [cos((i / 8) * TAU - 0.3), sin((i / 8) * TAU - 0.3)];
  const one = ball([6.5, 0, 0], 4.9, 3.25, 1.6);
  // Each a little cupped: its end comes forward.
  return (x, y, z) => { const out = x * c + y * s; return one(out, y * c - x * s, z - 0.5 - 0.016 * out * out); };
});
const LEAF = [2.55, 0.62].map((a): Solid => {
  const [c, s] = [cos(a), sin(a)];
  const one = ball([9, 0, 0], 5.4, 3.3, 1.3);
  return (x, y, z) => one(x * c + y * s, y * c - x * s, z + 1.5);
});
const heart = ball([0, 0, 1.9], 3.9, 3.9, 2.5);

function flowerMade(dye: 0 | 1): Bit {
  const C = PETALS[dye];
  const [petal, fold, green, gold, deep] = [rgb(C.petal), rgb(C.fold), rgb("#4FA85A"), rgb("#FFC83D"), rgb("#C9780E")];
  const petals = join(0.7, ...PETAL);
  return {
    form: {
      solid: join(0.4, petals, heart, ...LEAF), from: [-17.5, -15.5, -6.5], to: [17.5, 15.5, 8.5], fine: 1.15,
      paint: (x, y, z) => {
        if (heart(x, y, z) < 0.35) return mixed(gold, deep, soft(hypot(x, y), 2, 3.9));
        if (petals(x, y, z) > 0.5) return green;
        return mixed(petal, fold, 0.75 * soft(hypot(x, y), 7.5, 3.4));
      },
    },
    stuff: { ...VINYL, gloss: 0.26 },
  };
}

// ── The bow ─────────────────────────────────────────────────────────────────

/** A loop: narrow at the knot and broad at its end, with a fold along its middle where the ribbon is pulled in. */
const fold = both(limb([3, 0, 4.4], [12.5, -0.4, 5.6], 0.9, 2.5));
const loop = both(((): Solid => {
  const s = limb([1.4, 0, 0], [11.8, -0.8, 0], 1.9, 9.2);
  const crease = limb([3, 0, 4.4], [12.5, -0.4, 5.6], 0.9, 2.5);
  return cut(1.4, (x, y, z) => s(x, y, z / 0.5) * 0.7, crease);
})());
const knot = ball([0, 0, 1.8], 3.9, 4.6, 3.7);
/** Its two ends: they hang from the knot, wider as they go, and each ends in a notch. */
const tails = both(((): Solid => {
  const s = limb([0.8, 2, 0], [8.6, 15.5, 0], 2, 4.2);
  const notch = ball([10.2, 19.4, 0], 3.5);
  return cut(0.3, (x, y, z) => s(x, y, (z + 0.6) / 0.55) * 0.75, notch);
})());

/** A piece in one of its two dyes is made once: what is made anew has to be cast anew, and a small picture would wait for it for ever. */
function once<T>(make: (dye: 0 | 1) => T): (dye: 0 | 1) => T {
  const kept: [T | null, T | null] = [null, null];
  return (dye) => (kept[dye] ??= make(dye));
}
const party = once(partyMade);
const cap = once(capMade);
const beret = once(beretMade);
const flower = once(flowerMade);


const BOW: { loops: Form; tails: Form } = {
  loops: { solid: join(0.5, loop, knot), from: [-24.5, -13, -8], to: [24.5, 13, 9], fine: 1.5, paint: () => [1, 1, 1] },
  tails: { solid: tails, from: [-16, -2.5, -6.5], to: [16, 22, 6], fine: 1.3, paint: () => [1, 1, 1], gives: (_x, y) => clamp((y - 1) / 14, 0, 1) },
};
const SATIN: Stuff = { ...GLAZE, gloss: 0.5 };
const bows = new Map<string, { loops: Bit; tails: Bit }>();
function bow(C: Silk): { loops: Bit; tails: Bit } {
  let it = bows.get(C.loop);
  if (!it) {
    const [silk, end, tie] = [rgb(C.loop), rgb(C.end), rgb(C.knot)];
    const dark = rgb(C.shade);
    // Darker in its fold and towards the knot: the inside of a loop.
    const loops: Paint = (x, y, z) => (knot(x, y, z) < 0.3 ? tie : mixed(mixed(silk, end, 0.5 * soft(abs(x), 8, 3.4)), dark, 0.6 * soft(fold(x, y, z), 1.6, 0.2)));
    bows.set(C.loop, (it = {
      loops: { form: dyed(BOW.loops, loops), stuff: SATIN },
      tails: { form: dyed(BOW.tails, (_x, y) => mixed(end, silk, 0.35 * soft(y, 6, 16))), stuff: SATIN, root: [0, 1, 0], loose: [2.2, 0.16] },
    }));
  }
  return it;
}

// ── The dark glasses ────────────────────────────────────────────────────────

/** Half as wide as a glass is made; it is sized to the eye it is before. */
const GLASS = 13;
const LENS = field(shape([-13, -8.2], [-6, -11], [6.4, -11.9], [13.6, -9.8], [14.1, 2.4], [9.4, 10.5], [0.6, 11.2], [-8.6, 10.4], [-13.2, 3.6]), 0.7);
const ROUND = field(sym([0, -13], [9.2, -9.2], [13, 0], [9.2, 9.2], [0, 13]), 0.7);
/** A glass and the frame round it, of a piece. The glass is a little round, so that the lamp shows in it and runs over it when the head turns. */
const framed = (f: typeof LENS): Solid => (x, y, z) => {
  const e = f(x, y);
  const bulge = z > 0 ? 1.5 * soft(-e, 2.2, 11) - 0.35 * soft(-e, 1.8, 2.8) : 0;
  const deep = abs(z - bulge / 2) - 1.25 - bulge / 2 + 0.9;
  return hypot(max(e + 0.9, 0), max(deep, 0)) + min(max(e + 0.9, deep), 0) - 0.9;
};
function glassOf(f: typeof LENS, rim: string): Form {
  const [frame, top, low, light] = [rgb(rim), rgb("#0D0915"), rgb("#3B3068"), rgb("#8E84C9")];
  return {
    solid: framed(f), from: [-18.5, -16.5, -4.5], to: [18.5, 15.5, 6], fine: 1.3,
    paint: (x, y, z) => {
      if (f(x, y) > -2.4 || z < 0) return frame;
      // Lighter towards its lower edge, and a breath of light across it.
      const across = x * 0.74 + y * 0.67;
      return mixed(mixed(top, low, soft(y, -6, 10)), light, 0.3 * (1 - soft(abs(across + 4), 1.5, 5)));
    },
  };
}
const SHINY: Stuff = { ...GLAZE, gloss: 0.92 };
const ARM_LONG = 20;
const glasses = new Map<string, { lens: Bit; round: Bit; bridge: Bit; arm: Bit }>();
function shades(rim: string): { lens: Bit; round: Bit; bridge: Bit; arm: Bit } {
  let it = glasses.get(rim);
  if (!it) {
    const first = glasses.values().next().value;
    const plain: Paint = () => rgb(rim);
    const forms: Record<"lens" | "round" | "bridge" | "arm", Form> = first
      ? { lens: dyed(first.lens.form, glassOf(LENS, rim).paint), round: dyed(first.round.form, glassOf(ROUND, rim).paint), bridge: dyed(first.bridge.form, plain), arm: dyed(first.arm.form, plain) }
      : {
        lens: glassOf(LENS, rim), round: glassOf(ROUND, rim),
        // Between the two: made for a gap of two, and stretched to the one there is.
        bridge: { solid: rope([[-1.6, 0, 0, 1.4], [-0.5, -1.3, 0.3, 1.45], [0.5, -1.3, 0.3, 1.45], [1.6, 0, 0, 1.4]], 0.6), from: [-5, -5, -3.5], to: [5, 3.5, 3.5], fine: 0.86, paint: plain },
        arm: { solid: limb([0, 0, 0.5], [0, 0, -ARM_LONG], 1.4, 1.3), from: [-4, -4, -ARM_LONG - 3.5], to: [4, 4, 4], fine: 0.86, paint: plain },
      };
    const made = { lens: { form: forms.lens, stuff: SHINY }, round: { form: forms.round, stuff: SHINY }, bridge: { form: forms.bridge, stuff: SHINY }, arm: { form: forms.arm, stuff: SHINY } };
    glasses.set(rim, (it = made));
  }
  return it;
}

// ── Putting it on ───────────────────────────────────────────────────────────

/** What is worn, as the drawn mascot's clothes say it (`Clothes.worn`). */
export interface Worn {
  piece: Outfit;
  yarn: number | null;
  on: number;
  sway: number;
  brow: number;
  /** Reading glasses: how far down its nose they have slid. A rain hat: how far through its fall a drop is; −1: none falls. */
  slid: number;
  drip: number;
}

/** How far the front edge of each hat hangs below its middle at most: it is worn on a forehead. A crown and a paper cone stand upright. */
const SAG: Partial<Record<Outfit, number>> = {
  beanie: 5.4, party: 1.2, crown: 1.6, cap: 4.6, beret: 4,
  fes: 1.6, kalpak: 5, yazma: 5.4, toque: 2.4, mortar: 2.4, wreath: 3, nightcap: 5, helmet: 4, rainhat: 4.4,
};

/** Where a piece sits on a figure: its seat on the head, and what the drawn one says of colour and side. */
interface Place {
  seat: M4;
  /** How large it sits, and where its lower edge is: for the room it needs above (`give`). */
  size: number;
  at: V3;
  tilt: number;
  flat: Seat;
}

/** How high each hat stands over its lower edge as the studio shows it: from a little above, its far rim is in sight too. */
const STANDS: Partial<Record<Outfit, number>> = {
  beanie: 28.4, party: 29, crown: 21.6, cap: 20, beret: 23,
  fes: 20.5, kalpak: 22.5, yazma: 18.5, toque: 28, mortar: 14, wreath: 9, nightcap: 26, helmet: 19.5, rainhat: 18.6,
};
/** And so much less room than the drawn one has it is given: what is near is a little larger, and a breath lifts it. */
const NEARER = -2;

const places = new WeakMap<Figure, Map<string, Place>>();

const plain = (piece: Outfit): Seat => ({
  x: piece === "crown" ? 4 : piece === "fes" ? 2 : 0, y: 0, tilt: piece === "crown" ? 0.14 : piece === "bow" ? 0.3 : piece === "fes" ? 0.1 : 0, size: 1, sag: 3, dye: 0, side: 1, neck: false, stays: false, far: 0,
  high: HIGH[piece]?.[0] ?? 0, broad: HIGH[piece]?.[1] ?? 0,
});

/** The eyes have to stay free under a hat when they open wide. */
const eyesFree = (f: Figure): number => f.eye.y - f.eye.r * (f.eye.tall ?? 1) * 1.15 - 2.5;

function placeOf(f: Figure, who: Character | null, piece: Outfit): Place {
  let known = places.get(f);
  if (!known) places.set(f, (known = new Map()));
  const key = `${piece}`;
  let place = known.get(key);
  if (place) return place;
  const flat = who ? seatOf(who, piece) : plain(piece);
  const own = { ...(HALF[piece] ? f.wears?.hat : undefined), ...f.wears?.[piece] };
  const half = HALF[piece];
  let [seat, sizeOf, where, tilt]: [M4, number, V3, number] = [at(0, 0, 0), flat.size, [0, 0, 0], flat.tilt];
  if (half) {
    // The drawn one's own wish to have it higher or lower than its head alone would say.
    const usual = who && (who.wears?.[piece]?.y ?? who.wears?.hat?.y) !== undefined ? seatOf({ ...who, wears: { [piece]: { x: flat.x, size: flat.size } } }, piece).y : flat.y;
    const ring = ringOn(f.head, half, { x: flat.x, above: eyesFree(f) - 1, size: own.size ?? flat.size, sag: SAG[piece] });
    where = own.at ?? [ring.at[0] + (own.by?.[0] ?? 0), ring.at[1] + (flat.y - usual) + 0.4 + (own.by?.[1] ?? 0), ring.at[2] + (own.by?.[2] ?? 0)];
    sizeOf = own.at ? (own.size ?? ring.size) : ring.size;
    const turn: V3 = own.turn ?? [ring.tip, 0, ring.roll + flat.tilt];
    tilt = turn[2];
    seat = chain(at(where[0], where[1], where[2]), turned(turn), size(sizeOf, sizeOf, sizeOf * (own.at && own.size ? 1 : ring.deep)));
  } else if (piece === "flower" || (piece === "bow" && !flat.neck)) {
    // Stuck on the side of the head, where it shows from the front: on whatever is there, an ear too.
    const crown = crownOf(f.head);
    const y0 = crown.top + 0.32 * (crown.widestAt - crown.top);
    const reach = crown.half(y0);
    const [x, z] = piece === "flower" ? [(flat.x / max(1, who?.head.a ?? reach)) * 0.86 * reach, crown.middle(y0) + 0.5 * crown.deep(y0)] : [(flat.x / max(1, who?.head.a ?? reach)) * 1.05 * reach, crown.middle(y0) + 0.66 * crown.deep(y0)];
    const spot = spotOn(f, x, z);
    const p: V3 = spot?.at ?? [x, crown.top, z];
    const out: V3 = spot ? [spot.out[0] * 0.6 + 0.12 * Math.sign(x), spot.out[1] * 0.45 - 0.1, spot.out[2] * 0.6 + 0.62] : [0, 0, 1];
    where = own.at ?? [p[0] + 1.2 * out[0] + (own.by?.[0] ?? 0), p[1] + 1.2 * out[1] + (own.by?.[1] ?? 0), p[2] + 1.2 * out[2] + (own.by?.[2] ?? 0)];
    sizeOf = own.size ?? flat.size;
    seat = own.turn ? chain(at(where[0], where[1], where[2]), turned(own.turn), size(sizeOf, sizeOf, sizeOf)) : looking(where, out, flat.tilt * Math.sign(x || 1), sizeOf);
  }
  known.set(key, (place = { seat, size: sizeOf, at: where, tilt, flat }));
  return place;
}

/** How much of it shows on a mascot of this size: none on a head by itself, and none where nobody could tell what it is. */
export const seen = (p: Pose, on: number): number => (p.g.alone ? 1 : seg(100 / p.g.px, 22, 24)) * clamp(on * 1.6, 0, 1);

/**
 * What it has on, on the head it is on. It hops into place from above and gives as it lands, goes after the head a
 * beat late, and makes itself smaller rather than lose its top where the window ends.
 */
export function wearing(shown: Shown, f: Figure, p: Pose, who: Character | null, worn: Worn, music = 0, accent: string | null = null): void {
  const { g } = p;
  const { piece } = worn;
  const fade = seen(p, worn.on);
  if (fade < 0.01) return;
  const { head, body } = shown.bones;
  const place = placeOf(f, who, piece);
  const { flat } = place;
  // A face that is drawn in has put its glasses away.
  const bare = fade * (1 - clamp(1.6 * (f.tucked?.(p) ?? 0), 0, 1));
  if (piece === "shades") return bare < 0.01 ? undefined : dark(shown, f, p, who, worn, bare);
  // Reading glasses are the ones it reads with anyway, a little way down its nose by the time it has read for a while.
  if (piece === "specs") return bare < 0.01 ? undefined : spectacles(shown, f, p, g.still ? 1 : clamp(worn.on, 0, 1), who?.frames ?? "#2B2F42", worn.slid, bare);
  // A head by itself has no neck for a bow.
  if (piece === "bow" && flat.neck && g.alone) return;
  if (piece === "bow" && flat.neck) {
    // At its neck: a session's colour is that ribbon, so that it hides none of it.
    const y = (f.collar?.y ?? crownOf(f.head).bottom + 1.6) + 0.6 * p.headDy;
    const chest = solidOf(f, "body") ?? f.head;
    const z = max(front(chest, 0, y + 1), front(f.head, 0, y - 2, 90, -99)) + 1.4;
    const on = g.still ? 1 : worn.on;
    const it = bow(SILK[flat.dye]);
    const bone = chain(body, at(0, y + 2, z), turned([-0.12, 0, 0]), size(flat.size * on, flat.size * on, flat.size * on));
    shown.bones.shade("body");
    shown.bit(it.loops, bone, fade, accent ? tintOf(accent) : undefined);
    shown.bit(it.tails, bone, fade, accent ? tintOf(accent, 0.8) : undefined, undefined, "bow");
    return;
  }
  // It comes from above, lands and gives a little; on a hop it is left behind for a moment.
  const on = g.still ? 1 : worn.on;
  const press = clamp(on - 1, -0.2, 0.2);
  const k = bigger(g.small);
  const [tall, broad] = [STANDS[piece] ?? 0, HIGH[piece]?.[1] ?? 0];
  const left = tall ? give(g, { ...flat, high: tall * place.size, broad: broad * place.size }, place.at[0], place.at[1] + NEARER, place.tilt) : 1;
  const up = ((1 - on) * 15 + 2 * g.surprise + 1.4 * max(0, -g.lag)) / place.size;
  const [w, h] = [k * (1 + 0.5 * press) * lerp(1, left, 0.5), k * (1 - press) * left];
  // A beat behind the head: it leans back into every turn, and comes after.
  const late = g.still ? 0 : worn.sway;
  const bone = chain(f.crown ? moved(head, f.crown(p)) : head, place.seat, at(0, -up, 0), turned([0.1 * g.lag, 0, 0.3 * late]), size(w, h, w));
  shown.bones.shade("head");
  if (piece === "beanie") {
    const it = beanie(flat.dye, worn.yarn);
    // Headphones press it flat.
    const pressed = chain(bone, size(1, 1 - 0.24 * clamp(music, 0, 1), 1));
    shown.bit(it.hat, pressed, fade);
    shown.bit(it.pom, pressed, fade, undefined, [0.5 * g.lag, 0, 0.6 * late], "pompom");
  } else if (piece === "party") {
    const it = party(flat.dye);
    shown.bit(it.cone, bone, fade);
    shown.bit(it.frill, bone, fade);
    shown.bit(it.curls, bone, fade, undefined, [0.4 * g.lag, 0, 0.5 * late], "curls");
  } else if (piece === "crown") shown.bit(crown, bone, fade);
  else if (piece === "cap") {
    const it = cap(flat.dye);
    // Worn a little to one side, or from the front nobody would see that it has a visor.
    const aside = chain(bone, turned([0, flat.side * ASIDE, 0]));
    shown.bit(it.dome, aside, fade);
    shown.bit(it.visor, aside, fade);
  } else if (piece === "beret") shown.bit(beret(flat.dye), flat.side < 0 ? chain(bone, size(-1, 1, 1)) : bone, fade);
  else if (piece === "flower") shown.bit(flower(flat.dye), bone, fade);
  else if (laterHat(piece, shown, bone, fade, { g, late, drip: g.still ? -1 : worn.drip })) return;
  else {
    const it = bow(SILK[flat.dye]);
    shown.bit(it.loops, bone, fade);
    shown.bit(it.tails, bone, fade, undefined, [0, 0, 0.5 * late], "bow");
  }
}

/** Dark glasses: before the eyes, or pushed up on the head while the eyes have something to say. */
function dark(shown: Shown, f: Figure, p: Pose, who: Character | null, worn: Worn, fade: number): void {
  const { g } = p;
  const head = f.face ? moved(shown.bones.head, f.face(p)) : shown.bones.head;
  const flat = who ? seatOf(who, "shades") : plain("shades");
  const e = f.eye;
  const it = shades(who?.frames ?? RIM);
  const scale = flat.size * (1 + 0.1 * g.small);
  const crown = crownOf(f.head);
  // They turn up about where ears would be, and lie on the head all the way.
  const pivot: V3 = [0, e.y, crown.middle(e.y)];
  const zEye = eyeFront(f) + 1.5;
  const single = e.single === true;
  const w = (single ? e.r * 1.05 + 2 : who ? lensOf(who.eye) : (e.r + 2.6) * 1.12) * scale;
  const k = w / GLASS;
  const high = f.wears?.shades?.turn?.[0] ?? 0.74;
  const surface = (a: number): number => {
    // How far the head reaches from the pivot, that way up, a little to the side of its middle.
    const [dy, dz] = [-sin(a), cos(a)];
    for (let r = 90; r > 2; r -= 0.75) if (f.head(0.6 * e.x, pivot[1] + r * dy, pivot[2] + r * dz) < 0) return r;
    return zEye - pivot[2];
  };
  const up = g.still ? (worn.brow > 0.5 ? 1 : 0) : worn.brow;
  const a = high * up;
  const far = lerp(zEye - pivot[2], surface(high) + 1.6 * k, up);
  // They come from above, and give a little on the nose.
  const drop = g.still ? 0 : 12 * (worn.on - 1);
  const frame = chain(head, at(pivot[0], pivot[1] + drop, pivot[2]), turned([-a, 0, 0]), at(0, 0, far));
  const close = lerp(1, PUSHED, up);
  shown.bones.shade("head");
  const sides = single ? [0] : [-1, 1];
  for (const side of sides) {
    const x = side * e.x * close;
    const lens = chain(frame, at(x, 0, 0), size(side < 0 ? -k : k, k, k));
    shown.bit(single ? it.round : it.lens, lens, fade);
    // Its arm: back towards where an ear would be, as far as the head lets it be seen. Pushed up there is none to see.
    if (up > 0.45) continue;
    for (const arm of single ? [-1, 1] : [side]) {
      const from: V3 = [x + arm * (GLASS - 0.6) * k, -8.2 * k, -0.4];
      const ear: V3 = [arm * (who?.wears?.arms ?? wide(f.head, e.y - 8.2 * k, pivot[2]) + 0.4), -8.2 * k, -far];
      // Where it goes into the head on its way: a little further, and no more.
      let part = 1;
      for (let u = 0.15; u <= 1; u += 0.05) {
        if (f.head(pivot[0] + lerp(from[0], ear[0], u), pivot[1] + from[1], pivot[2] + far + lerp(from[2], ear[2], u)) < -1.2) { part = u; break; }
      }
      const to: V3 = [lerp(from[0], ear[0], part), from[1], lerp(from[2], ear[2], part)];
      const long = hypot(to[0] - from[0], to[2] - from[2]);
      shown.bit(it.arm, chain(frame, at(from[0], from[1], from[2]), turned([0, atan2(-(to[0] - from[0]), -(to[2] - from[2])), 0]), size(k, k, long / ARM_LONG)), fade * (1 - 2.2 * up));
    }
  }
  if (!single) {
    const gap = max(1.2, e.x * close - (GLASS - 1.4) * k);
    shown.bit(it.bridge, chain(frame, at(0, -6.6 * k, 0.2), size(gap / 1.6, k, k)), fade);
  }
}

/** Every piece there is, by its name: for a sheet of them, and for whoever counts their corners. */
export const wardrobe = (): Record<string, Bit[]> => ({
  beanie: Object.values(beanie(0, null)), party: Object.values(party(0)), crown: [crown], cap: Object.values(cap(0)), beret: [beret(0)],
  flower: [flower(0)], bow: Object.values(bow(SILK[0])), shades: Object.values(shades(RIM)), ...laterHats(),
});

/** How far a hat covers the top of the head: what grows there lies down under it (`Stage.hat`). */
export const covers = (worn: Worn | null, p: Pose): number => (worn && COVERS.has(worn.piece) ? seen(p, worn.on) : 0);

export type { Tint, Rgb };
export { under };
