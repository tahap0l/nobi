// Three small things of its own for the lokum, the balloon and the simit (see quirks.ts). Made for what they are in the
// round, and still themselves where they are drawn flat.
//
// Written like the tricks (tricks.ts): where things are `sec` seconds in, in owl units.

import { lerp, seg } from "../core/anim";
import type { MascotTheme } from "../core/mascot-theme";
import { bump, there } from "./fidgets";
import type { Stage } from "./stage";
import { hangs } from "./treats";
import { hump, type Trick } from "./tricks";

/** A cloud of something fine that a clap sends up from x, y: it spreads, hangs and sinks; `age` seconds after. */
function cloud(s: Stage, x: number, y: number, age: number, life: number, color: string, w: number): void {
  if (age <= 0 || age >= life) return;
  const u = age / life;
  s.fade(0.8 * w * (1 - u) ** 1.5 * s.d1, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.4;
      const far = (5 + 2.2 * (i % 4)) * (1 - (1 - u) ** 3) * 1.9;
      const r = (1.5 + 0.8 * (i % 3)) * (0.8 + 1.5 * u);
      // Up and out at first, and then it only falls.
      s.dot(x + Math.cos(a) * far * 1.5, y + Math.sin(a) * far * 0.8 - 9 * u + 15 * u * u, r, r, color);
    }
  });
}

// ── The lokum ───────────────────────────────────────────────────────────────

/** One slow wave goes through it, round and up, and it watches it go. */
const jiggle: Trick = {
  name: "jiggle",
  dur: 3.3,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.6, 2.2, 2.7);
    // Its eyes go round with what goes round in it.
    to("gazeX", 0.6 * w * Math.sin(sec * 4.2));
    to("gazeY", 0.2 * w + 0.5 * w * Math.cos(sec * 4.2));
    to("eye", 1 + 0.08 * w);
    to("happy", hump(sec, 2.8, 3, 3.15, 3.3));
  },
  move(m, sec) {
    // It comes slowly, and is long in going.
    m.own = hump(sec, 0.15, 0.8, 1.5, 3.1);
    m.tall = 0.02 * hump(sec, 0.1, 0.4, 0.6, 1);
  },
  beats: [[0.16, (k) => k.squash(1.4)], [2.9, (k) => k.blink()]],
};

/** When its two hands meet. */
const CLAPS = [0.78, 1.12] as const;

/** It claps its hands: a puff of powdered sugar, and it blinks. */
const sugar: Trick = {
  name: "sugar",
  dur: 2.5,
  small: true,
  suits: "lively",
  look(to, sec) {
    to("gazeY", -0.3 * hump(sec, 0.1, 0.4, 0.7, 0.9) + 0.5 * hump(sec, 1.3, 1.6, 2, 2.3));
    to("open", 1 - 0.9 * (bump(sec, CLAPS[0], CLAPS[0] + 0.22) + bump(sec, CLAPS[1], CLAPS[1] + 0.3)));
    to("happy", hump(sec, 1.9, 2.1, 2.35, 2.5));
    to("blush", 0.5 * hump(sec, 1.2, 1.6, 2.2, 2.5));
  },
  move(m, sec) {
    // Apart, together, apart, together: and they stay together for a moment.
    m.hold = 0.55 * hump(sec, 0.15, 0.45, 1.5, 1.9) + 0.45 * (hump(sec, CLAPS[0] - 0.12, CLAPS[0], CLAPS[0] + 0.06, CLAPS[1] - 0.12) + hump(sec, CLAPS[1] - 0.1, CLAPS[1], 1.45, 1.8));
    m.tall = -0.02 * (bump(sec, CLAPS[0], CLAPS[0] + 0.2) + bump(sec, CLAPS[1], CLAPS[1] + 0.2));
  },
  beats: [[CLAPS[0], (k) => k.squash(1.1)], [CLAPS[1], (k) => (k.squash(1.5), k.jolt(0.7))], [2, (k) => k.blink()]],
  front(s, sec, w) {
    for (const at of CLAPS) cloud(s, s.aside, 24, sec - at, 1.1, "#FFF6FA", w);
  },
};

