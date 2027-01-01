// The octopus, in the round: a soft bell of a head, and under it eight arms that each curl and trail by themselves.

import { octopus as flat } from "../../baykus/others";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Part, Pose } from "../figure";
import { blown, front, join, limb, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, halves, studs } from "./common";

const C = flat.colors;
/** Wet and smooth: it throws a little of the lamp back. */
const SKIN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.3 };
const { sin, cos, hypot, min, max } = Math;

// ── The mantle ───────────────────────────────────────────────────────────────

const MANTLE = sym([0, -49], [16, -47.4], [31, -38], [39.4, -20], [38.4, 0], [31, 14], [17, 21.6], [0, 23]);
const half = halves(MANTLE);
const [TOP, BOTTOM] = [-48.6, 22.6];
/** Its crown hangs a little back, as a sack does. */
const hangs = (y: number) => -3 * soft(-y, 2, 46);
/** In front it is as broad as it was drawn, and as full below its eyes as above them: a face that stands upright for them to sit in. */
const face = blown(half, TOP, BOTTOM, (y) => 0.9 + 0.04 * soft(-y, 0, 40) + 0.14 * soft(y, -13, 11), 2.4, hangs);
/** Behind it is round as a ball is, from above and from the side. */
const dome = blown(half, TOP, BOTTOM, (y) => min(1.6, (38 * Math.sqrt(max(0.03, 1 - ((y + 13) / 36.4) ** 2))) / max(half(y), 4)), 2, hangs);
const bell: Solid = (x, y, z) => {
  const k = soft(z, -7, 7);
  return k >= 1 ? face(x, y, z) : k <= 0 ? dome(x, y, z) : dome(x, y, z) + (face(x, y, z) - dome(x, y, z)) * k;
};

/** The pale spots on its crown: the five it was drawn with, and those on the sides and the back of it that nobody saw. */
const SPOTS: readonly (readonly [x: number, y: number, r: number, back?: 1])[] = [
  [-20, -27, 4.4], [-11.6, -34.6, 2.6], [15, -32, 3.6], [24.6, -23, 2.4], [6.4, -37.6, 1.8], [-30.5, -16, 2.2], [31.5, -10, 1.7],
  [14, -30, 4.2, 1], [-17, -33, 3, 1], [-4, -21, 2.2, 1], [27, -17, 2.4, 1], [-28, -19, 3.4, 1], [3, -39, 2, 1], [-9, -8, 1.6, 1], [19, -4, 2, 1],
];
const behind: Solid = (x, y, z) => bell(x, y, -z);
const spots = studs(bell, SPOTS.map(([x, y, r, back]) => [x, y, back ? -front(behind, x, y) : front(bell, x, y), r] as const));

/** What the crown does: it rises with its mood as ears would, and breathes. Its face stays where it is. */
const crown = ({ g }: Pose) => ({ size: [1, 1 + 0.09 * g.up - 0.08 * g.down + 0.06 * g.flick + 0.012 * g.breath - 0.05 * g.pet, 1] as const, about: [0, 16, 0] as const });
/** And its top is soft: it wobbles when it is glad, and comes after when the rest of it has gone somewhere. */
const flop = ({ g }: Pose): V3 => [0, 0, 0.44 * g.wag + 2 * g.quiver];
/** Half as far as its weight would take it: it is a head, and has a face to keep. */
const soften = (_x: number, y: number) => 0.5 * soft(-y, 16, 50);
/** How its crown swings by its own weight: slowly, and soon at rest. Its spots go with it to a hair. */
const JELLY = [2.6, 0.35] as const;

const coat: Paint = (() => {
  const base = fading(-49, 23, C.headTop, C.headBottom);
  const pale = rgb(C.belly);
  // Paler underneath, where the arms begin.
  return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), pale, 0.5 * soft(ny, 0.35, 0.95));
})();

// ── The arms ─────────────────────────────────────────────────────────────────

interface Arm {
  /** Where it grows from, and which way round from the front it heads (rad). */
  at: V3; phi: number;
  long: number; thick: number; tip: number;
  /** How steeply it leaves (rad below level), how far it curls in all, and how far its end goes round to the side. */
  dive: number; curl: number; twist: number;
  /** It lies on the floor at its lowest. */
  lies: boolean;
}

