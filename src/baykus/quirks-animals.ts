// What each of the animals does between its numbers, three small things of its own for each (quirks.ts): an owl
// lays its head on its side, a cat washes its face, a penguin shivers.
//
// Written like the tricks (tricks.ts): where things are `sec` seconds in. Lengths are owl units: the feet stand at
// 48, the top of the head is near −44, and up to 62 to either side is drawn. What leans, leans about the feet,
// so that they stay where they stand; what goes to the side does so in the air.

import { clamp, lerp, seg } from "../core/anim";
import { bump, go, settle, there } from "./fidgets";
import type { Stage } from "./stage";
import { drop, glint, hump, puffs, type Trick } from "./tricks";

const TAU = Math.PI * 2;

/** Arcs of a sound on their way from x, y towards `aim` (rad), `n` of them one behind the other. */
function calls(s: Stage, x: number, y: number, aim: number, sec: number, color: string, n = 3, far = 18): void {
  for (let i = 0; i < n; i++) {
    const u = (sec * 1.4 + i / n) % 1;
    s.fade(Math.sin(u * Math.PI) * 0.8, () =>
      s.strokes(color, 1.7, (c) => {
        const r = 8 + far * u;
        c.moveTo(x + Math.cos(aim - 0.45) * r, y + Math.sin(aim - 0.45) * r);
        c.arc(x, y, r, aim - 0.45, aim + 0.45);
      }),
    );
  }
}

// ── The owl ─────────────────────────────────────────────────────────────────

/** How far away is that? It moves its head about to find out. */
const weave: Trick = {
  name: "weave",
  dur: 2.7,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.5, 2, 2.4);
    to("eye", 1 + 0.13 * w);
    to("pupil", 1 - 0.2 * w);
    to("tuft", 0.7 * w);
    to("gazeY", -0.2 * w);
    to("nod", 1.6 * w * Math.sin((sec - 0.3) * 10.4));
  },
  move(m, sec) {
    const w = hump(sec, 0.2, 0.55, 1.95, 2.4);
    const side = Math.sin((sec - 0.3) * 5.2);
    m.roll = 0.24 * w * side;
    m.lean = -0.05 * w * side;
    m.tall = 0.02 * w;
  },
  beats: [[2.4, (k) => k.blink()]],
};

/** A feather out of place under one wing. */
const preen: Trick = {
  name: "preen",
  dur: 2.9,
  small: true,
  sided: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.65, 2, 2.5);
    to("wingR", 0.6 * w);
    to("nod", 3.6 * w);
    to("tilt", 0.14 * w);
    to("open", lerp(1, 0.08, hump(sec, 0.6, 0.85, 1.9, 2.1)));
    to("gazeX", 0.6 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.2, 0.7, 2, 2.5);
    const nibbles = hump(sec, 0.85, 0.95, 1.85, 1.95);
    m.turn = 0.72 * w;
    m.mouth = 0.26 * nibbles * Math.abs(Math.sin(sec * 14));
    m.roll = 0.03 * nibbles * Math.sin(sec * 14);
    m.lean = 0.035 * w;
  },
  beats: [[2.45, (k) => (k.ruffle(9), k.jolt(1.4))], [2.6, (k) => k.blink()]],
};

/** An owl looks at what it does not understand with its head on its side. */
const sideways: Trick = {
  name: "sideways",
  dur: 3.1,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.9, 2.1, 2.7);
    to("eye", 1 + 0.15 * w);
    to("pupil", 1 + 0.2 * w);
    to("tuft", 0.8 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.2, 1, 2, 2.75, 0.06, 0.08);
    // As far as its room goes: the body leans the other way, and the head stays over its feet.
    m.roll = 0.88 * w;
    m.lean = -0.07 * w;
    m.x = -4 * w;
  },
  beats: [[1.5, (k) => k.blink()], [2.8, (k) => k.blink()]],
};

// ── The wolf ────────────────────────────────────────────────────────────────

/** Something is in the air. */
const sniff: Trick = {
  name: "sniff",
  dur: 2.8,
  small: true,
  sided: true,
  look(to, sec) {
    const up = hump(sec, 0.15, 0.5, 1.4, 1.7);
    const found = there(sec, 1.5, 1.8, 2.3, 2.7, 0, 0.08);
    // Three short pulls of air.
    const pulls = hump(sec, 0.5, 0.55, 1.3, 1.4) * Math.max(0, Math.sin(sec * 22));
    to("nod", -4.6 * up - 1.1 * pulls);
    to("tuft", 0.9 * Math.max(up, found));
    to("open", lerp(1, 0.16, hump(sec, 0.45, 0.6, 1.3, 1.45)));
    to("gazeY", 0.5 * up);
    to("gazeX", 0.85 * found);
    to("eye", 1 + 0.1 * found);
  },
  move(m, sec) {
    const found = there(sec, 1.55, 1.9, 2.3, 2.7);
    m.turn = 0.36 * found;
    m.tall = 0.045 * hump(sec, 0.15, 0.5, 1.4, 1.7);
    m.wag = 0.1 * hump(sec, 0.5, 0.6, 1.3, 1.4) * Math.sin(sec * 11);
  },
  beats: [[1.56, (k) => k.flick(1, 7)]],
};

/** Its own tail, and it nearly had it. */
const tailchase: Trick = {
  name: "tailchase",
  dur: 2.9,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.5, 2, 2.4);
    to("gazeX", 0.95 * w);
    to("gazeY", -0.6 * w);
    to("nod", 3 * w);
    to("tuft", 0.8 * w);
    to("pupil", 1 + 0.2 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.15, 0.6, 1.95, 2.45);
    const teases = hump(sec, 0.6, 0.8, 1.9, 2);
    m.turn = 0.9 * w;
    m.lean = 0.06 * w + 0.04 * (bump(sec, 1.05, 1.3) + bump(sec, 1.55, 1.8));
    m.wag = 0.36 * teases * Math.sin(sec * 9);
    // Two snaps at it.
    m.mouth = 0.6 * (bump(sec, 1.05, 1.25) + bump(sec, 1.55, 1.75));
  },
  beats: [[1.15, (k) => k.squash(2)], [1.65, (k) => k.squash(2)], [2.5, (k) => (k.blink(), k.flick(-1, 6))]],
};

