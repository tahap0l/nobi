// What each of those does that are no animals, three small things of its own for each (quirks.ts): a robot starts
// itself anew, a cloud lets a little rain go, a lantern nearly goes out.
//
// Written like the tricks (tricks.ts): where things are `sec` seconds in, in owl units.

import { clamp, lerp, seg } from "../core/anim";
import { bump, go, settle, there } from "./fidgets";
import type { Stage } from "./stage";
import { drop, glint, hump, puffs, shine, type Kicks, type Trick } from "./tricks";

const TAU = Math.PI * 2;

const ease = (x: number) => x * x * (3 - 2 * x);

/** A ring that grows from x, y, `u` of its way to `far`. */
function ring(s: Stage, x: number, y: number, u: number, from: number, far: number, color: string, width = 1.8): void {
  if (u <= 0 || u >= 1) return;
  s.fade(1 - u, () => s.strokes(color, width, (c) => c.ellipse(x, y, from + (far - from) * u, from + (far - from) * u, 0, 0, TAU)));
}

// ── The robot ───────────────────────────────────────────────────────────────

/** Off, a row of small lights, and on again: it does that when nobody needs it. */
const reboot: Trick = {
  name: "reboot",
  dur: 3.3,
  small: true,
  look(to, sec) {
    const off = hump(sec, 0.25, 0.4, 2, 2.06);
    const on = hump(sec, 2.02, 2.1, 2.5, 2.9);
    to("open", lerp(1, 0, off));
    to("nod", 4 * off);
    to("tuft", on - off);
    to("eye", 1 + 0.25 * on);
    to("pupil", lerp(1, 0.5, hump(sec, 2.02, 2.06, 2.2, 2.5)));
    to("happy", hump(sec, 2.85, 3, 3.15, 3.3));
  },
  move(m, sec) {
    m.tall = -0.035 * hump(sec, 0.25, 0.5, 2, 2.06) + 0.04 * hump(sec, 2.02, 2.12, 2.4, 2.8);
    m.roll = 0.05 * hump(sec, 0.3, 0.6, 2, 2.06);
  },
  beats: [[0.28, (k) => k.squash(2)], [2.04, (k) => (k.jolt(1.6), k.squash(-3), k.flick(-1, 8))], [2.6, (k) => k.blink()]],
  front(s, sec, w) {
    const on = hump(sec, 0.7, 0.85, 1.95, 2.05);
    if (on <= 0.01) return;
    // Five of them on its face plate, lit one after the other.
    for (let i = 0; i < 5; i++) {
      const lit = clamp((sec - 0.95 - i * 0.2) * 6, 0, 1);
      s.fade(w * on * (0.25 + 0.75 * lit), () => s.dot((i - 2) * 5.2, -2 + s.headDy, 1.9, 1.5, lit > 0.5 ? "#5CE4F4" : "#3A6E7C"));
    }
  },
};

/** Is anybody out there? Three calls from its antenna. */
const ping: Trick = {
  name: "ping",
  dur: 2.5,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 1.9, 2.3);
    to("gazeX", -0.6 * w);
    to("gazeY", 0.9 * w);
    to("tuft", w);
    to("tilt", -0.1 * w);
    to("eye", 1 + 0.06 * w);
  },
  move(m, sec) {
    m.tall = 0.02 * hump(sec, 0.15, 0.4, 1.9, 2.3);
  },
  beats: [[0.5, (k) => k.flick(-1, 7)], [1, (k) => k.flick(-1, 7)], [1.5, (k) => k.flick(-1, 7)], [2.25, (k) => k.blink()]],
  front(s, sec, w) {
    for (const at of [0.5, 1, 1.5]) s.fade(w, () => ring(s, -19, -60, (sec - at) / 0.75, 4, 15, "#7FE9FF"));
  },
};

/** When each click of its neck comes: three to one side, six to the other, three back. */
const CLICKS = Array.from({ length: 12 }, (_, i) => 0.2 + 0.2 * i);

/** Its head goes round by clicks, as far as it goes, and back: nothing alive turns like that. */
const servo: Trick = {
  name: "servo",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.25, 2.6, 2.9);
    to("eye", 1 + 0.05 * w);
    to("tuft", 0.5 * w);
  },
  move(m, sec) {
    let turn = 0;
    for (const [i, at] of CLICKS.entries()) turn += (i < 3 || i >= 9 ? 0.25 : -0.25) * go(sec, at, at + 0.14, 0, 0.3);
    m.turn = turn;
  },
  beats: [...CLICKS.map((at, i) => [at, (k: Kicks) => k.jolt(i % 2 ? 0.35 : -0.35)] as const), [2.75, (k) => k.blink()]],
};