/** An arm's middle line, with its thickness; and for each point which way its inside looks, and its side. */
function line({ at, phi, long, thick, tip, dive, curl, twist, lies }: Arm): { P: [number, number, number, number][]; N: V3[]; B: V3[] } {
  const n = 13;
  const P: [number, number, number, number][] = [];
  const [N, B]: [V3[], V3[]] = [[], []];
  let [x, y, z] = at;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const e = dive - curl * (0.22 * u + 0.78 * u * u);
    const a = phi + twist * u * u;
    P.push([x, y, z, thick + (tip - thick) * u ** 0.8]);
    N.push([sin(a) * sin(e), -cos(e), cos(a) * sin(e)]);
    B.push([cos(a), 0, -sin(a)]);
    x += (long / n) * sin(a) * cos(e);
    y += (long / n) * sin(e);
    z += (long / n) * cos(a) * cos(e);
  }
  if (lies) {
    // Down to the floor and no further: it stands on them.
    const low = max(...P.map((p) => p[1] + p[3]));
    const k = (50.9 - at[1]) / (low - at[1]);
    for (const p of P) p[1] = at[1] + (p[1] - at[1]) * k;
  }
  return { P, N, B };
}

/** Where along it a place is, 0 at its root to 1 at its tip, and which of its points is nearest. */
function along(P: readonly (readonly [number, number, number, number])[], x: number, y: number, z: number): [u: number, i: number] {
  let [best, at, near] = [Infinity, 0, 0];
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [P[i], P[i + 1]];
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
    const d = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (a[3] + (b[3] - a[3]) * t);
    if (d < best) [best, at, near] = [d, (i + t) / (P.length - 1), t < 0.5 ? i : i + 1];
  }
  return [at, near];
}

/** Where its suckers sit, along it: two rows on its inside, which its curl turns to whoever looks. */
const SUCKERS = [0.24, 0.36, 0.47, 0.58, 0.68, 0.78, 0.87] as const;

/**
 * One arm, made for your right. Its outer half curls about the place it lies on (`bend`); all of it swings in its
 * root when it takes a step or hangs (`moves`). `beat`: how far behind the others it is with everything it does.
 */
function arm(on: "body" | "limb", it: Arm, beat: number, after: readonly [number, number]): Part {
  const { P, N, B } = line(it);
  const rope = join(1.6, ...P.slice(1).map((b, i) => limb([P[i][0], P[i][1], P[i][2]], [b[0], b[1], b[2]], P[i][3], b[3])));
  const cups: [number, number, number, number][] = [];
  for (const u of SUCKERS) {
    const i = Math.round(u * (P.length - 1));
    const [x, y, z, r] = P[i];
    const s = 0.26 * r + 0.6;
    for (const row of [-1, 1]) {
      const [c, w] = [cos(0.8) * (r - 0.5 * s), row * sin(0.8) * (r - 0.5 * s)];
      cups.push([x + N[i][0] * c + B[i][0] * w, y + N[i][1] * c + B[i][1] * w, z + N[i][2] * c + B[i][2] * w, s]);
    }
  }
  const cup: Solid = (x, y, z) => {
    let d = Infinity;
    for (const [cx, cy, cz, r] of cups) d = min(d, hypot(x - cx, y - cy, z - cz) - r);
    return d;
  };
  const solid: Solid = (x, y, z) => { const d = rope(x, y, z); return d > 3 ? d : min(d, cup(x, y, z)); };
  // What it bends about: where it comes to lie.
  const mid = P[Math.round(0.42 * (P.length - 1))];
  const end = P[P.length - 1];
  const reach = hypot(end[0] - it.at[0], end[2] - it.at[2]);
  const [cf, sf] = [cos(it.phi), sin(it.phi)];
  const lo = [0, 1, 2].map((k) => min(...P.map((p) => p[k] - p[3])) - 4) as [number, number, number];
  const hi = [0, 1, 2].map((k) => max(...P.map((p) => p[k] + p[3])) + 4) as [number, number, number];
  const paint: Paint = (() => {
    const base = on === "limb" ? fading(-3, 38, C.wing, C.wingTip) : fading(14, 60, C.bodyTop, C.bodyBottom);
    const [teal, pale] = [rgb(C.feet), rgb(C.belly)];
    return (x, y, z, nx, ny, nz) => {
      const [, i] = along(P, x, y, z);
      // Paler on its inside, and each sucker a bead of sea-green.
      const inner = nx * N[i][0] + ny * N[i][1] + nz * N[i][2];
      const c = mixed(base(x, y, z, nx, ny, nz), pale, 0.3 * soft(inner, 0.1, 0.9));
      return mixed(c, teal, soft(-cup(x, y, z), -0.45, 0.15));
    };
  })();
  return {
    on, both: true, root: [mid[0], mid[1], mid[2]],
    form: { solid, from: lo, to: hi, fine: 1.25, paint, gives: (x, y, z) => soft(along(P, x, y, z)[0], 0.36, 1) },
    stuff: SKIN,
    bend: ({ g, arms }, side) => {
      const sway = g.still ? 0 : g.live * sin(g.t * 1.7 + beat + 0.9 * side);
      const raise = on === "limb" ? min(1.2, arms[side < 0 ? 0 : 1].raise) : 0;
      // Joy curls them up, a low mood lets them hang; what trails, trails.
      // Joy curls them up, a low mood lets them hang; one of them twitches now and then.
      // Held up, it opens out.
      const curl = 0.1 * sway + 0.34 * g.happy + 0.2 * g.joy + 0.18 * g.up - 0.42 * g.down - 0.25 * g.asleep - 0.8 * raise + 0.12 * g.puff + 0.4 * g.twitch(side) + g.quiver;
      const aside = 0.16 * (g.still ? 0 : g.live * sin(g.t * 1.1 + 2 * beat + side));
      return [-curl * cf, aside, -curl * sf];
    },
    // An arm it raises goes out to the side, a little to the front, and no higher: up there is its own head.
    moves: on === "limb" ? ({ arms }, side) => {
      const raise = min(1.5, arms[side < 0 ? 0 : 1].raise);
      return { turn: [-0.3 * min(1, raise), 0, 2.05 * raise - 1.6 * soft(raise, 0, 1.2)], about: [0, 0, 0] };
    } : ({ g, faces, sit }, side) => {
      // It walks on them, crosswise. While the rest of it goes up they stay on the floor as long as they reach, and it sits down on them.
      const step = g.footfall(side * reach * sf, after[side < 0 ? 0 : 1]);
      const [dx, dy] = [step.x, step.y];
      const swing = (dx * (side * cos(faces) * cf - sin(faces) * sf)) / reach;
      const down = (dy + min(7, max(0, g.lift - g.bob)) + 4 * g.aloft - 8 * sit) / reach;
      const lift = -down + 0.1 * g.puff;
      return { turn: [-lift * cf, swing, -lift * sf], about: it.at };
    },
    loose: [1.8, 0.15],
  };
}

