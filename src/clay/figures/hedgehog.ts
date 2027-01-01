// The hedgehog, in the round.

import { bristles, curled, halves, hedgehog as flat, HOG_BALL_Y, HOG_HOOD, HOG_ROLL, leafAt, leafOf, rolls, snuffs } from "../../baykus/meadow";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Arm, Figure, Move, Part, Pose } from "../figure";
import { field, profile } from "../relief";
import { ball, blown, cut, facing, join, limb, meet, swell, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { arm, CLAY, ear, eyeOf, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const { sin, cos, hypot, sqrt, acos, atan2, round, floor, max, min, PI } = Math;
const TAU = 2 * PI;
/** Spines: horn that has been handled smooth, with a little light on it. */
const QUILL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.2 };

// ── A coat of spines ─────────────────────────────────────────────────────────

/** A coat: the solid, how far up a spine a place is (0 at the skin, 1 at its end), and a number for each spine that is its own. */
interface Coat {
  solid: Solid;
  high: (x: number, y: number, z: number) => number;
  which: (x: number, y: number, z: number) => number;
}

/** Chance that is the same every time. */
const dice = (n: number): number => {
  const v = sin(n * 127.1 + 311.7) * 43758.5453;
  return v - floor(v);
};

/**
 * Spines on `skin`: in rings about an axis through `mid`, each ring a step out of line with the last, as scales lie.
 * Every spine stands on the skin where a ray from the middle meets it, and is combed towards `comb`. A place is only
 * ever asked about the few spines next to it, so hundreds of them cost no more than a handful.
 */
function coat(skin: Solid, mid: V3, axis: V3, o: { from: number; to: number; gap: number; far: number; long: number; comb: V3; lean: number; wide: number; end: number; where?: Solid }): Coat {
  const al = hypot(...axis);
  const A: V3 = [axis[0] / al, axis[1] / al, axis[2] / al];
  // Two ways across it.
  const e0: V3 = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v: V3): V3 => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const E1 = unit(cross(A, e0));
  const E2 = cross(A, E1);
  const step = o.gap / o.far;
  const rings = max(1, round((o.to - o.from) / step) + 1);
  const count: number[] = [];
  const first: number[] = [];
  const data: number[] = [];
  let n = 0;
  for (let i = 0; i < rings; i++) {
    const th = o.from + i * step;
    const many = max(1, round((TAU * o.far * sin(th)) / o.gap));
    count.push(many);
    first.push(n);
    for (let j = 0; j < many; j++, n++) {
      const ph = ((j + 0.5 * (i % 2) + 0.3 * (dice(n) - 0.5)) / many) * TAU;
      const d: V3 = [0, 1, 2].map((k) => A[k] * cos(th) + (E1[k] * cos(ph) + E2[k] * sin(ph)) * sin(th)) as unknown as V3;
      // In from far out until the skin is met.
      let far = 90;
      let hit = false;
      for (let s = 0; s < 80; s++) {
        const v = skin(mid[0] + d[0] * far, mid[1] + d[1] * far, mid[2] + d[2] * far);
        if (v < 0.03) { hit = true; break; }
        far -= max(0.05, v * 0.8);
        if (far < 0) break;
      }
      const P: V3 = [mid[0] + d[0] * far, mid[1] + d[1] * far, mid[2] + d[2] * far];
      if (!hit || (o.where && o.where(P[0], P[1], P[2]) > -0.4)) { data.push(0, 0, 0, 0, 0, 0, 0); continue; }
      const N = facing(skin, P[0], P[1], P[2], 0.8);
      const to = unit([N[0] + o.lean * o.comb[0], N[1] + o.lean * o.comb[1], N[2] + o.lean * o.comb[2]]);
      const long = o.long * (0.86 + 0.28 * dice(n + 7.3));
      data.push(P[0] - 1.6 * N[0], P[1] - 1.6 * N[1], P[2] - 1.6 * N[2], P[0] + to[0] * long, P[1] + to[1] * long, P[2] + to[2] * long, 1);
    }
  }
  const S = new Float32Array(data);
  /** The nearest of the spines round a place, and which one that is. */
  let nearest = 0;
  const spines = (x: number, y: number, z: number): number => {
    const vx = x - mid[0];
    const vy = y - mid[1];
    const vz = z - mid[2];
    const r = sqrt(vx * vx + vy * vy + vz * vz) || 1e-6;
    const th = acos(max(-1, min(1, (vx * A[0] + vy * A[1] + vz * A[2]) / r)));
    const turn = atan2(vx * E2[0] + vy * E2[1] + vz * E2[2], vx * E1[0] + vy * E1[1] + vz * E1[2]) / TAU;
    const ring = round((th - o.from) / step);
    let best = 1e9;
    for (let i = max(0, ring - 1); i <= min(rings - 1, ring + 1); i++) {
      const many = count[i];
      const at = round(turn * many - 0.5 * (i % 2));
      for (let dj = -1; dj <= 1; dj++) {
        const k = first[i] + ((((at + dj) % many) + many) % many);
        const q = 7 * k;
        if (S[q + 6] === 0) continue;
        const ex = S[q + 3] - S[q];
        const ey = S[q + 4] - S[q + 1];
        const ez = S[q + 5] - S[q + 2];
        const px = x - S[q];
        const py = y - S[q + 1];
        const pz = z - S[q + 2];
        const u = max(0, min(1, (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)));
        const dx = px - ex * u;
        const dy = py - ey * u;
        const dz = pz - ez * u;
        const d = sqrt(dx * dx + dy * dy + dz * dz) - (o.wide + (o.end - o.wide) * u);
        if (d < best) {
          best = d;
          nearest = k;
        }
      }
    }
    return best;
  };
  const reach = o.long * 1.2 + 3;
  const solid: Solid = (x, y, z) => {
    const d = skin(x, y, z);
    // Far from any spine there is only the skin to ask.
    if (d > reach || d < -4) return d;
    const e = spines(x, y, z);
    const h = max(1.5 - Math.abs(d - e), 0) / 1.5;
    return min(d, e) - (h * h * 1.5) / 4;
  };
  return {
    solid,
    high: (x, y, z) => max(0, min(1, skin(x, y, z) / (o.long * 0.92))),
    which: (x, y, z) => { spines(x, y, z); return nearest; },
  };
}