// ── The ghost ───────────────────────────────────────────────────────────────

/** Boo. And then it has to laugh itself. */
const boo: Trick = {
  name: "boo",
  dur: 2.6,
  small: true,
  look(to, sec) {
    const small = hump(sec, 0.15, 0.45, 0.62, 0.7);
    const big = hump(sec, 0.66, 0.76, 1.3, 1.6);
    to("wingL", 0.95 * big);
    to("wingR", 0.95 * big);
    to("eye", 1 + 0.3 * big - 0.1 * small);
    to("tuft", 0.6 * big);
    to("open", 1);
    to("happy", hump(sec, 1.6, 1.8, 2.3, 2.6));
    to("blush", hump(sec, 1.6, 1.9, 2.3, 2.6));
  },
  move(m, sec) {
    const big = hump(sec, 0.66, 0.76, 1.3, 1.6);
    // Small first: that is where the fright comes from.
    m.tall = -0.1 * hump(sec, 0.15, 0.45, 0.62, 0.7) + 0.05 * there(sec, 0.66, 0.8, 1.3, 1.65, 0, 0.3);
    m.mouth = 0.95 * hump(sec, 0.68, 0.76, 1.25, 1.45);
    m.lift = 1.2 * hump(sec, 1.7, 1.8, 2.3, 2.5) * Math.abs(Math.sin(sec * 16));
    m.roll = 0.05 * big * Math.sin(sec * 14);
  },
  beats: [[0.68, (k) => (k.ruffle(8), k.jolt(1.2))], [2.4, (k) => k.blink()]],
};

/** A loop to one side and a loop to the other, because nothing holds it down. */
const eight: Trick = {
  name: "eight",
  dur: 3.3,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.6, 2.7, 3.1);
    to("gazeX", 0.7 * w * Math.cos((sec - 0.3) * 2.6));
    to("happy", 0.5 * w);
    to("wingL", 0.35 * w);
    to("wingR", 0.35 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.2, 0.6, 2.7, 3.1);
    const at = (sec - 0.3) * 2.6;
    m.x = 8 * w * Math.sin(at);
    m.lift = 3 * w * (1 + Math.sin(2 * at));
    // It banks into each turn.
    m.lean = -0.1 * w * Math.cos(at);
  },
};

/** Once round itself, with its arms out. */
const twirl: Trick = {
  name: "twirl",
  dur: 2.5,
  small: true,
  sided: true,
  suits: "lively",
  look(to, sec) {
    const round = hump(sec, 0.3, 0.5, 1.4, 1.7);
    to("wingL", 0.75 * round);
    to("wingR", 0.75 * round);
    to("happy", hump(sec, 1.5, 1.7, 2.2, 2.5));
    to("nod", 2.6 * bump(sec, 1.7, 2.2));
  },
  move(m, sec) {
    m.tall = -0.05 * hump(sec, 0.1, 0.3, 0.36, 0.5);
    m.turn = TAU * ease(seg(sec, 0.35, 1.5));
    m.lift = 3.5 * hump(sec, 0.3, 0.6, 1.4, 1.7);
  },
  beats: [[1.52, (k) => (k.ruffle(5), k.squash(2))], [2.3, (k) => k.blink()]],
};

// ── The astronaut ───────────────────────────────────────────────────────────

/** When it leaves the ground, and when it has it again: it weighs a sixth of what it did at home. */
const [UP, DOWN] = [0.5, 2] as const;

