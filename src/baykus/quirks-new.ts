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

export const NEWCOMERS: Pick<Record<MascotTheme, readonly Trick[]>, "tea"> = {
  tea: [stir, swirl, clink],
};

// Kept for the others that are to come.
void go;
void TAU;
