// The lantern, in the round: Nobi's own sign. Its face is on the glass, and behind the glass burns a flame: upright
// however the lantern is held, high when it is startled, a spark when it sleeps, and in the colour of what is going on.

import { lantern as flat } from "../../baykus/things";
import { sym, type Stage } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft } from "../cast";
import type { Figure, Flat, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, join, limb, ring, rope, swell, turned, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

const C = flat.colors;
const ENAMEL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.5 };
const BRASS: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.72 };
/** What burns: it gives all its own light. */
const FIRE: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1 };

const [brass, pale, deep] = [rgb(C.wing), rgb(C.wingTip), rgb(C.mark)];
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// ── The glass, and what burns in it ──────────────────────────────────────────

const DEEP = 0.9;
const globe = blown(profile([-39, 21], [-37.6, 27.4], [-34, 32.4], [-21, 37], [-3, 37.6], [8, 35.6], [13.6, 31.6], [17.6, 23], [18.6, 15]), -39, 18.6, DEEP, 2);
const pane: Part = {
  on: "head",
  form: {
    solid: globe, from: [-41, -42, -37.5], to: [41, 22, 37.5], fine: 3,
    // Warm with the light behind it, and smoky only at the top, where that doesn't reach.
    paint: fading(-40, -8, "#7A3208", "#F0A030"),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 1, clear: 0.72 },
};

/** How high the flame burns: 1 at rest. */
function burns(g: Stage): number {
  const flicker = 1 + g.live * (0.045 * Math.sin(g.t * 1.7) + 0.014 * Math.sin(g.t * 4.7 + 1));
  return clamp(1 + 0.1 * g.up - 0.2 * g.down + 0.12 * g.puff + 0.05 * g.happy - 0.56 * g.asleep + g.own, 0.2, 1.25) * flicker;
}
const WICK: V3 = [0, 17, -2];
// A big flame, wide enough to have a face in front of it, with a lick on each side.
const blaze = join(5,
  rope([[0, 6, -2, 19], [0.5, -7, -2, 15], [2, -19, -2, 8], [3, -29.5, -2, 1.6]], 6),
  rope([[15, 4, -2, 9], [18, -8, -2, 6], [17, -19, -2, 1.5]], 4),
  rope([[-15, 4, -2, 9], [-19, -6, -2, 6], [-20.5, -16, -2, 1.5]], 4),
);
const flame: Part = {
  on: "head", root: WICK,
  form: {
    solid: (x, y, z) => blaze(x / 1.14, y, -2 + (z + 2) / 0.72) * 0.72, from: [-33, -34, -19], to: [33, 28, 15], fine: 2.3,
    paint: (() => {
      const [white, gold, orange] = [rgb("#FFF6CF"), rgb("#FFC23A"), rgb("#FF7A14")];
      return (x, y) => {
        // Its heart is white-hot, low in its middle; its tips are red.
        const far = Math.hypot(x / 23, (y - 6) / 24);
        return far < 0.78 ? mixed(white, gold, soft(far, 0.34, 0.78)) : mixed(gold, orange, soft(far, 0.78, 1.2));
      };
    })(),
    gives: (_x, y) => soft(-y, -12, 28),
  },
  stuff: FIRE, loose: [2.2, 0.25],
  // It takes the colour of what is going on, its heart least.
  tint: ({ tint }) => [tint[0], tint[1], tint[2], 0.78 * tint[3]],
  bend: ({ g }) => [0, 0, 0.9 * g.wag + 0.08 * g.live * Math.sin(g.t * 1.1)],
  // Upright however the lantern is held.
  moves: ({ g, roll, pitch }) => { const h = burns(g); return { size: [0.7 + 0.3 * h, h, 0.7 + 0.3 * h], turn: [-0.8 * pitch, 0, -0.8 * roll], about: WICK }; },
};

