// Three small things of its own for each of those who came last: the tea glass, the stag, the paper boat, the stork,
// the goldfish, the tortoise, the squirrel and the phoenix (see quirks.ts).
//
// Written like the tricks (tricks.ts): where things are `sec` seconds in, in owl units.

import type { MascotTheme } from "../core/mascot-theme";
import { bump, go, settle, there } from "./fidgets";
import type { Stage } from "./stage";
import { hump, type Trick } from "./tricks";

const TAU = Math.PI * 2;

/** A ring of sound from x, y: `u` of its way out. */
function ting(s: Stage, x: number, y: number, u: number, color: string): void {
  if (u <= 0 || u >= 1) return;
  s.fade(0.8 * (1 - u), () =>
    s.strokes(color, 1.3, (c) => {
      const r = 4 + 9 * u;
      for (const mid of [0, Math.PI]) {
        c.moveTo(x + r * Math.cos(mid - 0.5), y + r * Math.sin(mid - 0.5));
        c.arc(x, y, r, mid - 0.5, mid + 0.5);
      }
    }),
  );
}

// ── The tea glass ───────────────────────────────────────────────────────────

/** Its spoon goes round, and round again; what that leaves in the tea turns on by itself for a while. */
const stir: Trick = {
  name: "stir",
  dur: 3.2,
  small: true,
  look(to, sec) {
    const at = hump(sec, 0.15, 0.5, 2.3, 2.8);
    // It looks up at what goes on in it, and its eyes go round with the spoon.
    to("gazeY", 0.75 * at);
    to("gazeX", 0.5 * Math.sin(sec * 7.4) * hump(sec, 0.4, 0.7, 1.6, 1.9));
    to("tuft", 0.4 * at);
    to("eye", 1 + 0.06 * at);
    to("happy", hump(sec, 2.6, 2.8, 3, 3.2));
  },
  move(m, sec) {
    // All of it while the spoon goes round, the last of it while the tea still turns.
    m.own = -(0.4 * hump(sec, 0.2, 0.5, 2.5, 3.1) + 0.6 * hump(sec, 0.3, 0.6, 1.6, 2));
    m.roll = 0.03 * Math.sin(sec * 7.4) * hump(sec, 0.4, 0.7, 1.6, 1.9);
    m.tall = 0.012 * hump(sec, 0.3, 0.6, 1.6, 2);
  },
  beats: [[2.02, (k) => k.flick(1, 6)], [2.7, (k) => k.blink()]],
};

/** It leans to one side and to the other, and the tea runs round the glass. */
const swirl: Trick = {
  name: "swirl",
  dur: 2.8,
  small: true,
  sided: true,
  look(to, sec) {
    const one = there(sec, 0.1, 0.55, 0.95, 1.4, 0.1, 0.1);
    const other = there(sec, 1.2, 1.65, 1.95, 2.45, 0.1, 0.1);
    to("gazeX", 0.6 * (other - one));
    to("gazeY", 0.4 * (one + other));
    to("tuft", 0.3 * (one + other));
  },
  move(m, sec) {
    const one = there(sec, 0.1, 0.55, 0.95, 1.4, 0.16, 0.12);
    const other = there(sec, 1.2, 1.65, 1.95, 2.45, 0.16, 0.12);
    // The glass leans on its foot, and the tea stays level in it.
    m.roll = 0.2 * (one - other) + 0.05 * settle(sec, 2.45, 2.2, 0.35);
    m.lean = 0.03 * (one - other);
    m.x = 1.6 * (one - other);
  },
  beats: [[2.5, (k) => k.blink()]],
};

/** A tap of the spoon against the glass, and another: it likes the sound. */
const clink: Trick = {
  name: "clink",
  dur: 1.9,
  small: true,
  suits: "lively",
  look(to, sec) {
    const w = hump(sec, 0.1, 0.3, 1.1, 1.5);
    to("gazeX", 0.55 * w);
    to("gazeY", 0.8 * w);
    to("tilt", -0.08 * w);
    to("happy", hump(sec, 1.2, 1.4, 1.7, 1.9));
    to("tuft", 0.6 * (bump(sec, 0.4, 0.62) + bump(sec, 0.78, 1)));
  },
  move(m, sec) {
    m.roll = -0.035 * (bump(sec, 0.42, 0.6) + bump(sec, 0.8, 0.98));
  },
  beats: [[0.42, (k) => k.flick(1, 11)], [0.8, (k) => k.flick(1, 9)], [1.3, (k) => k.blink()]],
  front(s, sec, w) {
    for (const at of [0.44, 0.82]) s.fade(w * s.d1, () => ting(s, 27, -40, (sec - at) / 0.5, "#DCE9F5"));
  },
};