/** One step for somebody who weighs next to nothing: up slowly, and down as slowly. */
const moonhop: Trick = {
  name: "moonhop",
  dur: 2.8,
  small: true,
  suits: "lively",
  look(to, sec) {
    const air = hump(sec, UP, UP + 0.4, DOWN - 0.3, DOWN);
    to("wingL", 0.8 * air);
    to("wingR", 0.8 * air);
    to("gazeY", 0.4 * hump(sec, UP, UP + 0.3, 1.2, 1.5) - 0.5 * hump(sec, 1.3, 1.6, DOWN, DOWN + 0.2));
    to("happy", hump(sec, 0.9, 1.2, DOWN + 0.1, DOWN + 0.5));
  },
  move(m, sec) {
    const u = seg(sec, UP, DOWN);
    m.tall = -0.07 * hump(sec, 0.15, 0.45, UP, UP + 0.1) + 0.03 * bump(sec, UP, UP + 0.4);
    m.lift = 19 * 4 * u * (1 - u);
    m.lean = 0.05 * Math.sin(u * TAU);
  },
  beats: [[DOWN, (k) => k.squash(5)], [DOWN + 0.2, (k) => k.blink()]],
  front: (s, sec) => puffs(s, 0, 49, sec - DOWN, 0.9, "#B9C2D8", -Math.PI / 2, 2.9),
};

/** A word from the ground: a hand at its helmet, a nod, and all is well. */
const radio: Trick = {
  name: "radio",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const hears = hump(sec, 0.3, 0.6, 1.7, 2);
    to("tilt", 0.14 * hears);
    to("gazeX", -0.5 * hears);
    to("gazeY", 0.5 * hears);
    to("nod", 2.4 * (bump(sec, 1, 1.25) + bump(sec, 1.3, 1.55)));
    to("wingL", 0.9 * there(sec, 2, 2.2, 2.5, 2.75, 0.1, 0.15));
    to("happy", hump(sec, 2, 2.2, 2.6, 2.8));
  },
  move(m, sec) {
    m.touch = 0.9 * there(sec, 0.2, 0.6, 1.7, 2.1, 0.08, 0.05);
  },
  beats: [[2.7, (k) => k.blink()]],
  front(s, sec, w) {
    // What comes in, beside its helmet.
    s.fade(w * hump(sec, 0.6, 0.75, 1.6, 1.8), () => {
      for (let i = 0; i < 2; i++) {
        const u = (sec * 1.5 + i / 2) % 1;
        s.fade(Math.sin(u * Math.PI) * 0.85, () =>
          s.strokes("#9EE8FF", 1.6, (c) => {
            const r = 4 + 9 * u;
            c.moveTo(43 + Math.cos(-0.7) * r, -22 + Math.sin(-0.7) * r);
            c.arc(43, -22, r, -0.7, 0.7);
          }),
        );
      }
    });
  },
};

/** Where the pen is that it lets go of: up beside it, as slowly as things fall where it comes from. */
export function penAt(sec: number): [x: number, y: number] {
  const u = seg(sec, 0.45, 2.05);
  const way = 1 - (1 - u) ** 2;
  return [lerp(-30, -45, way) + 2.4 * Math.sin(sec * 2.3), lerp(34, 2, way)];
}

/** It lets go of a pen to see what it does. It goes up, of course. */
const pen: Trick = {
  name: "pen",
  dur: 3.2,
  small: true,
  look(to, sec) {
    const [x, y] = penAt(sec);
    const watches = hump(sec, 0.3, 0.6, 2.2, 2.5);
    to("gazeX", clamp(x / 40, -1, 1) * watches);
    to("gazeY", clamp((-10 - y) / 30, -1, 1) * watches);
    to("eye", 1 + 0.1 * watches);
    // The hand that let it go fetches it back.
    to("wingL", 0.2 * hump(sec, 0.2, 0.4, 0.5, 0.8) + there(sec, 1.75, 2.1, 2.3, 2.8, 0.1, 0.1));
    to("happy", hump(sec, 2.2, 2.4, 2.9, 3.2));
  },
  beats: [[2.12, (k) => k.squash(-1.6)], [2.9, (k) => k.blink()]],
  front(s, sec, w) {
    const shown = hump(sec, 0.35, 0.5, 2.05, 2.15);
    if (shown <= 0.01) return;
    const [x, y] = penAt(sec);
    const { ctx } = s;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.5 + (sec - 0.4) * 1.5);
    s.fade(w * shown, () => {
      s.strokes("#22304A", 3.2, (c) => {
        c.moveTo(-5, 0);
        c.lineTo(5, 0);
      });
      s.strokes("#FFB54A", 2, (c) => {
        c.moveTo(-5, 0);
        c.lineTo(3.4, 0);
      });
      s.dot(5.6, 0, 1.3, 1, "#E8ECF4");
    });
    ctx.restore();
  },
};

// ── The cloud ───────────────────────────────────────────────────────────────

