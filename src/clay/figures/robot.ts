// The robot, in the round: an old workshop hand of enamel and copper, with a screen of dark glass for a face.

import { robot as flat } from "../../baykus/figures";
import { sym, type Stage } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { field, sheet, type Field } from "../relief";
import { ball, block, cut, join, limb, meet, ring, rope, swell, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const ENAMEL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.44 };
const COPPER: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.66 };
const STEEL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.5 };
/** The glass of its screen: what is shown on it shines through. */
const SCREEN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.96 };
/** A lamp: its glass is dark, and what burns in it is its `tint`. */
const LAMP: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.9, glows: 0.78 };

const [copper, worn, steel, dark] = [rgb(C.mark), rgb(C.inner), rgb(C.feet), rgb(C.crease)];
const BLACK: Rgb = rgb("#0B161C");

// ── Head ─────────────────────────────────────────────────────────────────────

// A box with round edges, its front a little domed, as the glass of an old set is.
const shell = meet(5, block([0, -15.4, 0], 40, 27, 31, 11.5), ball([0, -15.4, -64], 95));
const PLATE = field(sym([0, -35], [17, -35.4], [28, -33.6], [31.6, -26], [31.4, -11], [29.8, 0.4], [24, 6.2], [12, 7.6], [0, 7.8]), 0.8);
const GLASS = field(sym([0, -31.2], [15.4, -31.5], [24.6, -30], [27.8, -23.6], [27.6, -10.6], [26.2, -1], [21.2, 3.8], [11, 4.9], [0, 5]), 0.8);
/** The frame the glass sits in: the plate, less the glass. */
const FRAME: Field = (x, y) => Math.max(PLATE(x, y), -GLASS(x, y) - 0.5);

const frame: Part = {
  on: "head",
  form: { solid: sheet(shell, FRAME, 2.1), under: shell, from: [-36, -40, 12], to: [36, 12, 37], fine: 1.35, paint: fading(-35, 8, C.light, "#E6D6B8") },
  stuff: { ...ENAMEL, gloss: 0.3 },
};
const glass: Part = {
  on: "head",
  form: { solid: sheet(shell, GLASS, 0.9), under: shell, from: [-32, -36, 14], to: [32, 9, 36], fine: 1.7, paint: fading(-32, 6, "#0A1419", "#14262E") },
  stuff: SCREEN,
};
const head = join(0, shell, glass.form.solid, frame.form.solid);

const headPaint: Paint = (() => {
  const base = fading(-44, 12, C.headTop, C.headBottom);
  // Where the enamel has gone: corners that have met a door or two.
  const bare = join(3, ball([40, 9, 30], 10, 9, 11), ball([-40, -41, 28], 9, 8, 12), ball([-41, 2, -26], 6, 7, 9), ball([37, -42, -30], 9, 6, 9));
  return (x, y, z, nx, ny, nz) => {
    const k = soft(-bare(x, y, z), -1.2, 1.2);
    const c = base(x, y, z, nx, ny, nz);
    // A dark line round the bare metal, as rust keeps.
    return k > 0 ? mixed(mixed(c, worn, Math.min(1, 2.4 * k)), copper, soft(k, 0.45, 0.8)) : c;
  };
})();

/** A drum that lies on its side (its axis is x), with a rim to take hold of. */
function drum(cx: number, cy: number, half: number, r: number, round = 1.6, teeth = 0): Solid {
  return (x, y, z) => {
    const grip = teeth ? 0.45 * Math.cos(teeth * Math.atan2(y - cy, z)) : 0;
    const [a, b] = [Math.hypot(y - cy, z) - r - grip + round, Math.abs(x - cx) - half + round];
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
  };
}

