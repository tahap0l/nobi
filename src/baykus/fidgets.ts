// The small things every mascot does between its numbers (tricks.ts): it looks round, shifts its weight,
// scratches, shrugs, waves at nobody in particular. A second or two each, and none of them a show: they are what
// makes it somebody who stands there, and not a picture.
//
// They are tricks like the others, only small (`Trick.small`). What makes them move well is in three curves:
// `go` winds up before it sets off and goes a little too far before it rests, `there` is that way and back, and
// `settle` is what swings on after something has stopped. The eyes lead, the head comes after, the body last.

import { lerp, seg } from "../core/anim";
import { hump, puffs, type Trick } from "./tricks";

const TAU = Math.PI * 2;

const ease = (x: number) => x * x * (3 - 2 * x);

/**
 * From 0 to 1 over [a, b]: back by `back` first (the wind-up), then on its way, past the end by `past`, and to
 * rest. Anticipation and overshoot in one.
 */
export function go(t: number, a: number, b: number, back = 0.1, past = 0.1): number {
  const u = seg(t, a, b);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const way = ease(seg(u, 0.16, 0.74));
  return way - back * Math.sin(Math.PI * seg(u, 0, 0.3)) * (1 - way) + past * Math.sin(Math.PI * seg(u, 0.58, 1));
}

/** There over [a, b] and back over [c, d], each way with its wind-up and its overshoot. */
export function there(t: number, a: number, b: number, c: number, d: number, back = 0.1, past = 0.1): number {
  return go(t, a, b, back, past) * (1 - go(t, c, d, back, past));
}

/** What swings on after `at`, `hz` times a second, and has died away after `life` seconds: follow-through. */
export function settle(t: number, at: number, hz: number, life: number): number {
  const u = t - at;
  return u <= 0 || u >= life ? 0 : Math.sin(u * hz * TAU) * (1 - u / life) ** 2;
}

/** Half a sine over [a, b]: up and down again once. */
export function bump(t: number, a: number, b: number): number {
  return t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a));
}

/** To one side, then to the other: what is there? */
const around: Trick = {
  name: "around",
  dur: 2.7,
  small: true,
  sided: true,
  look(to, sec) {
    const one = there(sec, 0.05, 0.4, 0.95, 1.3, 0, 0.06);
    const other = there(sec, 1.2, 1.55, 2.05, 2.5, 0, 0.06);
    to("gazeX", 0.9 * (one - other));
    to("gazeY", 0.15 * (one + other));
    to("tuft", 0.4 * (one + other));
    to("eye", 1 + 0.05 * (one + other));
  },
  move(m, sec) {
    // The head a moment after the eyes, and the shoulders give a little with it.
    const one = there(sec, 0.14, 0.58, 1.0, 1.42);
    const other = there(sec, 1.28, 1.72, 2.1, 2.6);
    m.turn = 0.46 * (one - other);
    m.lean = 0.03 * (one - other);
    m.roll = 0.05 * (one - other);
    m.wag = -0.12 * (one - other) + 0.08 * settle(sec, 2.6, 2.4, 0.1);
  },
  beats: [[0.1, (k) => k.blink()], [1.24, (k) => k.blink()]],
};

/** Onto one leg for a while. */
const shift: Trick = {
  name: "shift",
  dur: 2.4,
  small: true,
  sided: true,
  look(to, sec) {
    const w = there(sec, 0.1, 0.6, 1.5, 2.1);
    // The head stays level over hips that go.
    to("tilt", -0.09 * w);
    to("gazeX", 0.3 * w);
    to("wingL", 0.24 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.1, 0.6, 1.5, 2.1, 0.14, 0.14);
    m.lean = 0.085 * w;
    m.tall = -0.02 * hump(sec, 0.1, 0.4, 0.5, 0.8) - 0.02 * hump(sec, 1.5, 1.75, 1.85, 2.1);
    m.wag = -0.2 * w + 0.12 * settle(sec, 0.6, 2.2, 0.8);
  },
};