/** A pistachio inside drifts up to where it can be seen. It looks down at it, pleased, and lets it sink again. */
const pistachio: Trick = {
  name: "pistachio",
  dur: 3.6,
  small: true,
  look(to, sec) {
    const sees = there(sec, 0.5, 0.9, 2.6, 3, 0.06, 0.06);
    to("gazeY", -0.95 * sees);
    to("nod", 2.4 * sees);
    to("eye", 1 + 0.08 * hump(sec, 0.5, 0.8, 1.2, 1.5));
    to("happy", 0.9 * hump(sec, 1.7, 2, 2.5, 2.8));
    to("blush", 0.6 * hump(sec, 1.5, 2, 2.8, 3.3));
  },
  move(m, sec) {
    m.other = hump(sec, 0.2, 1.5, 2.7, 3.5);
    m.tall = -0.015 * hump(sec, 0.6, 1, 2.5, 2.9);
  },
  beats: [[3.1, (k) => k.blink()]],
};

// ── The balloon ─────────────────────────────────────────────────────────────

/** Its burner roars: it is lit from inside, looks up into itself, and is lifted a little. */
const burn: Trick = {
  name: "burn",
  dur: 3.2,
  small: true,
  look(to, sec) {
    to("gazeY", 0.85 * there(sec, 0.25, 0.55, 1.7, 2.1, 0.05, 0.05));
    to("eye", 1 + 0.1 * hump(sec, 0.3, 0.5, 1.2, 1.6));
    to("happy", 0.8 * hump(sec, 2.2, 2.5, 2.9, 3.2));
  },
  move(m, sec) {
    // Two pulls on the burner: a short one, and a long one.
    m.own = 0.55 * hump(sec, 0.3, 0.4, 0.62, 0.8) + hump(sec, 0.95, 1.1, 1.75, 2.9);
    m.roll = 0.03 * Math.sin(sec * 3) * hump(sec, 1, 1.5, 2.4, 3);
  },
  beats: [[0.32, (k) => k.jolt(0.5)], [0.97, (k) => k.jolt(0.9)], [2.6, (k) => k.blink()]],
};

/** It lets sand run out of the bag in its hand, watches it go, and rises. */
const sand: Trick = {
  name: "sand",
  dur: 3.6,
  small: true,
  look(to, sec) {
    const sees = there(sec, 0.2, 0.55, 2.2, 2.6, 0.05, 0.05);
    to("gazeX", 0.85 * sees);
    to("gazeY", -0.75 * sees + 0.5 * hump(sec, 2.6, 2.9, 3.2, 3.5));
    to("happy", 0.8 * hump(sec, 2.6, 2.9, 3.3, 3.6));
  },
  move(m, sec) {
    m.other = hump(sec, 0.5, 2.1, 2.5, 3.5);
    m.roll = 0.05 * hump(sec, 0.3, 0.7, 2.2, 2.7);
  },
  beats: [[2.45, (k) => k.blink()]],
  front(s, sec, w) {
    // The sand: a thin thread from the bag to the floor, and the little heap that is soon trodden away.
    const runs = hump(sec, 0.5, 0.65, 1.95, 2.1);
    if (runs <= 0.01) return;
    const [x, top] = [s.aside + 33 - 22 * Math.sin(s.roll), 38 - hangs(s) - s.lift];
    s.fade(w * runs, () => {
      s.strokes("#E9C98Ab0", 0.8, (c) => {
        c.moveTo(x, top);
        c.lineTo(x + 0.6 * Math.sin(sec * 9), 50);
      });
      for (let i = 0; i < 5; i++) {
        const u = (sec * 1.7 + i / 5) % 1;
        s.dot(x + 1.4 * Math.sin(i * 2.4), lerp(top, 50, u * u), 0.7, 0.7, "#F6DDA6");
      }
      s.dot(x, 50.4, 2 + 3 * seg(sec, 0.6, 2), 0.7 + 0.9 * seg(sec, 0.6, 2), "#E9C98A");
    });
  },
};