/** Dark where a spine grows, pale at its end, and no two of them quite alike. */
function quills(c: Coat): Paint {
  const [deep, mid, end] = [rgb(C.mark), rgb("#7A5A42"), rgb("#F4E0BC")];
  return (x, y, z) => {
    const h = c.high(x, y, z);
    const own = 0.86 + 0.28 * dice(c.which(x, y, z) + 0.5);
    const base = mixed(mid, deep, soft(h, 0.05, 0.45));
    const col = mixed(base, end, soft(h, 0.5, 0.86));
    return [col[0] * own, col[1] * own, col[2] * own];
  };
}

// ── Head ─────────────────────────────────────────────────────────────────────

const skull = blown(profile([-38, 8], [-36, 18], [-30, 27], [-21, 31.6], [-11, 33.2], [-2, 31], [6, 24.6], [12, 15], [16, 6]), -38, 16, 0.86, 2.1);
// A small pointed snout, a little up: it leads the whole of it.
const snout = limb([0, -4.6, 22], [0, -3.2, 38.5], 9.6, 4.4);
const head = join(5, skull, snout);
/** Where the hood lies: behind its face, and over its forehead in points. */
const HOOD = field(HOG_HOOD, 0.9);
const hooded: Solid = (x, y, z) => min(HOOD(x, y), z - 3);
const hoodSkin = meet(1.6, swell(skull, 2.3), hooded);
const EAR_AT: V3 = [25.4, -25.6, 8];
const hood = coat(hoodSkin, [0, -10, 0], [0, -0.42, -0.9], {
  from: 0.2, to: 2.25, gap: 9.4, far: 35, long: 8.6, comb: [0, 0.3, -1], lean: 0.55, wide: 3.9, end: 1.6,
  // None where the hood ends, nor where an ear stands.
  where: (x, y, z) => max(hooded(x, y, z), 6.5 - hypot(Math.abs(x) - EAR_AT[0], y - EAR_AT[1], z - EAR_AT[2])),
});

/** What its head makes of being rolled up: it shrinks into the ball, and is not there at all once it is one. */
const tucks = (p: Pose, more?: Move): Move | null => {
  const [, b] = halves(curled(p.g));
  if (b > 0.97) return null;
  return b < 0.004 && !more ? {} : { ...more, about: [0, 12, 0], size: (typeof more?.size === "number" ? more.size : 1) * (1 - 0.78 * b) };
};

const coatOn: Part = {
  on: "head", root: [0, -10, 0], loose: 0,
  form: { solid: hood.solid, from: [-50, -56, -49], to: [50, 22, 38], fine: 2.6, paint: quills(hood), gives: (x, y, z) => soft(hood.high(x, y, z), 0.12, 1) },
  stuff: QUILL,
  // They stand up in a fright, lie back as it rises, and are shaken straight.
  bend: ({ g }) => {
    const up = bristles(g);
    const shake = g.still ? 0 : 0.5 * Math.max(0, -g.other) * sin(g.t * 41);
    return [0.26 * up - 0.16 * g.lag, 0.22 * shake, 0.1 * g.quiver + 0.16 * shake];
  },
  moves: (p) => {
    const [h] = halves(curled(p.g));
    // Afraid, it has them down to its eyes.
    return tucks(p, { turn: [0.3 * h, 0, 0], size: 1 + 0.05 * h + 0.07 * bristles(p.g) });
  },
};

