// Three small things of its own for each of those of the meadow, the cove and the hive: the hedgehog, the monk seal
// and the honey bee (see quirks.ts). Written like the tricks (tricks.ts): where things are `sec` seconds in.

import type { MascotTheme } from "../core/mascot-theme";
import { bump, go, settle, there } from "./fidgets";
import type { Stage } from "./stage";
import { hump, note, puffs, type Trick } from "./tricks";

const TAU = Math.PI * 2;

// ── The hedgehog ────────────────────────────────────────────────────────────

/** Its nose goes: there is something. Up, along to one side and down the other, its whole head after its nose; and then it was nothing. */
const snuffle: Trick = {
  name: "snuffle",
  dur: 3.4,
  small: true,
  sided: true,
  look(to, sec) {
    const on = hump(sec, 0.1, 0.4, 2.5, 2.9);
    // Its eyes half shut: it is all nose.
    to("open", 1 - 0.4 * on);
    to("gazeX", 0.7 * (there(sec, 0.5, 1.1, 1.3, 1.9) - there(sec, 1.7, 2.2, 2.4, 2.9)));
    to("gazeY", 0.6 * hump(sec, 0.2, 0.6, 1.2, 1.6) - 0.5 * hump(sec, 1.7, 2.1, 2.5, 2.9));
    to("nod", -3.4 * hump(sec, 0.2, 0.6, 1.2, 1.6) + 2.6 * hump(sec, 1.7, 2.1, 2.5, 2.9));
    to("tuft", 0.5 * on);
    to("happy", hump(sec, 3, 3.15, 3.28, 3.4));
  },
  move(m, sec) {
    // In little pulls, as breath comes through a nose.
    m.own = -hump(sec, 0.1, 0.3, 2.6, 2.9) * (0.7 + 0.3 * Math.sin(sec * 19));
    m.turn = 0.42 * (there(sec, 0.55, 1.15, 1.35, 1.95) - there(sec, 1.75, 2.25, 2.45, 2.95));
    m.roll = 0.09 * Math.sin((sec - 0.4) * 5.2) * hump(sec, 0.4, 0.7, 2.4, 2.8);
    m.lean = 0.03 * (there(sec, 0.6, 1.2, 1.35, 1.95) - there(sec, 1.8, 2.3, 2.45, 2.95));
    m.tall = 0.02 * hump(sec, 0.2, 0.6, 1.2, 1.6) - 0.03 * hump(sec, 1.7, 2.1, 2.5, 2.9);
  },
  beats: [[0.12, (k) => k.flick(1, 6)], [1.62, (k) => k.flick(-1, 6)], [2.95, (k) => k.blink()]],
};

/** A ball, all at once. It lies there. Then one eye looks out from under its spines, one way and the other, and the rest of it follows. */
const curl: Trick = {
  name: "curl",
  dur: 3.8,
  small: true,
  look(to, sec) {
    // The eye that stays shut, and where the other one looks.
    const out = hump(sec, 1.5, 1.75, 2.95, 3.2);
    to("squint", out);
    to("gazeX", 0.8 * (hump(sec, 1.8, 2, 2.3, 2.5) - hump(sec, 2.4, 2.6, 2.85, 3.05)));
    to("eye", 1 + 0.08 * out);
    to("happy", hump(sec, 3.45, 3.58, 3.7, 3.8));
  },
  move(m, sec) {
    // In at once; half out, and it waits; and then all of it.
    m.own = go(sec, 0.12, 0.38, 0.16, 0) * (1 - 0.5 * go(sec, 1.45, 1.8, 0, 0.05) - 0.5 * go(sec, 2.95, 3.45, 0, 0.08));
    m.lean = 0.025 * settle(sec, 0.38, 2.8, 0.6);
  },
  beats: [[0.36, (k) => k.squash(2.2)], [1.8, (k) => k.blink()], [3.42, (k) => (k.squash(-1.4), k.ruffle(3))], [3.6, (k) => k.blink()]],
};