/** It holds a finger up to the wind, finds it, and lets it turn it slowly once round itself. */
const wind: Trick = {
  name: "wind",
  dur: 4.6,
  small: true,
  look(to, sec) {
    to("wingR", 0.95 * hump(sec, 0.15, 0.6, 1.5, 2));
    to("gazeX", 0.7 * hump(sec, 0.3, 0.6, 1.2, 1.5));
    to("gazeY", 0.5 * hump(sec, 0.3, 0.6, 1.2, 1.5));
    to("open", 1 - 0.75 * hump(sec, 1.7, 2.1, 3.5, 3.9));
    to("happy", 0.7 * hump(sec, 1.9, 2.3, 4.2, 4.6));
  },
  move(m, sec) {
    const round = seg(sec, 1.5, 4);
    m.turn = Math.PI * 2 * round * round * (3 - 2 * round);
    m.x = 2.2 * Math.sin(round * Math.PI);
    m.roll = 0.06 * hump(sec, 1.4, 1.9, 3.4, 4);
  },
  beats: [[1.25, (k) => k.blink()], [4.2, (k) => k.blink()]],
};

// ── The simit ───────────────────────────────────────────────────────────────

/** Where the sesame it shakes off goes: which way, how fast, how large. The first is the one it catches. */
const SHAKEN = [[0.5, 30, 1], [-1.1, 34, 0.9], [-0.5, 40, 1], [1.2, 36, 0.8], [-1.5, 28, 1], [1.6, 30, 0.9], [0.1, 44, 0.8]] as const;

/** It shakes itself like a wet dog; some of its sesame flies off, and it catches one of them. */
const sesame: Trick = {
  name: "sesame",
  dur: 3.2,
  small: true,
  suits: "lively",
  look(to, sec) {
    to("open", 1 - 0.9 * hump(sec, 0.2, 0.35, 0.95, 1.1));
    to("gazeX", 0.8 * there(sec, 1.1, 1.4, 2.2, 2.5, 0.05, 0.05));
    to("gazeY", 0.8 * hump(sec, 1.05, 1.3, 1.5, 1.8) - 0.3 * hump(sec, 1.8, 2, 2.3, 2.6));
    to("wingR", 0.8 * hump(sec, 1.2, 1.55, 2.2, 2.6));
    to("happy", hump(sec, 2.5, 2.7, 3.05, 3.2));
  },
  move(m, sec) {
    m.roll = 0.16 * Math.sin(sec * 38) * hump(sec, 0.25, 0.35, 0.85, 1.05);
    m.x = 1.6 * Math.sin(sec * 38 + 1) * hump(sec, 0.25, 0.35, 0.85, 1.05);
    m.tall = -0.03 * bump(sec, 1.9, 2.15);
  },
  beats: [[0.3, (k) => k.ruffle(2.4)], [1.92, (k) => k.squash(0.7)], [2.7, (k) => k.blink()]],
  front(s, sec, w) {
    const age = sec - 0.45;
    if (age <= 0) return;
    SHAKEN.forEach(([aim, fast, size], i) => {
      // They fly up and out and fall; the first is caught in its right hand, and stays there until it is eaten.
      const caught = i === 0 && age > 1.45;
      const u = caught ? 1.45 : age;
      if (!caught && u > 1.5) return;
      const x = s.aside + Math.sin(aim) * fast * u * (i === 0 ? 0.87 : 1);
      const y = (i === 0 ? -10 : -6) - Math.cos(aim) * fast * u * 1.5 + 0.5 * 62 * u * u;
      if (y > 50) return;
      s.fade(w * (caught ? 1 - seg(sec, 2.2, 2.5) : 1 - seg(u, 1.1, 1.5)), () => s.dot(x, caught ? y - 4 * seg(sec, 2, 2.3) : y, 1.7 * size, 1 * size, "#F6E4B2", aim + 5 * u));
    });
  },
};