const nose: Part = {
  on: "head", root: [0, -4, 40],
  form: { solid: ball([0, -4.2, 42], 3.9, 3.4, 3.2), from: [-7, -10, 36], to: [7, 2, 48], fine: 0.95, paint: plain(C.nose) },
  stuff: HORN,
  moves: (p) => {
    const { g } = p;
    const at = snuffs(g);
    const goes = g.still ? 0 : at * sin(g.t * 31);
    return tucks(p, { at: [0, -0.9 * at + 0.6 * goes - 0.4 * g.mouth, 0.5 * at], turn: [0, 0, 0.1 * g.twitch(1)], size: 1 + 0.07 * goes });
  },
};

const headPaint: Paint = (() => {
  const base = fading(-30, 14, C.headTop, C.headBottom);
  const [warm, pale] = [rgb("#F3D3AE"), rgb(C.belly)];
  return (x, y, z, nx, ny, nz) => {
    // Paler down its snout, warmer where its cheeks are.
    let c = mixed(base(x, y, z, nx, ny, nz), pale, 0.7 * soft(z, 30, 40));
    c = mixed(c, warm, 0.4 * soft(-hypot(Math.abs(x) - 21, y - 1), -11, -4));
    return c;
  };
})();

// ── Body ─────────────────────────────────────────────────────────────────────

const body = blown(profile([-10, 10], [-4, 15.6], [6, 20], [18, 23.4], [30, 24.6], [40, 22.6], [47, 16.6], [50.5, 10]), -10, 50.5, 0.88, 2.05, (y) => 1.6 * soft(y, 4, 32));
const backed: Solid = (_x, _y, z) => z - 4;
const backSkin = meet(1.6, swell(body, 2.1), backed);
const back = coat(backSkin, [0, 24, -2], [0, 0.12, -1], {
  from: 0.22, to: 1.78, gap: 9.4, far: 27, long: 8.4, comb: [0, 1, -0.3], lean: 0.55, wide: 3.9, end: 1.6, where: backed,
});

/** The same for what is on its body: into the middle of the ball. */
const folds = (p: Pose, grows = 0): Move | null => {
  const [h, b] = halves(curled(p.g));
  if (b > 0.97) return null;
  return h < 0.004 ? {} : { about: [0, HOG_BALL_Y + 4, 0], size: (1 + grows * h) * (1 - 0.8 * b) };
};

const coatBack: Part = {
  on: "body", root: [0, 24, -2], loose: 0,
  form: { solid: back.solid, from: [-40, -18, -42], to: [40, 60, 18], fine: 2.5, paint: quills(back), gives: (x, y, z) => soft(back.high(x, y, z), 0.12, 1) },
  stuff: QUILL,
  bend: ({ g }) => [0.22 * bristles(g) - 0.16 * g.lag, 0.2 * (g.still ? 0 : Math.max(0, -g.other) * sin(g.t * 41 + 1)), 0],
  moves: (p) => folds(p, 0.1 + 0.06 * bristles(p.g)),
};

// ── Rolled up ────────────────────────────────────────────────────────────────

const BALL: V3 = [0, HOG_BALL_Y, 0];
const round2 = coat(ball(BALL, 25.6), BALL, [1, 0, 0], { from: 0.2, to: PI - 0.2, gap: 9.6, far: 25.6, long: 8.2, comb: [0, 0.5, -1], lean: 0.35, wide: 3.9, end: 1.6 });
const rolled: Part = {
  on: "body", root: BALL, loose: 0,
  form: { solid: round2.solid, from: [-39, -21, -39], to: [39, 57, 39], fine: 2.8, paint: quills(round2), gives: (x, y, z) => soft(round2.high(x, y, z), 0.12, 1) },
  stuff: QUILL,
  bend: ({ g }) => [0.2 * bristles(g), 0, 0],
  moves: ({ g }) => {
    const [, b] = halves(curled(g));
    if (b < 0.02) return null;
    const r = rolls(g);
    // Forwards as it runs, and sideways as far as a trick takes it to the side.
    return { about: BALL, turn: [r.far, 0, g.aside / HOG_ROLL], size: 0.5 + 0.5 * soft(b, 0, 0.8) };
  },
};

// ── The leaf it keeps ────────────────────────────────────────────────────────

