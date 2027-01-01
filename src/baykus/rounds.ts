// What only a figure in the round can do (src/clay): it has a back to show, a side, and a way to go head over heels
// towards you. A flat one never comes upon these; everything else the two have in common.
//
// Numbers and small things as in tricks.ts and fidgets.ts, with the same three curves: a wind-up before it sets off, a
// little too far before it rests, and what swings on after it has stopped.

import { seg } from "../core/anim";
import { bump, go, settle, there } from "./fidgets";
import { hump, puffs, type Trick } from "./tricks";

const TAU = Math.PI * 2;
const ease = (x: number) => x * x * (3 - 2 * x);

/** A trick in the round, and whether it takes feet to stand on. */
export interface Round extends Trick {
  feet?: true;
}

/** Down, up, once over backwards, and down on both feet: then it looks whether you saw that. */
const somersault: Round = {
  name: "somersault",
  dur: 3,
  suits: "lively",
  look(to, sec) {
    to("gazeY", 0.7 * hump(sec, 0.1, 0.35, 0.6, 0.8) + 0.25 * hump(sec, 1.7, 1.9, 2.5, 2.8));
    to("wingL", 0.95 * hump(sec, 0.5, 0.66, 1.2, 1.5) + 0.7 * hump(sec, 1.75, 1.95, 2.4, 2.8));
    to("wingR", 0.95 * hump(sec, 0.5, 0.66, 1.2, 1.5) + 0.7 * hump(sec, 1.75, 1.95, 2.4, 2.8));
    to("eye", 1 + 0.1 * hump(sec, 0.5, 0.7, 1.2, 1.4));
    to("happy", hump(sec, 1.9, 2.1, 2.6, 2.95));
  },
  move(m, sec) {
    const air = seg(sec, 0.58, 1.42);
    m.tall = -0.13 * hump(sec, 0.2, 0.5, 0.54, 0.62) + 0.05 * hump(sec, 0.56, 0.64, 0.8, 1);
    m.lift = 30 * 4 * air * (1 - air);
    // Slow to leave, quick over the top: as somebody who draws in their feet.
    m.flip = -TAU * ease(seg(air, 0.06, 0.94));
    m.sit = 0.7 * hump(air, 0.1, 0.3, 0.7, 0.92);
    m.dip = 0.1 * settle(sec, 1.42, 2.2, 0.7);
    m.mouth = 0.6 * hump(sec, 1.9, 2.05, 2.3, 2.5);
  },
  beats: [[0.58, (k) => k.squash(-1.8)], [1.42, (k) => (k.squash(3.2), k.ruffle(1))], [1.8, (k) => k.blink()], [2.4, (k) => k.tail(1)]],
  back(s, sec) {
    for (const [x, aim] of [[-18, Math.PI * 1.1], [18, -0.1]] as const) puffs(s, x, 48, sec - 1.44, 0.5, "#C9C2B4", aim, 1);
  },
};

/** Up on its toes, its arms over its head, and round: twice, and a little further than it meant to. */
const pirouette: Round = {
  name: "pirouette",
  dur: 4,
  sided: true,
  look(to, sec) {
    const up = hump(sec, 0.45, 0.9, 2.3, 2.7);
    to("wingL", 1.25 * up);
    to("wingR", 1.25 * up);
    to("tuft", 0.5 * up);
    to("open", 1 - 0.45 * up);
    to("gazeX", 0.5 * Math.sin((sec - 2.6) * 8) * hump(sec, 2.6, 2.7, 3, 3.3));
    to("happy", hump(sec, 3.2, 3.4, 3.7, 3.95));
  },
  move(m, sec) {
    m.face = -0.35 * hump(sec, 0.05, 0.35, 0.4, 0.6) + 2 * TAU * ease(seg(sec, 0.5, 2.5)) + 0.5 * settle(sec, 2.5, 1.1, 1.1);
    m.tall = -0.06 * hump(sec, 0.1, 0.35, 0.45, 0.6) + 0.06 * hump(sec, 0.5, 0.8, 2.2, 2.6);
    m.lift = 2.2 * hump(sec, 0.5, 0.8, 2.2, 2.5);
    m.lean = 0.05 * settle(sec, 2.5, 1.4, 1.3);
    m.dip = 0.32 * there(sec, 3, 3.3, 3.5, 3.9);
  },
  beats: [[2.5, (k) => k.squash(1.4)], [2.9, (k) => k.blink()]],
};