/** A leaf comes down on its spines. It looks up for it, turns round after it, twice, and cannot see its own back. So it keeps it. */
const leaf: Trick = {
  name: "leaf",
  dur: 3.9,
  small: true,
  sided: true,
  look(to, sec) {
    const after = hump(sec, 0.9, 1.2, 2.7, 3);
    to("gazeX", 0.5 * hump(sec, 0.1, 0.4, 0.8, 1) + 0.9 * after);
    to("gazeY", 0.9 * hump(sec, 0.1, 0.4, 0.8, 1) + 0.6 * after);
    to("eye", 1 + 0.08 * hump(sec, 0.8, 0.95, 1.2, 1.5));
    to("tuft", 0.6 * hump(sec, 0.8, 0.95, 2.6, 3));
    to("happy", hump(sec, 3.25, 3.45, 3.75, 3.9));
    to("blush", 0.5 * hump(sec, 3.1, 3.4, 3.7, 3.9));
  },
  move(m, sec) {
    m.other = hump(sec, 0.1, 0.92, 9, 9);
    // After it, with its head and then with all of itself; there and back, and there again, less far.
    const round = there(sec, 1.1, 1.7, 1.8, 2.3, 0.06, 0.08) + 0.6 * there(sec, 2.2, 2.6, 2.65, 3, 0.06, 0.08);
    m.turn = 0.55 * round;
    m.face = 1.1 * round;
    m.roll = 0.16 * round;
    m.steps = 0.6 * hump(sec, 1.1, 1.3, 2.8, 3.05);
    m.beat = sec * 5;
    m.tall = 0.02 * hump(sec, 3.2, 3.4, 3.7, 3.9);
  },
  beats: [[0.92, (k) => (k.squash(0.9), k.flick(1, 7))], [1.05, (k) => k.blink()], [3.1, (k) => (k.squash(1.2), k.blink())]],
};

// ── The monk seal ───────────────────────────────────────────────────────────

/** A spark where two flippers meet. */
function smack(s: Stage, x: number, y: number, u: number): void {
  if (u <= 0 || u >= 1) return;
  s.fade(0.9 * (1 - u), () =>
    s.strokes("#FFF1C4", 1.4, (c) => {
      for (const a of [-2.3, -1.57, -0.84]) {
        const [from, to] = [5 + 5 * u, 8.6 + 8 * u];
        c.moveTo(x + from * Math.cos(a), y + from * Math.sin(a));
        c.lineTo(x + to * Math.cos(a), y + to * Math.sin(a));
      }
    }),
  );
}

/** Three claps of its flippers, each a little gladder than the last: that was good. */
const clap: Trick = {
  name: "clap",
  dur: 2.6,
  small: true,
  suits: "lively",
  look(to, sec) {
    const on = hump(sec, 0.1, 0.35, 1.7, 2.1);
    to("wingL", 0.34 * on);
    to("wingR", 0.34 * on);
    to("happy", hump(sec, 0.5, 0.7, 1.9, 2.3));
    to("tuft", 0.5 * on);
    to("blush", 0.5 * hump(sec, 1, 1.5, 2, 2.5));
  },
  move(m, sec) {
    // Apart and together: together is quick.
    const together = bump(sec, 0.5, 0.74) + bump(sec, 0.88, 1.12) + bump(sec, 1.26, 1.5);
    m.hold = hump(sec, 0.1, 0.4, 1.6, 2) * (0.36 + 0.3 * together);
    m.tall = 0.025 * together - 0.02 * hump(sec, 0.1, 0.3, 0.4, 0.5);
    m.roll = 0.05 * Math.sin(sec * 8.3) * hump(sec, 0.5, 0.7, 1.5, 1.8);
    m.mouth = 0.4 * hump(sec, 1.55, 1.7, 1.9, 2.1);
  },
  beats: [[0.62, (k) => k.squash(1.1)], [1, (k) => k.squash(1.3)], [1.38, (k) => k.squash(1.6)], [2.1, (k) => k.blink()]],
  front(s, sec, w) {
    for (const at of [0.62, 1, 1.38]) s.fade(w * s.d1, () => smack(s, s.aside, 22 - s.lift, (sec - at) / 0.3));
  },
};

