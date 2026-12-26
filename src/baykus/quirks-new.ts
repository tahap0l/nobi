// Three small things of its own for each of those who came last: the tea glass, the stag, the paper boat, the stork,
// the goldfish, the tortoise, the squirrel and the phoenix (see quirks.ts).
//
// Written like the tricks (tricks.ts): where things are `sec` seconds in, in owl units.

import type { MascotTheme } from "../core/mascot-theme";
import { bump, go, settle, there } from "./fidgets";
import type { Stage } from "./stage";
import { acorn, hump, puffs, type Trick } from "./tricks";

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

// ── The paper boat ──────────────────────────────────────────────────────────

/** It tips its bow, catches a breath of air and skims out over its puddle; then it comes home and rocks to rest. */
const skim: Trick = {
  name: "skim",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const out = there(sec, 0.1, 0.5, 1.5, 2.2, 0.1, 0.06);
    to("gazeX", 0.8 * out);
    to("gazeY", 0.15 * out);
    to("eye", 1 + 0.05 * hump(sec, 0.5, 0.8, 1.2, 1.5));
    to("happy", hump(sec, 2.5, 2.7, 2.85, 3));
  },
  move(m, sec) {
    // Back a little first, then out with its bow down, and home again; what is left of it is a rocking.
    m.x = 7 * there(sec, 0.4, 1.1, 1.5, 2.3, 0.2, 0.1);
    m.lean = 0.07 * hump(sec, 0.3, 0.6, 0.9, 1.2) - 0.05 * hump(sec, 1.45, 1.7, 2, 2.3) + 0.04 * settle(sec, 2.3, 1.7, 0.7);
    m.turn = 0.3 * hump(sec, 0.2, 0.5, 1.3, 1.6);
    m.own = -0.6 * hump(sec, 0.5, 0.8, 2.2, 2.7);
  },
  beats: [[1.12, (k) => k.squash(1.2)], [2.32, (k) => k.squash(1.6)], [2.6, (k) => k.blink()]],
};

/** It rocks from side to side and looks down at the rings that go out over its puddle. */
const ripple: Trick = {
  name: "ripple",
  dur: 2.8,
  small: true,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.4, 2, 2.5);
    to("gazeY", -0.7 * w);
    to("gazeX", 0.4 * Math.sin(sec * 4.6) * w);
    to("happy", hump(sec, 2.3, 2.5, 2.65, 2.8));
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.5, 1.7, 2.3);
    m.roll = 0.11 * Math.sin((sec - 0.15) * TAU * 1.15) * w + 0.03 * settle(sec, 2.3, 1.8, 0.5);
    // The water is stirred.
    m.own = -hump(sec, 0.2, 0.6, 2.1, 2.7);
  },
  beats: [[0.5, (k) => k.squash(0.8)], [2.5, (k) => k.blink()]],
};

/** One of its points has got a dog-ear. It looks at it for a while, and snaps it straight. */
const crease: Trick = {
  name: "crease",
  dur: 2.9,
  small: true,
  sided: true,
  look(to, sec) {
    const sees = there(sec, 0.5, 0.8, 2, 2.3, 0.1, 0.06);
    to("gazeX", 0.9 * sees);
    to("gazeY", 0.3 * sees);
    to("slant", 0.25 * hump(sec, 0.9, 1.1, 1.6, 1.8));
    to("tilt", 0.06 * sees);
    to("happy", hump(sec, 2.3, 2.5, 2.7, 2.9));
  },
  move(m, sec) {
    // It comes slowly, and is gone in a snap.
    m.other = hump(sec, 0.1, 0.6, 1.86, 1.96);
    m.lean = 0.025 * hump(sec, 1.4, 1.8, 1.86, 1.96) - 0.03 * settle(sec, 1.96, 2.6, 0.6);
  },
  beats: [[0.62, (k) => k.squash(0.7)], [1.9, (k) => (k.squash(-1.8), k.jolt(1.5))], [2.2, (k) => k.blink()]],
};

// ── The stork ───────────────────────────────────────────────────────────────

