// Three from the tray and the sky of Anatolia: a cube of rose lokum, a hot-air balloon from Cappadocia and a sesame simit
// (see cast.ts). Each is made of something else and moves by it: jelly shears and wobbles, a balloon hangs on warm air
// with its basket under it, and a ring rolls. What they are in the round (src/clay/figures) reads the same sums.

import { clamp, lerp } from "../core/anim";
import type { Character } from "./cast";
import { signColors } from "./ground";
import { COMMON } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;
const DOWN = Math.PI / 2;

const smooth = (x: number): number => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

/** Something a drawing keeps from one picture to the next, for each engine's own stage: a trail, a turn that goes on. */
function kept<T>(make: () => T): (s: Stage) => T {
  const all = new WeakMap<Stage, T>();
  return (s) => {
    let it = all.get(s);
    if (!it) all.set(s, (it = make()));
    return it;
  };
}

// ── The lokum ───────────────────────────────────────────────────────────────
// A cube of rose lokum under powdered sugar, as it is offered with the coffee. It is jelly: it stays behind when it
// sets off and swings on when it stops, a wave can go through it, it comes down deep and leaves a little sugar where
// it landed. It has no feet: it tips from one lower edge onto the other and hops. A pistachio is somewhere inside.

/** Half its width, and where its floor and its top are. */
export const CUBE = { half: 35.5, floor: 51, top: -18 } as const;
/** The middle of the cube: what it turns about when it rolls over its edges. */
export const CUBE_MID = (CUBE.floor + CUBE.top) / 2;
const LOKUM = new Outline(sym([0, -30.5], [13, -31.5], [26, -29], [34, -24.5], [37.6, -17], [37.4, 4], [37.6, 30], [37, 45], [33, 51], [0, 51.4]));
const ROSE = { top: "#FFB6D2", mid: "#F98DB6", low: "#EE6C9E", deep: "#D8497F", glow: "#FFD0BE", sugar: "#FFFAFC", sift: "#F1D3E0", nut: "#B3CF6E", nutDeep: "#7E9F45" } as const;
const SUGAR_CAP = shape(
  [-36.5, -19], [-37, -25], [-31, -29.4], [-18, -31.6], [0, -32.4], [16, -31.8], [30, -29.6], [37, -25], [36.6, -18], [33.6, -13.4], [29.4, -15.6], [24.6, -11.4],
  [19, -14.6], [12.4, -12.4], [6, -15.4], [-1, -11], [-8, -14.8], [-15.4, -12.6], [-21, -15.6], [-27.6, -11.8], [-32.4, -15],
);
const LOKUM_HAND = shape([-5.6, 14.6], [-1, 12.4], [4.4, 14.4], [5.6, 19.6], [1.6, 24], [-3.6, 23.6], [-6.4, 19.6]);
/** The pistachios one sees through it: where, how large, how far turned. */
const NUTS = [[-21, 37, 4.4, 0.5], [22.6, 5, 3.6, -0.7], [13, 41.6, 3, 1.1], [-25, -4, 2.8, 0.2]] as const;

/** How its hop goes just now: tipped onto its leading edge (+) or its trailing one (rad), and how far it is behind (−) or ahead of where its window is. */
export function hopOf(s: Stage): readonly [rock: number, ahead: number] {
  const much = Math.abs(s.pace);
  if (much < 0.004 || s.reach === 0) return [0, 0];
  const way = Math.sign(s.pace);
  // Two hops to a stride: in the air round its beginning and its middle, on the floor between.
  const w = (((2 * s.stride) % 1) + 1) % 1;
  const hold = Math.min(0.45, s.hold);
  const on = (w - 0.5) / hold;
  // On the floor it tips from the edge it came down on to the one it leaves by, and the floor holds it; in the air it swings back.
  const k = Math.abs(on) <= 1 ? on : Math.cos(Math.PI * ((w > 0.5 ? w - 0.5 - hold : w + 0.5 - hold) / (1 - 2 * hold)));
  return [0.13 * way * much * k, -0.5 * way * much * s.reach * k];
}

/** How far round it has rolled over its edges (rad, + to its right): its number takes it once round and back. */
export const diceOf = (s: Stage): number => (s.own < 0 ? -s.own * TAU : 0);
/** How far its middle is above where it rests, rolled so far over an edge. */
export const edgeRise = (turned: number): number => {
  const part = ((turned % DOWN) + DOWN) % DOWN;
  return CUBE.half * (Math.sin(part) + Math.cos(part) - 1);
};

/**
 * How the jelly gives just now: its top to the side against its foot (rad), to the front, and twisted; a wave that
 * goes through it (`Moves.own` above nought) takes its top round in a circle. The figure in the round bends by these.
 */
export function wobbleOf(s: Stage): readonly [side: number, fore: number, twist: number] {
  const wave = Math.max(0, s.own);
  const at = s.t * 4.2;
  const alive = s.still ? 0 : 1;
  return [
    0.85 * s.slosh + alive * 0.13 * wave * Math.sin(at) - 0.12 * s.lag * Math.sin(s.yaw),
    alive * 0.12 * wave * Math.cos(at) + 0.1 * s.lag,
    alive * 0.16 * wave * Math.sin(at + 1),
  ];
}

const dust = kept(() => ({ t: 0, much: 0, x: 0 }));
/** How much sugar lies on the floor where it last came down, 0 to 1, and where: it is gone again within some seconds. */
export function sugarLeft(s: Stage): readonly [much: number, x: number] {
  const d = dust(s);
  const dt = clamp(s.t - d.t, 0, 1);
  d.t = s.t;
  d.much *= Math.exp(-dt / 2.4);
  const hard = clamp((s.squash - 0.14) * 2.6, 0, 1) * (1 - s.aloft);
  if (hard > d.much) [d.much, d.x] = [hard, s.aside];
  if (d.much < 0.01) d.much = 0;
  return [s.still ? 0 : d.much, d.x];
}