// The hood: a dome of enamel with a lip of brass, and on it the chimney the light gets out of.
// Turned a little smaller and swollen again: no edge of it is sharp, and none ragged.
const dome = swell(turned([[0, -47.6], [11.6, -46.8], [23, -43.9], [32.6, -38], [37.4, -31.6], [39.8, -27.8], [38, -26.6], [28, -26.2], [0, -26.2]], 0.92), 1.6);
const chimney = swell(turned([[0, -54.4], [6.4, -54], [11, -51.8], [9.8, -49.4], [10.4, -45], [0, -44]], 0.95), 1.2);
const hood: Part = {
  on: "head",
  form: {
    solid: join(2, dome, chimney), from: [-45.5, -59.5, -42.5], to: [45.5, -21, 42.5], fine: 2.6,
    paint: (() => {
      const enamel = fading(-49, -27, C.bodyTop, C.bodyBottom);
      const spark = rgb("#FFE28A");
      return (x, y, z, nx, ny, nz) => {
        // The lip of brass: its edge is soft, as paint has no finer grain than the cast.
        if (y > -47.4) return mixed(enamel(x, y, z, nx, ny, nz), pale, soft(y, -31.4, -28.4));
        // Three holes in the chimney let some of the light out.
        return z > 6 && Math.abs(y + 50) < 1.7 && Math.abs(Math.abs(x) - 2.7) > 1.1 && Math.abs(x) < 7.4 ? spark : mixed(rgb(C.light), deep, soft(y, -55, -45));
      };
    })(),
  },
  stuff: ENAMEL,
  moves: ({ g }) => ({ at: [0, -2.4 * g.up, 0] }),
};

// The ring it is carried by: it swings.
const HOOK: V3 = [0, -54.6, 0];
const handle: Part = {
  on: "head", root: HOOK,
  form: { solid: ring([0, -60.6, 0], 6.2, 1.8, "z"), from: [-11.5, -72, -5.5], to: [11.5, -50, 5.5], fine: 1.3, paint: fading(-68, -54, C.wingTip, C.wing), gives: (_x, y) => soft(-y, 55, 67) },
  stuff: BRASS, loose: [1.8, 0.16],
  bend: ({ g }) => [0, 0, 0.5 * g.lag + g.quiver + 0.6 * g.flick + 1.2 * g.down],
  moves: ({ g }) => ({ at: [0, -2.4 * g.up, 0] }),
};

// The gallery the glass stands in, and the four posts of its frame.
const gallery = swell(turned([[29.4, 15.6], [33.6, 14.4], [35, 15.6], [32.4, 18.2], [16, 20.6], [0, 21]], DEEP), 1.5);
const posts = join(0, ...[1.28, Math.PI - 1.28, -1.28, 1.28 - Math.PI].map((phi): Solid => {
  const at = (y: number, k: number): readonly [number, number, number, number] => [37.8 * k * Math.sin(phi), y, 37.8 * DEEP * k * Math.cos(phi), 1.9];
  return rope([at(15, 0.9), at(3, 1.02), at(-14, 1.03), at(-30.6, 0.93)], 1.5);
}));
const frame: Part = {
  on: "head",
  form: { solid: join(1.5, gallery, posts), from: [-43, -35, -39], to: [43, 26.5, 39], fine: 2.1, paint: (_x, y) => mixed(rgb(C.light), brass, soft(y, -20, 21)) },
  stuff: BRASS,
};

// ── The tank ─────────────────────────────────────────────────────────────────

const tank = swell(turned([[0, 14], [15.4, 14], [21, 17.4], [23, 21.6], [29.6, 25.8], [31.8, 32], [30.8, 40.4], [25, 45.2], [13, 46], [0, 46]], 0.9), 2);
const band = ring([0, 39.4, 0], 32.4, 1.7);
const body = join(1.2, tank, (x, y, z) => band(x, y, z / 0.9) * 0.9);
// A star cut into the tin lets some of the light out.
const STAR = field(sym([0, 24.8, 1], [2.6, 30.2], [8.2, 30.8, 1], [4.2, 34.6], [5.6, 40.4, 1], [0, 37.2]), 0.5);
const star: Part = {
  on: "body",
  form: { solid: sheet(body, STAR, 0.8), under: body, from: [-12, 21, 22], to: [12, 44, 36], fine: 1, paint: plain("#FFE28A") },
  stuff: { ...FIRE, glows: 0.9 },
  tint: ({ tint }) => [tint[0], tint[1], tint[2], 0.8 * tint[3]],
};