/** The leg that is up goes out to the side; it leans too far, catches itself with a jerk and both wings, and stands again as if nothing had been. */
const oneleg: Trick = {
  name: "oneleg",
  dur: 3.6,
  small: true,
  sided: true,
  look(to, sec) {
    const caught = bump(sec, 1.78, 2.2) + 0.7 * bump(sec, 2.74, 3.1);
    to("wingL", 0.34 * caught);
    to("wingR", 0.34 * caught);
    to("eye", 1 + 0.1 * caught);
    to("gazeY", -0.3 * hump(sec, 0.2, 0.5, 1.6, 1.8));
    to("tuft", 0.4 * caught);
    to("slant", -0.1 * hump(sec, 3, 3.2, 3.4, 3.6));
  },
  move(m, sec) {
    m.other = hump(sec, 0.2, 0.7, 2.9, 3.4);
    // Off its balance slowly, and back in a tenth of the time; once more, less far, the other way.
    const ease = (u: number): number => u * u * (3 - 2 * u);
    const over = (from: number, to: number): number => Math.max(0, Math.min(1, (sec - from) / (to - from)));
    m.lean = 0.08 * over(0.7, 1.8) * (1 - ease(over(1.8, 1.93))) - 0.05 * over(2.05, 2.76) * (1 - ease(over(2.76, 2.88))) + 0.018 * settle(sec, 1.93, 3, 0.4);
    m.roll = -0.6 * m.lean;
  },
  beats: [[1.82, (k) => (k.squash(-1.2), k.jolt(1.4))], [2.78, (k) => k.squash(-0.8)], [3.2, (k) => k.blink()]],
};

/** Its head goes right back onto its shoulders and its bill rattles: that is how it laughs, and how it says hello. */
const clatter: Trick = {
  name: "clatter",
  dur: 2.7,
  small: true,
  suits: "lively",
  look(to, sec) {
    const back = hump(sec, 0.25, 0.55, 1.85, 2.25);
    to("happy", hump(sec, 0.5, 0.65, 1.8, 2));
    to("wingL", 0.2 * back);
    to("wingR", 0.2 * back);
    to("blush", 0.5 * hump(sec, 1.6, 2, 2.3, 2.7));
  },
  move(m, sec) {
    m.own = there(sec, 0.2, 0.56, 1.85, 2.3, 0.16, 0.08);
    // Ten times a second, as long as its head is back.
    m.mouth = 0.6 * (0.5 - 0.5 * Math.cos((sec - 0.62) * TAU * 10)) * hump(sec, 0.62, 0.7, 1.72, 1.8);
    m.tall = 0.015 * hump(sec, 0.3, 0.6, 1.8, 2.2);
  },
  beats: [[0.56, (k) => k.squash(0.8)], [2.3, (k) => (k.squash(1.2), k.blink())]],
  front(s, sec, w) {
    for (const at of [0.7, 1.0, 1.3]) s.fade(w * s.d1, () => ting(s, 4, -62, (sec - at) / 0.45, "#FFC9B8"));
  },
};

/** It bends right down, comes up with a twig in its bill, turns it over in its mind, and lays it at its feet with the others. */
const twig: Trick = {
  name: "twig",
  dur: 3.9,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeY", -0.6 * (hump(sec, 0.1, 0.4, 0.9, 1.2) + hump(sec, 2.3, 2.6, 3.1, 3.4)));
    to("tilt", 0.1 * hump(sec, 1.6, 1.8, 2.1, 2.3));
    to("happy", hump(sec, 3.5, 3.65, 3.78, 3.9));
  },
  move(m, sec) {
    m.own = -(there(sec, 0.2, 0.9, 1.1, 1.7, 0.08, 0.04) + there(sec, 2.4, 3, 3.15, 3.7, 0.08, 0.04));
    // In its bill from the first bend to the second.
    m.other = -hump(sec, 0.96, 1.04, 3.04, 3.12);
    m.lean = 0.03 * hump(sec, 0.3, 0.9, 1.1, 1.6) + 0.03 * hump(sec, 2.5, 3, 3.15, 3.6);
  },
  beats: [[1.0, (k) => k.squash(0.8)], [1.9, (k) => k.blink()], [3.1, (k) => k.squash(0.8)]],
};