/** Its whiskers tickle. Its nose wrinkles, its head goes back, further, and it sneezes: all its whiskers fly forward. Who was that? */
const whisker: Trick = {
  name: "whisker",
  dur: 3.1,
  small: true,
  look(to, sec) {
    const up = hump(sec, 0.2, 1.4, 1.54, 1.7);
    to("open", 1 - 0.7 * up);
    to("slant", -0.3 * up);
    to("nod", -3.4 * up + 4 * hump(sec, 1.6, 1.78, 1.84, 2.2));
    if (sec > 1.6 && sec < 1.86) to("open", 0);
    // Where did that come from?
    to("gazeX", 0.7 * (hump(sec, 2.1, 2.25, 2.45, 2.6) - hump(sec, 2.5, 2.65, 2.85, 3)));
    to("eye", 1 + 0.1 * hump(sec, 2, 2.15, 2.8, 3));
  },
  move(m, sec) {
    // More and more, in little pulls of breath; and gone with the sneeze.
    m.own = -hump(sec, 0.15, 1.5, 1.6, 1.66) * (0.75 + 0.25 * Math.sin(sec * 14));
    m.mouth = 0.4 * hump(sec, 0.6, 1.5, 1.56, 1.62) + 0.5 * hump(sec, 1.6, 1.66, 1.72, 1.82);
    m.tall = 0.04 * hump(sec, 0.3, 1.5, 1.58, 1.64);
  },
  beats: [[1.62, (k) => (k.squash(4.4), k.ruffle(8), k.jolt(1.5))], [2.05, (k) => k.blink()], [2.9, (k) => k.blink()]],
  front: (s, sec) => puffs(s, s.aside, 12 - s.lift, sec - 1.62, 0.5, "#E8ECF4", Math.PI / 2, 2.1),
};

/** Over onto its side, as on a warm rock. A long breath out, one flipper up to the sun, and it stays so for a while. */
const loll: Trick = {
  name: "loll",
  dur: 3.9,
  small: true,
  sided: true,
  suits: "sleepy",
  look(to, sec) {
    const lies = hump(sec, 0.5, 1, 2.9, 3.3);
    to("open", 1 - 0.9 * hump(sec, 0.8, 1.3, 2.7, 3.1));
    to("wingR", 1.05 * there(sec, 1.1, 1.7, 2.6, 3.1, 0.06, 0.06) + 0.1 * Math.sin(sec * 5) * hump(sec, 1.7, 1.9, 2.5, 2.7));
    to("happy", 0.6 * hump(sec, 1.2, 1.6, 2.8, 3.2));
    to("blush", 0.5 * lies);
    to("tilt", -0.08 * lies);
  },
  move(m, sec) {
    const lies = there(sec, 0.3, 1, 2.8, 3.7, 0.08, 0.1);
    m.lean = 0.44 * lies;
    // Its middle stays where it sat.
    m.x = -18 * lies;
    m.tall = -0.05 * hump(sec, 1, 1.5, 2.7, 3.1);
    // The sigh.
    m.mouth = 0.5 * hump(sec, 1.05, 1.3, 1.7, 2);
  },
  beats: [[1, (k) => k.squash(2)], [3.5, (k) => (k.squash(1.4), k.blink())]],
  front: (s, sec) => puffs(s, -30 + s.aside, 6, sec - 1.3, 0.6, "#E8ECF4", -2.4, 0.9),
};

// ── The honey bee ───────────────────────────────────────────────────────────

/** The way of the dance at `sec`: to the side, up, and how far round it has turned (rad). Straight up the middle, round to one side and down, up again, round to the other. */
function waggleAt(sec: number): readonly [x: number, up: number, round: number, runs: number] {
  const ease = (u: number) => u * u * (3 - 2 * u);
  const [RUN, LOOP, HIGH, WIDE] = [0.65, 0.7, 9, 3.4];
  let t = sec - 0.3;
  for (const side of [1, -1]) {
    if (t < 0) break;
    if (t < RUN) return [0, HIGH * ease(t / RUN), 0, Math.sin((Math.PI * t) / RUN)];
    t -= RUN;
    if (t < LOOP) {
      const v = t / LOOP;
      // Its head leads the way round, so the rest of it keeps to the other side: there is little room beside it.
      return [side * (WIDE * Math.sin(Math.PI * v) - 4.6 * Math.sin(TAU * ease(v))), HIGH * (0.5 + 0.5 * Math.cos(Math.PI * v)), side * TAU * ease(v), 0];
    }
    t -= LOOP;
  }
  return [0, 0, 0, 0];
}