/** Sugar on the floor: a thin drift, and a few grains beside it. */
function siftings(s: Stage): void {
  const [much, x] = sugarLeft(s);
  if (much <= 0.02) return;
  const { ctx } = s;
  s.fade(Math.min(1, 1.3 * much), () => {
    ctx.save();
    ctx.translate(x, 50.6);
    s.dot(0, 0.6, 46, 3.4, s.grad("lokum/drift", (c) => {
      const g = c.createRadialGradient(0, 0, 12, 0, 0, 46);
      g.addColorStop(0, "#FFFFFFc8");
      g.addColorStop(0.7, "#FFF3F8a0");
      g.addColorStop(1, "#FFF3F800");
      return g;
    }));
    s.fade(s.d1, () => {
      for (const [gx, gy, r] of [[-43, 0.4, 1.3], [-39, 1.8, 0.9], [41, 0.8, 1.2], [46, 1.6, 0.8], [36.6, 2.2, 0.9], [-47.6, 1.2, 0.7]] as const) s.dot(gx, gy, r, 0.8 * r, ROSE.sugar);
    });
    ctx.restore();
  });
}

export const lokum: Character = {
  colors: {
    ...COMMON,
    headTop: ROSE.top, headBottom: ROSE.low, bodyTop: ROSE.top, bodyBottom: ROSE.low,
    belly: ROSE.sugar, bellyMark: ROSE.sift, wing: ROSE.mid, wingTip: ROSE.top, wingEdge: "#FFE3EE",
    shadow: "#9A2A5C", line: "#7A2348", lid: "#F79ABD", irisRim: "#3A0F22", iris: "#8F3A60", pupil: "#1E0713",
    beak: "#7A2348", beakDark: "#5A1634", nose: "#7A2348", mouth: "#6B1638", tongue: "#FF9BB4", feet: ROSE.low, crease: ROSE.deep,
    blush: "#FF5E8E", mark: ROSE.deep, light: ROSE.sugar, inner: ROSE.nut,
  },
  head: LOKUM,
  eye: { x: 14.4, y: 11.6, r: 9.6 },
  shoulder: { x: 34.6, y: 25 },
  bust: [39.5, -33.5, 52],
  signs: { bang: [49, -40], question: [-47, -40], z: [36, -36], dots: [38, -40], drop: [45, -22], voice: [44, -10], badge: -58, ring: 42 },
  // On the sugar of its top: it is flat there.
  wears: {
    hat: { y: -27.6, sag: 0.8 }, party: { x: -13, y: -28.4, tilt: -0.2 }, crown: { x: 0, y: -28.6, sag: 0.6 }, cap: { y: -27 }, beret: { y: -27.4 },
    flower: { x: 27, y: -27 }, bow: { x: -19, y: -29.6, tilt: -0.26 }, shades: { y: -23 }, arms: 37,
  },
  limbsInFront: true,
  fluff: 0,
  blush: 0.55,
  neck: 0,
  hasTail: false,
  nape: () => {},
  // Jelly: it gives more than twice as far as the others, and what is in it swings on.
  stiff: -1.2,
  sloshes: true,
  round: 56,
  gait: { stride: 0.9, hold: 0.27, up: 6, bob: 6.4, leaps: true },
  // Tipped, it stands on its edge and not in the floor: on the one it hops from, and on the one its head leans to.
  floats: (s) => CUBE.half * Math.abs(Math.sin(hopOf(s)[0])) + 0.86 * CUBE.half * Math.abs(Math.sin(s.roll)) + edgeRise(diceOf(s)),
  sways: (s) => hopOf(s)[0],
  flows: (s) => 30 * Math.max(0, s.own) + 6 * sugarLeft(s)[0],
  limbsAt: (s) => [hopOf(s)[1] + 18 * wobbleOf(s)[0], 0, 1],
  floor: siftings,
  torso() {},
  limb(s, C, raise) {
    // A stub of the same jelly, and a round hand. Rolling over its edges it keeps them in.
    if (diceOf(s) !== 0) return;
    const { ctx } = s;
    ctx.rotate(-0.16 * s.holding);
    s.taper(0, -2, 16 + 4 * s.holding + 3 * Math.min(1, raise), DOWN + 0.14, 8.4, 6.4, (u) => 0.3 * u + 0.9 * s.lag * u);
    ctx.fillStyle = s.down2("lokum/arm", -3, 22, C.wing, C.headBottom);
    ctx.fill();
    s.solid("lokum/arm", -2, 9, 14, C.shadow, 0.4, 0.5);
    ctx.save();
    ctx.translate(s.spine[32], s.spine[33] - 19);
    s.fill(LOKUM_HAND, C.wingTip);
    s.solid("lokum/hand", 0, 18, 7.4, C.shadow, 0.4, 0.8);
    ctx.restore();
  },
  behind(s) {
    const { ctx } = s;
    // It tips about the edge it stands on, not about a neck it hasn't got; and a nod is only its face that sinks.
    ctx.translate((CUBE.floor - 8) * Math.sin(s.roll) + hopOf(s)[1], -s.headDy);
    const turned = diceOf(s);
    if (turned !== 0) {
      ctx.translate(0, CUBE_MID);
      ctx.rotate(turned);
      ctx.translate(0, -CUBE_MID);
    }
    // Its top goes one way and its foot stays: jelly.
    const [side] = wobbleOf(s);
    ctx.transform(1, 0, -Math.tan(clamp(side, -0.5, 0.5)), 1, CUBE.floor * Math.tan(clamp(side, -0.5, 0.5)), 0);
    const wave = Math.max(0, s.own);
    if (wave > 0.01 && !s.still) {
      // A wave that goes up through it: wider below, then above.
      const k = 0.05 * wave * Math.sin(s.t * 4.2);
      ctx.translate(0, CUBE.floor);
      ctx.scale(1 + k, 1 - k);
      ctx.translate(0, -CUBE.floor);
    }
  },
  skin(s, C) {
    const { ctx } = s;
    const h = CUBE.half;
    // Its top, seen a little from above, under its sugar; and the side the head's turn brings round.
    const lean = clamp(Math.sin(s.yaw), -0.6, 0.6);
    ctx.beginPath();
    ctx.moveTo(-h + 1, CUBE.top + 3);
    ctx.lineTo(-h + 6 - 5 * lean, -27.4);
    ctx.lineTo(h - 6 - 5 * lean, -27.4);
    ctx.lineTo(h - 1, CUBE.top + 3);
    ctx.closePath();
    ctx.fillStyle = ROSE.sift;
    ctx.fill();
    // The face of the cube: soft corners, and a little wider where it rests.
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-h + 8, CUBE.top);
      ctx.lineTo(h - 8, CUBE.top);
      ctx.quadraticCurveTo(h, CUBE.top, h + 0.4, CUBE.top + 9);
      ctx.quadraticCurveTo(h + 1.6, 24, h + 1.8, 43);
      ctx.quadraticCurveTo(h + 1.6, 51, h - 6.4, 51.2);
      ctx.lineTo(-h + 6.4, 51.2);
      ctx.quadraticCurveTo(-h - 1.6, 51, -h - 1.8, 43);
      ctx.quadraticCurveTo(-h - 1.6, 24, -h - 0.4, CUBE.top + 9);
      ctx.quadraticCurveTo(-h, CUBE.top, -h + 8, CUBE.top);
      ctx.closePath();
    };
    body();
    ctx.fillStyle = s.down2("lokum/face", CUBE.top, 51, ROSE.top, ROSE.low);
    ctx.fill();
    // Light goes a little way into it: deeper in its middle, warm and bright along its edges and where it rests.
    ctx.fillStyle = s.grad("lokum/deep", (c) => {
      const g = c.createRadialGradient(0, 20, 6, 0, 18, 50);
      g.addColorStop(0, `${ROSE.deep}66`);
      g.addColorStop(0.55, `${ROSE.deep}26`);
      g.addColorStop(1, `${ROSE.deep}00`);
      return g;
    });
    ctx.fill();
    ctx.fillStyle = s.grad("lokum/warm", (c) => {
      const g = c.createLinearGradient(-h, 30, h * 0.9, 52);
      g.addColorStop(0, `${ROSE.glow}00`);
      g.addColorStop(0.62, `${ROSE.glow}00`);
      g.addColorStop(1, `${ROSE.glow}d0`);
      return g;
    });
    ctx.fill();
    s.solid("lokum", 0, 16, 48, C.shadow, 0.34, 0.8);
    s.fade(s.d1, () => {
      // What is in it, seen through it.
      for (const [x, y, r, turn] of NUTS) {
        s.fade(0.5, () => s.dot(x + 6 * lean, y, r * 1.5, r, ROSE.nutDeep, turn));
        s.fade(0.75, () => s.dot(x + 6 * lean, y, r * 1.1, r * 0.66, ROSE.nut, turn));
      }
      // Its own gloss: one long light down its left, and a short one below it.
      s.strokes("#FFFFFF90", 3, (c) => {
        c.moveTo(-h + 6.4, -3);
        c.quadraticCurveTo(-h + 5, 12, -h + 6, 26);
      });
      s.strokes("#FFFFFF70", 2.6, (c) => {
        c.moveTo(-h + 6.4, 32);
        c.lineTo(-h + 6.6, 36);
      });
    });
    // The pistachio that comes up to be looked at (`Moves.other`).
    const up = clamp(s.other, 0, 1);
    if (up > 0.02) {
      const y = lerp(44, 37, smooth(up));
      s.fade(0.35 * up, () => s.dot(0, y, 9.4, 6.4, ROSE.nutDeep, -0.2));
      s.fade(smooth(up * 1.2), () => {
        s.dot(0, y, 6.6 + 0.8 * up, 4 + 0.6 * up, ROSE.nut, -0.2);
        s.fade(s.d1, () => s.dot(-1.6, y - 1.2, 2.6, 1, "#E4F2B8", -0.2));
      });
    }
    // Sugar sifted over it, thickest on its top and down over the edge.
    s.fade(0.85, () => {
      body();
      ctx.fillStyle = s.grad("lokum/sifted", (c) => {
        const g = c.createLinearGradient(0, CUBE.top, 0, 20);
        g.addColorStop(0, "#FFFFFFe0");
        g.addColorStop(0.3, "#FFFFFF5a");
        g.addColorStop(1, "#FFFFFF00");
        return g;
      });
      ctx.fill();
    });
    s.fill(SUGAR_CAP, s.down2("lokum/sugar", -33, -11, ROSE.sugar, "#FBE6EF"));
    s.solid("lokum/sugar", 0, -22, 40, "#C98AA8", 0.36, 0.6);
    s.fade(s.d1 * s.d2, () => {
      for (const [x, y, r] of [[-26, 2, 1.1], [-12, -4, 0.9], [8, -2, 1.2], [25, -6, 1], [30, 8, 0.8], [-31, 12, 0.8], [17, 4, 0.7], [-3, 0, 0.7]] as const) s.dot(x, y, r, r, "#FFFFFFd8");
    });
    // Its edge, for a ground as pale as it is.
    s.fade(0.4, () => {
      body();
      ctx.strokeStyle = ROSE.deep;
      ctx.lineWidth = Math.max(0.9, 0.5 * s.px);
      ctx.stroke();
    });
  },
  out: 0,
  muzzle(s, C) {
    const o = s.mouth;
    const y = 27.4 + s.headDy * 0.5;
    if (o > 0.02) {
      s.dot(0, y + 1.2 * o, 3.4 + 1.5 * o, 1.2 + 3.6 * o, C.mouth);
      s.dot(0, y + 1 + 3 * o, 2 + 0.8 * o, 1.7 * o, C.tongue);
      return;
    }
    const curl = 3.4 + 2.2 * s.happy - 6 * Math.min(1, Math.max(0, -s.slant)) - 3.6 * Math.max(0, s.slant);
    s.strokes(C.line, 2, (c) => {
      c.moveTo(-4.8, y - 1.4);
      c.quadraticCurveTo(0, y - 1.4 + curl, 4.8, y - 1.4);
    });
  },
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // The paper it is served in, in the session's colour: a pleated cuff round its foot.
    const { ctx } = s;
    const h = CUBE.half + 3.4;
    ctx.beginPath();
    ctx.moveTo(-h - 2, 40.6);
    for (let i = 0; i <= 12; i++) ctx.lineTo(lerp(-h - 2, h + 2, i / 12), 40.6 + (i % 2 ? 2.4 : 0));
    ctx.lineTo(h - 1, 52);
    ctx.lineTo(-h + 1, 52);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    s.fade(s.d1 * 0.4, () => s.strokes("#FFFFFF", 0.8, (c) => {
      for (let i = 1; i < 12; i++) {
        c.moveTo(lerp(-h - 2, h + 2, i / 12), 41.8);
        c.lineTo(lerp(-h + 1, h - 1, i / 12), 51.4);
      }
    }));
  },
  cap(s) {
    // It came down hard: the sugar on its top leaps, and settles.
    const up = clamp(-s.lag * 3 + Math.max(0, s.squash - 0.2) * 2, 0, 1);
    if (up < 0.05 || s.d1 <= 0.01) return;
    s.fade(up * s.d1, () => {
      for (const [x, r] of [[-22, 1.2], [-6, 1], [11, 1.3], [25, 0.9]] as const) s.dot(x, -34 - 7 * up - (x % 5), r, r, signColors().huff);
    });
  },
};