// ── The goldfish ────────────────────────────────────────────────────────────

/** Something has caught its eye: right up to the glass it comes, until its eye is as large as the bowl lets it look. */
const glass: Trick = {
  name: "glass",
  dur: 3,
  small: true,
  sided: true,
  look(to, sec) {
    const close = hump(sec, 0.3, 0.9, 2.1, 2.6);
    to("eye", 1 + 0.16 * close);
    to("pupil", 1 + 0.15 * close);
    to("gazeX", 0.5 * close);
    to("tuft", 0.5 * close);
  },
  move(m, sec) {
    m.own = there(sec, 0.3, 1, 2.1, 2.7, 0.14, 0.06);
    m.turn = 0.3 * hump(sec, 0.2, 0.7, 2.1, 2.6);
    // A few quick strokes of its tail to get there.
    m.wag = 0.3 * Math.sin(sec * 19) * hump(sec, 0.3, 0.45, 0.9, 1.1);
  },
  beats: [[1.4, (k) => k.blink()], [2.2, (k) => k.blink()]],
};

/** It sets off for somewhere, turns a small circle instead, and hangs there as if it had lost the thread. Then it has it again. */
const circle: Trick = {
  name: "circle",
  dur: 3.6,
  small: true,
  look(to, sec) {
    const blank = hump(sec, 2.1, 2.3, 2.9, 3.1);
    to("pupil", 1 - 0.3 * blank);
    to("eye", 1 + 0.08 * blank);
    to("gazeY", 0.3 * blank);
    to("happy", hump(sec, 3.2, 3.35, 3.5, 3.6));
  },
  move(m, sec) {
    // Once round, and where it began; it backs up a little first.
    const round = go(sec, 0.4, 2.1, 0.04, 0);
    m.other = round >= 1 ? 0 : round;
    m.turn = round >= 1 ? 0 : TAU * round;
    m.mouth = 0.3 * hump(sec, 2.2, 2.4, 2.8, 3);
  },
  beats: [[2.2, (k) => k.blink()], [3.1, (k) => (k.blink(), k.tail(4))]],
};

/** It blows a string of bubbles, and watches them go up one after the other and burst. */
const bubbles: Trick = {
  name: "bubbles",
  dur: 3.2,
  small: true,
  look(to, sec) {
    to("gazeY", 0.8 * hump(sec, 0.9, 1.3, 2.5, 2.9));
    to("nod", -1.6 * hump(sec, 0.2, 0.5, 2.5, 2.9));
    to("happy", hump(sec, 2.85, 3, 3.1, 3.2));
  },
  move(m, sec) {
    m.own = -hump(sec, 0.3, 0.5, 2.3, 2.9);
    m.mouth = 0.7 * (bump(sec, 0.3, 0.55) + bump(sec, 0.7, 0.95) + bump(sec, 1.1, 1.35));
  },
  beats: [[2.9, (k) => k.blink()]],
};

// ── The tortoise ────────────────────────────────────────────────────────────

/** All of it goes inside, and its shell comes down with a small thud. Then an eye in the opening, then its nose, and then the rest of it. */
const tuck: Trick = {
  name: "tuck",
  dur: 3.9,
  small: true,
  look(to, sec) {
    to("gazeX", 0.7 * (hump(sec, 1.5, 1.7, 2.1, 2.3) - hump(sec, 2.2, 2.4, 2.7, 2.9)));
    to("eye", 1 + 0.1 * hump(sec, 1.4, 1.6, 2.8, 3.1));
    to("happy", hump(sec, 3.5, 3.65, 3.8, 3.9));
  },
  move(m, sec) {
    // In at once, its neck out a little first; and out again in three goes.
    m.own = go(sec, 0.15, 0.4, 0.2, 0) * (1 - 0.28 * go(sec, 1.3, 1.6, 0, 0) - 0.3 * go(sec, 2.3, 2.6, 0, 0) - 0.42 * go(sec, 3, 3.5, 0, 0.06));
    m.lean = 0.03 * settle(sec, 0.4, 2.6, 0.7);
  },
  beats: [[0.4, (k) => k.squash(2)], [1.7, (k) => k.blink()], [3.5, (k) => k.blink()]],
};