// ── The stag ────────────────────────────────────────────────────────────────

/** The stop: in the middle of a step it stands stock-still, a forefoot off the ground, and only its ears move. */
const halt: Trick = {
  name: "halt",
  dur: 3.1,
  small: true,
  sided: true,
  look(to, sec) {
    const still = hump(sec, 0.22, 0.34, 2.1, 2.5);
    to("wingL", 0.46 * go(sec, 0.1, 0.34, 0.2, 0) * (1 - go(sec, 2.2, 2.7, 0, 0.1)));
    to("eye", 1 + 0.1 * still);
    to("pupil", 1 - 0.14 * still);
    to("tuft", 0.9 * still);
    // Its eyes go where its ears have been, slowly.
    to("gazeX", 0.6 * hump(sec, 0.9, 1.7, 2.1, 2.5));
    to("gazeY", 0.1 * still);
  },
  move(m, sec) {
    // It grows a little, and then it does not move at all.
    m.tall = 0.022 * hump(sec, 0.22, 0.34, 2.1, 2.5);
    m.lean = -0.016 * hump(sec, 0.22, 0.34, 2.1, 2.5);
  },
  beats: [
    [0.3, (k) => k.squash(-1.4)], [0.72, (k) => k.flick(-1, 7)], [1.18, (k) => k.flick(1, 8)], [1.62, (k) => k.flick(-1, 5)],
    [2.24, (k) => k.squash(1.6)], [2.5, (k) => k.blink()], [2.6, (k) => k.tail(3)],
  ],
};

/** Two ears, two things to hear: one goes forward and one back, and then the other way about. */
const prick: Trick = {
  name: "prick",
  dur: 2.7,
  small: true,
  look(to, sec) {
    const one = there(sec, 0.1, 0.4, 1.0, 1.3, 0.1, 0.08);
    const other = there(sec, 1.2, 1.5, 2.0, 2.4, 0.1, 0.08);
    to("gazeX", 0.5 * (one - other));
    to("tuft", 0.5 * (one + other));
    to("tilt", 0.05 * (other - one));
  },
  move(m, sec) {
    m.own = there(sec, 0.1, 0.4, 1.0, 1.3, 0.2, 0.12) - there(sec, 1.2, 1.5, 2.0, 2.4, 0.2, 0.12);
  },
  beats: [[0.36, (k) => k.flick(1, 4)], [1.46, (k) => k.flick(-1, 4)], [2.42, (k) => k.blink()]],
};

/** A look over its shoulder, and the white of its tail goes up and flags twice. */
const flag: Trick = {
  name: "flag",
  dur: 2.5,
  small: true,
  suits: "lively",
  look(to, sec) {
    const back = there(sec, 0.1, 0.5, 1.7, 2.2, 0.1, 0.06);
    to("gazeX", 0.85 * back);
    to("gazeY", -0.35 * back);
    to("tuft", 0.5 * back);
    to("happy", hump(sec, 2.05, 2.2, 2.35, 2.5));
  },
  move(m, sec) {
    const back = there(sec, 0.18, 0.62, 1.7, 2.25);
    m.turn = 0.5 * back;
    m.lean = 0.03 * back;
    // Up it goes, and to and fro twice.
    const up = there(sec, 0.5, 0.74, 1.6, 2, 0.2, 0.1);
    m.wag = -0.74 * up + 0.2 * Math.sin((sec - 0.8) * TAU * 2.6) * hump(sec, 0.8, 0.9, 1.5, 1.6) + 0.1 * settle(sec, 2, 2.6, 0.45);
  },
  beats: [[2.2, (k) => k.blink()]],
};

export const NEWCOMERS: Pick<Record<MascotTheme, readonly Trick[]>, "tea" | "stag"> = {
  tea: [stir, swirl, clink],
  stag: [halt, prick, flag],
};