/** Something is buried here. Or will be. */
const dig: Trick = {
  name: "dig",
  dur: 2.6,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.45, 1.8, 2.2);
    const paws = Math.sin(sec * 22);
    to("wingL", w * (0.26 + 0.2 * paws));
    to("wingR", w * (0.26 - 0.2 * paws));
    to("nod", 4.2 * w);
    to("gazeY", -0.9 * w);
    to("tuft", 0.6 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.45, 1.8, 2.2);
    m.hold = 0.62 * w;
    m.tall = -0.065 * w;
    m.wag = 0.3 * w * Math.sin(sec * 7);
    m.roll = 0.03 * w * Math.sin(sec * 22);
  },
  beats: [[2.25, (k) => (k.ruffle(6), k.jolt(1))], [2.4, (k) => k.blink()]],
  front(s, sec) {
    for (let i = 0; i < 4; i++) puffs(s, i % 2 ? 9 : -9, 47, sec - 0.5 - i * 0.32, 0.5, "#CDBFA8", -Math.PI / 2 + (i % 2 ? 0.5 : -0.5), 1.5);
  },
};

// ── The hawk ────────────────────────────────────────────────────────────────

/** There, there, and down there: a hawk does not look, it aims. */
const scan: Trick = {
  name: "scan",
  dur: 2.7,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.25, 2.2, 2.5);
    to("slant", 0.36 * w);
    to("pupil", 1 - 0.38 * w);
    to("tuft", w);
    to("gazeY", -0.7 * hump(sec, 1.6, 1.72, 2.15, 2.4));
  },
  move(m, sec) {
    // Each turn is over at once, and then it holds.
    const snap = (at: number) => go(sec, at, at + 0.2, 0, 0.22);
    m.turn = 0.7 * snap(0.15) - 1.2 * snap(0.9) + 0.72 * snap(1.6) - 0.22 * snap(2.25);
    m.tall = 0.025 * hump(sec, 0.1, 0.25, 2.2, 2.5);
    m.roll = -0.05 * hump(sec, 1.6, 1.72, 2.15, 2.4);
  },
  beats: [[0.16, (k) => k.jolt(0.8)], [0.91, (k) => k.jolt(-0.8)], [1.61, (k) => k.jolt(0.6)], [2.45, (k) => k.blink()]],
};

/** Every feather up, a shake, every feather back where it belongs. */
const rouse: Trick = {
  name: "rouse",
  dur: 2.5,
  small: true,
  look(to, sec) {
    const up = hump(sec, 0.1, 0.6, 1.3, 1.6);
    to("puff", 1.25 * up);
    to("wingL", 0.45 * up);
    to("wingR", 0.45 * up);
    to("open", lerp(1, 0.12, hump(sec, 0.5, 0.65, 1.3, 1.45)));
    to("tuft", up - 0.4 * hump(sec, 1.4, 1.6, 1.9, 2.3));
  },
  move(m, sec) {
    const shakes = hump(sec, 0.6, 0.72, 1.2, 1.36);
    m.roll = 0.13 * shakes * Math.sin(sec * 23);
    m.lean = 0.018 * shakes * Math.sin(sec * 23 + 1);
    m.wag = 0.2 * shakes * Math.sin(sec * 23 + 2);
    // Sleek again, and a little taller for it.
    m.tall = 0.05 * hump(sec, 0.1, 0.6, 1.25, 1.5) + 0.03 * there(sec, 1.45, 1.75, 2, 2.4);
  },
  beats: [[1.38, (k) => k.ruffle(7)], [1.7, (k) => k.blink()]],
};

/** One wing all the way out and down, the tail spread beside it. */
const mantle: Trick = {
  name: "mantle",
  dur: 2.8,
  small: true,
  sided: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.8, 1.8, 2.5, 0.1, 0.07);
    to("wingR", 1.22 * w);
    to("open", lerp(1, 0.5, hump(sec, 0.5, 0.9, 1.7, 2.1)));
    to("nod", 1.6 * w);
    to("tilt", -0.1 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.2, 0.85, 1.8, 2.5, 0.12, 0.1);
    m.lean = 0.075 * w;
    m.wag = 0.26 * w + 0.1 * settle(sec, 2.5, 3, 0.3);
    m.tall = 0.02 * w;
  },
  beats: [[2.5, (k) => k.ruffle(4)]],
};

// ── The octopus ─────────────────────────────────────────────────────────────

/** Something made it jump, and then nobody could see it for a moment. */
const ink: Trick = {
  name: "ink",
  dur: 3,
  small: true,
  look(to, sec) {
    const fright = hump(sec, 0.1, 0.18, 0.5, 0.8);
    const hides = hump(sec, 0.5, 0.9, 1.9, 2.3);
    to("eye", 1 + 0.3 * fright);
    to("pupil", 1 - 0.4 * fright);
    to("tuft", fright);
    to("gazeX", 0.85 * hides * Math.sin((sec - 0.9) * 5));
    to("blush", hump(sec, 2, 2.3, 2.7, 3));
    to("happy", 0.7 * hump(sec, 2.3, 2.5, 2.8, 3));
  },
  move(m, sec) {
    m.tall = 0.06 * hump(sec, 0.1, 0.18, 0.3, 0.5) - 0.1 * hump(sec, 0.45, 0.9, 1.9, 2.3);
  },
  beats: [[0.12, (k) => (k.jolt(1.6), k.ruffle(6))], [2.35, (k) => k.blink()]],
  front(s, sec) {
    const age = sec - 0.3;
    if (age <= 0 || age > 2.1) return;
    const u = age / 2.1;
    const out = 1 - (1 - Math.min(1, age / 0.5)) ** 3;
    s.fade(0.85 * Math.min(1, age * 8) * (1 - u) ** 1.5, () => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.4;
        const far = (9 + 13 * ((i * 0.37) % 1)) * out;
        const r = 7 + 9 * out + 3 * Math.sin(age * 2 + i);
        s.dot(Math.cos(a) * far * 1.5, 16 + Math.sin(a) * far * 0.8 - 6 * u, r, r * 0.9, i % 3 ? "#3B2A5C" : "#5A3E8A");
      }
    });
  },
};