/** No idea. */
const shrug: Trick = {
  name: "shrug",
  dur: 1.5,
  small: true,
  look(to, sec) {
    const w = there(sec, 0.1, 0.36, 0.7, 1.15, 0.2, 0.12);
    to("wingL", 0.42 * w);
    to("wingR", 0.42 * w);
    to("tilt", 0.11 * w);
    to("gazeY", 0.5 * w);
    to("gazeX", -0.35 * w);
    to("tuft", 0.3 * w);
    to("slant", -0.15 * w);
  },
  move(m, sec) {
    m.tall = 0.03 * there(sec, 0.1, 0.36, 0.7, 1.15, 0.2, 0.12);
    m.mouth = 0.18 * hump(sec, 0.3, 0.45, 0.7, 0.9);
  },
  beats: [[1.1, (k) => k.squash(1.5)]],
};

/** An itch behind the ear, and the look of somebody who has found it. */
const scratch: Trick = {
  name: "scratch",
  dur: 2.3,
  small: true,
  look(to, sec) {
    const at = hump(sec, 0.2, 0.55, 1.6, 2);
    to("tilt", 0.15 * at);
    to("happy", 0.85 * hump(sec, 0.6, 0.85, 1.5, 1.8));
    to("tuft", -0.3 * at);
  },
  move(m, sec) {
    const at = there(sec, 0.15, 0.55, 1.6, 2.05, 0.08, 0.05);
    const rubs = hump(sec, 0.6, 0.7, 1.5, 1.62);
    m.touch = at * (1 + 0.05 * rubs * Math.sin(sec * 38));
    m.roll = 0.035 * rubs * Math.sin(sec * 38 + 1);
    m.lean = -0.03 * at;
    m.wag = -0.14 * rubs * Math.abs(Math.sin(sec * 9.5));
  },
  beats: [[1.95, (k) => (k.flick(1, 8), k.ruffle(4))], [2.1, (k) => k.blink()]],
};

/** A small jump, for no reason. */
const hop: Trick = {
  name: "hop",
  dur: 1,
  small: true,
  suits: "lively",
  look(to, sec) {
    const up = hump(sec, 0.12, 0.25, 0.45, 0.6);
    to("wingL", 0.5 * up);
    to("wingR", 0.5 * up);
    to("happy", hump(sec, 0.2, 0.32, 0.6, 0.85));
    to("tuft", 0.6 * up);
  },
  move(m, sec) {
    // Into the knees first.
    m.tall = -0.05 * hump(sec, 0, 0.1, 0.12, 0.2);
  },
  beats: [[0.1, (k) => k.hop(7, 0.34)]],
};

/** A deep breath in, and all of it out again. */
const sigh: Trick = {
  name: "sigh",
  dur: 2.4,
  small: true,
  suits: "sleepy",
  look(to, sec) {
    const inn = hump(sec, 0.1, 0.9, 1.0, 1.3);
    const out = hump(sec, 1.0, 1.4, 1.9, 2.3);
    to("nod", -1.8 * inn + 2.4 * out);
    to("open", lerp(1, 0.4, out));
    to("puff", 0.4 * inn);
    to("tuft", 0.3 * inn - 0.5 * out);
    to("gazeY", 0.3 * inn - 0.5 * out);
  },
  move(m, sec) {
    m.tall = 0.045 * hump(sec, 0.1, 0.9, 1.0, 1.35) - 0.03 * hump(sec, 1.05, 1.4, 1.8, 2.3);
    m.mouth = 0.3 * hump(sec, 1.02, 1.15, 1.6, 1.9);
  },
  front: (s, sec) => puffs(s, 0, 13, sec - 1.1, 0.7, "#E8ECF4", Math.PI / 2 - 0.5, 0.8),
};

/** Not a long one: it is only a little tired. */
const yawn: Trick = {
  name: "yawn",
  dur: 2.2,
  small: true,
  sided: true,
  suits: "sleepy",
  look(to, sec) {
    const w = hump(sec, 0.15, 0.7, 1.4, 1.9);
    to("open", lerp(1, 0.06, w));
    to("nod", -3.6 * w);
    to("tuft", -0.4 * w);
    // One arm goes out with it.
    to("wingL", 0.6 * there(sec, 0.45, 0.95, 1.4, 1.85, 0.1, 0.1));
  },
  move(m, sec) {
    m.mouth = 0.95 * hump(sec, 0.25, 0.75, 1.35, 1.75);
    m.tall = 0.035 * hump(sec, 0.2, 0.7, 1.4, 1.9);
    m.roll = 0.07 * hump(sec, 0.4, 0.9, 1.4, 1.9);
  },
  beats: [[1.9, (k) => k.blink()], [2.05, (k) => k.blink()]],
};

