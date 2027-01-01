// The astronaut, in the round: a helmet with a window of real glass and a face in the dark behind it, a soft white
// suit, a pack on its back, and next to no weight.

import { astronaut as flat } from "../../baykus/figures";
import { sym, type Stage } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, block, blown, both, cut, front, hollow, join, limb, meet, ring, rope, swell, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { curveOf, drum, fore, hoop, slab } from "./common";

const C = flat.colors;
/** The cloth of its suit: soft, and dull. */
const CLOTH: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.1 };
/** What is hard on it: its helmet, its pack. */
const SHELL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.5 };
const RUBBER: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.26 };
const GLASS: Stuff = { skin: 0, size: 1, depth: 0, gloss: 1, clear: 0.9 };

const [warm, steel, dusk, pale] = [rgb(C.mark), rgb(C.feet), rgb(C.crease), rgb(C.belly)];

// ── Helmet ───────────────────────────────────────────────────────────────────

/** Its middle. It is as deep as it is high: what turns in it about its ears keeps its distance. */
const AT: V3 = [0, -16, 0];
const dome = ball(AT, 42.4, 34.4, 34.4);
const OPEN = field(sym([0, -38.8], [14.6, -38.2], [26.6, -32], [33, -20.4], [32.8, -5.4], [26.2, 5], [13.4, 10.2], [0, 10.8]), 0.8);
/** The dark it looks out of: what is behind the window, a hand's breadth in. */
const dark = ball(AT, 36, 28, 28);
// Its wall comes down to the dark in a cove: a corner there would show every step of the grid.
const well = meet(4.5, fore(OPEN), (x, y, z) => -dark(x, y, z));
const shell = cut(1.6, dome, well);

const shellPaint: Paint = (() => {
  const white = fading(-50, 20, C.headTop, C.headBottom);
  const night = fading(-36, 10, "#0E1434", "#33458C");
  return (x, y, z, nx, ny, nz) => {
    // In the window it is dark, down the wall as well: that is under the ring.
    return z < 0 || OPEN(x, y) > 0.8 || dome(x, y, z) > -1.4 ? white(x, y, z, nx, ny, nz) : night(x, y, z, nx, ny, nz);
  };
})();

// The ring the glass sits in: a tube along the window's edge, as the helmet is round there, and a little over the edge.
// The lights inside the helmet are in it: it takes the colour of what goes on.
const EDGE = sym([0, -39.2], [14.75, -38.6], [27, -32.3], [33.4, -20.55], [33.2, -5.3], [26.5, 5.3], [13.55, 10.6], [0, 11.2]);
const seam = hoop(curveOf(EDGE, 5).map(([x, y]): V3 => [x, y, 34.4 * Math.sqrt(Math.max(0, 1 - (x / 42.4) ** 2 - ((y + 16) / 34.4) ** 2))]), 0);
/** Wider than it is high: it lies on the helmet, and throws hardly a shadow on it. */
const gasket: Solid = (x, y, z) => {
  const [far, high] = [seam(x, y, z), dome(x, y, z)];
  return Math.hypot(Math.sqrt(Math.max(far * far - high * high, 0)), 1.4 * high) - 2.7;
};
const CALM = "#DCE6FF";
const rim: Part = {
  on: "head",
  form: { solid: gasket, under: shell, from: [-40, -46, 6], to: [40, 18, 40], fine: 1.8, paint: fading(-40, 13, "#C5CEE6", "#8A96BE") },
  stuff: { ...SHELL, glows: 0.3 },
  tint: ({ g, tint }) => [tint[0], tint[1], tint[2], g.glow.color === CALM ? 0 : 0.85 * soft(g.glow.a, 0.3, 0.7)],
};

// The stripe over its crown and down its back, and a cap over each ear.
const stripe: Solid = (x, y, z) => {
  // Round its crown: from over the window in front to the nape behind.
  const [a, b, c] = [Math.abs(x) - 5.7 + 1, Math.abs(dome(x, y, z) + 1.5) - 2.6 + 1, (z > 0 ? y + 40.5 : y - 8) + 1];
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 1;
};
const caps = both(join(1.2, drum(41.4, -14, 2.5, 7.6, 1.8), ball([43.6, -14, 0], 2.8, 3.3, 3.3)));
const trim: Part = {
  on: "head",
  form: {
    solid: join(0, stripe, caps), under: dome, from: [-50, -55, -39], to: [50, 12.5, 29], fine: 1.8,
    paint: (() => {
      const grey = fading(-22, -6, "#C5CEE6", "#8A96BE");
      return (x, y, z, nx, ny, nz) => (Math.abs(x) < 20 ? warm : mixed(grey(x, y, z, nx, ny, nz), warm, soft(Math.hypot(y + 14, z), 4.4, 3) * soft(Math.abs(x), 43, 44)));
    })(),
  },
  stuff: SHELL,
};