/** A little rain, because it has some; and what the light makes of it. */
const shower: Trick = {
  name: "shower",
  dur: 3.3,
  small: true,
  look(to, sec) {
    const rains = hump(sec, 0.7, 0.9, 1.9, 2.1);
    to("open", lerp(1, 0.22, rains));
    to("slant", -0.2 * rains);
    to("happy", hump(sec, 2.15, 2.35, 3, 3.3));
    to("blush", 0.7 * hump(sec, 2.1, 2.4, 3, 3.3));
  },
  move(m, sec) {
    // It goes up a little first, so that there is somewhere for it to fall.
    m.lift = 13 * there(sec, 0.2, 0.7, 2.5, 3.1, 0.05, 0.1);
    m.tall = -0.04 * hump(sec, 0.7, 0.9, 1.9, 2.1) * (0.7 + 0.3 * Math.sin(sec * 9));
  },
  beats: [[3.1, (k) => k.squash(3)]],
  back(s, sec, w) {
    // A small bow under it, once the rain is through.
    const shown = hump(sec, 1.5, 2, 2.4, 2.7);
    if (shown <= 0.01) return;
    s.fade(0.85 * w * shown, () => {
      for (const [r, color] of [[22, "#FF7A6B"], [19.4, "#FFD25A"], [16.8, "#6FD08C"], [14.2, "#6FA8FF"]] as const) {
        s.strokes(color, 2.7, (c) => c.arc(0, 50, r, Math.PI, TAU));
      }
    });
  },
  front(s, sec, w) {
    for (let i = 0; i < 7; i++) {
      const u = (sec - 0.8 - i * 0.16) / 0.34;
      const x = -27 + 9 * i + (i % 2 ? 3 : -2);
      if (u > 0 && u < 1) s.fade(w * Math.min(1, u * 4), () => drop(s, x, lerp(27, 46, u * u), 2.1));
      puffs(s, x, 48.5, sec - 0.8 - i * 0.16 - 0.34, 0.3, "#9CCBF0", -Math.PI / 2, 2);
    }
  },
};

/** A spark of its own, and nobody more surprised than the cloud. */
const zap: Trick = {
  name: "zap",
  dur: 2.3,
  small: true,
  look(to, sec) {
    const fright = hump(sec, 0.56, 0.62, 1, 1.3);
    to("eye", 1 + 0.3 * fright);
    to("pupil", 1 - 0.4 * fright);
    to("tuft", fright);
    to("gazeY", -0.8 * hump(sec, 0.7, 0.85, 1.3, 1.5));
    to("blush", hump(sec, 1.3, 1.6, 2, 2.3));
    to("happy", 0.6 * hump(sec, 1.6, 1.8, 2.1, 2.3));
  },
  move(m, sec) {
    m.lift = 6 * hump(sec, 0.2, 0.45, 1.4, 1.9);
    m.tall = 0.05 * bump(sec, 0.56, 0.8);
  },
  beats: [[0.58, (k) => (k.jolt(1.5), k.ruffle(7))], [1.55, (k) => k.blink()]],
  front(s, sec, w) {
    const u = (sec - 0.56) / 0.2;
    if (u <= 0 || u >= 1) return;
    const top = 33 - s.lift;
    s.fade(w * (1 - u * u), () => {
      shine(s, "zap", 7, 47, 16, "#FFE36A");
      for (const [color, width] of [["#FFFFFF", 3.6], ["#FFD23A", 1.8]] as const) {
        s.strokes(color, width, (c) => {
          c.moveTo(9, top);
          c.lineTo(4, lerp(top, 48, 0.4));
          c.lineTo(10, lerp(top, 48, 0.55));
          c.lineTo(6, 48);
        });
      }
    });
  },
};