/** From one foot to the other, and a look at the ceiling: is anything going to happen? */
const march: Trick = {
  name: "march",
  dur: 2,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.3, 1.5, 1.8);
    const step = Math.sin(sec * 3.3 * Math.PI);
    to("gazeY", 0.7 * w);
    to("gazeX", 0.4 * Math.sin(sec * 2.2) * w);
    to("wingL", 0.2 * w * Math.max(0, step));
    to("wingR", 0.2 * w * Math.max(0, -step));
  },
  move(m, sec) {
    const w = hump(sec, 0.1, 0.3, 1.5, 1.8);
    m.steps = w;
    m.beat = sec * 3.3;
    // One that has no feet bobs instead.
    m.lift = 0.8 * w * Math.abs(Math.sin(sec * 3.3 * Math.PI));
  },
};

/** Yes, yes. */
const nod: Trick = {
  name: "nod",
  dur: 1.3,
  small: true,
  look(to, sec) {
    to("nod", 3 * (bump(sec, 0.12, 0.5) + 0.75 * bump(sec, 0.55, 0.9)) - 0.6 * hump(sec, 0, 0.08, 0.1, 0.18));
    to("happy", 0.5 * hump(sec, 0.3, 0.5, 0.9, 1.2));
    to("tuft", 0.3 * hump(sec, 0.1, 0.3, 0.9, 1.2));
  },
  move(m, sec) {
    m.tall = -0.012 * (bump(sec, 0.12, 0.5) + bump(sec, 0.55, 0.9));
  },
};

/** Pleased with something, from the feet up. */
const wiggle: Trick = {
  name: "wiggle",
  dur: 1.5,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.1, 0.3, 1.0, 1.4);
    to("happy", w);
    to("wingL", 0.3 * w);
    to("wingR", 0.3 * w);
    to("blush", 0.5 * w);
    to("tuft", 0.5 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.1, 0.3, 0.9, 1.3);
    m.lean = 0.06 * w * Math.sin(sec * 17);
    m.wag = 0.3 * w * Math.sin(sec * 17 + 1.2);
    m.roll = -0.05 * w * Math.sin(sec * 17 + 0.5);
    m.lift = 1.2 * w * Math.abs(Math.sin(sec * 17));
  },
};

/** It has seen you. */
const hello: Trick = {
  name: "wave",
  dur: 1.9,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.4, 1.3, 1.7);
    to("gazeX", 0);
    to("gazeY", 0.1 * w);
    to("eye", 1 + 0.08 * w);
    to("tuft", 0.6 * w);
    to("tilt", 0.1 * w);
    to("happy", hump(sec, 0.7, 0.9, 1.3, 1.6));
    to("wingR", there(sec, 0.1, 0.4, 1.3, 1.75, 0.12, 0.08) * (0.95 + 0.14 * Math.sin(sec * 17)));
  },
  move(m, sec) {
    const w = hump(sec, 0.1, 0.4, 1.3, 1.7);
    m.tall = 0.025 * w;
    m.lean = -0.03 * w;
  },
  beats: [[0.12, (k) => k.blink()]],
};

/** A look, back to what it was at, and then: what was that? */
const twice: Trick = {
  name: "twice",
  dur: 2,
  small: true,
  sided: true,
  look(to, sec) {
    const first = hump(sec, 0.1, 0.25, 0.5, 0.65);
    const again = hump(sec, 0.82, 0.9, 1.45, 1.8);
    to("gazeX", 0.7 * first + 0.95 * again);
    to("eye", 1 + 0.2 * again);
    to("pupil", 1 - 0.25 * again);
    to("tuft", 0.2 * first + 0.9 * again);
    to("open", 1);
  },
  move(m, sec) {
    const again = hump(sec, 0.84, 0.94, 1.45, 1.85);
    m.turn = 0.5 * again + 0.06 * settle(sec, 0.94, 5, 0.5);
    m.tall = 0.03 * again;
    m.lean = 0.04 * again;
  },
  beats: [[0.84, (k) => (k.jolt(1.2), k.ruffle(4))], [1.5, (k) => k.blink()]],
};

/** What every mascot does between two numbers. */
export const FIDGETS: readonly Trick[] = [around, shift, shrug, scratch, hop, sigh, yawn, march, nod, wiggle, hello, twice];