// Three pairs under it, and the pair it waves with: those hang from under the rim of its bell.
const CORE = sym([0, 0], [16, 2], [22, 14], [18, 28], [9, 36], [0, 37]);
const core = blown(halves(CORE), 0.6, 36.7, 0.95);
const round = (phi: number, far: number, y: number): V3 => [far * sin(phi), y, far * cos(phi)];

const armFore = arm("body", { at: round(0.5, 7, 22), phi: 0.5, long: 47, thick: 6.5, tip: 1.8, dive: 1.12, curl: 2.5, twist: 0.5, lies: true }, 3.7, [0, 0.5]);
const armSide = arm("body", { at: round(1.32, 10, 20), phi: 1.32, long: 58, thick: 7, tip: 1.8, dive: 1.05, curl: 3, twist: -0.35, lies: true }, 0, [0.5, 0]);
const armHind = arm("body", { at: round(2.55, 8, 22), phi: 2.55, long: 46, thick: 6.5, tip: 1.8, dive: 1.1, curl: 2.6, twist: -0.5, lies: true }, 5.2, [0.5, 0]);
const armHand = arm("limb", { at: [0, 0, 0], phi: 1.45, long: 38, thick: 5.7, tip: 1.6, dive: 1.35, curl: 2.3, twist: 0.4, lies: false }, 1.3, [0, 0]);

const headPaint = coat;
const FACE_AT: V3 = [15, 6, 30];

export const octopus: Figure = {
  parts: [
    { on: "head", form: { solid: bell, from: [-44, -53, -44], to: [44, 27, 42], fine: 2.5, paint: headPaint, gives: soften }, stuff: SKIN, root: [0, 14, 0], moves: crown, bend: flop, loose: JELLY },
    { on: "head", form: { solid: spots, under: bell, from: [-42, -48, -44], to: [42, 2, 42], fine: 1.2, paint: plain(C.light), gives: soften }, stuff: { ...SKIN, gloss: 0.4 }, root: [0, 14, 0], moves: crown, bend: flop, loose: JELLY },
    { on: "body", form: { solid: core, under: (x, y, z) => bell(x, y, z) + 4, from: [-26, -3, -25], to: [26, 41, 25], fine: 2.4, paint: fading(0, 40, C.bodyTop, C.bodyBottom) }, stuff: SKIN },
    armFore, armSide, armHind, armHand,
  ],
  head: bell,
  eye: eyeOf(C, { x: 15.4, y: -2.4, r: 10, sunk: 0.26, ahead: 0.2, face: headPaint(...FACE_AT, 0, 0, 1) }),
  mouth: { y: 7.6, wide: 4.4, tall: 5.4, thick: 0.95, two: 0, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 22.6, y: 10.4, r: 6.4, color: rgb(C.blush) },
  collar: { y: 24.5, r: 20.5, deep: 0.95, thick: 2.2 },
  shoulder: [23, 15, 6],
  // What it holds, it holds where its arm is lowest: beyond that is the curl of it.
  hand: armHand.root,
  foot: [12, 0, 8],
  headBall: [0, -13, -2, 37],
  bodyBall: [0, 26, 0, 20],
};