const LEAF_AT: V3 = [17, -47, 4];
const leafSolid: Solid = (() => {
  const blade = ball([0, 0, 0], 5.2, 7.4, 1.5);
  const stalk = limb([0, 6, 0], [0.6, 10.4, 0], 0.9, 0.7);
  const s = join(1, blade, stalk);
  return (x, y, z) => s(x - LEAF_AT[0], y - LEAF_AT[1], z - LEAF_AT[2]);
})();
const leaf: Part = {
  on: "head", root: LEAF_AT,
  form: {
    solid: leafSolid, from: [9, -58, 0], to: [25, -33, 8], fine: 0.95,
    paint: (() => {
      const [a, b, vein] = [rgb("#F0A23A"), rgb("#C9541E"), rgb("#8A3A12")];
      return (x, y): Rgb => mixed(mixed(a, b, soft(y - LEAF_AT[1], -7, 7)), vein, 0.7 * soft(-Math.abs(x - LEAF_AT[0]), -0.9, -0.2));
    })(),
  },
  stuff: { ...CLAY, gloss: 0.3 },
  moves: ({ g }) => {
    const [down, there] = leafOf(g);
    if (there < 0.02) return null;
    const [x, y, turn] = leafAt(down);
    const sails = g.still ? 0 : (1 - down) * sin(g.t * 6);
    return { at: [x - LEAF_AT[0], y - LEAF_AT[1], 3 * (1 - down)], turn: [0.9 - 0.5 * down + 0.6 * sails, 0.8 * sails, turn - 0.5], size: there };
  },
};

const hand = arm(C, { long: 15.5, thick: 4.5, paw: 4.5, sock: C.feet, from: 0.66 });
const foot = paw(C, { wide: 6.6, long: 8.4, high: 4.8 });
const earOn = ear(C, { at: EAR_AT, tip: [31, -34.4, 6.5], wide: 8.2, round: 4.4, deep: 0.7, inner: C.inner, outer: ["#7A5A42", C.wingTip], up: 0.25, down: 0.8, swing: 0.3 });

const inn = (a: Arm, h: number): Arm => ({ raise: a.raise * (1 - h), wave: a.wave * (1 - h), fore: a.fore + 0.45 * h });

export const hedgehog: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: hoodSkin, from: [-37, -42, -32], to: [37, 20, 47], fine: 2.2, paint: headPaint }, stuff: PLUSH, moves: (p) => tucks(p) },
    coatOn, nose, leaf,
    { ...earOn, moves: (p, side) => tucks(p, earOn.moves!(p, side) ?? undefined) },
    { on: "body", form: { solid: body, under: backSkin, from: [-29, -14, -27], to: [29, 55, 29], fine: 2.4, paint: fading(-8, 50, C.belly, C.bellyMark) }, stuff: PLUSH, moves: (p) => folds(p) },
    coatBack, rolled,
    { ...hand, moves: (p) => folds(p) },
    { ...foot, moves: (p) => { const [, b] = halves(curled(p.g)); return b > 0.97 ? null : { size: 1 - b }; } },
  ],
  head: join(0, head, hoodSkin),
  eye: {
    ...eyeOf(C, { x: 12.8, y: -11.6, r: 8, tall: 1.05, sunk: 0.28, ahead: 0.5 }, C.headBottom),
    rides: (p) => tucks(p) ?? { size: 0.001 },
  },
  mouth: mouthOf(C, { y: 5.6, wide: 3.6, tall: 4.4 }),
  cheeks: { x: 21.5, y: 0.5, r: 5.6, color: rgb(C.blush) },
  collar: { y: 15, r: 17.5, deep: 0.9 },
  // What it wears round its neck lies on its spines, where it is seen.
  throat: { y: 15 },
  shoulder: [19.5, 11.5, 7],
  foot: [10.4, 0, 12],
  headBall: [0, -12, 0, 27],
  bodyBall: [0, 27, 0, 21],
  wears: { hat: { at: [0, -40, 0] } },
  // Rolled up, it is a ball of quills and nothing else: its hat is in there with it.
  tucked: (p) => halves(curled(p.g))[1],
  crown: (p) => ({ size: 1 - halves(curled(p.g))[1], about: [0, -34, 0] }),
  // Drawn in, its head is low between its shoulders and its hands are before it; rolled up, its face is at its belly.
  bears: (p) => {
    const c = curled(p.g);
    if (c < 0.004) return p;
    const [h, b] = halves(c);
    return {
      ...p, headDy: p.headDy + 7 * h + 4 * b, pitch: p.pitch + 0.12 * h + 1.05 * b, yaw: p.yaw * (1 - b), roll: p.roll * (1 - b),
      eyes: { ...p.eyes, size: p.eyes.size * Math.max(0.001, 1 - b) }, arms: [inn(p.arms[0], h), inn(p.arms[1], h)],
    };
  },
};

void cut;