// ── The balloon ─────────────────────────────────────────────────────────────
// A hot-air balloon from Cappadocia, up before the sun. It does not stand: it hangs on warm air, and its basket hangs
// under it on four ropes and swings by its own weight. Its face is on the envelope; its arms are two ropes with a
// sandbag each for a hand. Its burner lights it from inside: by night it is a lamp. Asleep it sags, and its basket
// stands on the ground.

/** The envelope from its crown to its throat: half its width at each height. */
export const ENVELOPE: readonly (readonly [r: number, y: number])[] = [
  // Round above, as the warm air makes it, and drawn in to its throat below, as the ropes do.
  ...Array.from({ length: 8 }, (_, i) => [34 * Math.sin((i / 8) * DOWN), -5 - 34 * Math.cos((i / 8) * DOWN)] as const),
  ...Array.from({ length: 13 }, (_, i) => [7.5 + 26.5 * Math.cos((i / 12) * DOWN) ** 1.12, -5 + 37 * (i / 12)] as const),
];
/** Where its throat is, which the basket hangs from, and how many gores it is sewn of. */
export const THROAT = 32;
export const GORES = 12;
const BALLOON = new Outline(sym(...ENVELOPE, [0, 32.6]));
export const SILK = { cream: "#FFF0D2", saffron: "#FFB03A", red: "#E8503A", gold: "#F6C65B", band: "#9C2F2A", rope: "#B98A55", wicker: "#C98B4A", wickerDeep: "#8E5A2B", rim: "#6B3F1E", bag: "#E9D3A4", flame: "#FFD66B", dawn: "#FF5A3C" } as const;
/** The colour of a gore, counted round from the one its face is on. */
export const goreOf = (i: number): string => [SILK.cream, SILK.red, SILK.saffron][(((i % GORES) + GORES) % GORES) % 3];