/** A deep breath, and out with it: a cloud is where the wind comes from. */
const gust: Trick = {
  name: "gust",
  dur: 2.8,
  small: true,
  sided: true,
  look(to, sec) {
    const fills = hump(sec, 0.15, 0.85, 0.95, 1.1);
    const blows = hump(sec, 0.98, 1.1, 1.8, 2.1);
    to("puff", 0.8 * fills);
    to("eye", 1 + 0.1 * fills);
    to("open", lerp(1, 0.5, blows));
    to("gazeX", 0.7 * blows);
    to("happy", 0.6 * hump(sec, 2.2, 2.4, 2.6, 2.8));
  },
  move(m, sec) {
    const blows = hump(sec, 0.98, 1.1, 1.8, 2.1);
    m.tall = 0.08 * hump(sec, 0.15, 0.85, 0.95, 1.1) - 0.05 * blows;
    m.lean = -0.05 * blows;
    m.mouth = 0.62 * blows;
  },
  beats: [[2.15, (k) => k.squash(-2)], [2.3, (k) => k.blink()]],
  front(s, sec, w) {
    const blows = hump(sec, 1.02, 1.15, 1.75, 2);
    if (blows <= 0.01) return;
    for (let i = 0; i < 4; i++) {
      const u = ((sec - 1) * 1.5 + i / 4) % 1;
      const [x, y] = [14 + 42 * u, 6 + 5 * i - 8 + 2 * Math.sin(u * 5 + i)];
      s.fade(w * blows * Math.sin(u * Math.PI) * 0.8, () =>
        s.strokes("#DCE8FF", 1.6, (c) => {
          c.moveTo(x, y);
          c.quadraticCurveTo(x + 5, y - 1.6, x + 9, y + 0.4);
        }),
      );
    }
  },
};

// ── The lantern ─────────────────────────────────────────────────────────────

/** Its flame stands up as far as it goes, and a few sparks get out. */
const flare: Trick = {
  name: "flare",
  dur: 2.3,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.2, 0.45, 1.3, 1.8);
    to("eye", 1 + 0.15 * w);
    to("wingL", 0.5 * w);
    to("wingR", 0.5 * w);
    to("tuft", w);
    to("happy", hump(sec, 1.3, 1.5, 2, 2.3));
  },
  move(m, sec) {
    m.own = 0.25 * there(sec, 0.2, 0.45, 1.3, 1.8, 0.3, 0.25);
    m.tall = 0.03 * hump(sec, 0.2, 0.45, 1.3, 1.8);
  },
  beats: [[0.3, (k) => k.squash(-2)], [1.9, (k) => k.blink()]],
  front(s, sec, w) {
    s.fade(0.5 * w * hump(sec, 0.25, 0.5, 1.2, 1.8), () => shine(s, "flare", 0, -12, 52, "#FFC860"));
    for (let i = 0; i < 6; i++) {
      const u = (sec - 0.4 - i * 0.13) / 0.9;
      if (u <= 0 || u >= 1) continue;
      const x = (i % 2 ? 1 : -1) * (5 + 3 * i) + 4 * Math.sin(u * 6 + i);
      s.fade(w * (1 - u), () => s.dot(x, -50 - 22 * u, 1.3 - 0.6 * u, 1.3 - 0.6 * u, i % 3 ? "#FFD98A" : "#FF9A3C"));
    }
  },
};

/** It swings as it would on its hook in a draught, a little less each time. */
const sway: Trick = {
  name: "sway",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const dies = seg(sec, 0.2, 0.5) * (1 - seg(sec, 0.9, 2.8)) ** 1.5;
    const swing = Math.sin((sec - 0.3) * 4.4);
    to("gazeX", 0.6 * dies * swing);
    to("wingL", 0.3 * dies);
    to("wingR", 0.3 * dies);
    to("tilt", -0.08 * dies * swing);
  },
  move(m, sec) {
    const dies = seg(sec, 0.2, 0.5) * (1 - seg(sec, 0.9, 2.8)) ** 1.5;
    const swing = Math.sin((sec - 0.3) * 4.4);
    m.lean = 0.14 * dies * swing;
    m.wag = -0.3 * dies * swing;
    // The flame stays behind.
    m.own = -0.1 * dies * Math.abs(Math.cos((sec - 0.3) * 4.4));
  },
};

/** A draught, the flame all but gone, two hands round it, and there it is again. */
const relight: Trick = {
  name: "relight",
  dur: 3.1,
  small: true,
  look(to, sec) {
    const low = hump(sec, 0.4, 0.8, 1.72, 1.8);
    to("slant", -0.5 * low);
    to("eye", 1 + 0.1 * low);
    to("tuft", -0.6 * low + 0.8 * hump(sec, 1.76, 1.85, 2.2, 2.6));
    to("happy", hump(sec, 2, 2.2, 2.8, 3.1));
    to("blush", 0.6 * hump(sec, 2, 2.3, 2.8, 3.1));
  },
  move(m, sec) {
    m.own = -0.78 * hump(sec, 0.4, 0.8, 1.72, 1.78) * (1 + 0.06 * Math.sin(sec * 30)) + 0.2 * hump(sec, 1.74, 1.82, 1.95, 2.4);
    m.hold = 0.8 * hump(sec, 0.9, 1.2, 1.75, 2);
    m.tall = -0.04 * hump(sec, 0.9, 1.2, 1.74, 1.8);
  },
  beats: [[0.42, (k) => k.jolt(1)], [1.76, (k) => (k.squash(-3), k.ruffle(6))], [2.4, (k) => k.blink()]],
};