/** The way it would swim, if this were water. */
const pulse: Trick = {
  name: "pulse",
  dur: 2.5,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 2, 2.3);
    const beat = Math.sin((sec - 0.2) * 9.4);
    to("wingL", w * (0.3 - 0.26 * beat));
    to("wingR", w * (0.3 - 0.26 * beat));
    to("happy", hump(sec, 0.6, 0.9, 1.9, 2.3));
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.4, 2, 2.3);
    const beat = Math.sin((sec - 0.2) * 9.4);
    // Wide and low, then long and up: three strokes.
    m.tall = 0.065 * w * beat;
    m.lift = 4.6 * w * Math.max(0, Math.sin((sec - 0.2) * 9.4 - 0.6));
  },
  beats: [[2.3, (k) => k.squash(2.4)]],
};

/** Two of its arms have got into a knot. It has enough of them to be patient about it. */
const tangle: Trick = {
  name: "tangle",
  dur: 3.1,
  small: true,
  look(to, sec) {
    const stuck = hump(sec, 0.3, 0.7, 2, 2.08);
    const free = hump(sec, 2.02, 2.12, 2.5, 2.9);
    const tugs = hump(sec, 1.15, 1.25, 1.95, 2.02) * Math.sin(sec * 20);
    to("gazeY", -0.9 * stuck);
    to("nod", 2.6 * stuck);
    to("tilt", 0.14 * stuck);
    to("slant", -0.25 * stuck);
    // Up in front of it, pulled this way and that, and apart all at once.
    to("wingL", 0.5 * stuck + 0.14 * tugs + 0.95 * free);
    to("wingR", 0.5 * stuck - 0.14 * tugs + 0.95 * free);
    to("eye", 1 + 0.18 * free);
    to("happy", hump(sec, 2.4, 2.6, 2.9, 3.1));
  },
  move(m, sec) {
    const tugs = hump(sec, 1.15, 1.25, 1.95, 2.02);
    m.hold = hump(sec, 0.2, 0.7, 2, 2.06) * (1 + 0.06 * tugs * Math.sin(sec * 30));
    m.lean = 0.05 * tugs * Math.sin(sec * 20);
    m.roll = 0.06 * tugs * Math.sin(sec * 20 + 1);
  },
  beats: [[2.04, (k) => (k.squash(-3.4), k.ruffle(5))], [2.5, (k) => k.blink()]],
};

// ── The lion ────────────────────────────────────────────────────────────────

/** Chin up, mane out: this is what a lion looks like. */
const proud: Trick = {
  name: "proud",
  dur: 2.5,
  small: true,
  sided: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.45, 1.6, 2.2, 0.25, 0.14);
    to("nod", -4.4 * w);
    to("tilt", 0.1 * w);
    to("puff", 0.95 * hump(sec, 0.25, 0.5, 1.5, 2.1));
    to("open", lerp(1, 0.55, hump(sec, 0.4, 0.7, 1.5, 1.9)));
    to("slant", 0.26 * hump(sec, 0.4, 0.7, 1.5, 1.9));
    to("gazeX", 0.4 * w);
  },
  move(m, sec) {
    m.tall = 0.045 * there(sec, 0.15, 0.5, 1.6, 2.2);
    m.wag = 0.14 * settle(sec, 0.45, 2.5, 0.9);
  },
  beats: [[0.42, (k) => k.ruffle(6)], [2.25, (k) => k.blink()]],
};

/** A mane wants looking after: both paws through it, one after the other. */
const comb: Trick = {
  name: "comb",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.6, 2, 2.5);
    const stroke = Math.sin((sec - 0.6) * 9);
    to("wingL", w * (0.92 + 0.13 * stroke));
    to("wingR", w * (0.92 - 0.13 * stroke));
    to("open", lerp(1, 0.08, hump(sec, 0.6, 0.85, 1.9, 2.1)));
    to("nod", -1.4 * w);
    to("puff", 0.5 * w);
  },
  move(m, sec) {
    const strokes = hump(sec, 0.6, 0.75, 1.9, 2.05);
    m.roll = 0.06 * strokes * Math.sin((sec - 0.6) * 9);
    m.wag = 0.12 * strokes * Math.sin(sec * 4.5);
  },
  beats: [[2.5, (k) => (k.ruffle(7), k.jolt(1))], [2.62, (k) => k.blink()]],
};

/** Down on its paws for a while, as lions are most of the day. */
const lounge: Trick = {
  name: "lounge",
  dur: 3.6,
  small: true,
  suits: "sleepy",
  look(to, sec) {
    const down = hump(sec, 0.2, 0.9, 2.7, 3.3);
    to("nod", 4.6 * down);
    to("open", lerp(1, 0.1, hump(sec, 0.9, 1.5, 2.5, 2.8)));
    to("tuft", -0.3 * down);
  },
  move(m, sec) {
    const down = there(sec, 0.2, 0.95, 2.7, 3.35, 0.06, 0.12);
    m.tall = -0.13 * down + 0.012 * hump(sec, 1.2, 1.7, 2, 2.5);
    m.hold = 0.5 * hump(sec, 0.3, 0.9, 2.7, 3.2);
    m.wag = 0.3 * hump(sec, 0.9, 1.2, 2.6, 2.9) * Math.sin(sec * 2.4);
  },
  beats: [[3.3, (k) => k.squash(-2)], [3.45, (k) => k.blink()]],
};

// ── The canary ──────────────────────────────────────────────────────────────

/** When each of its three hops takes off, how long it is in the air, and where it comes down. */
const HOPS = [0.2, 0.68, 1.16] as const;
const HOP_AIR = 0.34;
const HOPS_TO = [7, -5, 0] as const;

/** There, and there, and back: a small bird never walks. */
const hops: Trick = {
  name: "hops",
  dur: 1.9,
  small: true,
  sided: true,
  suits: "lively",
  look(to, sec) {
    const airs = HOPS.reduce((most, at) => Math.max(most, bump(sec, at, at + HOP_AIR)), 0);
    to("wingL", 0.42 * airs);
    to("wingR", 0.42 * airs);
    to("tuft", 0.5 + 0.4 * airs);
    // A look from the other eye after each of them.
    to("tilt", 0.16 * (hump(sec, 0.56, 0.62, 0.72, 0.8) - hump(sec, 1.04, 1.1, 1.2, 1.28) + hump(sec, 1.52, 1.58, 1.7, 1.85)));
  },
  move(m, sec) {
    let [x, was] = [0, 0];
    for (const [i, at] of HOPS.entries()) {
      const u = seg(sec, at, at + HOP_AIR);
      m.lift += 8.5 * 4 * u * (1 - u);
      // To the side only while it is in the air.
      x += (HOPS_TO[i] - was) * u * u * (3 - 2 * u);
      was = HOPS_TO[i];
      m.tall -= 0.05 * bump(sec, at - 0.1, at + 0.03);
    }
    m.x = x;
  },
  beats: HOPS.map((at) => [at + HOP_AIR, (k) => k.squash(3)] as const),
};