/** Half the envelope's width at a height. */
export function girth(y: number): number {
  if (y <= ENVELOPE[0][1]) return 0;
  for (let i = 1; i < ENVELOPE.length; i++) {
    const [r1, y1] = ENVELOPE[i];
    if (y <= y1) {
      const [r0, y0] = ENVELOPE[i - 1];
      return lerp(r0, r1, (y - y0) / (y1 - y0));
    }
  }
  return ENVELOPE[ENVELOPE.length - 1][0];
}

/** How hard its burner burns, 0..1: a small flame always, a lamp by night, a roar when it wants up (`Moves.own`). */
export const burnOf = (s: Stage): number => clamp((0.12 + 0.5 * s.night + 0.2 * s.happy) * (1 - 0.9 * s.asleep) + Math.abs(s.own) * (1 + 0.12 * s.live * Math.sin(s.t * 31)), 0, 1.2);
/** The sun comes up in it (`Moves.own` below nought): how far, from the first red to gold. */
export const dawnOf = (s: Stage): number => clamp(-s.own, 0, 1);
/** Sand runs out of the bag in its right hand (`Moves.other` above nought), and its basket bows (below). */
export const sandOf = (s: Stage): number => clamp(s.other, 0, 1);
export const bowOf = (s: Stage): number => clamp(-s.other, 0, 1);
/** How far its basket hangs off the plumb (rad): it stays behind what the envelope does, and swings out. */
export const swingOf = (s: Stage): number => clamp(0.9 * s.slosh - 0.55 * s.roll - 0.5 * s.lag * Math.sign(s.pace || 1), -0.6, 0.6);
/** How high it hangs in the air. Asleep it has come down. */
export const hangs = (s: Stage): number =>
  (7 + 1.5 * s.live * Math.sin(s.t * 1.1) + 3 * s.happy + 2 * s.surprise - 2 * s.error) * (1 - s.asleep) + 8 * Math.max(0, s.own) + 8 * sandOf(s);
/** How much it has sagged, 0..1. */
const sagOf = (s: Stage): number => clamp(s.asleep + 0.35 * s.error, 0, 1);

const BASKET = shape([-9.6, 8.6], [9.6, 8.6], [8.8, 17.6], [7, 19.6], [-7, 19.6], [-8.8, 17.6]);