/** It rolls a hand's width to the one side and to the other on its rim, and back to where it stood. */
const teeter: Trick = {
  name: "teeter",
  dur: 3.4,
  small: true,
  sided: true,
  look(to, sec) {
    const sways = hump(sec, 0.2, 0.5, 2.6, 3);
    to("gazeX", 0.7 * sways * Math.sin((sec - 0.3) * 3.4));
    to("happy", 0.8 * hump(sec, 2.8, 3, 3.25, 3.4));
    to("wingL", 0.3 * sways);
    to("wingR", 0.3 * sways);
  },
  move(m, sec) {
    // To and fro, each time a little less far.
    const to = Math.sin((sec - 0.3) * 3.4) * hump(sec, 0.3, 0.5, 1.2, 3.1);
    m.own = to;
    m.x = 0.26 * 35.5 * to;
  },
  beats: [[3.05, (k) => k.blink()]],
};

/** The outline of a gull from below, to the right of its middle: wing, and half its tail. */
const GULL = [[0, -3], [5, -5.4], [13, -4.4], [22, -0.6], [13, -1.4], [5.6, 0.4], [2.4, 2.6], [3.4, 7.4], [0, 6.2]] as const;

/** The shadow of a seagull goes over it. It ducks, and looks after it, offended. */
const gull: Trick = {
  name: "gull",
  dur: 4,
  small: true,
  look(to, sec) {
    to("gazeY", 0.9 * hump(sec, 0.3, 0.5, 0.8, 1));
    to("open", 1 - 0.8 * hump(sec, 0.85, 1, 1.4, 1.6));
    const after = there(sec, 1.6, 1.9, 3.1, 3.5, 0.05, 0.05);
    to("gazeX", 0.95 * after);
    to("gazeY", 0.55 * after);
    to("slant", 0.9 * hump(sec, 1.7, 2, 3.2, 3.7));
    to("squint", 0.5 * hump(sec, 1.9, 2.2, 3.1, 3.5));
    to("puff", 0.6 * hump(sec, 2, 2.3, 3, 3.5));
  },
  move(m, sec) {
    m.tall = -0.11 * hump(sec, 0.85, 1, 1.45, 1.8);
    m.roll = 0.12 * hump(sec, 1.7, 2, 3.1, 3.6);
    m.x = -1.5 * hump(sec, 0.85, 1, 1.5, 1.9);
  },
  beats: [[0.88, (k) => (k.squash(1), k.ruffle(1.6))], [1.55, (k) => k.blink()], [3.6, (k) => k.blink()]],
  front(s, sec, w) {
    // It comes from the left and is gone to the right, quickly, and is largest where it is lowest: no further than its room is wide.
    const u = seg(sec, 0.55, 1.75);
    if (u <= 0 || u >= 1) return;
    const { ctx } = s;
    const [x, y, size] = [s.aside + lerp(-38, 38, u), 8 - 26 * Math.sin(u * Math.PI) + 18 * u, 0.8 + 0.25 * Math.sin(u * Math.PI)];
    const flap = 0.75 + 0.25 * Math.sin(sec * 15);
    s.fade(0.38 * w * Math.sin(u * Math.PI), () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.24);
      ctx.scale(size, size * flap);
      ctx.beginPath();
      GULL.forEach(([gx, gy], i) => ctx[i ? "lineTo" : "moveTo"](gx, gy));
      for (let i = GULL.length - 1; i >= 0; i--) ctx.lineTo(-GULL[i][0], GULL[i][1]);
      ctx.closePath();
      ctx.fillStyle = "#05070c";
      ctx.fill();
      ctx.restore();
    });
  },
};

export const TREATS: Pick<Record<MascotTheme, readonly Trick[]>, "lokum" | "balloon" | "simit"> = {
  lokum: [jiggle, sugar, pistachio],
  balloon: [burn, sand, wind],
  simit: [sesame, teeter, gull],
};