/** A bath without water is still a bath. */
const bath: Trick = {
  name: "bath",
  dur: 2.5,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 1.5, 1.75);
    const flaps = Math.sin(sec * 40);
    to("wingL", w * (0.36 + 0.3 * flaps));
    to("wingR", w * (0.36 - 0.3 * flaps));
    to("nod", 3 * w);
    to("open", lerp(1, 0.2, w));
    to("puff", 0.9 * hump(sec, 1.5, 1.7, 1.95, 2.3));
    to("happy", hump(sec, 1.9, 2.1, 2.3, 2.5));
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.4, 1.5, 1.75);
    m.tall = -0.07 * w;
    m.lean = 0.04 * w * Math.sin(sec * 26);
    m.wag = 0.2 * w * Math.sin(sec * 26 + 1);
  },
  beats: [[1.76, (k) => (k.ruffle(9), k.squash(-2))], [2.05, (k) => k.blink()]],
  front(s, sec) {
    for (let i = 0; i < 9; i++) {
      const age = sec - 0.4 - i * 0.12;
      if (age <= 0 || age > 0.5) continue;
      const u = age / 0.5;
      const side = i % 2 ? 1 : -1;
      const far = 16 + 22 * u + 3 * (i % 3);
      s.fade(1 - u, () => drop(s, side * far, 10 - 30 * u * (1 - u) * 2 + 16 * u * u - 4 * (i % 3), 1.5));
    }
  },
};

/** Three seeds, three pecks. */
const peck: Trick = {
  name: "peck",
  dur: 2.3,
  small: true,
  look(to, sec) {
    const pecks = bump(sec, 0.3, 0.52) + bump(sec, 0.75, 0.97) + bump(sec, 1.2, 1.42);
    to("nod", 7 * pecks - 2.2 * hump(sec, 1.5, 1.65, 1.95, 2.2));
    to("gazeY", -0.9 * hump(sec, 0.1, 0.25, 1.42, 1.55));
    to("tilt", 0.12 * (hump(sec, 0.55, 0.6, 0.7, 0.75) - hump(sec, 1, 1.05, 1.15, 1.2)));
    to("happy", 0.6 * hump(sec, 1.7, 1.85, 2.1, 2.3));
  },
  move(m, sec) {
    const pecks = bump(sec, 0.3, 0.52) + bump(sec, 0.75, 0.97) + bump(sec, 1.2, 1.42);
    m.tall = -0.05 * pecks;
    m.wag = 0.25 * pecks;
    m.mouth = 0.3 * hump(sec, 1.5, 1.6, 2, 2.1) * Math.abs(Math.sin(sec * 12));
  },
  front(s, sec) {
    // What is left of them.
    for (const [i, x] of [-7, 2, 9].entries()) {
      s.fade(clamp(sec * 6, 0, 1) * (1 - seg(sec, 0.4 + i * 0.45, 0.46 + i * 0.45)), () => s.dot(x, 50.4, 1.5, 1.1, "#C9A45C"));
    }
  },
};

// ── The eagle ───────────────────────────────────────────────────────────────

/** Nothing escapes it: it has seen something a mile off, and now it sees it well. */
const focus: Trick = {
  name: "focus",
  dur: 2.7,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.5, 1.9, 2.3);
    to("slant", 0.5 * w);
    to("eye", 1 + 0.1 * w);
    // Wide first, then a point.
    to("pupil", 1 + 0.25 * hump(sec, 0.2, 0.45, 0.8, 1.15) - 0.5 * hump(sec, 1, 1.2, 1.85, 2.2));
    to("nod", 1.9 * w);
    to("tuft", w);
  },
  move(m, sec) {
    const w = there(sec, 0.15, 0.55, 1.9, 2.3, 0.15, 0.05);
    m.tall = -0.03 * w;
  },
  beats: [[1.2, (k) => k.jolt(0.5)], [2.3, (k) => k.blink()]],
  front(s, sec, w) {
    const age = sec - 1.18;
    if (age <= 0 || age > 0.55) return;
    const u = age / 0.55;
    s.fade(w, () => glint(s, s.at(14.4, 2), -16 + s.py, 7 * Math.sin(Math.PI * Math.min(1, u * 1.2)), "#FFFFFF"));
  },
};

/** The call of an eagle, with its head thrown back. */
const call: Trick = {
  name: "call",
  dur: 2.3,
  small: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.5, 1.5, 1.95, 0.2, 0.08);
    to("nod", -5.6 * w);
    to("open", lerp(1, 0.3, hump(sec, 0.4, 0.6, 1.45, 1.7)));
    to("wingL", 0.3 * w);
    to("wingR", 0.3 * w);
    to("puff", 0.5 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.45, 0.6, 1.4, 1.55);
    m.mouth = 0.95 * w * (0.9 + 0.1 * Math.sin(sec * 38));
    m.tall = 0.04 * there(sec, 0.15, 0.5, 1.5, 1.95);
  },
  beats: [[2, (k) => k.blink()]],
  front(s, sec, w) {
    s.fade(w * hump(sec, 0.55, 0.7, 1.35, 1.6), () => calls(s, 0, -24, -Math.PI / 2, sec, "#FFE9A6", 3, 24));
  },
};

/** At attention, a wing at its brow. */
const salute: Trick = {
  name: "salute",
  dur: 2.4,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.35, 1.6, 1.8);
    to("slant", 0.2 * w);
    to("tuft", 0.6 * w);
    to("gazeX", 0);
    to("gazeY", 0.1 * w);
    to("nod", 1.6 * bump(sec, 1.9, 2.25));
  },
  move(m, sec) {
    m.touch = 0.9 * there(sec, 0.15, 0.42, 1.55, 1.8, 0.1, 0.16);
    m.tall = 0.05 * there(sec, 0.1, 0.4, 1.55, 1.9, 0.2, 0.1);
  },
  beats: [[2.3, (k) => k.blink()]],
};

// ── The fox ─────────────────────────────────────────────────────────────────