/** It shows you its back. Is anybody there? Over its shoulder, and a wink. */
const shoulder: Round = {
  name: "shoulder",
  dur: 4.6,
  sided: true,
  look(to, sec) {
    const back = hump(sec, 1.4, 1.75, 3.1, 3.4);
    to("gazeX", -0.7 * back);
    to("gazeY", 0.15 * back);
    to("squint", hump(sec, 2.3, 2.42, 2.6, 2.74));
    to("happy", 0.9 * hump(sec, 2.9, 3.05, 3.2, 3.5));
    to("tuft", 0.5 * back);
  },
  move(m, sec) {
    const round = there(sec, 0.1, 0.95, 3.3, 4.2, 0.06, 0.05);
    m.face = 2.72 * round;
    // The head comes back to you while the body stays away.
    m.turn = -1.75 * there(sec, 1.25, 1.75, 3.15, 3.6, 0.05, 0.05);
    m.roll = 0.14 * hump(sec, 1.5, 1.9, 3, 3.3);
    m.wag = 0.3 * Math.sin(sec * 9) * hump(sec, 0.9, 1.2, 2.9, 3.2);
    m.steps = 0.7 * (hump(sec, 0.15, 0.3, 0.8, 1) + hump(sec, 3.35, 3.5, 4, 4.2));
    m.beat = sec * 4.4;
  },
  beats: [[1.3, (k) => k.blink()], [3.3, (k) => k.blink()], [4.2, (k) => k.squash(0.8)]],
};

/** It sits down, lets its feet go to and fro, looks up and about, and gets up with a hop. */
const sits: Round = {
  name: "sits",
  dur: 8.4,
  feet: true,
  suits: "sleepy",
  look(to, sec) {
    to("gazeX", 0.7 * (there(sec, 2, 2.5, 3.6, 4) - there(sec, 4.2, 4.7, 5.8, 6.2)));
    to("gazeY", -0.5 * hump(sec, 1.1, 1.4, 1.9, 2.2) + 0.5 * hump(sec, 2.4, 2.8, 5.6, 6));
    to("happy", 0.7 * hump(sec, 6.1, 6.3, 6.8, 7.2));
  },
  move(m, sec) {
    const down = there(sec, 0.3, 0.9, 7.2, 7.6, 0.05, 0.16);
    m.sit = down;
    m.tall = -0.05 * hump(sec, 0.1, 0.4, 0.5, 0.9);
    // One foot up, the other down: they don't reach the ground.
    m.beat = (sec - 1.2) * 1.3;
    m.dangle = hump(sec, 1.1, 1.5, 6.6, 7);
    m.dip = -0.07 * down + 0.05 * Math.sin(sec * 1.7) * down;
    m.roll = 0.07 * Math.sin(sec * 1.1) * down;
    m.lift = 7 * bump(sec, 7.5, 7.9);
  },
  beats: [[0.9, (k) => k.squash(2)], [3.9, (k) => k.blink()], [6, (k) => k.blink()], [7.9, (k) => k.squash(1.6)]],
};

/** Going backwards while it walks forwards. It has practised that. */
const glide: Round = {
  name: "glide",
  dur: 4.4,
  feet: true,
  sided: true,
  suits: "lively",
  look(to, sec) {
    to("open", 1 - 0.35 * hump(sec, 0.6, 0.9, 3.2, 3.5));
    to("slant", 0.25 * hump(sec, 0.6, 0.9, 3.2, 3.5));
    to("happy", 0.8 * hump(sec, 3.6, 3.8, 4.1, 4.35));
    to("wingR", 0.25 * hump(sec, 0.6, 0.9, 3.2, 3.5));
  },
  move(m, sec) {
    const on = hump(sec, 0.3, 0.7, 3.3, 3.8);
    m.face = 1.25 * on;
    m.x = -9 * Math.sin(seg(sec, 0.6, 3.6) * Math.PI) * on + 4 * on;
    m.steps = on;
    m.beat = -sec * 3.1;
    m.lean = -0.05 * on;
    m.roll = 0.05 * Math.sin(sec * 9.6) * on;
  },
  beats: [[3.8, (k) => (k.squash(0.9), k.blink())]],
};

/** Hands on the ground, feet over its head, and it stands again. */
const cartwheel: Round = {
  name: "cartwheel",
  dur: 2.6,
  sided: true,
  feet: true,
  suits: "lively",
  look(to, sec) {
    const up = hump(sec, 0.1, 0.4, 1.3, 1.6);
    to("wingL", 1.3 * up);
    to("wingR", 1.3 * up);
    to("happy", hump(sec, 1.6, 1.8, 2.2, 2.5));
  },
  move(m, sec) {
    const u = ease(seg(sec, 0.45, 1.4));
    m.spin = TAU * u;
    m.x = -11 * hump(sec, 0.1, 0.4, 0.45, 1) + 11 * hump(sec, 0.95, 1.4, 1.7, 2.4);
    m.lift = 15 * Math.sin(Math.PI * seg(sec, 0.45, 1.4));
    m.lean = -0.13 * hump(sec, 0.15, 0.4, 0.45, 0.6) + 0.07 * settle(sec, 1.4, 1.8, 0.9);
  },
  beats: [[1.4, (k) => k.squash(2.4)], [2, (k) => k.blink()]],
};