// ── The nazar ───────────────────────────────────────────────────────────────

/** What a bead like this is for: it looks, wide, and whatever was coming goes somewhere else. */
const ward: Trick = {
  name: "ward",
  dur: 2.6,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.45, 1.9, 2.3);
    to("eye", 1 + 0.2 * w);
    to("pupil", 1 - 0.4 * hump(sec, 0.2, 0.4, 0.6, 0.8) + 0.3 * hump(sec, 0.7, 0.9, 1.7, 2.1));
    to("wingL", 0.6 * w);
    to("wingR", 0.6 * w);
    to("tuft", w);
  },
  move(m, sec) {
    m.tall = 0.04 * there(sec, 0.15, 0.5, 1.9, 2.3, 0.2, 0.1);
  },
  beats: [[0.7, (k) => k.squash(-2)], [2.3, (k) => k.blink()]],
  back(s, sec, w) {
    for (const [i, at] of [0.7, 1, 1.3].entries()) s.fade(0.9 * w, () => ring(s, 0, -18.6, (sec - at) / 0.9, 26, 55, i % 2 ? "#DCE6FF" : "#7A98FF", 2.2));
  },
  front(s, sec, w) {
    const gleam = bump(sec, 1.85, 2.3);
    if (gleam > 0.02) s.fade(w, () => glint(s, 9, -28, 7 * gleam, "#FFFFFF"));
  },
};

/** Pushed, it rocks on its round end and comes upright again, as a tumbler does. */
const tumbler: Trick = {
  name: "tumbler",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const rocks = seg(sec, 0.2, 0.4) * (1 - seg(sec, 0.6, 2.8)) ** 1.4 * Math.sin((sec - 0.25) * 5.4);
    to("gazeX", clamp(2.4 * rocks, -1, 1));
    to("wingL", clamp(0.3 + 1.6 * rocks, 0, 1) * hump(sec, 0.2, 0.4, 2.3, 2.8));
    to("wingR", clamp(0.3 - 1.6 * rocks, 0, 1) * hump(sec, 0.2, 0.4, 2.3, 2.8));
    to("eye", 1 + 0.1 * hump(sec, 0.2, 0.35, 0.8, 1.2));
    to("happy", hump(sec, 2.2, 2.4, 2.8, 3));
  },
  move(m, sec) {
    const rocks = seg(sec, 0.2, 0.4) * (1 - seg(sec, 0.6, 2.8)) ** 1.4 * Math.sin((sec - 0.25) * 5.4);
    // About its feet, and along the floor as far as its round end rolls.
    m.lean = 0.27 * rocks;
    m.x = 4.5 * rocks;
  },
  beats: [[0.22, (k) => k.jolt(1.4)], [2.6, (k) => k.blink()]],
};

/** Its one eye goes all the way round, twice. It has seen a great deal. */
const eyeroll: Trick = {
  name: "eyeroll",
  dur: 2.7,
  small: true,
  sided: true,
  look(to, sec) {
    const w = hump(sec, 0.15, 0.4, 2.15, 2.45);
    const at = (sec - 0.3) * 6.6;
    to("gazeX", 0.95 * w * Math.sin(at));
    to("gazeY", 0.95 * w * Math.cos(at));
    to("open", lerp(1, 0.8, w));
    to("pupil", 1 + 0.1 * w);
  },
  move(m, sec) {
    m.roll = 0.05 * hump(sec, 0.15, 0.4, 2.15, 2.45) * Math.sin((sec - 0.3) * 6.6);
  },
  beats: [[2.5, (k) => k.blink()]],
};

// ── The cactus ──────────────────────────────────────────────────────────────

