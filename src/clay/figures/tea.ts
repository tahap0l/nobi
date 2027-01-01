// The tea glass, in the round: a thin-waisted glass of real glass on its saucer. The tea in it stands as high as the
// glass is fresh, lies level however the glass is held and swings after every move; its face is on the tea. The spoon
// stands in it, two lumps of sugar are its hands, and it steams.

import type { Stage } from "../../baykus/stage";
import { tea as flat, teaLine } from "../../baykus/wares";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { ball, block, join, meet, ring, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const GLASS: Stuff = { skin: 0, size: 1, depth: 0, gloss: 1, clear: 0.95 };
/** Tea has some light of its own: it is looked through, against the day. */
const TEA: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.5, glows: 0.3 };
const CHINA: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.8 };
const STEEL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.95 };
const SUGAR: Stuff = { skin: 1, size: 1.6, depth: 0.25, gloss: 0.12 };
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smooth = (v: number): number => soft(v, 0, 1);

// ── The glass ────────────────────────────────────────────────────────────────

/** How wide the glass is, half of it, from the lip down: wide at the lip, thin at the waist, round at the belly, on a small foot. */
const PROFILE: readonly (readonly [y: number, r: number])[] = [
  [-36, 30], [-32, 29.2], [-24, 26.4], [-14, 22.9], [-6, 21.3], [0, 21.5], [7, 24.2], [14, 28], [20, 30.3], [26, 30.2], [31, 26.8], [34.6, 21], [37, 16],
];
function wide(y: number): number {
  const p = PROFILE;
  if (y <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (y <= p[i][0]) { const u = (y - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u * u * (3 - 2 * u); }
  }
  return p[p.length - 1][1];
}
const [LIP, FOOT, BED] = [-36, 37.2, 32.4];
/**
 * The glass, or what is in it: as wide as the glass less `inset`, from `top` down to `bottom`. Reckoned from its width
 * at each height and not from a line round it, which is many times the work for a shape that is cast three times.
 */
const tulip = (inset: number, top: number, bottom: number): Solid => (x, y, z) =>
  Math.max((Math.hypot(x, z) - wide(y) + inset) * 0.8, top - y, y - bottom);
const outside = tulip(0, LIP, FOOT);
/** All that the glass holds, to its lip: the face is set on this. */
const inside = tulip(1.7, LIP - 3, BED);
// One looks into it from above: it has no lid of glass.
const open: Solid = (x, y, z) => Math.max(Math.hypot(x, z) - 28.4, y - LIP - 1.2, LIP - 6 - y);
const glass: Part = {
  on: "head",
  form: { solid: outside, under: open, from: [-33.5, -39.5, -33.5], to: [33.5, 40.5, 33.5], fine: 2.9, paint: fading(LIP, FOOT, "#FFFFFF", "#DCEBFA") },
  stuff: GLASS,
};
// Its lip is round and bright: what a light ground would swallow.
const lip: Part = {
  on: "head",
  form: { solid: ring([0, LIP + 0.5, 0], 29.3, 1.15), from: [-33.5, -39.5, -33.5], to: [33.5, -32.5, 33.5], fine: 1.15, paint: plain("#FFFFFF") },
  stuff: { ...GLASS, clear: 0.45 },
};

/** How far the tea leans in the glass (rad): it lies level however the glass is held, and swings after every move. */
const leans = ({ g, roll, lean }: Pose): number => clamp(g.slosh - roll - lean, -0.62, 0.62);
const liquid: Part = {
  on: "head",
  form: {
    solid: tulip(1.7, -33, BED), from: [-31.5, -36, -31.5], to: [31.5, 35.5, 31.5], fine: 2.8,
    paint: (() => {
      const [top, mid, low, deep, thin] = [rgb("#F5822F"), rgb("#E0531E"), rgb("#B82C12"), rgb("#8A1A0D"), rgb("#FFB24A")];
      return (_x, y, _z, _nx, _ny, nz) => {
        const c = y < -8 ? mixed(top, mid, soft(y, -30, -8)) : y < 14 ? mixed(mid, low, soft(y, -8, 14)) : mixed(low, deep, soft(y, 14, BED));
        // Brightest where one looks through little of it: at its sides.
        return mixed(c, thin, 0.55 * (1 - Math.abs(nz)) ** 2.5);
      };
    })(),
  },
  stuff: TEA,
  upTo: (p) => { const a = leans(p); return [Math.sin(a), -Math.cos(a), 0, -teaLine(p.g) * Math.cos(a)]; },
};
// Its surface: a disc that is moved to where the tea stands, and made as wide as the glass is there.
const surface: Part = {
  on: "head",
  form: {
    solid: ball([0, 0, 0], 10, 0.9, 10), from: [-13.5, -4, -13.5], to: [13.5, 4, 13.5], fine: 1.1,
    paint: (() => {
      const [dark, bright, ring] = [rgb("#C23A16"), rgb("#FF9A48"), rgb("#FFD9A8")];
      return (x, _y, z) => { const far = Math.hypot(x, z); return mixed(mixed(dark, bright, soft(z, -9, 9)), ring, 0.8 * soft(far, 8, 9.4)); };
    })(),
  },
  stuff: { ...TEA, gloss: 0.9 },
  moves: (p) => {
    const [a, y] = [leans(p), teaLine(p.g)];
    const r = (wide(y) - 2.1) / 10;
    return { at: [0, y, 0], turn: [0, 0, a], about: [0, 0, 0], size: [r / Math.cos(a), 1, r] };
  },
};

// ── What it is served with ───────────────────────────────────────────────────

const saucer: Part = {
  on: "body",
  form: {
    // A shallow bowl from below, a well with a rim from above.
    solid: meet(1.6, ball([0, 38.6, 0], 46, 12.4, 46), (x, y, z) => { const far = Math.hypot(x, z); return 38.7 - 1.1 * soft(far, 19, 27) + 1.4 * soft(far, 36, 46) - y; }),
    from: [-49, 34, -49], to: [49, 54.5, 49], fine: 2.3,
    paint: (() => {
      const [white, shade, red, gold] = [rgb(C.bodyTop), rgb(C.bodyBottom), rgb(C.mark), rgb("#D9A441")];
      return (x, y, z, _nx, ny) => {
        const far = Math.hypot(x, z);
        const base = mixed(white, shade, soft(y, 38, 51));
        if (ny > -0.3) return base;
        // Its two lines, and the well the glass stands in.
        const line = mixed(mixed(base, gold, 0.8 * (1 - soft(Math.abs(far - 35.4), 0.3, 1.5))), red, 1 - soft(Math.abs(far - 39.6), 0.6, 1.9));
        return mixed(line, rgb("#C5CEDD"), 0.5 * (1 - soft(far, 14, 21)));
      };
    })(),
  },
  stuff: CHINA,
};

/** What a trick does with it (`Stage.own`): below nought its spoon goes round. */
const stirs = (g: Stage): number => clamp((-g.own - 0.4) / 0.6, 0, 1);
/** How much it steams: not at all when it is cold, more when it is fresh, stroked or startled. */
const steams = (g: Stage): number =>
  clamp(1.25 * smooth((g.vigor - 0.3) / 0.45) + 0.6 * g.blush + 0.5 * g.puff + Math.max(0, g.own) - 1.2 * g.asleep - g.hush, 0, 1);

/** A spoon from its bowl to the end of its handle, which is flat and wide, to be taken hold of. */
function spoonOf(bowl: V3, end: V3, flat2: V3): Solid {
  const at = (u: number): V3 => [bowl[0] + (end[0] - bowl[0]) * u, bowl[1] + (end[1] - bowl[1]) * u, bowl[2] + (end[2] - bowl[2]) * u];
  const [a, b] = [at(0.08), at(0.97)];
  return join(1.2, ball(bowl, flat2[0], flat2[1], flat2[2]), rope([[a[0], a[1], a[2], 1.25], [b[0], b[1], b[2], 1.35]], 1), ball(end, flat2[0] * 0.62, flat2[1] * 0.62, flat2[2] * 0.62));
}
const silver: Paint = (() => { const [light, dark] = [rgb("#F4F7FB"), rgb("#9AA9BE")]; return (_x, _y, _z, _nx, ny) => mixed(light, dark, soft(ny, -0.2, 0.9)); })();
/** Where the spoon lies on the lip when it stands in the glass. */
const REST: V3 = [13.4, -37, 4.6];
// Standing in the glass: its bowl low on the far side, its handle over the lip on the near one.
const spoon: Part = {
  on: "head",
  form: { solid: spoonOf([-7.6, 21.6, -6], [21.6, -52.6, 8.6], [4.2, 5.8, 2.6]), from: [-15, -59, -12], to: [28, 31, 15], fine: 1.2, paint: silver },
  stuff: STEEL,
  shows: ({ g }) => 1 - g.asleep,
  moves: ({ g }) => {
    const [stir, hush] = [stirs(g), smooth(g.hush)];
    const sway = 0.05 * g.lag + 0.04 * (g.twitch(1) + g.twitch(-1)) + 0.3 * g.quiver;
    // Stirring, it goes all the way round, and round again. Across the glass: no more for me.
    const about: V3 = [REST[0] * hush, 21 + (REST[1] - 21) * hush, REST[2] * hush];
    return { at: [-9 * hush, -1.6 * hush - 3 * g.up + 4 * g.down * (1 - hush), 0], turn: [0, g.t * 7.4 * stir, sway * (1 - hush) + 1.19 * hush], about };
  },
};
// Asleep, its spoon lies beside it.
const laid: Part = {
  on: "body",
  form: { solid: spoonOf([-9, 36.6, 31], [-34, 37.4, 17], [5.4, 1.6, 3.6]), from: [-42, 32, 10], to: [0, 41.5, 39], fine: 1.2, paint: silver },
  stuff: STEEL,
  shows: ({ g }) => g.asleep,
};

/** Where a lump is on its limb: on the saucer while it rests. */
const LUMP: V3 = [0, 12.2, 1];
// Its hands are the two lumps of sugar it was served with.
const lump: Part = {
  on: "limb", both: true,
  form: { solid: block(LUMP, 4.8, 4.3, 4.3, 0.9), from: [-8.5, 4.5, -7], to: [8.5, 20, 9], fine: 1.3, paint: fading(7, 17, "#FFFFFF", "#DDE4EE") },
  stuff: SUGAR,
};

// Wisps over the glass: they sway, and are gone before they are high.
const wisp = (x: number, z: number, curl: number): Solid =>
  rope([[x, -41, z, 1.5], [x + curl, -47, z, 1.8], [x - 0.4 * curl, -53, z, 1.6], [x - curl, -59, z, 1.2], [x + 0.2 * curl, -65, z, 0.6]], 2);
const steam: Part = {
  on: "head", root: [0, -40, 0],
  form: { solid: join(0, wisp(-12, -2, 2.4), wisp(-1, 3, -2.6), wisp(10, -3, 2.2)), from: [-19, -69.5, -9], to: [17.5, -36, 9.5], fine: 1.4, paint: plain("#FFFFFF"), gives: (_x, y) => soft(-y, 40, 66) },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1, clear: 0.86, fades: [-38, -66] },
  loose: [0.7, 0.3],
  shows: ({ g }) => 0.7 * steams(g),
  bend: ({ g }) => [0, 0, 0.16 * g.live * Math.sin(g.t * 0.9)],
  // It steams straight up, however the glass leans.
  moves: ({ g, roll, lean }) => ({ at: [0, -2.4 * g.live * (0.5 + 0.5 * Math.sin(g.t * 0.63)), 0], turn: [0, 0, -roll - lean], size: [1, 1 + 0.1 * g.live * Math.sin(g.t * 0.63), 1], about: [0, LIP, 0] }),
};