// The sun shade: gold under the crown, drawn down over its brow when it is low, and over its eyes for a nap.
const SHADE: readonly [number, number, number] = [39.4, 31.5, 31.5];
/** How far round its ears the edge of the shade stands above the middle when it is all the way up (rad). */
const UP = Math.asin(23.5 / SHADE[1]);
// It lies on the dark and goes down into it: what is in there is left out, and its lower edge is whole.
const shadeSolid = meet(1.6, meet(1.2, meet(2.6, hollow(ball(AT, ...SHADE), 6), (x, y) => (y + 39.5 - 0.0124 * x * x) / 1.3), (_x, y, z) => 0.292 * (y + 16) - 0.956 * z), (x) => Math.abs(x) - 35.5);
/** Where the middle of its edge is wanted, as high as the flat one has it. */
const shadeAt = (g: Stage): number => -39 + 5.4 * (1 - g.up) + 10 * g.down * (1 - g.asleep) + (g.alone ? 10 : 23.5) * g.asleep;
const shade: Part = {
  on: "head",
  form: {
    solid: shadeSolid, under: dark, from: [-39, -51, -13], to: [39, -17, 25], fine: 1.8,
    paint: (() => {
      const gold = fading(-48, -24, "#FFAE45", "#FF8A4A");
      const edge = rgb("#FFD9A0");
      return (x, y, z, nx, ny, nz) => mixed(gold(x, y, z, nx, ny, nz), edge, 0.7 * soft(y + 39.5 - 0.0124 * x * x, -5, -1));
    })(),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.7, clear: 0.24, glows: 0.3 },
  moves: ({ g }) => ({ turn: [UP + Math.asin(Math.max(-1, Math.min(1, (shadeAt(g) + 16) / SHADE[1]))), 0, 0], about: AT }),
};

const pane: Part = {
  on: "head",
  // One skin of glass: a plug that fills the window and reaches under its ring, of which only what lies in the open is kept.
  form: {
    solid: meet(1.2, dome, fore((x, y) => OPEN(x, y) - 1.6)), under: join(0, rim.form.solid, shell),
    from: [-39, -45, 5], to: [39, 17, 38], fine: 2.4, paint: plain("#E4EEFF"),
  },
  stuff: GLASS,
};

// Freckles like a constellation: small lights on the dark, to either side.
const SPECKS = [[19.6, -1.4, 0.9], [23.4, -4.4, 1.2], [27, -2, 0.8], [24.8, 1.2, 0.9]] as const;
const freckles: Part = {
  on: "head", both: true,
  form: {
    solid: join(0, ...SPECKS.map(([x, y, r]) => ball([x, y, front(shell, x, y) + 0.1], r + 0.45))), from: [15, -9.5, 7], to: [32, 6, 24], fine: 0.7,
    paint: plain("#E3EBFF"),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.6, glows: 0.75 },
  shows: ({ g }) => 0.6 + 0.4 * g.happy,
};

// ── Suit ─────────────────────────────────────────────────────────────────────

// It begins below the window: nothing of it may come up into the dark behind the glass, however the head nods.
const trunk = blown(profile([15, 19], [16.4, 23.6], [19, 26.8], [23, 28.4], [28, 28.9], [33, 28.8], [38, 27.6], [42.4, 24.4], [45.6, 19], [47.4, 11], [47.6, 6]), 15, 47.6, 0.8, 2.15, (y) => 1.2 * soft(y, 10, 30));
// A suit that is blown up from inside folds where it bends: once round its hips, lower in front.
const body = swell(trunk, (x, y, z) => -1.9 * Math.exp(-(((y - 37 - 3.4 * (1 - Math.min(1, (x / 27) ** 2)) * soft(z, -8, 8)) / 1.8) ** 2)));