/** It has the finest tail there is, and knows it. */
const fan: Trick = {
  name: "fan",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.6, 1.9, 2.3);
    to("gazeX", 0.9 * w);
    to("gazeY", -0.2 * w);
    to("open", lerp(1, 0.7, w));
    to("tuft", 0.5 * w);
    to("happy", 0.5 * hump(sec, 2, 2.25, 2.5, 2.8));
  },
  move(m, sec) {
    // Up high, down low, and back with a flourish.
    m.wag = -0.46 * there(sec, 0.2, 0.75, 0.9, 1.4, 0.2, 0) + 0.36 * there(sec, 0.95, 1.5, 1.7, 2.2, 0, 0.2) + 0.12 * settle(sec, 2.2, 3, 0.6);
    m.turn = 0.3 * hump(sec, 0.25, 0.65, 1.9, 2.3);
    m.lean = -0.03 * hump(sec, 0.25, 0.65, 1.9, 2.3);
  },
  beats: [[2.25, (k) => k.ruffle(5)], [2.4, (k) => k.blink()]],
};

/** Under the snow, a mouse. Its ears say where. */
const listen: Trick = {
  name: "listen",
  dur: 2.8,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.3, 2.2, 2.5);
    to("tuft", w);
    to("gazeY", -0.85 * w);
    to("pupil", 1 + 0.22 * w);
    to("eye", 1 + 0.06 * w);
  },
  move(m, sec) {
    // The head is cocked all at once, and held quite still.
    m.roll = 0.33 * go(sec, 0.25, 0.5, 0, 0.18) - 0.64 * go(sec, 1.15, 1.4, 0, 0.14) + 0.31 * go(sec, 2.1, 2.5, 0.1, 0.1);
    m.tall = -0.02 * hump(sec, 0.25, 0.4, 2.1, 2.4);
  },
  beats: [[0.7, (k) => k.flick(1, 7)], [1.6, (k) => k.flick(-1, 7)], [2.55, (k) => k.blink()]],
};

/** It has thought of something, and is not going to say what. */
const sly: Trick = {
  name: "sly",
  dur: 2.5,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.5, 1.7, 1.9);
    to("open", lerp(1, 0.48, w));
    to("slant", 0.5 * w);
    to("gazeX", 0.95 * there(sec, 0.3, 0.6, 1.6, 1.85, 0, 0.1));
    to("nod", 2 * w);
    to("tilt", 0.13 * w);
    // And then it has never thought of anything.
    to("eye", 1 + 0.14 * hump(sec, 1.9, 1.98, 2.15, 2.4));
  },
  move(m, sec) {
    m.mouth = 0.14 * hump(sec, 0.7, 0.9, 1.6, 1.8);
    m.wag = 0.16 * hump(sec, 0.6, 0.8, 1.6, 1.8) * Math.sin(sec * 5);
  },
  beats: [[1.05, (k) => k.flick(1, 6)], [1.95, (k) => k.blink()]],
};

// ── The Kangal ──────────────────────────────────────────────────────────────

/** On guard: a long look to either side, and one word to whoever may be out there. */
const watch: Trick = {
  name: "watch",
  dur: 3.2,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.4, 2.6, 3);
    to("slant", 0.3 * w);
    to("puff", 0.35 * w);
    to("tuft", 0.7 * w);
    to("gazeX", 0.8 * (there(sec, 0.3, 0.7, 1, 1.4, 0, 0.05) - there(sec, 1.3, 1.7, 2, 2.3, 0, 0.05)));
  },
  move(m, sec) {
    m.turn = 0.55 * (there(sec, 0.38, 0.85, 1.05, 1.5) - there(sec, 1.38, 1.85, 2.05, 2.4));
    m.tall = 0.05 * there(sec, 0.1, 0.45, 2.6, 3, 0.15, 0.1);
    m.mouth = 0.72 * bump(sec, 2.45, 2.62);
    m.wag = 0.2 * hump(sec, 2.7, 2.85, 3, 3.2) * Math.sin(sec * 16);
  },
  beats: [[2.47, (k) => (k.jolt(1.2), k.squash(3))]],
  front(s, sec, w) {
    const u = (sec - 2.47) / 0.45;
    if (u <= 0 || u >= 1) return;
    s.fade(w * (1 - u), () => {
      for (const side of [-1, 1]) {
        s.strokes("#FFE3AE", 2, (c) => {
          const r = 40 + 10 * u;
          const a = side > 0 ? 0 : Math.PI;
          c.moveTo(Math.cos(a - 0.3) * r, 2 + Math.sin(a - 0.3) * r);
          c.arc(0, 2, r, a - 0.3, a + 0.3);
        });
      }
    });
  },
};

/** A warm day, a happy dog. */
const pant: Trick = {
  name: "pant",
  dur: 2.7,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.15, 0.45, 2.1, 2.5);
    to("happy", 0.75 * w);
    to("tilt", 0.1 * w);
    to("tuft", 0.3 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.45, 2.1, 2.5);
    m.mouth = w * (0.42 + 0.1 * Math.sin(sec * 30));
    m.wag = 0.3 * w * Math.sin(sec * 15);
    m.lift = 0.7 * w * Math.abs(Math.sin(sec * 15));
  },
  beats: [[2.55, (k) => k.blink()]],
};

/** Front down, tail up: it wants to play, and says so the way dogs do. */
const bow: Trick = {
  name: "bow",
  dur: 2.6,
  small: true,
  suits: "lively",
  look(to, sec) {
    const down = hump(sec, 0.15, 0.5, 1.45, 1.6);
    to("nod", 4 * down);
    to("gazeY", 0.7 * down);
    to("eye", 1 + 0.1 * down);
    to("tuft", 0.6 * down + 0.4 * hump(sec, 1.6, 1.7, 2, 2.3));
    to("happy", hump(sec, 1.65, 1.8, 2.2, 2.5));
    to("wingL", 0.5 * hump(sec, 1.6, 1.72, 2, 2.3));
    to("wingR", 0.5 * hump(sec, 1.6, 1.72, 2, 2.3));
  },
  move(m, sec) {
    const down = there(sec, 0.15, 0.55, 1.42, 1.6, 0.1, 0);
    m.tall = -0.1 * down;
    m.hold = 0.4 * hump(sec, 0.2, 0.5, 1.4, 1.55);
    m.wag = 0.34 * hump(sec, 0.4, 0.6, 2.2, 2.5) * Math.sin(sec * 17);
    m.lean = 0.03 * hump(sec, 0.7, 0.8, 1.35, 1.45) * Math.sin(sec * 17);
  },
  beats: [[1.58, (k) => k.hop(9, 0.36)]],
};