// The lid that keeps it warm comes down on it when it sleeps: a small saucer, upside down.
const lid: Part = {
  on: "head",
  form: {
    solid: join(1.5, meet(1.2, ball([0, -35.4, 0], 34.4, 11.2, 34.4), (_x, y) => y + 34.6), ball([0, -48.6, 0], 4.6, 3.6, 4.6)),
    from: [-37.5, -55.5, -37.5], to: [37.5, -31, 37.5], fine: 2.2,
    paint: (() => { const [white, shade, red] = [rgb("#FFFFFF"), rgb("#D6DCE7"), rgb(C.mark)]; return (_x, y) => mixed(mixed(white, shade, soft(y, -50, -35)), red, 1 - soft(Math.abs(y + 38.4), 0.5, 1.7)); })(),
  },
  stuff: CHINA,
  shows: ({ g }) => smooth(g.asleep * 1.4),
  moves: ({ g }) => ({ at: [0, -18 * (1 - smooth(g.asleep)), 0] }),
};

const LID = rgb(C.lid ?? "#D04A22");

export const tea: Figure = {
  parts: [liquid, surface, saucer, spoon, laid, lump, lid, steam, glass, lip],
  head: inside,
  eye: {
    x: 11.6, y: 14.6, r: 8.8, sunk: 0.02, ahead: 0.12, flat: 0.7,
    iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: LID, face: LID, line: rgb(C.line),
  },
  mouth: { y: 26.4, wide: 4.2, tall: 4.4, thick: 0.8, curl: 2, two: 0, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb("#E8708A") },
  cheeks: { x: 21.6, y: 21.6, r: 4.2, color: rgb(C.blush) },
  // What is tied round it is tied round its waist.
  collar: { y: -2.6, r: 22.4, deep: 1, thick: 2 },
  // It tilts on its foot, not about its middle: the saucer stays under it.
  neck: FOOT - 1,
  shoulder: [31, 21.4, 9],
  hand: LUMP,
  foot: [0, 0, 0],
  headBall: [0, 4, 0, 27],
  bodyBall: [0, 46, 0, 30],
};