// What it breathes by: a box with two knobs, a hose to the pack; and the badge of where it flew.
const BOX: V3 = [0, 28, 23.6];
const box = block(BOX, 11, 5.8, 3.4, 2.6);
const knobs = join(0, ball([-5.6, 28, 27.4], 2.5, 2.5, 1.8), ball([0.9, 28, 27.4], 2.5, 2.5, 1.8));
// The hose goes in under its arm.
const hose = swell(
  rope([[-10.4, 29.4, 23, 2.2], [-17.5, 33.6, 20, 2.2], [-23.6, 32.4, 13, 2.2], [-26.8, 27.4, 6.5, 2.2], [-27.4, 22.5, 1.5, 2.2]], 1.5),
  (x, _y, z) => 0.4 * Math.cos(Math.atan2(x, z) * 42),
);
const BADGE = slab(19.6, 21.6, 4.7, 4.7, 4.6);
const badge = sheet(body, BADGE, 1.5);
const chest: Part = {
  on: "body",
  form: {
    solid: join(0, join(1.2, box, knobs, hose), badge), under: body, from: [-33.5, 12.5, -4], to: [29.5, 40, 32.5], fine: 1.2,
    paint: (() => {
      const blue = rgb("#4E8DF5");
      return (x, y, z) => {
        if (hose(x, y, z) < 0.5 && box(x, y, z) > 0.6) return mixed(dusk, pale, 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * 42));
        if (x > 13) return mixed(warm, rgb(C.light), soft(Math.hypot(x - 19.6, y - 21.6), 2.5, 1.5));
        return knobs(x, y, z) < 0.35 ? (x < -2.4 ? warm : blue) : pale;
      };
    })(),
  },
  stuff: SHELL,
};

const GREEN: Rgb = rgb("#8FF0C4");
/** Its heart, faster in danger: between two beats it is 0. */
const pulse = (g: Stage): number => Math.max(0, Math.sin(g.t * 3.4) + (Math.sin(g.t * 6) - Math.sin(g.t * 3.4)) * g.danger);
const heart: Part = {
  on: "body",
  form: { solid: block([6.9, 28, 27.1], 2.4, 3.1, 0.9, 0.8), from: [2.5, 23, 24], to: [11.5, 33, 30], fine: 1, paint: plain("#1B2352") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.8, glows: 0.8 },
  // A heart beats in there.
  tint: ({ g }) => [...GREEN, 0.25 + 0.75 * (g.still ? 0.4 : pulse(g) ** 6)],
};

// The ring the helmet is locked on by.
const LOCK = { y: 16.6, r: 26.6, deep: 0.84 };
const yoke = ring([0, LOCK.y, 0], LOCK.r, 2.8, "y", 2.5);
const lock: Part = {
  on: "body",
  form: {
    solid: (x, y, z) => yoke(x, y, z / LOCK.deep) * LOCK.deep, under: body, from: [-33, 10.5, -29], to: [33, 22.5, 29], fine: 2.2,
    paint: fading(13, 20, "#8E9BC6", C.feet),
  },
  stuff: SHELL,
  moves: ({ headDy }) => ({ at: [0, 0.4 * headDy, 0] }),
};

// The pack: as wide as its shoulders, and hollowed where the helmet turns over it.
const room = ball(AT, 46.5);
const case0 = cut(2.5, block([0, 21.5, -26], 37.5, 18.5, 9.6, 6.5), room);
const tanks = join(0, ...[-1, 1].map((k) => limb([k * 15, 17, -34.6], [k * 15, 34, -34.6], 6.4)));
const plate = block([0, 35, -35.4], 9, 3, 1.6, 1.5);
const bars = both(block([37, 21, -26], 2.2, 6, 3.6, 1.6));
const studs = both(ball([36.8, 10, -26], 2.5));
const pack: Part = {
  on: "body",
  form: {
    solid: join(1.3, case0, tanks, plate, bars, studs), from: [-42.5, 0, -44.5], to: [42.5, 43.5, -13], fine: 2.5,
    paint: (() => {
      const base = fading(2, 40, C.feet, C.belly);
      const tank = fading(12, 40, "#F4F6FD", "#C9D2E8");
      return (x, y, z, nx, ny, nz) => {
        if (studs(x, y, z) < 0.4) return warm;
        if (z < -36.2 && Math.abs(Math.abs(x) - 15) < 7) return Math.abs(y - 21) < 2.2 ? warm : tank(x, y, z, nx, ny, nz);
        return plate(x, y, z) < 0.4 || bars(x, y, z) < 0.4 ? dusk : base(x, y, z, nx, ny, nz);
      };
    })(),
  },
  stuff: SHELL,
  // It trails the body on a hop.
  moves: ({ g }) => ({ at: [0, 1.6 * g.lag, 0] }),
};