// ── The Van cat ─────────────────────────────────────────────────────────────

/** A paw, licked, and over the ear with it: twice, as it has to be. */
const wash: Trick = {
  name: "wash",
  dur: 3.1,
  small: true,
  look(to, sec) {
    const wipes = hump(sec, 1.15, 1.35, 2.4, 2.6);
    to("open", lerp(1, 0.05, wipes));
    to("tilt", 0.16 * wipes);
    to("gazeY", -0.5 * hump(sec, 0.2, 0.4, 1.05, 1.2));
    to("tuft", -0.35 * wipes);
  },
  move(m, sec) {
    // At its mouth first, then over its face.
    const licks = hump(sec, 0.2, 0.5, 1, 1.2);
    const wipes = hump(sec, 1.1, 1.4, 2.4, 2.7);
    m.touch = 0.56 * licks + wipes * (0.9 + 0.14 * Math.sin((sec - 1.4) * 11));
    m.mouth = 0.3 * hump(sec, 0.45, 0.55, 0.95, 1.05) * Math.abs(Math.sin(sec * 16));
    m.roll = 0.05 * wipes * Math.sin((sec - 1.4) * 11);
    m.lean = 0.03 * wipes;
  },
  beats: [[2.7, (k) => (k.flick(1, 8), k.blink())]],
};

/** Paws under, tail round, eyes half shut: the shape a cat takes when all is well. */
const loaf: Trick = {
  name: "loaf",
  dur: 3.8,
  small: true,
  suits: "sleepy",
  look(to, sec) {
    const down = hump(sec, 0.2, 0.8, 2.9, 3.5);
    to("nod", 1.6 * down);
    // The slow blink that means it likes you.
    to("open", lerp(1, 0.08, hump(sec, 1.2, 1.9, 2.2, 2.9)));
    to("tuft", -0.2 * down);
    to("blush", 0.5 * hump(sec, 1.5, 2, 2.6, 3.2));
  },
  move(m, sec) {
    const down = there(sec, 0.2, 0.85, 2.9, 3.55, 0.05, 0.12);
    m.tall = -0.14 * down;
    m.hold = 0.55 * hump(sec, 0.25, 0.8, 2.9, 3.4);
    // Round its side.
    m.wag = -0.34 * hump(sec, 0.1, 0.55, 3.1, 3.6);
    // It purrs.
    m.roll = 0.006 * hump(sec, 1.1, 1.4, 2.7, 2.9) * Math.sin(sec * 60);
  },
  beats: [[3.5, (k) => k.squash(-2.2)], [3.65, (k) => k.blink()]],
};

/** One paw, the other paw, one paw: whatever it stands on is being made into a bed. */
const knead: Trick = {
  name: "knead",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.5, 2.1, 2.5);
    const press = Math.sin((sec - 0.4) * 7);
    to("wingL", w * (0.22 + 0.17 * press));
    to("wingR", w * (0.22 - 0.17 * press));
    to("happy", 0.9 * hump(sec, 0.5, 0.8, 2, 2.4));
    to("blush", 0.6 * w);
    to("nod", 1.4 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.5, 2.1, 2.5);
    const press = Math.sin((sec - 0.4) * 7);
    m.hold = 0.46 * w;
    m.lean = 0.026 * w * press;
    m.tall = -0.02 * w * Math.abs(press);
    m.wag = 0.18 * w * Math.sin(sec * 2.6);
  },
  beats: [[2.55, (k) => k.blink()]],
};

// ── The panda ───────────────────────────────────────────────────────────────

/** Head over heels, because it is round and the floor is there. */
const tumble: Trick = {
  name: "tumble",
  dur: 2.9,
  small: true,
  sided: true,
  suits: "lively",
  look(to, sec) {
    to("open", lerp(1, 0.1, hump(sec, 0.45, 0.6, 1.5, 1.65)));
    to("wingL", 0.5 * hump(sec, 1.6, 1.8, 2.3, 2.7));
    to("wingR", 0.5 * hump(sec, 1.6, 1.8, 2.3, 2.7));
    to("happy", hump(sec, 1.75, 1.95, 2.5, 2.9));
    to("blush", 0.6 * hump(sec, 1.75, 2, 2.5, 2.9));
  },
  move(m, sec) {
    const over = seg(sec, 0.5, 1.6);
    m.tall = -0.09 * hump(sec, 0.1, 0.45, 1.5, 1.75);
    m.spin = TAU * over * over * (3 - 2 * over);
    m.lift = 5 * Math.sin(Math.PI * over);
    // And it sits there, the room going round a little.
    m.roll = 0.09 * settle(sec, 1.62, 2.2, 1);
  },
  beats: [[1.6, (k) => (k.squash(6), k.ruffle(3))], [2.1, (k) => k.blink()], [2.3, (k) => k.blink()]],
};

/** Lunch was good. */
const belly: Trick = {
  name: "belly",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.5, 2.1, 2.5);
    const round = (sec - 0.5) * 6.4;
    to("wingL", w * (0.12 + 0.08 * Math.sin(round)));
    to("wingR", w * (0.12 + 0.08 * Math.cos(round)));
    to("happy", hump(sec, 0.5, 0.8, 2.1, 2.5));
    to("nod", -1.6 * w);
    to("blush", 0.7 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.5, 2.1, 2.5);
    m.hold = 0.78 * w;
    m.lean = 0.02 * w * Math.sin((sec - 0.5) * 6.4);
    m.tall = 0.015 * w;
  },
  beats: [[2.6, (k) => k.blink()]],
};