export const ROUND_NUMBERS: readonly Round[] = [somersault, pirouette, shoulder, sits, glide, cartwheel];

// ── Small ones ───────────────────────────────────────────────────────────────

/** Bent over: what is down there? */
const below: Round = {
  name: "below",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = there(sec, 0.1, 0.6, 1.9, 2.4);
    to("gazeY", -0.95 * w);
    to("gazeX", 0.5 * Math.sin((sec - 0.7) * 3.4) * hump(sec, 0.7, 0.9, 1.7, 1.9));
    to("eye", 1 + 0.07 * w);
  },
  move(m, sec) {
    const w = there(sec, 0.15, 0.75, 1.9, 2.5);
    m.dip = 0.44 * w;
    m.wag = 0.25 * settle(sec, 0.7, 2.6, 1.2);
    m.roll = 0.1 * Math.sin((sec - 0.8) * 3.4) * hump(sec, 0.8, 1, 1.7, 1.9);
  },
  beats: [[0.12, (k) => k.blink()], [2, (k) => k.blink()]],
};

/** All of it shaken out, from the head down, as after a bath. */
const shimmy: Round = {
  name: "shimmy",
  dur: 1.9,
  small: true,
  look: (to, sec) => to("open", 1 - hump(sec, 0.15, 0.3, 0.9, 1.15)),
  move(m, sec) {
    const on = hump(sec, 0.15, 0.35, 0.75, 1.15);
    m.face = 0.42 * Math.sin(sec * 27) * on;
    m.turn = 0.3 * Math.sin(sec * 27 + 1.3) * on;
    m.roll = 0.1 * Math.sin(sec * 27 + 0.6) * on;
    m.wag = 0.4 * Math.sin(sec * 27 - 1.4) * on;
    m.tall = -0.05 * on + 0.05 * hump(sec, 1.15, 1.3, 1.4, 1.7);
  },
  beats: [[0.2, (k) => k.ruffle(2)], [1.15, (k) => (k.ruffle(1.4), k.squash(-0.8))]],
};

/** Its whole body after something at its side, not only its eyes. */
const turnsTo: Round = {
  name: "turns to",
  dur: 3.1,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeX", 0.8 * there(sec, 0.02, 0.3, 2.1, 2.5));
    to("tuft", 0.5 * hump(sec, 0.3, 0.5, 1.8, 2.2));
  },
  move(m, sec) {
    m.turn = 0.3 * there(sec, 0.08, 0.5, 2.15, 2.6);
    m.face = 0.95 * there(sec, 0.25, 0.85, 2.2, 2.85);
    m.steps = 0.45 * (bump(sec, 0.3, 0.9) + bump(sec, 2.2, 2.9));
    m.beat = sec * 3.6;
    m.wag = 0.14 * Math.sin(sec * 6) * hump(sec, 0.8, 1, 2, 2.2);
  },
  beats: [[0.05, (k) => k.blink()], [2.12, (k) => k.blink()]],
};

/** From one hip to the other, to a tune only it hears. */
const hips: Round = {
  name: "hips",
  dur: 2.9,
  small: true,
  suits: "lively",
  look: (to, sec) => (to("happy", 0.75 * hump(sec, 0.3, 0.5, 2.3, 2.7)), to("wingL", 0.28 * hump(sec, 0.2, 0.5, 2.3, 2.7)), to("wingR", 0.28 * hump(sec, 0.2, 0.5, 2.3, 2.7))),
  move(m, sec) {
    const on = hump(sec, 0.15, 0.5, 2.3, 2.75);
    const b = Math.sin(sec * 7.2);
    m.face = 0.34 * b * on;
    m.turn = -0.3 * b * on;
    m.lean = 0.06 * b * on;
    m.x = 2.2 * b * on;
    m.tall = -0.025 * Math.abs(Math.cos(sec * 7.2)) * on;
  },
};

/** A small bow: at your service. */
const bows: Round = {
  name: "bows",
  dur: 2.1,
  small: true,
  look: (to, sec) => (to("open", 1 - hump(sec, 0.35, 0.6, 1, 1.3)), to("happy", 0.8 * hump(sec, 1.3, 1.45, 1.75, 2)), to("wingR", 0.2 * hump(sec, 0.2, 0.5, 1.1, 1.5))),
  move(m, sec) {
    m.dip = 0.5 * go(sec, 0.2, 0.7, 0.08, 0.06) * (1 - go(sec, 1.05, 1.6, 0.04, 0.1));
    m.hold = 0.34 * hump(sec, 0.25, 0.55, 1.1, 1.5);
  },
};

export const ROUND_SMALL: readonly Round[] = [below, shimmy, turnsTo, hips, bows];