/** Every spine up. Nobody was coming, but one never knows. */
const bristle: Trick = {
  name: "bristle",
  dur: 2.3,
  small: true,
  look(to, sec) {
    const w = there(sec, 0.15, 0.32, 1.3, 1.8, 0.2, 0.2);
    to("puff", 1.3 * w);
    to("slant", 0.5 * w);
    to("wingL", 0.6 * w);
    to("wingR", 0.6 * w);
    to("tuft", w);
    to("open", lerp(1, 0.7, w));
  },
  move(m, sec) {
    m.tall = 0.04 * there(sec, 0.15, 0.32, 1.3, 1.8, 0.3, 0.2);
    m.own = 0.14 * settle(sec, 1.8, 3, 0.5);
  },
  beats: [[0.2, (k) => (k.ruffle(9), k.jolt(1))], [2, (k) => k.blink()]],
  front(s, sec, w) {
    for (const [i, [x, y]] of ([[-36, -18], [38, -6], [-22, -43], [31, -33]] as const).entries()) {
      const gleam = bump(sec, 0.36 + i * 0.09, 0.8 + i * 0.09);
      if (gleam > 0.02) s.fade(w, () => glint(s, x, y, 5 * gleam, "#FFFFFF"));
    }
  },
};

/** A bit of sun finds it, and it turns its face into that for as long as it lasts. */
const bask: Trick = {
  name: "bask",
  dur: 3.3,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.4, 0.9, 2.5, 3);
    to("nod", -3.6 * w);
    to("tilt", -0.1 * w);
    to("open", lerp(1, 0.06, hump(sec, 0.8, 1.2, 2.4, 2.7)));
    to("wingL", 0.35 * w);
    to("wingR", 0.35 * w);
    to("blush", 0.7 * w);
  },
  move(m, sec) {
    // The flower opens as far as it goes.
    m.own = 0.45 * hump(sec, 0.9, 1.5, 2.5, 3);
    m.lean = 0.02 * hump(sec, 0.9, 1.3, 2.4, 2.8) * Math.sin(sec * 2.6);
  },
  beats: [[3.05, (k) => k.blink()]],
  back(s, sec, w) {
    const sun = hump(sec, 0.1, 0.8, 2.4, 3.1);
    if (sun <= 0.01) return;
    const { ctx } = s;
    s.fade(0.3 * w * sun, () => {
      ctx.beginPath();
      ctx.moveTo(-62, -76);
      ctx.lineTo(-34, -76);
      ctx.lineTo(34, 36);
      ctx.lineTo(-24, 46);
      ctx.closePath();
      ctx.fillStyle = "#FFE9A6";
      ctx.fill();
    });
    s.fade(0.6 * w * sun, () => shine(s, "bask", -8, -24, 44, "#FFD98A"));
  },
};

/** When each of its two hops leaves the floor, and for how long: there with the first, back with the second. */
const SHUFFLES = [0.32, 1.4] as const;
const SHUFFLE_AIR = 0.26;

/** It moves its pot a hand's breadth, has a look, and moves it back. */
const shuffle: Trick = {
  name: "shuffle",
  dur: 2.4,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeY", -0.75 * hump(sec, 0.65, 0.8, 1.2, 1.35));
    to("nod", 2 * hump(sec, 0.65, 0.8, 1.2, 1.35) + 2 * bump(sec, 1.85, 2.2));
    to("tilt", 0.1 * hump(sec, 0.75, 0.9, 1.2, 1.35));
    to("happy", 0.7 * hump(sec, 1.8, 1.95, 2.2, 2.4));
  },
  move(m, sec) {
    const [out, home] = SHUFFLES.map((at) => seg(sec, at, at + SHUFFLE_AIR));
    // To the side only while the pot is off the floor.
    m.x = 6 * (ease(out) - ease(home));
    m.lift = 3.6 * 4 * (out * (1 - out) + home * (1 - home));
    m.lean = 0.07 * (Math.sin(Math.PI * out) - Math.sin(Math.PI * home));
    m.tall = -0.04 * (bump(sec, SHUFFLES[0] - 0.14, SHUFFLES[0] + 0.02) + bump(sec, SHUFFLES[1] - 0.14, SHUFFLES[1] + 0.02));
  },
  beats: SHUFFLES.map((at) => [at + SHUFFLE_AIR, (k) => k.squash(3)] as const),
};

// ── The mushroom ────────────────────────────────────────────────────────────