/** What hangs under it, about its throat: the burner and its flame, four ropes, the basket. */
function gondola(s: Stage): void {
  const { ctx } = s;
  const burn = burnOf(s);
  ctx.save();
  ctx.translate(0, THROAT - 1);
  ctx.rotate(swingOf(s));
  // A bow: the basket tips its rim to you.
  const bow = bowOf(s);
  ctx.scale(1, 1 - 0.16 * bow);
  s.strokes(SILK.rope, 1.1, (c) => {
    for (const [x0, x1] of [[-6.6, -8.8], [6.6, 8.8], [-2.4, -3.4], [2.4, 3.4]] as const) {
      c.moveTo(x0, 0.6);
      c.lineTo(x1, 9);
    }
  });
  // The burner, and what burns in it.
  ctx.fillStyle = "#C9A25A";
  ctx.fillRect(-3, 2.6, 6, 2.4);
  if (burn > 0.03) {
    s.fade(Math.min(1, 0.5 + burn), () => {
      s.dot(0, 0.6 - 2.6 * burn, 2.2 + 1.5 * burn, 3 + 5 * burn, SILK.flame);
      s.dot(0, 1.4 - 1.2 * burn, 1.1 + 0.7 * burn, 1.6 + 2.4 * burn, "#FFFBE6");
    });
  }
  s.fill(BASKET, s.down2("balloon/basket", 8, 20, SILK.wicker, SILK.wickerDeep));
  s.fade(s.d1 * 0.55, () => s.strokes(SILK.rim, 0.7, (c) => {
    // Wicker: rows, and the stakes they go round.
    for (const y of [12, 14.6, 17.2]) {
      c.moveTo(-9, y);
      c.lineTo(9, y);
    }
    for (let x = -6; x <= 6; x += 3) {
      c.moveTo(x, 10.4);
      c.lineTo(x * 0.92, 19.4);
    }
  }));
  s.strokes(SILK.rim, 2.2, (c) => {
    c.moveTo(-10, 8.8);
    c.lineTo(10, 8.8);
  });
  if (bow > 0.02) s.fade(bow, () => s.dot(0, 8.8, 9.4, 2.2 * bow, "#4A2A14"));
  ctx.restore();
}