// An arm of brass: a joint, a rod, and a round hand. Made for your right.
const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0],
  form: {
    solid: join(1.5, ball([0, 0, 0], 5.2), rope([[0, 0, 0, 3.7], [2.2, 11, 1, 3.3], [2.4, 20, 2.4, 2.9]], 2), ball([2.4, 22.6, 3], 5.8)), from: [-8.5, -8.5, -8.5], to: [11.5, 31.5, 12], fine: 1.5,
    paint: (_x, y) => (y > 18.6 ? rgb(C.light) : mixed(brass, pale, soft(y, -3, 20))), gives: (_x, y) => Math.max(0, y / 26) ** 1.3,
  },
  stuff: BRASS, loose: 0,
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.24 * g.lag - 0.3 * a.fore, 0, 0.18 * Math.min(1, a.raise) + 0.3 * a.wave]; },
};

const boot: Part = {
  on: "foot", both: true,
  form: { solid: join(2, ball([0, -4.6, 1], 8.4, 4.8, 9.4), limb([0, -6, -2], [0, -10, -4], 4, 3.6)), from: [-11.5, -17, -11.5], to: [11.5, 3, 13.5], fine: 1.6, paint: fading(-9, 0, C.feet, "#8A5A1E") },
  stuff: BRASS,
};

const LIT = rgb("#F2A83A");

/** The light it gives: a warm halo round it, stronger at night, breathing with the flame, in the colour of what goes on. */
function halo(s: Stage, { aside, lift }: Flat): void {
  const { ctx } = s;
  const color = s.tint > 0.3 ? s.glow.color : "#FFB63A";
  const much = (0.4 + 0.3 * s.night) * s.d1 * burns(s) * (1 + 0.05 * s.live * Math.sin(s.t * 2.3));
  s.fade(Math.min(1, much), () => {
    ctx.save();
    ctx.translate(aside, -lift);
    ctx.fillStyle = s.grad(`halo/${color}`, (c) => {
      const g = c.createRadialGradient(0, -6, 22, 0, -6, 70);
      g.addColorStop(0, `${color}ff`);
      g.addColorStop(0.4, `${color}60`);
      g.addColorStop(1, `${color}00`);
      return g;
    });
    ctx.fillRect(-70, -76, 140, 140);
    ctx.restore();
  });
}

export const lantern: Figure = {
  behind: halo,
  parts: [
    flame, hood, handle, frame,
    { on: "body", form: { solid: body, under: star.form.solid, from: [-37.5, 8.5, -34], to: [37.5, 51.5, 34], fine: 2.7, paint: (x, y, z) => mixed(pale, mixed(rgb(C.bodyTop), rgb(C.bodyBottom), soft(y, 12, 48)), soft(band(x, y, z / 0.9), 0.1, 1.5)) }, stuff: ENAMEL },
    star, arm, boot, pane,
  ],
  // Its hood is the top of its head: hats sit on that, not on the glass under it.
  head: join(0, globe, dome),
  eye: {
    x: 14.4, y: -3.6, r: 10, sunk: 0.06, ahead: 0.45, flat: 0.4,
    iris: rgb(C.iris), rim: rgb("#8A3E10"), pupil: rgb(C.pupil), lid: LIT, face: LIT, line: rgb(C.line),
  },
  mouth: { y: 7, wide: 4.6, tall: 5, thick: 0.74, curl: 2.4, two: 0, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb("#C2471E") },
  cheeks: { x: 25, y: 4.6, r: 5.2, color: rgb(C.blush) },
  collar: { y: 21.6, r: 25, deep: 0.9, thick: 2.4 },
  shoulder: [28.6, 23, 0],
  foot: [12.6, 0, 9],
  headBall: [0, -10, 0, 34],
  bodyBall: [0, 30, 0, 26],
};