// Dials for ears: they turn when it pricks them up.
const DIAL: V3 = [42, -13, 0];
const dial: Part = {
  on: "head", both: true, root: DIAL,
  form: {
    solid: join(0.8, drum(DIAL[0], DIAL[1], 4.6, 8.7, 1.7, 10), block([46.4, -13, 0], 1.7, 6.6, 2, 1.1)), from: [34, -26, -13], to: [52, 0, 13], fine: 1.25,
    paint: (x, y, z) => mixed(mixed(copper, worn, 0.55 * soft(x, 44.6, 45.6) * soft(Math.hypot(y + 13, z), 7.4, 5.6)), rgb(C.light), Math.abs(z) < 1.6 && x > 46.6 ? 0.9 : 0),
  },
  stuff: COPPER,
  moves: ({ g }, side) => ({ turn: [1.5 * g.up - 0.8 * g.down + 2.2 * g.twitch(side) + 3 * g.quiver, 0, 0], size: [1 + 0.16 * g.up, 1, 1], about: [38, -13, 0] }),
};

// The antenna: a spring at its foot, a rod that bends after every move, and a lamp.
const MAST: V3 = [-19, -42, 0];
const LAMP_AT: V3 = [-19.6, -60, 0];
/** How far its tip leans (rad, + to your right), and how long it makes itself. */
const leans = (g: Stage): number => -(0.12 - 0.9 * g.lag - 1.6 * g.quiver - 0.9 * g.flick + 0.95 * g.down - 0.1 * g.up + (g.alone ? 0 : 0.5 * g.happy));
const reaches = (g: Stage) => ({ size: [1, 1 + 0.3 * g.up - 0.1 * g.down, 1] as const, about: MAST });
const along = (y: number): number => Math.min(1, Math.max(0, (MAST[1] - 1.5 - y) / 13)) ** 1.5;
const mast: Part = {
  on: "head", root: [MAST[0], MAST[1] - 1.5, 0],
  form: {
    solid: join(0.7,
      ball([-19, -42.6, 0], 5.4, 2.9, 5.4),
      swell(limb([-19, -43.6, 0], [-19, -48.6, 0], 1.7), (_x, y) => 0.55 * Math.cos((y + 43.6) * 2.6)),
      rope([[-19, -48.4, 0, 1.3], [-19.2, -53, 0, 1.2], [-19.6, -57.4, 0, 1.2]]),
    ),
    from: [-28, -62, -9], to: [-10, -37, 9], fine: 0.95,
    paint: (_x, y) => (y > -44.4 ? copper : mixed(dark, steel, y > -48.8 ? 0.5 + 0.5 * Math.cos((y + 43.6) * 2.6) : 0.72)),
    gives: (_x, y) => along(y),
  },
  stuff: STEEL,
  bend: ({ g }) => [0.5 * g.lag, 0, leans(g)],
  moves: ({ g }) => reaches(g),
};

/** What its lamps burn in: the colour of what goes on, or its own. */
const OWN = rgb(C.iris);
const CALM = "#DCE6FF";
const burns = ({ g, tint }: Pose): Rgb => (g.glow.color === CALM || g.asleep > 0.5 ? OWN : [tint[0], tint[1], tint[2]]);
const strong = (g: Stage): number => (g.glow.color === CALM ? 0 : Math.min(1, g.glow.a * 1.6));
const lampGlass: Paint = plain("#17222A");

const lamp: Part = {
  on: "head", root: [MAST[0], MAST[1] - 1.5, 0],
  form: { solid: ball(LAMP_AT, 4.9), from: [-28, -68, -8], to: [-11, -52, 8], fine: 1.2, paint: lampGlass, gives: () => 1 },
  stuff: LAMP,
  bend: ({ g }) => [0.5 * g.lag, 0, leans(g)],
  moves: ({ g }) => reaches(g),
  // It always burns, low while it sleeps.
  tint: (p) => [...burns(p), (0.84 + 0.16 * strong(p.g)) * (1 - 0.6 * p.g.asleep)],
};

// ── Body ─────────────────────────────────────────────────────────────────────