/** It has found something, and says where: a straight run with its tail going and a buzz, round to one side, the run again, round to the other. */
const waggle: Trick = {
  name: "waggle",
  dur: 3.6,
  small: true,
  suits: "lively",
  look(to, sec) {
    const on = hump(sec, 0.2, 0.4, 3.1, 3.4);
    to("tuft", 0.6 * on);
    to("wingL", 0.2 * on);
    to("wingR", 0.2 * on);
    to("happy", hump(sec, 3.25, 3.38, 3.5, 3.6));
  },
  move(m, sec) {
    const [x, up, round, runs] = waggleAt(sec);
    m.x = x;
    m.lift = up;
    m.spin = round;
    // Nine times a second, as long as it runs: quicker than that is a blur at sixty pictures a second, not a wag.
    m.wag = 0.4 * runs * Math.sin(sec * TAU * 9);
    m.own = runs;
  },
  beats: [[0.3, (k) => k.squash(-1)], [3.22, (k) => (k.squash(1.2), k.blink())]],
};

/** It is yellow all over with it. Over its head with one hand, down its front with both, and a small golden cloud goes up at each stroke. */
const pollen: Trick = {
  name: "pollen",
  dur: 3,
  small: true,
  look(to, sec) {
    to("open", 1 - 0.7 * hump(sec, 0.4, 0.6, 1, 1.2));
    to("wingL", 0.3 * hump(sec, 1.3, 1.5, 2.1, 2.4));
    to("tilt", 0.1 * hump(sec, 0.3, 0.6, 1, 1.3));
    to("gazeY", -0.5 * hump(sec, 1.3, 1.6, 2.1, 2.4));
    to("happy", hump(sec, 2.6, 2.75, 2.9, 3));
  },
  move(m, sec) {
    m.touch = 0.9 * (bump(sec, 0.3, 0.7) + bump(sec, 0.75, 1.15));
    m.hold = 0.55 * (bump(sec, 1.35, 1.75) + bump(sec, 1.8, 2.2));
    m.roll = 0.07 * Math.sin(sec * 9) * hump(sec, 0.3, 0.5, 2.1, 2.4);
    m.wag = 0.2 * Math.sin(sec * 11) * hump(sec, 1.3, 1.5, 2.2, 2.5);
  },
  beats: [[0.5, (k) => k.ruffle(3)], [0.95, (k) => k.ruffle(3)], [1.55, (k) => k.squash(0.8)], [2.45, (k) => k.blink()]],
  front(s, sec) {
    for (const [at, x, y, aim] of [[0.5, 12, -30, -1.2], [0.95, 14, -26, -1], [1.55, -6, 16, -2.2], [2, 6, 22, -0.9]] as const) puffs(s, x + s.aside, y - s.lift, sec - at, 0.7, "#FFD65A", aim, 1.8);
  },
};

/** It hums to itself with its eyes shut, its wings all light, and sways to what it hums. */
const hum: Trick = {
  name: "hum",
  dur: 3.6,
  small: true,
  look(to, sec) {
    const on = hump(sec, 0.2, 0.6, 2.8, 3.2);
    to("open", 1 - on);
    to("happy", 0.45 * on + hump(sec, 3.3, 3.42, 3.52, 3.6));
    to("blush", 0.6 * on);
    to("tuft", 0.3 * Math.sin(sec * 4.2) * on);
  },
  move(m, sec) {
    const on = hump(sec, 0.3, 0.8, 2.7, 3.2);
    const sway = Math.sin((sec - 0.3) * 4.2);
    m.own = 0.8 * on;
    m.roll = 0.12 * sway * on;
    m.lean = 0.06 * sway * on;
    m.x = 3 * sway * on;
    m.wag = -0.3 * sway * on;
    m.mouth = 0.12 * on * (0.5 + 0.5 * Math.sin(sec * 8.4));
  },
  beats: [[3.25, (k) => k.blink()]],
  front(s, sec, w) {
    for (const [at, side] of [[0.7, 1], [1.4, -1], [2.1, 1]] as const) {
      const u = (sec - at) / 1.3;
      if (u <= 0 || u >= 1) continue;
      s.fade(w * Math.min(1, 5 * u) * (1 - u * u), () => note(s, side * (30 + 12 * Math.sqrt(u)) + s.aside + 2.4 * Math.sin(sec * 6 + at), -14 - 38 * u - s.lift, 0.95, side > 0 ? "#FFE36A" : "#FFC8A0"));
    }
  },
};

export const MEADOW: Pick<Record<MascotTheme, readonly Trick[]>, "hedgehog" | "seal" | "bee"> = {
  hedgehog: [snuffle, curl, leaf],
  seal: [clap, whisker, loll],
  bee: [waggle, pollen, hum],
};