/** It was only going to shut its eyes for a moment. */
const slump: Trick = {
  name: "slump",
  dur: 3.4,
  small: true,
  sided: true,
  suits: "sleepy",
  look(to, sec) {
    const off = hump(sec, 0.2, 1.4, 1.98, 2.02);
    const woken = hump(sec, 2, 2.08, 2.5, 2.9);
    to("open", lerp(lerp(1, 0.06, off), 1, woken));
    to("nod", 4.2 * off);
    to("tuft", -0.5 * off + 0.9 * woken);
    to("eye", 1 + 0.2 * woken);
    // Did anybody see that?
    to("gazeX", 0.8 * hump(sec, 2.3, 2.45, 2.65, 2.75) - 0.8 * hump(sec, 2.7, 2.85, 3.05, 3.2));
    to("blush", hump(sec, 2.3, 2.7, 3.1, 3.4));
  },
  move(m, sec) {
    // Slowly over, and upright all at once.
    m.lean = 0.2 * seg(sec, 0.5, 2) ** 1.6 * (1 - go(sec, 2, 2.16, 0, 0.3)) + 0.03 * settle(sec, 2.16, 3.4, 0.7);
    m.tall = -0.03 * hump(sec, 0.3, 1.4, 1.98, 2.04);
  },
  beats: [[2.01, (k) => (k.jolt(2), k.ruffle(8))], [2.2, (k) => k.blink()], [2.36, (k) => k.blink()]],
};

// ── The penguin ─────────────────────────────────────────────────────────────

/** Flippers were made for water; in the air they only go very fast. */
const flap: Trick = {
  name: "flap",
  dur: 2.1,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.15, 0.35, 1.5, 1.75);
    const beat = Math.sin(sec * 31);
    to("wingL", w * (0.36 + 0.28 * beat));
    to("wingR", w * (0.36 + 0.28 * beat));
    to("happy", hump(sec, 0.4, 0.6, 1.6, 1.9));
    to("tuft", 0.5 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.35, 1.5, 1.75);
    m.tall = 0.03 * w;
    m.lift = 1.6 * w * Math.abs(Math.sin(sec * 15.5));
    m.mouth = 0.25 * w;
  },
  beats: [[1.78, (k) => (k.ruffle(6), k.squash(2.4))], [1.95, (k) => k.blink()]],
};

/** From one foot onto the other, all of it going along: the only way a penguin knows. */
const waddle: Trick = {
  name: "waddle",
  dur: 2.5,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.45, 1.9, 2.3);
    to("wingL", 0.3 * w);
    to("wingR", 0.3 * w);
    to("gazeY", -0.6 * hump(sec, 0.2, 0.5, 1.1, 1.4) + 0.3 * hump(sec, 1.5, 1.8, 2.1, 2.4));
    to("tilt", -0.07 * w * Math.sin(Math.PI * sec * 2.6));
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.45, 1.9, 2.3);
    m.steps = w;
    m.beat = sec * 2.6;
    m.lean = 0.11 * w * Math.sin(Math.PI * sec * 2.6);
  },
  beats: [[2.35, (k) => k.squash(2)]],
};

/** Brr. */
const shiver: Trick = {
  name: "shiver",
  dur: 2.6,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 1.7, 2);
    to("puff", 0.95 * w);
    to("open", lerp(1, 0.25, w));
    to("slant", -0.3 * w);
    to("nod", 1.6 * w);
    to("tuft", -0.4 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.4, 1.7, 2);
    m.hold = 0.6 * w;
    m.lean = 0.014 * w * Math.sin(sec * 42);
    m.roll = 0.03 * w * Math.sin(sec * 42 + 1);
    m.tall = -0.035 * w;
    m.mouth = 0.3 * hump(sec, 2, 2.08, 2.25, 2.4);
  },
  beats: [[2.02, (k) => (k.ruffle(6), k.squash(-2))], [2.3, (k) => k.blink()]],
  front(s, sec, w) {
    // A few flakes come down with it.
    for (const [i, x] of [-30, -8, 16, 34].entries()) {
      const u = (sec - 0.1 - i * 0.17) / 1.9;
      if (u <= 0 || u >= 1) continue;
      const [fx, fy] = [x + 3 * Math.sin(u * 7 + i), -52 + 96 * u];
      s.fade(w * Math.sin(Math.PI * u), () =>
        s.strokes("#EAF4FF", 1, (c) => {
          for (let a = 0; a < 3; a++) {
            const [dx, dy] = [Math.cos((a * Math.PI) / 3 + u * 2) * 2.6, Math.sin((a * Math.PI) / 3 + u * 2) * 2.6];
            c.moveTo(fx - dx, fy - dy);
            c.lineTo(fx + dx, fy + dy);
          }
        }),
      );
    }
    puffs(s, 0, 12, sec - 2.02, 0.6, "#E8ECF4", Math.PI / 2 - 0.4, 0.9);
  },
};

// ── The dragon ──────────────────────────────────────────────────────────────

/** A hiccup, and with a dragon something comes out. */
const hiccup: Trick = {
  name: "hiccup",
  dur: 2.5,
  small: true,
  look(to, sec) {
    const first = hump(sec, 0.48, 0.54, 0.8, 1.1);
    const second = hump(sec, 1.38, 1.44, 1.6, 1.8);
    to("eye", 1 + 0.3 * first + 0.15 * second);
    to("tuft", first + 0.6 * second);
    to("gazeY", -0.5 * hump(sec, 0.75, 0.95, 1.3, 1.4));
    to("blush", hump(sec, 0.9, 1.2, 2, 2.4));
    to("happy", 0.6 * hump(sec, 1.95, 2.1, 2.3, 2.5));
  },
  move(m, sec) {
    // What a dragon has in its mouth when that is open is its own business (others.ts).
    m.mouth = 0.9 * bump(sec, 0.5, 0.72) + 0.4 * bump(sec, 1.4, 1.55);
    m.tall = 0.06 * bump(sec, 0.48, 0.66) + 0.035 * bump(sec, 1.38, 1.52);
    m.lift = 2.2 * bump(sec, 0.5, 0.68) + 1.2 * bump(sec, 1.4, 1.54);
    m.touch = 0.82 * there(sec, 0.8, 1.05, 1.75, 2.05, 0, 0.06);
  },
  beats: [[0.5, (k) => (k.jolt(1.5), k.ruffle(5))], [1.4, (k) => k.jolt(-1)], [2.15, (k) => k.blink()]],
  front: (s, sec) => puffs(s, 3, 4, sec - 1.5, 0.8, "#DCE3EE", -Math.PI / 2, 1.3),
};