/** Its neck goes up as far as it will. It looks for a long while, one way and the other, shuts its eyes slowly, and has seen enough. */
const crane: Trick = {
  name: "crane",
  dur: 3.8,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeX", 0.7 * (hump(sec, 1, 1.3, 1.7, 1.9) - hump(sec, 1.8, 2, 2.3, 2.5)));
    to("gazeY", 0.3 * hump(sec, 0.3, 1.1, 2.9, 3.5));
    // The slow blink of somebody who is content.
    to("open", 1 - 0.92 * hump(sec, 2.5, 3, 3.1, 3.5));
  },
  move(m, sec) {
    m.own = -there(sec, 0.3, 1.2, 2.9, 3.6, 0.05, 0.03);
    m.turn = 0.26 * (hump(sec, 1.05, 1.4, 1.7, 1.95) - hump(sec, 1.85, 2.1, 2.3, 2.55));
  },
};

/** A hand at the back of its shell, or the thought of one: its hind end goes from side to side, and its neck comes out long. */
const shimmy: Trick = {
  name: "shimmy",
  dur: 2.5,
  small: true,
  suits: "lively",
  look(to, sec) {
    to("happy", hump(sec, 0.5, 0.8, 1.7, 2.1));
    to("blush", 0.5 * hump(sec, 0.4, 0.8, 1.8, 2.3));
  },
  move(m, sec) {
    const much = hump(sec, 0.2, 0.5, 1.6, 2);
    const wiggle = Math.sin((sec - 0.2) * TAU * 3.2) * much;
    // Its plates go a little to and fro with it.
    m.other = 0.02 * wiggle;
    m.lean = -0.04 * wiggle;
    m.x = -1.2 * wiggle;
    m.wag = 0.5 * wiggle;
    m.own = -0.34 * hump(sec, 0.2, 0.6, 1.8, 2.3);
  },
  beats: [[2.2, (k) => k.blink()]],
};

// ── The squirrel ────────────────────────────────────────────────────────────

/** It has an acorn. A look to the left, a look to the right; then it is down, the acorn is in the ground, two pats on it, and it knows of nothing. */
const stash: Trick = {
  name: "stash",
  dur: 3.8,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeX", -0.9 * hump(sec, 0.4, 0.55, 0.85, 1) + 0.9 * hump(sec, 1, 1.15, 1.45, 1.6) - 0.6 * hump(sec, 1.8, 2, 2.9, 3.1));
    to("gazeY", -0.7 * hump(sec, 1.8, 2, 2.9, 3.1) + 0.5 * hump(sec, 3.2, 3.35, 3.6, 3.8));
    to("eye", 1 + 0.08 * hump(sec, 0.3, 0.5, 1.5, 1.7));
    to("tuft", 0.6 * hump(sec, 0.3, 0.5, 1.5, 1.7));
  },
  move(m, sec) {
    m.hold = 0.5 * hump(sec, 0.1, 0.3, 1.8, 2.1);
    const down = there(sec, 1.7, 2.1, 2.9, 3.3, 0.12, 0.1);
    m.tall = -0.11 * down;
    m.lean = -0.11 * down;
    m.x = -3 * down;
    m.turn = -0.5 * hump(sec, 0.4, 0.6, 0.85, 1.05) + 0.5 * hump(sec, 1, 1.2, 1.45, 1.65);
    m.wag = 0.2 * settle(sec, 3.3, 3, 0.5);
  },
  beats: [[2.36, (k) => k.squash(1.4)], [2.62, (k) => k.squash(1.4)], [3.3, (k) => (k.tail(5), k.blink())]],
  front(s, sec, w) {
    // In its hands, and then on its way into the ground.
    const gone = hump(sec, 1.9, 2.3, 9, 9);
    if (sec < 0.15 || gone >= 1) return;
    s.fade(w * Math.min(1, (sec - 0.15) / 0.15) * (1 - gone), () => acorn(s, -23 * gone + s.aside, 27 + 20 * gone, 1.1, -0.9 * gone));
    puffs(s, -27, 47, sec - 2.3, 0.5, "#C9B9A0", -Math.PI / 2, 1.6);
  },
};