// An arm: a sleeve that folds at the elbow, the stripe round it, and a glove. Made for your right.
const sleeve = join(1.3, limb([0, 0, 0], [1.3, 9.2, 0.4], 6.9, 7.3), limb([1.6, 11.8, 0.6], [2.3, 18.4, 1.3], 7.1, 6.3));
const band = ring([0.7, 5.2, 0.2], 6.3, 2);
const wrist = ring([2.4, 20.6, 1.5], 5.1, 1.9);
const glove = join(1.6, ball([2.5, 25, 2.2], 6, 5.6, 5.8), ball([-2.6, 24.4, 3.4], 2.7, 3.6, 2.8));
const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0],
  form: {
    solid: join(1, sleeve, band, wrist, glove), from: [-10.5, -10.5, -10.5], to: [12.5, 34, 12], fine: 1.4,
    paint: (() => {
      const cloth = fading(-4, 20, C.wing, "#E3E9F8");
      return (x, y, z, nx, ny, nz) => (wrist(x, y, z) < 0.35 ? dusk : y > 21.6 ? steel : mixed(cloth(x, y, z, nx, ny, nz), warm, soft(band(x, y, z), 0.9, 0.1)));
    })(),
    gives: (_x, y) => Math.max(0, y / 29) ** 1.3,
  },
  stuff: CLOTH,
  // With next to no weight they are long in coming to rest.
  loose: [1.7, 0.16],
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.2 * g.lag - 0.3 * a.fore, 0, 0.18 * Math.min(1, a.raise) + 0.3 * a.wave]; },
};

// A moon boot: thick, with the stripe round its top and a sole to stand on dust with.
const tread = block([0, -1.6, 0.8], 10, 1.6, 11.4, 1.5);
const upper = join(2.6, block([0, -6.6, -0.2], 9.2, 4.6, 9.8, 4.4), ball([0, -6, 5], 8.8, 5.6, 7.6));
const boot: Part = {
  on: "foot", both: true,
  form: {
    solid: join(1.3, tread, upper, limb([0, -9, -3], [0, -15, -6], 6, 5.6)), from: [-13.5, -24, -15], to: [13.5, 3, 16.5], fine: 1.5,
    // The stripe round its top has a soft edge: on so round a thing a sharp one would be ragged.
    paint: (x, y, z, _nx, ny) => (ny > 0.55 ? mixed(dusk, steel, 0.7 * soft(Math.cos(z * 1.1), -0.2, 0.2)) : tread(x, y, z) < 0.35 ? dusk : mixed(rgb(C.light), warm, soft(Math.abs(y + 8.8), 2.5, 1.3))),
  },
  stuff: RUBBER,
};

const NIGHT: Rgb = rgb("#1D2759");

export const astronaut: Figure = {
  parts: [
    { on: "head", form: { solid: shell, under: trim.form.solid, from: [-46, -54, -38], to: [46, 22, 38], fine: 3.2, paint: shellPaint }, stuff: SHELL },
    rim, trim, freckles, shade, pane,
    { on: "body", form: { solid: body, under: join(0, box, badge), from: [-33, 11.5, -27], to: [33, 51, 29], fine: 2.6, paint: fading(12, 48, C.bodyBottom, C.bodyTop) }, stuff: CLOTH },
    chest, heart, lock, pack, arm, boot,
  ],
  head: shell,
  eye: {
    x: 14.2, y: -16, r: 9.6, sunk: 0.14, ahead: 0.5,
    iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: NIGHT, face: rgb("#27336C"), line: rgb(C.lash ?? C.line),
  },
  // What it smiles with is light in the dark.
  mouth: { y: -1.2, wide: 4.6, tall: 5, thick: 0.72, curl: 2.2, two: 0, line: rgb(C.nose), inside: rgb("#B3C1EC"), tongue: rgb(C.tongue) },
  cheeks: { x: 23.5, y: -5, r: 5.2, color: rgb(C.blush) },
  collar: { y: LOCK.y, r: LOCK.r + 0.5, deep: LOCK.deep, thick: 2.8 },
  shoulder: [26, 15.4, 0],
  foot: [11.4, 0, 12.5],
  headBall: [0, -16, 0, 36],
  bodyBall: [0, 28, 0, 24],
};