/** One coin of its hoard, taken out to be looked at. */
const coin: Trick = {
  name: "coin",
  dur: 3.1,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.3, 0.6, 2.4, 2.8);
    to("gazeY", -0.85 * w);
    to("nod", 2.2 * w);
    to("eye", 1 + 0.14 * w);
    to("pupil", 1 + 0.2 * w);
    to("happy", hump(sec, 1.75, 1.95, 2.5, 2.9));
    to("blush", 0.6 * hump(sec, 1.7, 2, 2.5, 2.9));
  },
  move(m, sec) {
    // In both hands, and held close before it goes back.
    m.hold = 0.7 * hump(sec, 0.2, 0.6, 2.5, 2.9) + 0.26 * hump(sec, 1.7, 1.9, 2.3, 2.5);
    m.roll = 0.05 * hump(sec, 0.8, 1, 1.6, 1.8) * Math.sin(sec * 5);
    m.wag = 0.2 * hump(sec, 1.7, 1.9, 2.4, 2.7) * Math.sin(sec * 12);
  },
  beats: [[2.9, (k) => k.blink()]],
  front(s, sec, w) {
    const shown = hump(sec, 0.35, 0.6, 2.35, 2.6);
    if (shown <= 0.01) return;
    // It turns in the light.
    const turned = Math.abs(Math.cos((sec - 0.6) * 2.6));
    const y = lerp(36, 25, shown);
    s.fade(w * shown, () => {
      s.dot(0, y, 6.6 * (0.25 + 0.75 * turned), 6.6, "#B8791A");
      s.dot(0, y, 5.4 * (0.25 + 0.75 * turned), 5.4, "#FFD54A");
      s.fade(turned, () => s.dot(-1.2, y - 1.4, 2 * turned, 2.6, "#FFF3B0", -0.4));
      const gleam = bump(sec, 1.05, 1.5) + bump(sec, 1.9, 2.3);
      if (gleam > 0.02) glint(s, 3.4, y - 3.6, 5 * gleam, "#FFFFFF");
    });
  },
};

/** Its tail comes down on the floor, twice: whoever is there may as well know. */
const thump: Trick = {
  name: "thump",
  dur: 2.4,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.4, 1.6, 1.9);
    to("gazeX", 0.7 * w);
    to("gazeY", -0.4 * w);
    to("slant", 0.2 * w);
    to("happy", 0.7 * hump(sec, 1.75, 1.9, 2.15, 2.4));
  },
  move(m, sec) {
    // Up slowly, down at once.
    m.wag =
      0.46 * hump(sec, 0.15, 0.45, 0.5, 0.58) - 0.38 * hump(sec, 0.52, 0.58, 0.75, 0.95) +
      0.46 * hump(sec, 0.85, 1.15, 1.2, 1.28) - 0.38 * hump(sec, 1.22, 1.28, 1.45, 1.7) + 0.1 * settle(sec, 1.7, 3, 0.5);
    m.turn = 0.22 * hump(sec, 0.1, 0.4, 1.6, 1.9);
  },
  beats: [[0.58, (k) => (k.squash(4), k.jolt(1))], [1.28, (k) => (k.squash(4), k.jolt(-1))], [1.95, (k) => k.blink()]],
  front(s, sec) {
    for (const at of [0.58, 1.28]) puffs(s, 40, 47.5, sec - at, 0.5, "#CDBFA8", -Math.PI / 2, 2.2);
  },
};

// ── The chameleon ───────────────────────────────────────────────────────────

/** So long each colour stays, and how many there are. */
const HUE_S = 0.68;
const HUE_N = 4;

/** Nothing is going on, so it tries a few colours on: one after the other, and its own green last. */
const hues: Trick = {
  name: "hues",
  dur: 3.5,
  small: true,
  look(to, sec) {
    to("gazeY", -0.6 * hump(sec, 0.2, 0.5, 2.7, 3));
    to("eye", 1 + 0.08 * hump(sec, 0.2, 0.5, 2.7, 3));
    to("happy", hump(sec, 3, 3.15, 3.3, 3.5));
  },
  move(m, sec) {
    const i = clamp(Math.floor((sec - 0.3) / HUE_S), 0, HUE_N - 1);
    const from = 0.3 + i * HUE_S;
    m.hue = i;
    // Its light goes first, then the colour comes; and the other way round.
    m.flush = hump(sec, from, from + 0.24, from + HUE_S - 0.24, from + HUE_S);
    m.tall = 0.02 * m.flush;
  },
  beats: [[3.1, (k) => k.blink()]],
};

/** One eye that way, the other this way. It can, so it does. */
const apart: Trick = {
  name: "apart",
  dur: 2.9,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 2.2, 2.5);
    to("eye", 1 + 0.08 * w);
    to("tilt", 0.07 * (hump(sec, 0.3, 0.6, 1.1, 1.3) - hump(sec, 1.4, 1.7, 2.2, 2.4)));
  },
  move(m, sec) {
    m.apart = 0.95 * (there(sec, 0.2, 0.6, 1.05, 1.4, 0, 0.1) - there(sec, 1.3, 1.7, 2.15, 2.5, 0, 0.1));
  },
  beats: [[2.55, (k) => k.blink()]],
};

/** A hand out, and back, and out: a chameleon goes nowhere before it has thought about it three times. */
const rock: Trick = {
  name: "rock",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.45, 2.3, 2.7);
    const sway = Math.sin((sec - 0.3) * 6.6);
    to("wingR", w * (0.44 + 0.2 * sway));
    to("gazeX", 0.55 * w);
    to("gazeY", -0.3 * w);
    to("nod", 1.2 * w * sway);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.45, 2.3, 2.7);
    const sway = Math.sin((sec - 0.3) * 6.6);
    m.lean = 0.05 * w * sway;
    m.tall = 0.015 * w * sway;
    m.apart = 0.4 * w;
    m.wag = -0.2 * w * sway;
  },
  beats: [[2.7, (k) => k.squash(1.6)]],
};

/** What each of the animals does that nobody else does. */
export const ANIMALS = {
  owl: [weave, preen, sideways],
  wolf: [sniff, tailchase, dig],
  hawk: [scan, rouse, mantle],
  octopus: [ink, pulse, tangle],
  lion: [proud, comb, lounge],
  canary: [hops, bath, peck],
  eagle: [focus, call, salute],
  fox: [fan, listen, sly],
  kangal: [watch, pant, bow],
  vancat: [wash, loaf, knead],
  panda: [tumble, belly, slump],
  penguin: [flap, waddle, shiver],
  dragon: [hiccup, coin, thump],
  chameleon: [hues, apart, rock],
} as const satisfies Record<string, readonly Trick[]>;