/** An acorn at its mouth, turned round and round in its hands; then its cheeks are full, and then they are not. */
const nibble: Trick = {
  name: "nibble",
  dur: 3,
  small: true,
  look(to, sec) {
    const at = hump(sec, 0.2, 0.5, 1.9, 2.2);
    to("gazeY", -0.5 * at);
    to("nod", 1.6 * at);
    to("happy", hump(sec, 2.6, 2.75, 2.9, 3));
  },
  move(m, sec) {
    m.touch = 0.5 * hump(sec, 0.15, 0.45, 1.8, 2.1);
    m.hold = 0.3 * hump(sec, 0.15, 0.45, 1.8, 2.1);
    // It chews, quickly; what it has bitten off goes into its cheeks, and down.
    m.mouth = 0.3 * (0.5 - 0.5 * Math.cos((sec - 0.6) * TAU * 6)) * hump(sec, 0.6, 0.7, 1.7, 1.8);
    m.own = hump(sec, 0.9, 1.8, 2.3, 2.5);
  },
  beats: [[2.42, (k) => k.squash(1.2)], [2.7, (k) => k.blink()]],
  front(s, sec, w) {
    const there = hump(sec, 0.2, 0.4, 1.7, 1.9);
    if (there <= 0) return;
    s.fade(w * there, () => acorn(s, 3 + s.aside, 12.6 + s.headDy, 1 - 0.4 * hump(sec, 0.8, 1.8, 9, 9), 0.5 * Math.sin(sec * 9)));
  },
};

/** Its tail goes twice, hard: something was there. Then it stands as if it were not at home. */
const flicks: Trick = {
  name: "flicks",
  dur: 1.9,
  small: true,
  look(to, sec) {
    const stiff = hump(sec, 0.05, 0.15, 1.2, 1.5);
    to("eye", 1 + 0.12 * stiff);
    to("pupil", 1 - 0.16 * stiff);
    to("tuft", 0.9 * stiff);
    to("gazeX", 0.5 * hump(sec, 0.7, 0.9, 1.2, 1.4));
  },
  move(m, sec) {
    m.wag = 0.46 * (bump(sec, 0.12, 0.34) + bump(sec, 0.44, 0.66)) - 0.1 * settle(sec, 0.66, 3.4, 0.5);
    m.tall = 0.025 * hump(sec, 0.05, 0.15, 1.2, 1.5);
  },
  beats: [[0.1, (k) => k.squash(-1.2)], [1.5, (k) => (k.squash(1), k.blink())]],
};

// ── The phoenix ─────────────────────────────────────────────────────────────

/** It brightens, slowly, as far as it can, holds that for a breath, and settles again. */
const glow: Trick = {
  name: "glow",
  dur: 3.2,
  small: true,
  look(to, sec) {
    const up = hump(sec, 0.3, 1.2, 1.9, 2.8);
    to("tuft", 0.7 * up);
    to("wingL", 0.16 * up);
    to("wingR", 0.16 * up);
    to("open", 1 - 0.8 * hump(sec, 1.3, 1.6, 2, 2.3));
    to("happy", hump(sec, 2.7, 2.9, 3.05, 3.2));
  },
  move(m, sec) {
    m.own = there(sec, 0.3, 1.3, 1.9, 2.9, 0.06, 0.04);
    m.lift = 2.6 * hump(sec, 0.3, 1.3, 1.9, 2.9);
    m.tall = 0.02 * hump(sec, 0.3, 1.2, 1.9, 2.8);
  },
};