const body = meet(4, block([0, 31.2, 0], 29.6, 16.6, 22, 10), ball([0, 31, -60], 83.5));
const CHEST = field(sym([0, 18.6], [11, 18.8], [16.4, 20.6], [17.4, 27], [16, 34], [9.4, 36.8], [0, 37]), 0.7);
const plate = sheet(body, CHEST, 1.5);
/** The grille its voice comes out of: three bars. */
const bars = join(0, ...[29.4, 32, 34.6].map((y) => limb([-(9 - (y - 29.4) * 0.5), y, 23.4], [9 - (y - 29.4) * 0.5, y, 23.4], 0.95)));
const chest: Part = {
  on: "body",
  form: {
    solid: join(0.5, plate, bars), under: body, from: [-21, 15, 12], to: [21, 40.5, 28], fine: 1.15,
    paint: (() => { const base = fading(18, 37, C.belly, "#E4D4B2"); const bar = rgb(C.bellyMark); return (x, y, z, nx, ny, nz) => (bars(x, y, z) < 0.25 ? bar : base(x, y, z, nx, ny, nz)); })(),
  },
  stuff: { ...ENAMEL, gloss: 0.3 },
};

/** How brightly each of its three lights burns: they run while it works, and beat with what goes on. */
function lights(g: Stage, i: number): number {
  const alive = (rest: number, now: number) => rest + (now - rest) * g.live;
  const beat = (rate: number, off = 0) => alive(0.75, 0.5 + 0.5 * Math.sin(g.t * rate - off));
  const idle = i === 0 ? 0.3 + 0.35 * beat(1.3) : 0.08;
  const run = alive(0.35 + 0.3 * i, Math.max(0, 1 - 1.5 * ((((g.t * 1.9 - i / 3) % 1) + 1) % 1)));
  const calm = Math.max(0, 1 - g.working - g.thinking - g.danger - g.approval - g.question - g.finished - g.error - g.asleep - g.listening);
  const flickers = alive(0.06, i === 1 ? (Math.sin(g.t * 23) * Math.sin(g.t * 7.1) > 0.2 ? 0.7 : 0.1) : 0.06);
  return Math.min(1, calm * idle + g.working * (0.12 + run) + g.thinking * (0.2 + 0.8 * beat(3, i * 1.1)) + g.danger * (0.62 + 0.38 * beat(12)) +
    (g.approval + g.question + g.listening) * (0.6 + 0.4 * beat(4.8)) + g.finished + g.error * flickers + g.asleep * (i === 2 ? 0.35 : 0));
}
const bulb = (x: number): Part["form"] => ({ solid: ball([x, 23.6, 22.9], 3.2, 3.2, 2.6), from: [x - 6, 17.6, 18], to: [x + 6, 29.6, 29], fine: 1.1, paint: lampGlass });
const sideLights: Part = { on: "body", both: true, form: bulb(8.8), stuff: LAMP, tint: (p, side) => [...burns(p), lights(p.g, side < 0 ? 0 : 2)] };
const midLight: Part = { on: "body", form: bulb(0), stuff: LAMP, tint: (p) => [...burns(p), lights(p.g, 1)] };

// The neck: the rings of a bellows, and a ring of copper it turns in.
const bellows = join(0.6, limb([0, 6, 0], [0, 18, 0], 9.4), ...[9.4, 12.6, 15.8].map((y) => ring([0, y, 0], 10.4, 1.9)));
const yoke = ring([0, 14.6, 0], 15.6, 2.1, "y", 1.8);
const neck: Part = {
  on: "body",
  form: {
    solid: join(0.8, bellows, yoke), under: body, from: [-21, 2, -21], to: [21, 21, 21], fine: 1.5,
    paint: (x, y, z) => (yoke(x, y, z) < 0.4 ? copper : mixed(dark, steel, 0.5 - 0.5 * Math.cos((y - 9.4) * 1.96))),
  },
  stuff: COPPER,
  // The bellows give as the head goes down.
  moves: ({ headDy }) => ({ size: [1, 1 + 0.03 * headDy, 1], about: [0, 18, 0] }),
};