/** It lifts its cap to whoever is passing, and winks. */
const tip: Trick = {
  name: "tip",
  dur: 2.1,
  small: true,
  look(to, sec) {
    to("wingR", 1.1 * there(sec, 0.15, 0.45, 1.3, 1.7, 0.1, 0.1));
    to("squint", hump(sec, 0.6, 0.72, 1.05, 1.2));
    to("nod", 2 * bump(sec, 0.55, 1.2));
    to("tilt", 0.08 * hump(sec, 0.5, 0.7, 1.1, 1.3));
  },
  move(m, sec) {
    m.own = -0.2 * hump(sec, 0.5, 0.68, 1.05, 1.28) + 0.07 * settle(sec, 1.28, 3, 0.5);
  },
  beats: [[1.3, (k) => k.squash(1.5)]],
};

/** Down as small as it can make itself, and up all at once: this is how a mushroom came to be here. */
const sprout: Trick = {
  name: "sprout",
  dur: 2.6,
  small: true,
  suits: "lively",
  look(to, sec) {
    const down = hump(sec, 0.15, 0.7, 0.92, 1);
    const up = hump(sec, 0.96, 1.06, 1.5, 2.1);
    to("open", lerp(1, 0.2, down));
    to("eye", 1 + 0.2 * up);
    to("tuft", 0.7 * up);
    to("happy", hump(sec, 1.9, 2.1, 2.4, 2.6));
  },
  move(m, sec) {
    m.tall =
      -0.18 * hump(sec, 0.15, 0.7, 0.92, 1) * (1 + 0.03 * Math.sin(sec * 40)) + 0.02 * hump(sec, 0.95, 1.05, 1.5, 2.1) + 0.02 * settle(sec, 1.05, 3.2, 0.9);
    m.own = 0.15 * hump(sec, 0.2, 0.7, 0.95, 1) - 0.12 * bump(sec, 1, 1.3);
  },
  beats: [[0.98, (k) => (k.squash(-2), k.ruffle(5))], [1.8, (k) => k.blink()]],
  front: (s, sec) => puffs(s, 0, 48, sec - 1, 0.6, "#C9B49A", -Math.PI / 2, 2.8),
};

/** Where on its cap each drop comes down, and when. */
const DROPS = [[-24, -34, 0.7], [10, -47, 0.95], [-6, -48, 1.2], [26, -36, 1.45], [-16, -41, 1.7], [2, -49, 1.95]] as const;

/** A few drops of rain: what it has a cap for. */
const shelter: Trick = {
  name: "shelter",
  dur: 3.3,
  small: true,
  look(to, sec) {
    const under = hump(sec, 0.5, 0.8, 2.2, 2.6);
    to("gazeY", 0.9 * hump(sec, 0.1, 0.3, 0.55, 0.75) + 0.8 * hump(sec, 2.3, 2.5, 2.8, 3));
    to("wingL", 1.12 * under);
    to("wingR", 1.12 * under);
    to("open", lerp(1, 0.6, under));
    to("happy", hump(sec, 2.75, 2.95, 3.15, 3.3));
  },
  move(m, sec) {
    const under = hump(sec, 0.5, 0.8, 2.2, 2.6);
    m.tall = -0.05 * under;
    m.own = 0.1 * under - 0.08 * settle(sec, 2.6, 4, 0.5);
  },
  beats: [...DROPS.map(([, , at]) => [at, (k: Kicks) => k.squash(0.9)] as const), [2.62, (k) => k.ruffle(5)], [3.05, (k) => k.blink()]],
  front(s, sec, w) {
    for (const [x, y, at] of DROPS) {
      const u = (sec - at + 0.3) / 0.3;
      if (u > 0 && u < 1) s.fade(w * Math.min(1, u * 4), () => drop(s, x, lerp(-76, y, u * u), 2.2));
      // What becomes of it on the cap.
      const after = (sec - at) / 0.3;
      if (after > 0 && after < 1) {
        s.fade(w * (1 - after), () => {
          for (const k of [-1, 1]) s.dot(x + k * 7 * after, y - 7 * after * (1 - after) * 2, 1, 1, "#58B4F4");
        });
      }
    }
  },
};

/** What each of them does that nobody else does. */
export const OTHERS = {
  robot: [reboot, ping, servo],
  ghost: [boo, eight, twirl],
  astronaut: [moonhop, radio, pen],
  cloud: [shower, zap, gust],
  lantern: [flare, sway, relight],
  nazar: [ward, tumbler, eyeroll],
  cactus: [bristle, bask, shuffle],
  mushroom: [tip, sprout, shelter],
} as const satisfies Record<string, readonly Trick[]>;