export const balloon: Character = {
  colors: {
    ...COMMON,
    headTop: SILK.cream, headBottom: "#FFDFA8", bodyTop: SILK.wicker, bodyBottom: SILK.wickerDeep,
    belly: SILK.cream, bellyMark: SILK.gold, wing: SILK.rope, wingTip: SILK.bag, wingEdge: "#FFF6E0",
    shadow: "#8A3A1C", line: "#6B2A14", lid: "#FFD9A0", irisRim: "#3A1608", iris: "#A8541E", pupil: "#1E0A04",
    beak: "#6B2A14", beakDark: "#4A1A0A", nose: "#6B2A14", mouth: "#6B1F12", tongue: "#FF9A80", feet: SILK.wickerDeep, crease: SILK.band,
    blush: "#FF7A4A", mark: SILK.red, light: SILK.cream, inner: SILK.gold,
  },
  head: BALLOON,
  eye: { x: 11.8, y: -5, r: 8.2 },
  shoulder: { x: 28, y: 11 },
  bust: [36, -41, 34],
  signs: { bang: [44, -42], question: [-44, -42], z: [34, -44], dots: [36, -46], drop: [41, -26], voice: [43, -12], badge: -66, ring: 40 },
  // On its crown, where the silk comes together.
  wears: {
    hat: { y: -35.6, sag: 0.5 }, party: { x: -10, y: -35.4, tilt: -0.24 }, crown: { x: 0, y: -36.2 }, cap: { y: -34.6 }, beret: { y: -35 },
    flower: { x: 21, y: -31.6 }, bow: { x: -17, y: -34, tilt: -0.34 }, shades: { y: -30 }, arms: 30,
  },
  limbsInFront: true,
  fluff: 0,
  blush: 0.5,
  neck: 0,
  hasTail: false,
  nape: () => {},
  glides: true,
  light: 2.1,
  // The basket under it is the weight that swings.
  sloshes: true,
  round: 34,
  floats: hangs,
  sways: (s) => 0.035 * s.live * Math.sin(s.t * 0.7) * (1 - s.asleep),
  flows: (s) => 4 + 40 * Math.abs(s.own) + 30 * sandOf(s),
  torso() {},
  limb(s, C, raise, side) {
    // A rope, and a sandbag for a hand. Out of the right one sand can run.
    const { ctx } = s;
    const less = side > 0 ? sandOf(s) : 0;
    s.taper(0, 0, 14 + 2 * Math.min(1, raise), DOWN + 0.08, 2.4, 1.9, (u) => 0.25 * u + 1.3 * s.lag * u * u);
    ctx.fillStyle = C.wing;
    ctx.fill();
    ctx.save();
    ctx.translate(s.spine[32], s.spine[33]);
    s.dot(0, 3.4, 4.4 - 1.2 * less, 5 - 1.8 * less, C.wingTip);
    s.solid("balloon/bag", 0, 3.4, 6, C.shadow, 0.5, 0.7);
    s.strokes(SILK.wickerDeep, 1.2, (c) => {
      c.moveTo(-2.2, -0.6);
      c.lineTo(2.2, -0.6);
    });
    ctx.restore();
  },
  behind(s) {
    const { ctx } = s;
    gondola(s);
    // Asleep the air has gone out of it a little: lower and wider, on its throat.
    const sag = sagOf(s);
    if (sag > 0.01) {
      ctx.translate(0, THROAT);
      ctx.scale(1 + 0.05 * sag, 1 - 0.13 * sag);
      ctx.translate(0, -THROAT);
    }
  },
  skin(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.clip();
    // Its gores, as far round as it has turned: each a band from crown to throat.
    const STEP = TAU / GORES;
    for (let i = 0; i < GORES; i++) {
      const [a, b] = [(i - 0.5) * STEP + s.yaw, (i + 0.5) * STEP + s.yaw];
      if (Math.cos((a + b) / 2) < -0.2) continue;
      const [sa, sb] = [Math.cos(a) < 0 ? Math.sign(Math.sin(a)) : Math.sin(a), Math.cos(b) < 0 ? Math.sign(Math.sin(b)) : Math.sin(b)];
      ctx.beginPath();
      for (let k = 0; k < ENVELOPE.length; k++) ctx[k ? "lineTo" : "moveTo"](sa * (ENVELOPE[k][0] + 1.5), ENVELOPE[k][1] - (k ? 0 : 2));
      for (let k = ENVELOPE.length - 1; k >= 0; k--) ctx.lineTo(sb * (ENVELOPE[k][0] + 1.5), ENVELOPE[k][1] + (k === ENVELOPE.length - 1 ? 2 : 0) - (k ? 0 : 2));
      ctx.closePath();
      ctx.fillStyle = goreOf(i);
      ctx.fill();
    }
    // A woven band below its face, as on a kilim.
    ctx.beginPath();
    ctx.moveTo(-32, 15.6);
    ctx.quadraticCurveTo(0, 20.6, 32, 15.6);
    ctx.lineTo(32, 21.2);
    ctx.quadraticCurveTo(0, 26.4, -32, 21.2);
    ctx.closePath();
    ctx.fillStyle = SILK.gold;
    ctx.fill();
    s.fade(s.d1, () => s.strokes(SILK.band, 1.2, (c) => {
      for (let i = -9; i <= 9; i++) {
        const x = 3 * i + 24 * Math.sin(s.yaw);
        const y = 19.6 + 2.6 * (1 - (x / 32) ** 2) - 2.6;
        c[i === -9 ? "moveTo" : "lineTo"](x, y + (i % 2 ? 1.8 : -1.8) + 2.6);
      }
    }));
    // Where its face is the silk is plain.
    const shows = clamp(Math.cos(s.yaw) * 2.4, 0, 1);
    if (shows > 0.02) {
      const x = 33 * Math.sin(s.yaw);
      const wide = Math.max(0.2, Math.cos(s.yaw));
      s.fade(shows, () => {
        s.dot(x, -1, 25.6 * wide, 17.6, SILK.gold);
        s.dot(x, -1, 24.2 * wide, 16.4, SILK.cream);
      });
    }
    // The sun that comes up in it, and the fire that lights it from inside.
    const dawn = dawnOf(s);
    if (dawn > 0.01) {
      s.fade(0.62 * Math.min(1, dawn * 2.5), () => {
        ctx.fillStyle = dawn < 0.5 ? SILK.dawn : SILK.flame;
        ctx.fillRect(-40, -44, 80, 80);
      });
    }
    const burn = burnOf(s);
    s.fade(Math.min(1, 0.9 * burn), () => {
      ctx.fillStyle = s.grad("balloon/lit", (c) => {
        const g = c.createRadialGradient(0, 30, 2, 0, 8, 46);
        g.addColorStop(0, "#FFF3B0f0");
        g.addColorStop(0.45, "#FFC35A88");
        g.addColorStop(1, "#FFB03A00");
        return g;
      });
      ctx.fillRect(-40, -44, 80, 80);
    });
    s.solid("balloon", 0, -4, 46, C.shadow, 0.42, 0.8);
    // The seams, from crown to throat.
    s.fade(0.3 * s.d1, () => s.strokes(SILK.band, 0.7, (c) => {
      for (let i = 0; i < GORES; i++) {
        const a = (i + 0.5) * STEP + s.yaw;
        if (Math.cos(a) < 0.05) continue;
        ENVELOPE.forEach(([r, y], k) => c[k ? "lineTo" : "moveTo"](Math.sin(a) * r, y));
      }
    }));
    ctx.restore();
    s.fade(0.45, () => {
      BALLOON.path(ctx);
      ctx.strokeStyle = SILK.band;
      ctx.lineWidth = Math.max(0.9, 0.5 * s.px);
      ctx.stroke();
    });
  },
  out: 0,
  muzzle(s, C) {
    const o = s.mouth;
    const y = 8.6 + s.headDy * 0.5;
    if (o > 0.02) {
      s.dot(0, y + 1.2 * o, 3.2 + 1.5 * o, 1.2 + 3.4 * o, C.mouth);
      s.dot(0, y + 1 + 2.8 * o, 1.9 + 0.8 * o, 1.6 * o, C.tongue);
      return;
    }
    const curl = 3.2 + 2.2 * s.happy - 6 * Math.min(1, Math.max(0, -s.slant)) - 3.4 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4.6, y - 1.4);
      c.quadraticCurveTo(0, y - 1.4 + curl, 4.6, y - 1.4);
    });
  },
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // The scoop round its throat, in the session's colour.
    const { ctx } = s;
    ctx.beginPath();
    ctx.moveTo(-girth(26.4) - 0.6, 26.4);
    ctx.lineTo(girth(26.4) + 0.6, 26.4);
    ctx.lineTo(8.4, THROAT + 1);
    ctx.lineTo(-8.4, THROAT + 1);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
  },
};

// ── The simit ───────────────────────────────────────────────────────────────
// A sesame simit from a street cart in Istanbul: two strands of dough twisted into a ring, thick with sesame, darker
// where the oven was hotter. It stands on its rim and has no feet: it rolls. At a walk only the twist of the dough
// turns and its face stays upright; at a run all of it rolls. Spun like a coin it goes lower and faster, and lies flat.

/** The ring: how far its middle line is from its middle, how thick the dough is, and how high its middle stands. */
export const RING = { mid: 26.5, thick: 9, y: 15.5, out: 35.5 } as const;
/** How many times the two strands go round each other. */
export const TWISTS = 6;
const SIMIT = new Outline(sym(...Array.from({ length: 13 }, (_, i) => [RING.out * Math.sin((i / 12) * Math.PI), RING.y - RING.out * Math.cos((i / 12) * Math.PI)] as [number, number])));
export const CRUST = { pale: "#E9B468", mid: "#CF8234", dark: "#A85C22", burnt: "#7E3E14", seed: "#F6E4B2", seedEdge: "#C99A54", paper: "#FFF8EC" } as const;
const SIMIT_HAND = shape([-4.6, 11.6], [-0.6, 9.8], [3.8, 11.4], [4.8, 15.6], [1.4, 19.2], [-3, 18.8], [-5.4, 15.6]);