/** It draws a plume through its bill; one comes away, drifts down still glowing, lies there for a while and goes out. */
const plume: Trick = {
  name: "plume",
  dur: 3.9,
  small: true,
  sided: true,
  look(to, sec) {
    to("gazeX", 0.8 * hump(sec, 0.2, 0.5, 0.9, 1.1) + 0.5 * hump(sec, 1.2, 1.5, 2.6, 2.9));
    to("gazeY", -0.5 * hump(sec, 0.2, 0.5, 0.9, 1.1) - 0.8 * hump(sec, 1.5, 2.1, 2.9, 3.3));
    to("slant", -0.12 * hump(sec, 2.9, 3.1, 3.5, 3.8));
  },
  move(m, sec) {
    m.turn = 0.5 * there(sec, 0.15, 0.5, 0.9, 1.2);
    m.roll = 0.14 * hump(sec, 0.3, 0.5, 0.9, 1.1);
    m.wag = 0.3 * hump(sec, 0.4, 0.6, 0.8, 1) + 0.1 * settle(sec, 1.1, 2.4, 0.6);
  },
  beats: [[0.92, (k) => (k.ruffle(4), k.tail(3))], [3.3, (k) => k.blink()]],
  front(s, sec, w) {
    if (sec < 0.92) return;
    const fall = Math.min(1, (sec - 0.92) / 1.5);
    const dim = Math.max(0, (sec - 2.7) / 1);
    const { ctx } = s;
    s.fade(w * (1 - dim), () => {
      ctx.save();
      ctx.translate(30 + 7 * Math.sin(fall * 6.4), 12 + 35 * fall);
      ctx.rotate(0.5 + 1.1 * Math.sin(fall * 5) * (1 - fall) + 1.2 * fall);
      s.fade(0.4 * (1 - dim), () => s.dot(0, 0, 9, 4.6, "#FF9A3A"));
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.quadraticCurveTo(0, -4.6, 8, 0);
      ctx.quadraticCurveTo(0, 3.4, -8, 0);
      ctx.fillStyle = dim > 0.5 ? "#B8734A" : "#FFB23A";
      ctx.fill();
      s.strokes("#FFE9A8", 0.8, (c) => {
        c.moveTo(-7, 0);
        c.lineTo(7, 0);
      });
      ctx.restore();
    });
  },
};

/** It burns low, as if it had had enough; looks at what is left of itself; and catches again all at once. */
const smoulder: Trick = {
  name: "smoulder",
  dur: 3.6,
  small: true,
  suits: "sleepy",
  look(to, sec) {
    const low = hump(sec, 0.3, 1.1, 2.2, 2.4);
    to("open", 1 - 0.4 * low);
    to("nod", 2.4 * low);
    to("tuft", -0.6 * low + 0.8 * hump(sec, 2.3, 2.45, 2.9, 3.3));
    to("gazeY", -0.5 * hump(sec, 1.3, 1.6, 2.1, 2.3));
    to("eye", 1 + 0.12 * hump(sec, 2.3, 2.45, 2.8, 3.1));
  },
  move(m, sec) {
    m.own = -0.9 * hump(sec, 0.3, 1.2, 2.26, 2.36) + 0.8 * hump(sec, 2.3, 2.42, 2.7, 3.4);
    m.tall = -0.03 * hump(sec, 0.3, 1.2, 2.26, 2.36) + 0.03 * hump(sec, 2.3, 2.42, 2.7, 3.3);
  },
  beats: [[2.32, (k) => (k.squash(-2), k.ruffle(5))], [3.2, (k) => k.blink()]],
};

export const NEWCOMERS: Pick<Record<MascotTheme, readonly Trick[]>, "tea" | "stag" | "paperboat" | "stork" | "goldfish" | "tortoise" | "squirrel" | "phoenix"> = {
  tea: [stir, swirl, clink],
  stag: [halt, prick, flag],
  paperboat: [skim, ripple, crease],
  stork: [oneleg, clatter, twig],
  goldfish: [glass, circle, bubbles],
  tortoise: [tuck, crane, shimmy],
  squirrel: [stash, nibble, flicks],
  phoenix: [glow, plume, smoulder],
};