// An arm: a shoulder of copper, a hose, a cuff of enamel and two fingers. Made for your right.
const joint = ball([0, 0, 0], 5.9);
const hose = swell(limb([0.5, 1, 0], [2.4, 10.4, 0.8], 3), (_x, y) => 0.5 * Math.cos(y * 2.5));
const cuff = cut(0.9, limb([2.5, 10.6, 0.8], [2.8, 22, 2], 4.9, 6.5), (_x, y) => 22.6 - y);
const band = ring([2.8, 19.6, 1.8], 6.2, 1.15);
const fingers = join(0.6,
  rope([[5.6, 21.4, 2, 2.3], [7.8, 25.2, 2.2, 2.2], [7.2, 28.6, 2.4, 1.9], [5, 30.4, 2.5, 1.5]], 1.4),
  rope([[0.2, 21.4, 2, 2.2], [-1.8, 24.8, 2.2, 2], [-1.2, 27.6, 2.4, 1.7], [0.6, 29, 2.5, 1.4]], 1.4),
);
const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0],
  form: {
    solid: join(0.9, joint, hose, cuff, band, fingers), from: [-9, -9, -9], to: [13, 34, 12], fine: 1.3,
    paint: (() => {
      const sleeve = fading(9, 23, C.wing, C.wingTip);
      return (x, y, z, nx, ny, nz) => {
        if (joint(x, y, z) < 0.4 || band(x, y, z) < 0.3) return copper;
        if (y < 10.8 && cuff(x, y, z) > 0.3) return mixed(dark, steel, 0.5 + 0.5 * Math.cos(y * 2.5));
        return y > 22.8 ? steel : sleeve(x, y, z, nx, ny, nz);
      };
    })(),
    gives: (_x, y) => Math.max(0, y / 30) ** 1.3,
  },
  stuff: ENAMEL,
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.24 * g.lag - 0.3 * a.fore, 0, 0.18 * Math.min(1, a.raise) + 0.3 * a.wave]; },
  // The hose gives where the hand has to reach further: up to the lens it polishes.
  moves: ({ g }, side) => ({ size: [1, 1 + (side > 0 ? 0.36 * g.touch : 0), 1] }),
};

const boot: Part = {
  on: "foot", both: true,
  form: {
    solid: join(2.2, block([0, -4.4, 0], 9.2, 4.4, 10, 4), ball([0, -5.6, 4.6], 8.4, 5.6, 7), limb([0, -7, -3], [0, -13, -6], 4.8, 4.4)), from: [-12.5, -17, -13.5], to: [12.5, 2.5, 15],
    fine: 1.6, paint: (_x, y) => mixed(steel, dark, soft(y, -3.2, -1.6)),
  },
  stuff: STEEL,
};

export const robot: Figure = {
  parts: [
    { on: "head", form: { solid: shell, under: join(0, glass.form.solid, frame.form.solid), from: [-44, -46.5, -35], to: [44, 15.5, 35.5], fine: 2.5, paint: headPaint }, stuff: ENAMEL },
    frame, glass, dial, mast, lamp,
    {
      on: "body", form: { solid: body, under: plate, from: [-33.5, 11, -26], to: [33.5, 51.5, 26.5], fine: 2.4, paint: fading(14, 48, C.bodyTop, C.bodyBottom) }, stuff: ENAMEL,
    },
    chest, sideLights, midLight, neck, arm, boot,
  ],
  head,
  eye: {
    x: 14.4, y: -16.4, r: 10.6, sunk: 0.27, ahead: 1, lamp: 0.86,
    iris: OWN, rim: BLACK, pupil: rgb(C.pupil), lid: BLACK, face: BLACK, line: OWN,
  },
  // What it says and smiles with is light on the glass.
  mouth: { y: -1.4, wide: 5.6, tall: 4.6, thick: 0.78, curl: 2.3, two: 0, line: OWN, inside: rgb("#2E9FB4"), tongue: rgb("#BDF4FA") },
  cheeks: { x: 23.6, y: -5.6, r: 4.4, color: rgb(C.blush) },
  collar: { y: 14.4, r: 16, deep: 1, thick: 2.3 },
  shoulder: [29.4, 22, 0],
  foot: [11.8, 0, 13.5],
  headBall: [0, -15, 0, 33],
  bodyBall: [0, 31, 0, 24],
};