/** Chance that is the same every time. */
export const chance = (n: number): number => {
  const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

const rolled = kept(() => ({ t: 0, stride: 0, far: 0, face: 0, psi: 0, low: 0 }));
/** Keeps count of its way: how far it has rolled, how much of that its face went along with, and how far it has spun. */
function rolling(s: Stage): { far: number; face: number; psi: number } {
  const r = rolled(s);
  const dt = clamp(s.t - r.t, 0, 0.1);
  r.t = s.t;
  let step = (((s.stride - r.stride) % 1) + 1) % 1;
  if (step > 0.5) step -= 1;
  r.stride = s.stride;
  if (s.still) return r;
  const went = Math.abs(s.pace) > 0.004 && s.hold > 0 ? (s.pace * s.reach * step) / s.hold : 0;
  r.far += went;
  // At a run its feet hold the ground for less of the stride: then all of it rolls, and afterwards it rights itself the short way.
  const runs = Math.abs(s.pace) > 0.004 ? clamp((0.47 - s.hold) / 0.05, 0, 1) : 0;
  r.face += (runs * went) / RING.out;
  if (runs < 0.5) r.face -= (r.face - Math.round(r.face / TAU) * TAU) * (1 - Math.exp(-dt * 5));
  // Spun like a coin: the lower, the faster. Up again it comes round to the front.
  const low = clamp(s.other, 0, 1);
  if (low > 0.02 && low < 0.995 && low >= r.low) r.psi += (5 + 17 * low) * dt;
  else if (low < 0.995) {
    const front = Math.round(r.psi / TAU) * TAU;
    r.psi += (front - r.psi) * (1 - Math.exp(-dt * 16));
    if (low === 0 && Math.abs(r.psi - front) < 0.01) r.psi = 0;
  }
  r.low = low;
  return r;
}
/** How far the twist of its dough has turned (rad, clockwise): it rolls on the floor without slipping. */
export const doughOf = (s: Stage): number => (rolling(s).far + s.aside) / RING.out;
/** How far its face has turned with it: at a run, and as far as it teeters (`Moves.own`). */
export const faceOf = (s: Stage): number => rolling(s).face + 0.26 * s.own;
/** Spun like a coin (`Moves.other`): how far it has come down, from upright to flat (rad), and how far round it is. */
export const spinOf = (s: Stage): readonly [low: number, round: number] => [clamp(s.other, 0, 1) * DOWN, rolling(s).psi];
/** Fresh from the oven in the morning, 0..1: it steams. */
export const steamOf = (s: Stage): number => smooth((s.hour - 4.5) / 1.5) * smooth((10.5 - s.hour) / 1.5) * (1 - s.asleep) * (s.still ? 0 : 1);

/** The sesame on it, seen from the front: where round the ring, how far from its middle line, which way it lies. */
const SEEDS = Array.from({ length: 84 }, (_, i) => [chance(i) * TAU, (chance(i + 100) - 0.5) * 2 * (RING.thick - 1.6), chance(i + 200) * Math.PI] as const);

export const simit: Character = {
  colors: {
    ...COMMON,
    headTop: CRUST.pale, headBottom: CRUST.mid, bodyTop: CRUST.pale, bodyBottom: CRUST.mid,
    belly: CRUST.seed, bellyMark: CRUST.seedEdge, wing: CRUST.mid, wingTip: CRUST.pale, wingEdge: CRUST.seed,
    shadow: "#6B3210", line: "#5A2A0E", lid: "#D9924A", irisRim: "#2E1405", iris: "#7A4A1E", pupil: "#1A0A03",
    beak: "#5A2A0E", beakDark: "#3E1A06", nose: "#5A2A0E", mouth: "#5A1C10", tongue: "#F59A7A", feet: CRUST.dark, crease: CRUST.burnt,
    blush: "#F07A3C", mark: CRUST.dark, light: "#FFF3D6", inner: CRUST.seed,
  },
  head: SIMIT,
  eye: { x: 16.4, y: -5.4, r: 7.4 },
  shoulder: { x: 34, y: 24 },
  bust: [37, -22, 52],
  signs: { bang: [46, -34], question: [-46, -34], z: [34, -30], dots: [36, -34], drop: [42, -18], voice: [44, -10], badge: -52, ring: 42 },
  // On the top of its ring.
  wears: {
    hat: { y: -17, size: 0.8, sag: 0.6 }, party: { x: -9, y: -17.6, tilt: -0.22, size: 0.85 }, crown: { x: 0, y: -18, size: 0.8 }, cap: { y: -16.4, size: 0.84 }, beret: { y: -16.8, size: 0.84 },
    flower: { x: 27, y: -9 }, bow: { x: -24, y: -12, tilt: -0.5 }, shades: { y: -14 }, arms: 37,
  },
  limbsInFront: true,
  fluff: 0,
  blush: 0.45,
  neck: 0,
  hasTail: false,
  nape: () => {},
  glides: true,
  // No feet, but a stride all the same: so far it rolls in so long, and `rolling` tells a run by how short it holds.
  gait: { stride: 0.8, hold: 0.5, up: 0, bob: 0 },
  // A crust: it neither gives nor swells.
  stiff: 0.85,
  round: 36,
  flows: (s) => 24 * steamOf(s) + 60 * Math.min(1, Math.abs(s.pace)) + (s.other > 0.02 && s.other < 0.99 ? 200 : 0),
  torso() {},
  limb(s, C, raise) {
    // A short arm of the same dough, and a round hand.
    const { ctx } = s;
    ctx.rotate(-0.14 * s.holding);
    s.taper(0, -1, 9 + 3 * s.holding + 2.4 * Math.min(1, raise), DOWN + 0.14, 6.4, 5, (u) => 0.3 * u + 0.8 * s.lag * u);
    ctx.fillStyle = s.down2("simit/arm", -2, 16, C.wing, CRUST.dark);
    ctx.fill();
    ctx.save();
    ctx.translate(s.spine[32], s.spine[33] - 14);
    s.fill(SIMIT_HAND, C.wingTip);
    s.solid("simit/hand", 0, 14, 6, C.shadow, 0.4, 0.8);
    ctx.restore();
  },
  behind(s) {
    const { ctx } = s;
    // It turns about its own middle, with all of it when it runs or teeters; spun like a coin it is seen edge on and comes down.
    const [low, round] = spinOf(s);
    ctx.translate(0, RING.y + RING.mid * (1 - Math.cos(low)));
    if (low > 0.001 || round !== 0) ctx.scale(Math.max(0.25, Math.sqrt(Math.cos(round) ** 2 + (Math.sin(round) * Math.sin(low)) ** 2)), Math.max(0.25, Math.cos(low)));
    ctx.rotate(faceOf(s));
    ctx.translate(0, -RING.y);
  },
  skin(s, C) {
    const { ctx } = s;
    const [y0, R, T] = [RING.y, RING.mid, RING.thick];
    const ring = () => {
      ctx.beginPath();
      ctx.arc(0, y0, RING.out, 0, TAU);
      ctx.arc(0, y0, R - T, 0, TAU, true);
    };
    const dough = doughOf(s) - faceOf(s);
    ctx.save();
    ring();
    ctx.clip("evenodd");
    ctx.fillStyle = s.grad("simit/crust", (c) => {
      const g = c.createRadialGradient(0, y0, R - T, 0, y0, RING.out);
      g.addColorStop(0, CRUST.dark);
      g.addColorStop(0.22, CRUST.mid);
      g.addColorStop(0.55, CRUST.pale);
      g.addColorStop(0.85, CRUST.mid);
      g.addColorStop(1, CRUST.dark);
      return g;
    });
    ctx.fillRect(-40, y0 - 40, 80, 80);
    ctx.save();
    ctx.translate(0, y0);
    ctx.rotate(dough);
    // Where the oven was hotter.
    s.fade(0.34, () => {
      for (const [a, far, r] of [[0.5, 4, 9], [2.3, -3, 7], [3.6, 5, 10], [5.2, 2, 8]] as const) s.dot((R + far) * Math.sin(a), -(R + far) * Math.cos(a), r, r * 0.7, CRUST.burnt, a);
    });
    // The two strands, where the one goes under the other.
    for (let k = 0; k < 2 * TWISTS; k++) {
      const a = (k / (2 * TWISTS)) * TAU;
      ctx.save();
      ctx.rotate(a);
      s.strokes(`${CRUST.burnt}b0`, 1.7, (c) => {
        c.moveTo(-4.6, -(R - T + 0.6));
        c.bezierCurveTo(-3, -(R - 3), 3, -(R + 3), 4.6, -(R + T - 0.6));
      });
      s.fade(0.5 * s.d1, () => s.strokes("#FFE2A8", 1.3, (c) => {
        c.moveTo(-2.4, -(R - T + 1.6));
        c.bezierCurveTo(-0.8, -(R - 3), 5, -(R + 2.4), 6.6, -(R + T - 1.6));
      }));
      ctx.restore();
    }
    // Sesame, thick on it.
    s.fade(s.d1, () => {
      for (const [a, far, lies] of SEEDS) {
        const [x, y] = [(R + far) * Math.sin(a), -(R + far) * Math.cos(a)];
        s.dot(x, y + 0.3, 1.5, 0.9, CRUST.seedEdge, lies);
        s.dot(x, y, 1.3, 0.72, CRUST.seed, lies);
      }
    });
    ctx.restore();
    s.solid("simit", 0, y0, 44, C.shadow, 0.4, 0.7);
    ctx.restore();
    s.fade(0.5, () => {
      ring();
      ctx.strokeStyle = CRUST.burnt;
      ctx.lineWidth = Math.max(0.9, 0.5 * s.px);
      ctx.stroke();
    });
  },
  out: 0,
  muzzle(s, C) {
    const o = s.mouth;
    const y = RING.y + RING.mid + s.headDy * 0.3;
    if (o > 0.02) {
      s.dot(0, y + 0.8 * o, 3.2 + 1.4 * o, 1.2 + 3 * o, C.mouth);
      s.dot(0, y + 0.8 + 2.4 * o, 1.9 + 0.7 * o, 1.4 * o, C.tongue);
      return;
    }
    // A street seller's mouth: up at one corner.
    const curl = 3 + 2.2 * s.happy - 5.6 * Math.min(1, Math.max(0, -s.slant)) - 3.4 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-5, y - 1);
      c.quadraticCurveTo(0.8, y - 1 + curl, 5, y - 2.2);
    });
  },
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // The paper it is handed over in, in the session's colour: under it, folded up at both ends.
    const { ctx } = s;
    ctx.beginPath();
    ctx.moveTo(-17, 44.4);
    ctx.lineTo(-13.6, 47.6);
    ctx.quadraticCurveTo(0, 53.4, 13.6, 47.6);
    ctx.lineTo(17, 44.4);
    ctx.lineTo(19.4, 48.4);
    ctx.quadraticCurveTo(0, 56.4, -19.4, 48.4);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
  },
  cap(s) {
    // Fresh from the oven: three threads of steam, which go up and are gone.
    const much = steamOf(s);
    if (much < 0.02 || s.d1 <= 0.01) return;
    for (let i = 0; i < 3; i++) {
      const u = (s.t * 0.32 + i / 3) % 1;
      const x = -12 + 12 * i;
      s.fade(0.5 * much * s.d1 * Math.sin(u * Math.PI), () => s.strokes("#FFFFFF", 1.8, (c) => {
        c.moveTo(x, -23 - 14 * u);
        c.bezierCurveTo(x + 4, -27 - 14 * u, x - 4, -31 - 14 * u, x + 1.6 * Math.sin(s.t + i), -36 - 14 * u);
      }));
    }
  },
};
