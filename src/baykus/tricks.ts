// What a mascot does of its own accord when nothing is going on: it stretches,
// sneezes, watches a firefly, or does the one thing only its kind does (the wolf
// has a moon to howl at, the panda has bamboo). Between these numbers it is never
// quite still either: the small things everybody does are in fidgets.ts, and the
// three each kind has of its own in quirks.ts.
//
// A trick only says where things are `sec` seconds into it. The engine (owl.ts)
// decides when one is played (whims.ts says which), eases it in and out by a
// weight, and drops it the moment something happens. Lengths are owl units: the
// feet stand at 48, the top of the head is near −44, and up to 62 to either side
// is drawn.

import { clamp, lerp, seg } from "../core/anim";
import type { MascotTheme } from "../core/mascot-theme";
import { roundRect } from "../core/round-rect";
import { shape, type Stage } from "./stage";
import { dipperEnd } from "./meadow";
import { teaLine } from "./wares";

const TAU = Math.PI * 2;

/** The parts of an expression a trick may set (owl.ts has them all). */
type Look = "open" | "slant" | "eye" | "pupil" | "happy" | "tuft" | "tilt" | "nod" | "wingL" | "wingR" | "gazeX" | "gazeY" | "blush" | "puff" | "squint";

/** What a trick adds to the body, beside the expression. All zero at rest. */
export interface Moves {
  /** An open beak or mouth, 0–1. */
  mouth: number;
  /** The head: rolled and turned (rad; a whole turn shows its back). */
  roll: number;
  turn: number;
  /** The body: off the ground, to the side, leaning (rad), taller (+) or crouching (−). */
  lift: number;
  x: number;
  lean: number;
  tall: number;
  /** Wings spread and flapping, 0–1. */
  flight: number;
  /** The tail, swung this far. */
  wag: number;
  /** Both hands brought together in front, 0–1. */
  hold: number;
  /** The right hand brought up to its face, 0–1. */
  touch: number;
  /** Faded away, 0–1: the ghost's. */
  gone: number;
  /** All of it turned about its own middle (rad), as one does that has let go of the ground. */
  spin: number;
  /** The part only this one has (a flame, a flower, a cap), turned down or out of its place: −1–1. */
  own: number;
  /** Another thing only this one can do, for one that has two of them: −1–1. */
  other: number;
  /** From foot to foot on the spot, 0–1, and which beat of the music it is on: a step to each. */
  steps: number;
  beat: number;
  /** Each eye on its own: so far apart from where it looks, −1–1 (the chameleon's turrets). */
  apart: number;
  /** A colour of its own comes over one that changes colour, 0–1; `hue` says which of them (`HUES` in owl.ts). */
  flush: number;
  hue: number;
  /** For a figure in the round alone (rounds.ts): all of it turned about its own axis (rad, its nose to your right), head over heels towards you (rad, + forwards). */
  face: number;
  flip: number;
  /** Bent towards you from its feet (rad); sat down, 0–1, and how far its feet go to and fro then, on `beat`. */
  dip: number;
  sit: number;
  dangle: number;
}

/** A sudden thing: it swings on by itself, whatever the trick does next. */
export interface Kicks {
  squash(v: number): void;
  ruffle(v: number): void;
  jolt(v: number): void;
  blink(): void;
  hop(height: number, seconds: number): void;
  /** An ear, a tuft or a crest twitches on that side (−1 left, 1 right), and the tail flicks. */
  flick(side: number, v: number): void;
  tail(v: number): void;
}

/** When a small thing suits best: late and early, or in the middle of the day. */
export type Suits = "sleepy" | "lively";

export interface Trick {
  /** What it is called, for whoever asks what it is doing (`OwlEngine.doing`). */
  name: string;
  /** Seconds it takes. */
  dur: number;
  /**
   * A small thing between the numbers: a scratch, a look round, a shifted weight. It is no number of
   * its own (`OwlEngine.playing`), and comes far more often.
   */
  small?: true;
  /** It may as well be done the other way round, to the left what is to the right: the engine tosses for it. */
  sided?: true;
  suits?: Suits;
  look?(to: (part: Look, value: number) => void, sec: number): void;
  move?(m: Moves, sec: number): void;
  /** Moments: how far in, and what happens. */
  beats?: readonly (readonly [at: number, what: (k: Kicks) => void])[];
  /** Drawn behind the body and in front of everything, faded by `w`. */
  back?(s: Stage, sec: number, w: number): void;
  front?(s: Stage, sec: number, w: number): void;
}

/** Up over [a, b], down over [c, d], eased. */
export function hump(t: number, a: number, b: number, c: number, d: number): number {
  const x = seg(t, a, b) * (1 - seg(t, c, d));
  return x * x * (3 - 2 * x);
}

const ACORN_NUT = shape([0, 5.6, 1], [3.4, 2.4], [3.6, -1.4], [0, -2.4], [-3.6, -1.4], [-3.4, 2.4]);
const ACORN_CUP = shape([-4.2, -1], [-3.6, -3.6], [0, -5], [3.6, -3.6], [4.2, -1], [0, -0.2]);

/** An acorn: its nut, its cup and its stalk; `size` 1 is as large as a squirrel's hand. */
export function acorn(s: Stage, x: number, y: number, size = 1, turn = 0): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(size, size);
  s.fill(ACORN_NUT, s.down2("acorn/nut", -2, 6, "#D9A050", "#A8692A"));
  s.fill(ACORN_CUP, "#6E4526");
  s.fade(s.d1, () => {
    s.dot(-1.4, 1, 0.9, 1.7, "#F4D49A", 0.2);
    s.strokes("#6E4526", 1.1, (c) => {
      c.moveTo(0, -5);
      c.lineTo(0.8, -6.8);
    });
  });
  ctx.restore();
}

/** What swings on after `at`, `hz` times a second, and has died away after `life` seconds. */
function swings(t: number, at: number, hz: number, life: number): number {
  const u = t - at;
  return u <= 0 || u >= life ? 0 : Math.sin(u * hz * TAU) * (1 - u / life) ** 2;
}

/** A soft round light. */
export function shine(s: Stage, id: string, x: number, y: number, r: number, color: string): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 10, r / 10);
  ctx.fillStyle = s.grad(`trick/${id}`, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 10);
    g.addColorStop(0, `${color}cc`);
    g.addColorStop(0.4, `${color}55`);
    g.addColorStop(1, `${color}00`);
    return g;
  });
  ctx.fillRect(-10, -10, 20, 20);
  ctx.restore();
}

/** Puffs of dust or breath that spread from a point: `age` seconds after they left it. */
export function puffs(s: Stage, x: number, y: number, age: number, life: number, color: string, aim: number, spread: number): void {
  if (age <= 0 || age >= life) return;
  const u = age / life;
  s.fade(0.7 * (1 - u) * s.d1, () => {
    for (let i = 0; i < 5; i++) {
      const a = aim + (i / 4 - 0.5) * spread;
      const far = (10 + 5 * (i % 3)) * (1 - (1 - u) ** 3);
      const r = (1.4 + (i % 2)) * (0.7 + 1.3 * u);
      s.dot(x + Math.cos(a) * far, y + Math.sin(a) * far, r, r, color);
    }
  });
}

/** A star of four points. */
export function glint(s: Stage, x: number, y: number, r: number, color: string): void {
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A quaver, its head at x, y. */
export function note(s: Stage, x: number, y: number, size: number, color: string): void {
  s.dot(x, y, 2.6 * size, 2 * size, color, -0.35);
  s.strokes(color, 1.3 * size, (c) => {
    c.moveTo(x + 2.3 * size, y - 0.6 * size);
    c.lineTo(x + 2.3 * size, y - 9 * size);
    c.quadraticCurveTo(x + 5.6 * size, y - 7.4 * size, x + 5.4 * size, y - 4.4 * size);
  });
}

// ── For everyone ────────────────────────────────────────────────────────────

const stretch: Trick = {
  name: "stretch",
  dur: 2.9,
  suits: "sleepy",
  look(to, sec) {
    const w = hump(sec, 0.15, 0.95, 1.7, 2.3);
    to("open", lerp(1, 0.02, hump(sec, 0.3, 0.8, 1.9, 2.3)));
    to("wingL", 1.25 * w);
    to("wingR", 1.25 * w);
    to("tuft", 0.9 * w);
    to("nod", -3 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.15, 0.95, 1.7, 2.2);
    m.tall = 0.075 * w - 0.03 * hump(sec, 0, 0.12, 0.2, 0.35);
    m.mouth = 0.85 * hump(sec, 0.45, 0.95, 1.5, 1.9);
    m.roll = 0.05 * w * Math.sin(sec * 3);
  },
  // Then everything falls back into place.
  beats: [[2.25, (k) => (k.ruffle(9), k.squash(3), k.jolt(1.6))], [2.6, (k) => k.blink()]],
};

const SNEEZE = 1.15;
const sneeze: Trick = {
  name: "sneeze",
  dur: 2.7,
  look(to, sec) {
    const up = hump(sec, 0.1, 0.95, SNEEZE - 0.04, SNEEZE + 0.02);
    to("open", lerp(1, 0.32, up));
    to("slant", -0.35 * up);
    to("nod", -4.5 * up + 7 * hump(sec, SNEEZE - 0.02, SNEEZE + 0.05, SNEEZE + 0.12, SNEEZE + 0.5));
    to("tuft", 0.6 * up - 0.7 * hump(sec, SNEEZE, SNEEZE + 0.05, SNEEZE + 0.3, SNEEZE + 0.7));
    if (sec > SNEEZE - 0.02 && sec < SNEEZE + 0.26) to("open", 0);
    // Where did that come from?
    if (sec > SNEEZE + 0.35) {
      to("eye", 1.1);
      to("gazeY", -0.3);
    }
  },
  move(m, sec) {
    // The breath comes in little pulls.
    m.mouth = 0.5 * hump(sec, 0.15, 0.9, SNEEZE - 0.03, SNEEZE) * (0.7 + 0.3 * Math.sin(sec * 15)) + (sec > SNEEZE && sec < SNEEZE + 0.13 ? 0.5 : 0);
    m.tall = 0.035 * hump(sec, 0.1, 0.95, SNEEZE - 0.03, SNEEZE);
  },
  beats: [[SNEEZE, (k) => (k.squash(9), k.ruffle(11), k.jolt(2.2))], [SNEEZE + 0.45, (k) => k.blink()]],
  front: (s, sec) => puffs(s, 0, 14, sec - SNEEZE, 0.55, "#E8ECF4", Math.PI / 2, 2.1),
};

/** Where the firefly is: in from the right, once round the head, a rest on the nose, and off. */
export function fly(sec: number): [x: number, y: number] {
  const jitter = (k: number) => 1.6 * Math.sin(sec * 9 * k) + 1.1 * Math.sin(sec * 15.7 * k + 1);
  if (sec < 3.1) {
    const u = sec / 3.1;
    const a = -0.5 - u * 7.3;
    const r = lerp(74, 40, Math.min(1, u * 1.6));
    const home = seg(u, 0.82, 1);
    const k = home * home * (3 - 2 * home);
    return [lerp(Math.cos(a) * r, 0, k) + jitter(1) * (1 - k), lerp(-14 + Math.sin(a) * r * 0.72, -7, k) + jitter(1.3) * (1 - k)];
  }
  if (sec < 4.5) return [0, -7 + 0.3 * Math.sin(sec * 5)];
  const u = (sec - 4.5) / 1.4;
  return [-70 * u * u + jitter(1) * u, -7 - 62 * u + 14 * Math.sin(u * 5) + jitter(1.3) * u];
}

const firefly: Trick = {
  name: "firefly",
  dur: 5.9,
  look(to, sec) {
    const [x, y] = fly(sec);
    const rests = hump(sec, 2.9, 3.2, 4.4, 4.6);
    to("gazeX", clamp(x / 34, -1, 1));
    to("gazeY", clamp((-14 - y) / 26, -1, 1));
    to("eye", 1.08 + 0.06 * rests);
    to("pupil", 1.1);
    to("tuft", 0.5);
    to("tilt", clamp(x / 60, -1, 1) * 0.1 * (1 - rests));
    to("nod", 1.6 * rests);
  },
  beats: [[3.15, (k) => k.jolt(0.8)], [4.55, (k) => (k.ruffle(5), k.squash(-2.5))], [5.2, (k) => k.blink()]],
  front(s, sec, w) {
    const [x, y] = fly(sec);
    const beat = s.still ? 1 : 0.72 + 0.28 * Math.sin(sec * 7.5);
    s.fade(w * beat, () => shine(s, "fly", x, y, 15, "#F6FF8A"));
    s.fade(w, () => {
      s.fade(0.55, () => {
        const flap = sec > 3.1 && sec < 4.5 ? 0.35 : Math.abs(Math.sin(sec * 60));
        for (const k of [-1, 1]) s.dot(x + k * 2.2, y - 1.7, 2.2, 0.7 + 1.1 * flap, "#FFFFFF", k * -0.5);
      });
      s.dot(x, y, 1.5, 1.9, "#FFF6B0");
    });
  },
};

// ── One of its own for each ─────────────────────────────────────────────────

/** An owl can look behind itself without moving its feet. */
const swivel: Trick = {
  name: "swivel",
  dur: 4,
  look(to, sec) {
    to("open", lerp(1, 0.86, hump(sec, 0.1, 0.5, 3.4, 3.8)));
    to("tuft", 0.5 * hump(sec, 0.1, 0.5, 3.2, 3.8));
  },
  move(m, sec) {
    const ease = (a: number, b: number) => {
      const x = seg(sec, a, b);
      return x * x * (3 - 2 * x);
    };
    // Round to the back, a look there, back again and a little past the front.
    m.turn = Math.PI * (ease(0.3, 1.3) - ease(2.1, 3.2)) - 0.35 * hump(sec, 2.7, 3.2, 3.2, 3.7);
  },
  beats: [[3.7, (k) => k.blink()]],
};

/** A moon comes up, and there is only one thing to do. */
const howl: Trick = {
  name: "howl",
  dur: 4.4,
  look(to, sec) {
    const w = hump(sec, 0.9, 1.5, 3.3, 3.8);
    to("gazeX", 0.6 * hump(sec, 0.2, 0.6, 0.9, 1.3));
    to("gazeY", 0.9 * hump(sec, 0.2, 0.6, 3.2, 3.8));
    to("open", lerp(1, 0.04, w));
    to("nod", -6 * w);
    to("tuft", -0.5 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.95, 1.5, 3.2, 3.7);
    m.mouth = 0.8 * w * (0.9 + 0.1 * Math.sin(sec * 9));
    m.roll = -0.2 * w;
    m.tall = 0.045 * w;
  },
  back(s, sec, w) {
    const up = hump(sec, 0, 0.9, 3.7, 4.4);
    const y = lerp(-14, -47, up);
    s.fade(w * up, () => {
      shine(s, "moon", 33, y, 32, "#CFE0FF");
      s.dot(33, y, 14, 14, "#F2F6FF");
      s.fade(0.5, () => {
        for (const [x, dy, r] of [[-4, -4, 3.4], [4.6, 2, 2.4], [-2.6, 6, 1.9]] as const) s.dot(33 + x, y + dy, r, r, "#C2D0EC");
      });
    });
  },
  front(s, sec, w) {
    // The howl, on its way to the moon.
    s.fade(w * hump(sec, 1.3, 1.6, 3, 3.4), () => {
      for (let i = 0; i < 3; i++) {
        const u = (sec * 0.9 + i / 3) % 1;
        s.fade(Math.sin(u * Math.PI) * 0.8, () =>
          s.strokes("#DCE8FF", 1.7, (c) => {
            const r = 9 + 17 * u;
            c.moveTo(Math.cos(-1.35) * r - 2, 6 + Math.sin(-1.35) * r);
            c.arc(-2, 6, r, -1.35, -0.45);
          }),
        );
      }
    });
  },
};

/** The hawk hangs in the air and looks for something small below. */
const hover: Trick = {
  name: "hover",
  dur: 3.8,
  look(to, sec) {
    const w = hump(sec, 0.4, 0.8, 2.6, 3);
    to("gazeY", -0.95 * w);
    to("gazeX", 0.8 * Math.sin(sec * 3.1) * w);
    to("slant", 0.3 * w);
    to("nod", 2.5 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.35, 0.9, 2.5, 2.95);
    m.flight = hump(sec, 0.2, 0.5, 2.7, 3);
    m.lift = 15 * w + 1.6 * w * Math.sin(sec * 9);
    m.lean = 0.05 * w * Math.sin(sec * 2.2);
  },
  beats: [[2.98, (k) => (k.squash(8), k.ruffle(3))]],
  front: (s, sec) => puffs(s, 0, 48, sec - 2.98, 0.5, "#C9CEDC", -Math.PI / 2, 2.9),
};

/** Three bubbles, eight arms: not a fair contest. */
const juggle: Trick = {
  name: "juggle",
  dur: 4.8,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.7, 4.1, 4.6);
    to("gazeX", 0.75 * Math.sin(sec * 3.5) * w);
    to("gazeY", 0.9 * w);
    to("wingL", w * (0.5 + 0.3 * Math.max(0, Math.sin(sec * 7))));
    to("wingR", w * (0.5 + 0.3 * Math.max(0, Math.sin(sec * 7 + Math.PI))));
    to("happy", hump(sec, 4, 4.3, 4.6, 4.8));
  },
  front(s, sec, w) {
    const COLORS = ["#7FE9FF", "#FFB3E6", "#C7FF9E"];
    for (let i = 0; i < 3; i++) {
      const q = sec / 0.9 + i / 1.5;
      const n = Math.floor(q);
      const u = q - n;
      const dir = n % 2 ? 1 : -1;
      const x = dir * lerp(-31, 31, u);
      const y = 6 - 4 * 64 * u * (1 - u);
      const born = clamp((sec - 0.25 - i * 0.25) * 4, 0, 1);
      // In the end they burst, one after the other.
      const gone = clamp((sec - 4 - i * 0.16) * 8, 0, 1);
      if (gone > 0 && gone < 1) {
        s.fade(w * (1 - gone), () =>
          s.strokes(COLORS[i], 1.4, (c) => {
            for (let k = 0; k < 7; k++) {
              const a = (k / 7) * TAU;
              c.moveTo(x + Math.cos(a) * (6 + 5 * gone), y + Math.sin(a) * (6 + 5 * gone));
              c.lineTo(x + Math.cos(a) * (8 + 8 * gone), y + Math.sin(a) * (8 + 8 * gone));
            }
          }),
        );
      }
      if (gone > 0) continue;
      s.fade(w * born, () => {
        s.fade(0.42, () => s.dot(x, y, 6.6, 6.6, COLORS[i]));
        s.strokes(COLORS[i], 1.3, (c) => c.ellipse(x, y, 6.6, 6.6, 0, 0, TAU));
        s.dot(x - 2.3, y - 2.6, 1.7, 1.2, "#FFFFFFdd", -0.6);
      });
    }
  },
};

/** A good shake settles the mane; the roar after it is for show. */
const shake: Trick = {
  name: "shake",
  dur: 3.4,
  look(to, sec) {
    const w = hump(sec, 0.1, 0.3, 1.1, 1.4);
    const proud = hump(sec, 1.5, 1.9, 2.7, 3.2);
    to("open", lerp(lerp(1, 0.05, w), 0.72, proud));
    to("puff", 1.1 * w + 0.7 * proud);
    to("nod", 3 * w - 4 * proud);
    to("slant", 0.45 * proud);
  },
  move(m, sec) {
    m.roll = 0.3 * hump(sec, 0.1, 0.35, 0.9, 1.35) * Math.sin(sec * 21);
    m.x = 1.6 * hump(sec, 0.1, 0.35, 0.9, 1.3) * Math.sin(sec * 21 + 0.8);
    m.mouth = 0.95 * hump(sec, 1.6, 1.9, 2.5, 2.8) * (0.93 + 0.07 * Math.sin(sec * 40));
    m.tall = 0.04 * hump(sec, 1.5, 1.9, 2.6, 3.1);
  },
  beats: [[1.3, (k) => k.ruffle(6)], [1.75, (k) => k.squash(-3)]],
  front(s, sec, w) {
    s.fade(w * hump(sec, 1.8, 2, 2.4, 2.8), () => {
      for (const k of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const u = (sec * 1.7 + i / 2) % 1;
          const r = 44 + 11 * u;
          s.fade(Math.sin(u * Math.PI) * 0.75, () =>
            s.strokes("#FFE3AE", 2, (c) => {
              c.moveTo(k * Math.cos(-0.3) * r, 4 + Math.sin(-0.3) * r);
              for (let a = -0.3; a <= 0.31; a += 0.1) c.lineTo(k * Math.cos(a) * r, 4 + Math.sin(a) * r);
            }),
          );
        }
      }
    });
  },
};

/** A small song, for nobody in particular. */
const sing: Trick = {
  name: "sing",
  dur: 4.4,
  look(to, sec) {
    const w = hump(sec, 0.2, 0.6, 3.8, 4.3);
    to("tilt", 0.2 * w * Math.sin(sec * 3.4));
    to("nod", -2.5 * w);
    to("open", lerp(1, 0.1, hump(sec, 0.6, 1, 3.5, 3.9)));
    to("happy", hump(sec, 0.7, 1.1, 3.5, 3.9));
    to("tuft", 0.6 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.45, 0.7, 3.5, 3.8);
    m.mouth = w * (0.45 + 0.4 * Math.sin(sec * 13) * (0.6 + 0.4 * Math.sin(sec * 3.1)));
    m.lift = 1.6 * w * Math.abs(Math.sin(sec * 3.4));
    m.wag = 0.1 * w * Math.sin(sec * 6.8);
  },
  front(s, sec, w) {
    const COLORS = ["#FFE36A", "#9EE8FF", "#FFB3D1", "#C6FF9E"];
    for (let i = 0; i < 5; i++) {
      const age = sec - 0.7 - i * 0.55;
      if (age <= 0 || age > 1.7) continue;
      const u = age / 1.7;
      const side = i % 2 ? 1 : -1;
      const x = side * (13 + 34 * u) + 4 * Math.sin(age * 5 + i);
      s.fade(w * Math.sin(Math.min(1, u * 1.15) * Math.PI), () => note(s, x, 4 - 52 * u, 1.15 + 0.25 * (i % 2), COLORS[i % 4]));
    }
  },
};

/** The eagle opens its wings and lets the sun have a look at them. */
const sun: Trick = {
  name: "sun",
  dur: 3.9,
  look(to, sec) {
    const w = hump(sec, 0.3, 1, 2.8, 3.5);
    // A slow beat at the top, so that they catch the light.
    const spread = (0.86 + 0.07 * Math.sin(sec * 3.4)) * w;
    to("wingL", spread);
    to("wingR", spread);
    to("open", lerp(1, 0.6, w));
    to("nod", -4 * w);
    to("tilt", -0.14 * w);
    to("gazeY", 0.8 * w);
    to("puff", 0.55 * w);
  },
  move(m, sec) {
    m.tall = 0.05 * hump(sec, 0.3, 1, 2.8, 3.4);
  },
  back(s, sec, w) {
    const up = hump(sec, 0.3, 1.1, 2.8, 3.6);
    const { ctx } = s;
    s.fade(w * up, () => {
      shine(s, "sun", 0, -16, 66, "#FFD98A");
      ctx.save();
      ctx.translate(0, -16);
      ctx.rotate(sec * 0.16);
      s.fade(0.5, () =>
        s.strokes("#FFE7B0", 2.2, (c) => {
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU;
            const far = i % 2 ? 58 : 64;
            c.moveTo(Math.cos(a) * 50, Math.sin(a) * 50);
            c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
          }
        }),
      );
      ctx.restore();
    });
  },
};

/** Something moved under the snow. */
const pounce: Trick = {
  name: "pounce",
  dur: 3.2,
  look(to, sec) {
    const wait = hump(sec, 0.1, 0.4, 1.25, 1.35);
    to("gazeY", -0.95 * hump(sec, 0.1, 0.4, 2, 2.4));
    to("pupil", 1 + 0.25 * wait);
    to("tuft", 0.9 * wait - 0.4 * hump(sec, 1.35, 1.45, 1.7, 1.8));
    to("nod", 4 * wait);
    to("wingL", 0.9 * hump(sec, 1.35, 1.5, 1.75, 1.9));
    to("wingR", 0.9 * hump(sec, 1.35, 1.5, 1.75, 1.9));
    to("happy", hump(sec, 2.2, 2.45, 2.9, 3.2));
  },
  move(m, sec) {
    const wait = hump(sec, 0.15, 0.5, 1.25, 1.35);
    m.tall = -0.09 * wait;
    m.x = 1.3 * hump(sec, 0.6, 0.75, 1.15, 1.3) * Math.sin(sec * 24);
    m.wag = 0.35 * wait * Math.sin(sec * 7) + 0.3 * hump(sec, 2.1, 2.4, 2.9, 3.2) * Math.sin(sec * 13);
  },
  beats: [[1.33, (k) => k.hop(23, 0.52)], [1.9, (k) => k.ruffle(5)]],
  front: (s, sec) => puffs(s, 0, 47, sec - 1.88, 0.7, "#F4F7FF", -Math.PI / 2, 3),
};

const BONE = shape([-13, -2.4], [13, -2.4], [15, -6.4], [20, -5.4], [20.4, -1], [18.4, 0], [20.4, 1], [20, 5.4], [15, 6.4], [13, 2.4], [-13, 2.4], [-15, 6.4], [-20, 5.4], [-20.4, 1], [-18.4, 0], [-20.4, -1], [-20, -5.4], [-15, -6.4]);

/** The best bone. */
const bone: Trick = {
  name: "bone",
  dur: 4.6,
  look(to, sec) {
    const w = hump(sec, 0.3, 0.6, 3.9, 4.4);
    to("wingL", 0.3 * w);
    to("wingR", 0.3 * w);
    to("happy", hump(sec, 0.7, 1, 3.8, 4.2));
    to("nod", 4 * w);
  },
  move(m, sec) {
    const w = hump(sec, 0.6, 0.8, 3.7, 4);
    m.roll = 0.09 * w * Math.sin(sec * 6.5);
    m.mouth = 0.3 * w * Math.abs(Math.sin(sec * 9));
    m.wag = 0.32 * hump(sec, 0.4, 0.7, 4, 4.5) * Math.sin(sec * 14);
    m.hold = 0.62 * hump(sec, 0.2, 0.55, 4, 4.5);
  },
  front(s, sec, w) {
    const up = hump(sec, 0.1, 0.5, 4, 4.5);
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, lerp(40, 24.5, up) + 0.8 * Math.sin(sec * 9) * up);
    ctx.rotate(0.1 * Math.sin(sec * 6.5));
    ctx.scale(1.12, 1.12);
    s.fade(w * up, () => {
      // An edge round it: the chest behind it is as pale as the bone.
      s.path(BONE);
      ctx.strokeStyle = "#8A5C34";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      s.fill(BONE, "#FFF6E2");
      s.model("bone", 0, 0, 18, "#6B4A22", 0.55, 0.5);
    });
    ctx.restore();
  },
};

/** Wool rolls by. Nobody could leave it alone. */
const yarn: Trick = {
  name: "yarn",
  dur: 4.6,
  look(to, sec) {
    const x = yarnAt(sec);
    to("gazeX", clamp(x / 40, -1, 1));
    to("gazeY", -0.9 * hump(sec, 0.2, 0.5, 3.7, 4.2));
    to("pupil", 1.24);
    to("tuft", 0.6);
    to("nod", 3 * hump(sec, 0.5, 0.9, 2.6, 3));
    // Up goes the paw, and down it comes.
    to("wingR", 1.05 * hump(sec, 1.35, 1.75, 1.95, 2.05));
    to("happy", hump(sec, 3.4, 3.7, 4.2, 4.6));
  },
  move(m, sec) {
    m.x = 0.9 * hump(sec, 1, 1.15, 1.6, 1.8) * Math.sin(sec * 25);
    m.wag = 0.25 * Math.sin(sec * 3.4);
    m.lean = 0.07 * hump(sec, 1.3, 1.7, 2, 2.3);
  },
  beats: [[2.02, (k) => k.squash(3)]],
  front(s, sec, w) {
    const x = yarnAt(sec);
    const { ctx } = s;
    s.fade(w * hump(sec, 0, 0.3, 3.5, 3.9), () => {
      s.strokes("#E8506E", 1.5, (c) => {
        // Its end stays behind.
        c.moveTo(x + 6, 46);
        c.bezierCurveTo(x + 16, 51, 46, 43, 62, 48.5);
      });
      ctx.save();
      ctx.translate(x, 39);
      ctx.rotate(x / 9);
      s.dot(0, 0, 9, 9, "#F0647F");
      s.strokes("#B52C4C", 1.3, (c) => {
        for (const [a, b] of [[-0.9, 0.55], [-0.45, 1.1], [0.1, 1.7]] as const) {
          c.moveTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6);
          c.quadraticCurveTo(Math.cos((a + b) / 2) * 2, Math.sin((a + b) / 2) * 2, Math.cos(b + 2) * 8.6, Math.sin(b + 2) * 8.6);
        }
      });
      ctx.restore();
    });
  },
};

/** In from the right, a rest within reach of the paw, and off again once it is hit. */
export function yarnAt(sec: number): number {
  const i = seg(sec, 0, 1.1);
  const o = seg(sec, 2.02, 3.6);
  return lerp(66, 25, 1 - (1 - i) ** 2) + 42 * (1 - (1 - o) ** 2);
}

/** Bamboo: breakfast, lunch and most of the afternoon. */
const bamboo: Trick = {
  name: "bamboo",
  dur: 5.2,
  look(to, sec) {
    const w = hump(sec, 0.3, 0.6, 4.4, 5);
    to("wingR", 0.95 * w);
    to("tilt", 0.09 * w);
    to("gazeX", 0.5 * w);
    to("gazeY", -0.35 * w);
    to("happy", hump(sec, 4.1, 4.4, 4.8, 5.2));
  },
  move(m, sec) {
    const chew = hump(sec, 0.8, 1, 4.1, 4.4);
    m.mouth = 0.34 * chew * Math.max(0, Math.sin(sec * 11));
    m.roll = 0.03 * chew * Math.sin(sec * 11);
  },
  front(s, sec, w) {
    const up = hump(sec, 0.15, 0.6, 4.3, 4.8);
    // Four bites, each a joint shorter.
    const bites = Math.min(4, Math.max(0, Math.floor((sec - 0.6) / 0.85)));
    const left = 46 - bites * 9.5;
    const { ctx } = s;
    ctx.save();
    ctx.translate(lerp(26, 5, up), lerp(40, 12, up));
    ctx.rotate(0.62);
    s.fade(w * up, () => {
      ctx.beginPath();
      roundRect(ctx, 0, -2.7, left, 5.4, 2.2);
      ctx.fillStyle = "#7CC04B";
      ctx.fill();
      s.strokes("#4E8F2C", 1.4, (c) => {
        for (let x = 9.5; x < left - 2; x += 9.5) {
          c.moveTo(x, -2.7);
          c.lineTo(x, 2.7);
        }
      });
      for (const [x, k] of [[left - 6, -1], [left - 12, 1], [left - 2, 1]] as const) {
        if (x < 3) continue;
        ctx.save();
        ctx.translate(x, k * 2.4);
        ctx.rotate(k * 0.75);
        s.dot(6.5, 0, 6.5, 1.9, "#93D65C");
        ctx.restore();
      }
    });
    ctx.restore();
    // Crumbs.
    for (let i = 0; i < 4; i++) puffs(s, 4, 15, sec - 0.6 - (i + 1) * 0.85, 0.4, "#A9E07A", Math.PI / 2, 1.8);
  },
};

const FISH = shape([-8, 0], [-3.4, -4.4], [4, -3.4], [8, 0, 1], [4, 3.4], [-3.4, 4.4]);

/** The sea sends lunch. */
const fish: Trick = {
  name: "fish",
  dur: 3.6,
  look(to, sec) {
    const [x, y] = fishAt(sec);
    if (sec < 1.75) {
      to("gazeX", clamp(x / 36, -1, 1));
      to("gazeY", clamp((-10 - y) / 26, -1, 1));
      to("nod", -4 * hump(sec, 0.7, 1.2, 1.6, 1.8));
    }
    to("open", lerp(1, 0, hump(sec, 1.7, 1.8, 2, 2.2)));
    to("happy", hump(sec, 2.2, 2.4, 3.1, 3.5));
    to("blush", 0.8 * hump(sec, 2.2, 2.5, 3.1, 3.5));
    to("wingL", 0.55 * hump(sec, 2.2, 2.4, 3.1, 3.5));
    to("wingR", 0.55 * hump(sec, 2.2, 2.4, 3.1, 3.5));
  },
  move(m, sec) {
    m.mouth = hump(sec, 1.1, 1.4, 1.68, 1.76);
    m.tall = 0.03 * hump(sec, 1, 1.4, 1.7, 1.8);
    // Full and pleased, it waddles on the spot.
    m.lean = 0.1 * hump(sec, 2.2, 2.4, 3.2, 3.5) * Math.sin(sec * 10);
  },
  beats: [[1.74, (k) => (k.squash(5), k.ruffle(3))]],
  front(s, sec, w) {
    if (sec > 1.74) return;
    const [x, y] = fishAt(sec);
    const [nx, ny] = fishAt(sec + 0.02);
    const { ctx } = s;
    s.fade(w * clamp(sec * 6, 0, 1), () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(ny - y, nx - x));
      ctx.scale(1, 1 + 0.12 * Math.sin(sec * 30));
      ctx.beginPath();
      ctx.moveTo(-6.4, 0);
      ctx.lineTo(-12, -4.6);
      ctx.lineTo(-10.6, 0);
      ctx.lineTo(-12, 4.6);
      ctx.closePath();
      ctx.fillStyle = "#6FA9D8";
      ctx.fill();
      s.fill(FISH, "#9CCBF0");
      s.model("fish", 0, 0, 8, "#1E3A66", 0.6, 0.8);
      s.dot(4.2, -0.9, 0.9, 0.9, "#14233F");
      ctx.restore();
    });
    // The splash it left.
    puffs(s, -52, 46, sec - 0.02, 0.6, "#BFE2FF", -Math.PI / 2, 1.9);
  },
};

export function fishAt(sec: number): [x: number, y: number] {
  const u = clamp(sec / 1.7, 0, 1);
  return [lerp(-54, 0, u), lerp(50, 5, u) - 4 * 66 * u * (1 - u)];
}

/** Small dragons practise. */
const smoke: Trick = {
  name: "smoke",
  dur: 4.3,
  look(to, sec) {
    const puffed = hump(sec, 0.1, 0.7, 0.85, 0.95);
    to("nod", -3.5 * puffed);
    to("open", lerp(1, 0.4, hump(sec, 0.2, 0.7, 1.6, 1.9)));
    to("puff", 0.9 * puffed);
    to("gazeX", 0.75 * hump(sec, 1.8, 2.2, 3.3, 3.7));
    to("gazeY", 0.9 * hump(sec, 1.8, 2.2, 3.3, 3.7));
    to("happy", hump(sec, 3.4, 3.6, 4, 4.3));
  },
  move(m, sec) {
    m.tall = 0.055 * hump(sec, 0.1, 0.7, 0.85, 0.95);
    m.mouth = 0.95 * hump(sec, 0.88, 0.95, 1.5, 1.7);
  },
  beats: [[0.9, (k) => k.squash(4)]],
  front(s, sec, w) {
    const { ctx } = s;
    for (let i = 0; i < 3; i++) {
      const age = sec - 1.55 - i * 0.42;
      if (age <= 0 || age > 2) continue;
      const u = age / 2;
      ctx.save();
      ctx.translate(10 + 34 * u + 3 * Math.sin(age * 3 + i), 5 - 62 * u);
      ctx.scale(1, 0.55);
      s.fade(w * 0.85 * Math.sin(Math.min(1, u * 1.1 + 0.08) * Math.PI), () =>
        s.strokes("#DCE3EE", 3.4 - 2 * u, (c) => {
          c.ellipse(0, 0, 4 + 9 * u, 4 + 9 * u, 0, 0, TAU);
        }),
      );
      ctx.restore();
    }
  },
};

/** Every so often a lens wants a wipe. It has a cloth for that. */
const polish: Trick = {
  name: "polish",
  dur: 4.8,
  look(to, sec) {
    const at = hump(sec, 0.5, 1, 3, 3.4);
    to("squint", 0);
    to("gazeX", 0.5 * hump(sec, 0.1, 0.4, 3, 3.3));
    to("gazeY", 0.2 * hump(sec, 0.1, 0.4, 3, 3.3));
    to("tilt", 0.13 * at);
    to("tuft", 0.5 * hump(sec, 0.1, 0.4, 0.8, 1.2) + 0.8 * hump(sec, 3.4, 3.6, 4.2, 4.6));
    // The gleam first, then the smile.
    to("eye", 1 + 0.1 * hump(sec, 3.4, 3.55, 3.8, 4));
    to("happy", hump(sec, 3.85, 4.05, 4.5, 4.8));
  },
  move(m, sec) {
    const rub = hump(sec, 1, 1.15, 2.8, 3);
    m.touch = hump(sec, 0.45, 1, 3, 3.4) * (1 + 0.035 * rub * Math.sin(sec * 11));
    m.roll = 0.02 * rub * Math.sin(sec * 11 + 1);
  },
  beats: [[0.3, (k) => k.blink()], [3.45, (k) => k.squash(-2)]],
  front(s, sec, w) {
    const age = sec - 3.45;
    if (age <= 0 || age > 0.7) return;
    // The gleam: a star that opens on the glass and is gone.
    const u = age / 0.7;
    const { ctx } = s;
    ctx.save();
    ctx.translate(s.at(19, 2), -22 + s.py);
    ctx.rotate(0.5 * u);
    const size = 13 * Math.sin(Math.PI * Math.min(1, u * 1.15));
    s.fade(w, () => {
      ctx.beginPath();
      ctx.moveTo(size, 0);
      for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(0, 0, Math.cos((i / 4) * TAU) * size, Math.sin((i / 4) * TAU) * size);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    });
    ctx.restore();
  },
};

/** It fades away until only its edge is left, and its eyes; then it is back, and rather pleased with itself. */
const vanish: Trick = {
  name: "vanish",
  dur: 5.6,
  look(to, sec) {
    const sly = hump(sec, 0.1, 0.4, 0.9, 1.2);
    const away = hump(sec, 1.1, 1.7, 3.3, 3.5);
    const back = hump(sec, 3.42, 3.52, 4.1, 4.4);
    // Is anybody looking? Then a little wander while nobody can see it.
    to("gazeX", 0.85 * sly * Math.sin(sec * 6.6) + 0.9 * away * Math.sin((sec - 1.7) * 3.4));
    to("open", lerp(lerp(1, 0.74, sly), 1, back));
    to("tuft", 0.9 * back - 0.35 * away);
    to("eye", 1 + 0.16 * back);
    to("wingL", 1.05 * back);
    to("wingR", 1.05 * back);
    to("happy", hump(sec, 4.15, 4.4, 5.1, 5.6));
    to("blush", hump(sec, 4.15, 4.4, 5.1, 5.6));
  },
  move(m, sec) {
    m.gone = hump(sec, 0.7, 1.6, 3.35, 3.5);
    m.x = 7 * hump(sec, 1.6, 2.2, 2.6, 3.2) * Math.sin((sec - 1.6) * 1.9);
    m.mouth = 0.8 * hump(sec, 3.42, 3.52, 3.9, 4.15);
    m.lift = 5 * hump(sec, 3.4, 3.55, 4, 4.4);
    m.roll = 0.05 * hump(sec, 4.2, 4.4, 5, 5.4) * Math.sin(sec * 13);
  },
  beats: [[2.4, (k) => k.blink()], [3.42, (k) => (k.squash(-4), k.ruffle(9))]],
};

const DOWN_AGAIN = 5.5;
/** With so little weight one can let go of the ground for a moment, turn right over, and come down where one was. */
const adrift: Trick = {
  name: "adrift",
  dur: 6.6,
  look(to, sec) {
    const up = hump(sec, 0.6, 1.4, 4.6, DOWN_AGAIN);
    to("gazeY", 0.8 * hump(sec, 0.1, 0.4, 1, 1.4) - 0.7 * hump(sec, 4.5, 4.9, 5.4, 5.8));
    to("eye", 1 + 0.1 * up);
    to("wingL", (0.72 + 0.16 * Math.sin(sec * 1.9)) * up);
    to("wingR", (0.72 + 0.16 * Math.sin(sec * 1.9 + 2)) * up);
    to("tuft", 0.6 * up);
    to("happy", hump(sec, 1.9, 2.3, 3.6, 4.1) + hump(sec, DOWN_AGAIN + 0.2, DOWN_AGAIN + 0.45, 6.2, 6.6));
  },
  move(m, sec) {
    const way = (a: number, b: number) => {
      const x = seg(sec, a, b);
      return x * x * (3 - 2 * x);
    };
    m.tall = -0.05 * hump(sec, 0.25, 0.5, 0.6, 0.8);
    m.lift = 25 * way(0.6, 2.1) * (1 - way(3.9, DOWN_AGAIN)) + 1.2 * hump(sec, 1.4, 2, 4, 4.6) * Math.sin(sec * 2.3);
    m.spin = TAU * way(1.1, 4.5);
    m.x = 3 * hump(sec, 1, 2, 4, 5) * Math.sin(sec * 1.2);
  },
  beats: [[0.62, (k) => k.squash(-2)], [DOWN_AGAIN, (k) => k.squash(5)], [DOWN_AGAIN + 0.12, (k) => k.blink()]],
  front(s, sec, w) {
    // A few stars of the dust that is everywhere up there, and what little it stirs up on landing.
    s.fade(w * hump(sec, 1, 1.6, 4, 4.8), () => {
      for (const [x, y, r, off] of [[-52, -58, 1.5, 0], [50, -40, 1.1, 1.4], [-46, 6, 1, 2.6], [55, -68, 1.3, 3.7], [48, 14, 0.9, 5]] as const) {
        s.fade(0.45 + 0.55 * Math.abs(Math.sin(sec * 1.7 + off)), () => s.dot(x, y + 1.5 * Math.sin(sec + off), r, r, "#C9D6FF"));
      }
    });
    puffs(s, 0, 49, sec - DOWN_AGAIN, 1.1, "#B9C2D8", -Math.PI / 2, 2.9);
  },
};

const DRIP = 1.75;
/** One drop gets away from it. It looks at that, looks elsewhere, and goes pink. */
const drip: Trick = {
  name: "drip",
  dur: 6,
  look(to, sec) {
    const held = hump(sec, 0.3, 0.8, 1.2, 1.35);
    const seen = hump(sec, DRIP - 0.1, DRIP + 0.1, 2.9, 3.1);
    const elsewhere = hump(sec, 3.05, 3.25, 4.2, 4.5);
    const shy = hump(sec, 3.1, 3.8, 5.3, 5.8);
    // Something is on its way, and it knows.
    to("open", lerp(1, 0.4, held) * lerp(1, 0.82, elsewhere));
    to("slant", -0.35 * held - 0.4 * shy);
    to("eye", 1 + 0.16 * hump(sec, DRIP - 0.05, DRIP + 0.05, 2.1, 2.4));
    to("pupil", lerp(1, 0.78, seen));
    to("gazeX", -0.85 * seen + 0.95 * elsewhere * (1 - 0.5 * hump(sec, 3.6, 3.7, 3.8, 3.9)));
    to("gazeY", -0.9 * seen + 0.5 * elsewhere);
    to("tilt", -0.1 * seen + 0.1 * elsewhere);
    to("blush", shy);
    to("wingL", 0.34 * hump(sec, 4.2, 4.5, 5.3, 5.8));
    to("wingR", 0.34 * hump(sec, 4.2, 4.5, 5.3, 5.8));
    to("happy", hump(sec, 4.5, 4.75, 5.4, 5.8));
  },
  move(m, sec) {
    m.x = 0.8 * hump(sec, 0.7, 0.9, 1.2, 1.3) * Math.sin(sec * 28);
    m.tall = 0.04 * hump(sec, 0.3, 1, 1.25, 1.4) - 0.03 * hump(sec, 1.3, 1.4, 1.5, 1.7);
    m.mouth = 0.3 * hump(sec, DRIP, DRIP + 0.08, 2.2, 2.5);
  },
  beats: [[1.36, (k) => k.squash(3)], [2.55, (k) => k.blink()], [3.68, (k) => k.blink()]],
  front(s, sec, w) {
    const { ctx } = s;
    const [x, from, floor] = [-41, 30, 48.6];
    const grown = clamp((sec - 0.9) / 0.45, 0, 1);
    const fall = clamp((sec - 1.36) / (DRIP - 1.36), 0, 1);
    s.fade(w, () => {
      if (sec > 0.9 && sec < DRIP) {
        const r = 3.1 * (0.3 + 0.7 * grown);
        const y = lerp(from + 1.5 * grown, floor - r, fall * fall);
        ctx.beginPath();
        ctx.moveTo(x, y - r * 2);
        ctx.bezierCurveTo(x + r * 0.3, y - r, x + r, y - r * 0.4, x + r, y + r * 0.1);
        ctx.arc(x, y + r * 0.1, r, 0, Math.PI);
        ctx.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.3, y - r, x, y - r * 2);
        ctx.fillStyle = "#4F9BEA";
        ctx.fill();
        s.dot(x - r * 0.32, y - r * 0.1, r * 0.26, r * 0.4, "#FFFFFFcc", 0.4);
      }
      const after = sec - DRIP;
      if (after <= 0) return;
      // The puddle is small, but it is there.
      s.fade(1 - seg(sec, 5, 5.8), () => {
        const wide = 9.5 * (1 - (1 - clamp(after / 0.5, 0, 1)) ** 3);
        s.dot(x, 49.8, wide, 1.7, "#4F9BEA");
        s.dot(x - 2, 49.4, wide * 0.42, 0.6, "#D6EAFFcc");
      });
      if (after < 0.45) {
        s.fade(1 - after / 0.45, () => {
          for (const [k, up] of [[-1, 1], [-0.4, 1.5], [0.4, 1.5], [1, 1]] as const) {
            const u = after / 0.45;
            s.dot(x + k * 11 * u, 48 - 13 * up * u * (1 - u) * 1.6, 1.1, 1.1, "#4F9BEA");
          }
        });
      }
    });
  },
};

export const LICK = 1.75;
/** A fly's opinion of chameleons is short. */
const tongue: Trick = {
  name: "tongue",
  dur: 3.7,
  look(to, sec) {
    const [x, y] = gnat(sec);
    if (sec < LICK) {
      to("gazeX", clamp(x / 34, -1, 1));
      to("gazeY", clamp((-10 - y) / 26, -1, 1));
    }
    to("tilt", 0.1 * hump(sec, 0.6, 1.2, LICK, LICK + 0.2));
    to("eye", 1 + 0.12 * hump(sec, 1.1, 1.5, LICK, LICK + 0.2));
    to("happy", hump(sec, 2.3, 2.6, 3.2, 3.6));
    to("blush", 0.7 * hump(sec, 2.3, 2.6, 3.2, 3.6));
  },
  move(m, sec) {
    // The mouth itself: a dot of an O, then chewing.
    m.roll = 0.05 * hump(sec, 2.05, 2.2, 2.8, 3) * Math.sin(sec * 16);
    m.lean = 0.05 * hump(sec, LICK - 0.05, LICK + 0.05, LICK + 0.2, LICK + 0.35);
  },
  beats: [[LICK + 0.24, (k) => (k.squash(4), k.jolt(1.4))]],
  front(s, sec, w) {
    const [x, y] = gnat(Math.min(sec, LICK));
    const out = clamp((sec - LICK) / 0.08, 0, 1) * (1 - clamp((sec - LICK - 0.12) / 0.12, 0, 1));
    const mouth = [0, 8] as const;
    const caught = sec > LICK + 0.08;
    const [tx, ty] = [lerp(mouth[0], x, out), lerp(mouth[1], y, out)];
    if (out > 0) {
      s.fade(w, () => {
        s.strokes("#FF7D93", 3.4, (c) => {
          c.moveTo(...mouth);
          c.lineTo(tx, ty);
        });
        s.dot(tx, ty, 3.6, 3.3, "#FF7D93");
      });
    }
    if (caught && out <= 0) return;
    const [fx, fy] = caught ? [tx, ty] : [x, y];
    s.fade(w * clamp(sec * 4, 0, 1), () => {
      s.fade(0.7, () => {
        for (const k of [-1, 1]) s.dot(fx + k * 2.3, fy - 2, 2.5, 0.6 + 1.2 * Math.abs(Math.sin(sec * 70)), "#EAF4FF", k * -0.5);
      });
      s.dot(fx, fy, 1.9, 1.6, "#2A2F3D");
    });
  },
};

export function gnat(sec: number): [x: number, y: number] {
  const calm = clamp(sec / LICK, 0, 1);
  const wild = 1 - 0.75 * calm;
  return [38 + 15 * wild * Math.sin(sec * 4.3) + 3 * Math.sin(sec * 11), -24 + 13 * wild * Math.cos(sec * 5.6) + 3 * Math.sin(sec * 13)];
}

// ── The lantern's: a moth ───────────────────────────────────────────────────

/** When it bumps into the glass, when it has settled on the hood, and when it leaves. */
export const BUMPS = [1.05, 1.75] as const;
export const SETTLED = 3.1;
export const OFF = 5;
const PERCH = [17, -45.6] as const;

const smoothly = (u: number) => u * u * (3 - 2 * u);

/** Where the moth is: twice against the glass, up onto the hood once the flame is low, and away. */
export function mothAt(sec: number): [x: number, y: number] {
  const flutter = (k: number) => 1.5 * Math.sin(sec * 13 * k) + 1.1 * Math.sin(sec * 21 * k + 1);
  if (sec < BUMPS[0]) {
    const u = smoothly(sec / BUMPS[0]);
    return [lerp(70, 41, u), lerp(-52, -14, u) + 9 * Math.sin(u * 4.4) + flutter(1) * (1 - u)];
  }
  if (sec < BUMPS[1]) {
    // Bounced off, and at it again.
    const u = seg(sec, BUMPS[0], BUMPS[1]);
    return [41 + 13 * Math.sin(u * Math.PI), lerp(-14, -5, u) - 7 * Math.sin(u * Math.PI) + flutter(1) * Math.sin(u * Math.PI)];
  }
  if (sec < SETTLED) {
    const u = seg(sec, BUMPS[1], SETTLED);
    const k = smoothly(u);
    return [lerp(41, PERCH[0], k) + 15 * Math.sin(u * Math.PI), lerp(-5, PERCH[1], k) - 13 * Math.sin(u * Math.PI) * u + flutter(0.9) * Math.sin(u * Math.PI)];
  }
  if (sec < OFF) return [...PERCH];
  const u = (sec - OFF) / 1.3;
  return [PERCH[0] - 84 * u * u + flutter(1) * u, PERCH[1] - 26 * u + 8 * Math.sin(u * 6) + flutter(1.2) * u];
}

const MOTH_WING = shape([0, -0.6], [2.6, -4.6], [7.4, -6], [8.6, -2.4], [6, 0.8], [7, 3.6], [4, 5.6], [1, 2.6]);

/** A tired moth: the lantern turns itself down, so that it can sit there without burning its wings. */
const moth: Trick = {
  name: "moth",
  dur: 6.3,
  look(to, sec) {
    const [x, y] = mothAt(sec);
    const w = hump(sec, 0.15, 0.5, 5.4, 6);
    to("gazeX", clamp(x / 34, -1, 1) * w);
    to("gazeY", clamp((-4 - y) / 24, -1, 1) * w);
    to("eye", 1 + 0.08 * hump(sec, 0.3, 0.7, 2, 2.6));
    to("tilt", 0.1 * hump(sec, 2.4, 3.1, 4.8, 5.2));
    to("happy", hump(sec, 3.5, 3.8, 4.5, 4.9));
    to("blush", hump(sec, 3.3, 3.8, 5, 5.6));
    // It waves the moth goodbye.
    to("wingL", 0.95 * hump(sec, 5.1, 5.35, 5.8, 6.1) * (0.9 + 0.12 * Math.sin(sec * 17)));
  },
  move(m, sec) {
    m.own = -0.5 * hump(sec, 1.95, 2.7, 5, 5.6) + 0.12 * hump(sec, 5.5, 5.7, 5.8, 6.2);
  },
  beats: [
    [BUMPS[0], (k) => (k.blink(), k.jolt(-0.7))],
    [BUMPS[1], (k) => (k.blink(), k.jolt(-0.9))],
    [SETTLED, (k) => k.squash(1.4)],
  ],
  front(s, sec, w) {
    const { ctx } = s;
    // What a bump against the glass sounds like, for the eye.
    for (const [i, at] of BUMPS.entries()) {
      const u = (sec - at) / 0.35;
      if (u <= 0 || u >= 1) continue;
      s.fade(w * (1 - u), () =>
        s.strokes("#FFE9A6", 1.5, (c) => {
          const [x, y] = [37, i ? -5 : -14];
          for (const a of [-0.9, 0, 0.9]) {
            c.moveTo(x + Math.cos(a) * (4 + 6 * u), y + Math.sin(a) * (4 + 6 * u));
            c.lineTo(x + Math.cos(a) * (7 + 8 * u), y + Math.sin(a) * (7 + 8 * u));
          }
        }),
      );
    }
    let [x, y] = mothAt(sec);
    const sits = sec > SETTLED && sec < OFF;
    // It sits on a head that tilts: it goes round with it, about the neck.
    const on = s.roll * hump(sec, 2.3, SETTLED, OFF, OFF + 0.4);
    [x, y] = [x * Math.cos(on) - (y - 8) * Math.sin(on), 8 + x * Math.sin(on) + (y - 8) * Math.cos(on)];
    // Sitting, it opens and folds its wings slowly.
    const flap = sits ? 0.62 + 0.3 * Math.sin((sec - SETTLED) * 3.6) : 0.3 + 0.7 * Math.abs(Math.sin(sec * 27));
    s.fade(w * clamp(sec * 5, 0, 1) * (1 - seg(sec, 6, 6.3)), () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(sits ? 0.34 : 0.3 * Math.sin(sec * 7));
      for (const k of [-1, 1]) {
        ctx.save();
        ctx.scale(k * flap, 1);
        s.fill(MOTH_WING, "#EBD3AE");
        s.model("moth", 4, 0, 8, "#7A4A3A", 0.8, 0.5);
        s.dot(5.6, -2.8, 1.3, 1.3, "#A8683F");
        s.dot(4.2, 2.8, 0.9, 0.9, "#A8683F");
        ctx.restore();
      }
      s.dot(0, 0.2, 1.3, 3.6, "#8A5A42");
      s.strokes("#8A5A42", 0.7, (c) => {
        for (const k of [-1, 1]) {
          c.moveTo(k * 0.5, -3);
          c.quadraticCurveTo(k * 1.4, -5.6, k * 3, -6.4);
        }
      });
      ctx.restore();
    });
  },
};

// ── The nazar's: a swing ────────────────────────────────────────────────────

/** The point its cord hangs from, and how far below it the feet are; how far above those the loop is. */
export const HOOK_Y = -84;
export const REACH = 48 - HOOK_Y;
export const LOOP = 110.6;
/** How far it is lifted off the ground. */
export const HOIST = 7;

/** The angle it hangs at: it is pushed off, and swings itself out. */
export function swingAt(sec: number): number {
  const u = clamp((sec - 1) / 3.3, 0, 1);
  return 0.235 * Math.sin((sec - 1) * 5.3) * Math.sin(Math.PI * Math.min(1, u * 1.35 + 0.02) ** 0.8) * (sec > 1 && sec < 4.3 ? 1 : 0);
}

/** Somebody hangs the bead up where it belongs, and it makes the most of it. */
const swing: Trick = {
  name: "swing",
  dur: 5.2,
  look(to, sec) {
    const w = hump(sec, 0.9, 1.3, 3.9, 4.3);
    const a = swingAt(sec);
    // Up along the cord first, then to where it is going.
    to("gazeY", 0.9 * hump(sec, 0.1, 0.4, 0.9, 1.2));
    to("gazeX", clamp(-a * 5, -1, 1) * w);
    to("eye", 1 + 0.12 * hump(sec, 0.4, 0.7, 1, 1.3));
    to("happy", hump(sec, 1.9, 2.2, 3.5, 3.9));
    to("blush", hump(sec, 1.7, 2.2, 3.7, 4.3));
    // The beads fly out behind it.
    to("wingL", w * clamp(0.34 + 2.2 * a, 0, 1));
    to("wingR", w * clamp(0.34 - 2.2 * a, 0, 1));
  },
  move(m, sec) {
    const a = swingAt(sec);
    const up = hump(sec, 0.55, 0.95, 4.35, 4.75);
    // Round the hook, not round its own feet.
    m.lean = a;
    m.x = -REACH * Math.sin(a);
    m.lift = REACH * (1 - Math.cos(a)) + HOIST * up;
  },
  beats: [[0.55, (k) => k.squash(-2)], [4.75, (k) => (k.squash(6), k.ruffle(3))], [4.95, (k) => k.blink()]],
  back(s, sec, w) {
    // A cord comes down for it, and goes up again without it.
    const down = hump(sec, 0, 0.5, 4.75, 5.15);
    const a = swingAt(sec);
    const up = hump(sec, 0.55, 0.95, 4.35, 4.75);
    const top = 48 - HOIST * up - REACH + (REACH - LOOP) * Math.cos(a);
    s.fade(w, () => {
      s.strokes("#D9B26A", 2, (c) => {
        c.moveTo(0, HOOK_Y - 12);
        c.lineTo(-(REACH - LOOP) * Math.sin(a), lerp(HOOK_Y - 12, top, down));
      });
      s.dot(-(REACH - LOOP) * Math.sin(a), lerp(HOOK_Y - 12, top, down), 2.3, 2.3, "#F4C660");
    });
  },
};

// ── The cactus's: rain, twice ───────────────────────────────────────────────

/** When the first drop lands on its head, and when the second is swallowed. */
export const PLOP = 0.72;
export const GULP = 2.72;

/** A drop of water, its middle at x, y, `r` wide. */
export function drop(s: Stage, x: number, y: number, r: number): void {
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.9);
  ctx.bezierCurveTo(x + r * 0.3, y - r * 0.9, x + r, y - r * 0.4, x + r, y + r * 0.25);
  ctx.arc(x, y + r * 0.25, r, 0, Math.PI);
  ctx.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.3, y - r * 0.9, x, y - r * 1.9);
  ctx.fillStyle = "#58B4F4";
  ctx.fill();
  s.dot(x - r * 0.36, y + r * 0.1, r * 0.24, r * 0.4, "#FFFFFFcc", 0.3);
}

/** It has waited a long time for this: a drop on the head, one down the throat, and it blooms. */
const drink: Trick = {
  name: "drink",
  dur: 5.4,
  look(to, sec) {
    const waits = hump(sec, 1.15, 1.6, GULP - 0.12, GULP);
    to("eye", 1 + 0.16 * hump(sec, PLOP, PLOP + 0.08, 1.1, 1.4) + 0.08 * waits);
    to("gazeY", 0.95 * hump(sec, PLOP + 0.25, PLOP + 0.55, GULP - 0.1, GULP + 0.1));
    to("nod", 3 * hump(sec, PLOP - 0.02, PLOP + 0.06, PLOP + 0.14, PLOP + 0.4) - 5 * waits);
    to("open", lerp(1, 0.05, hump(sec, GULP - 0.02, GULP + 0.06, GULP + 0.3, GULP + 0.5)));
    to("happy", hump(sec, 3.25, 3.5, 4.8, 5.3));
    to("blush", hump(sec, 3.2, 3.6, 4.8, 5.3));
    to("wingL", 0.75 * hump(sec, 3.3, 3.55, 4.5, 5));
    to("wingR", 0.75 * hump(sec, 3.3, 3.55, 4.5, 5));
    to("puff", 0.6 * hump(sec, PLOP, PLOP + 0.05, PLOP + 0.2, PLOP + 0.6));
  },
  move(m, sec) {
    m.mouth = 0.85 * hump(sec, 1.5, 1.9, GULP - 0.02, GULP + 0.06);
    // It drinks itself round, and the flower opens as far as it goes.
    m.tall = -0.05 * hump(sec, GULP + 0.05, GULP + 0.4, 3.6, 4.6) + 0.02 * hump(sec, 1.5, 1.9, GULP - 0.1, GULP);
    m.own = 0.5 * hump(sec, GULP + 0.45, 3.5, 4.9, 5.4);
    m.lean = 0.05 * hump(sec, 3.3, 3.6, 4.6, 5) * Math.sin(sec * 7);
  },
  beats: [[PLOP, (k) => (k.squash(4), k.blink())], [GULP + 0.12, (k) => k.squash(5)], [3.35, (k) => k.hop(5, 0.32)]],
  front(s, sec, w) {
    const falls = (from: number, at: number, x: number, y: number) => {
      const u = (sec - from) / (at - from);
      if (u > 0 && u < 1) s.fade(w * Math.min(1, u * 5), () => drop(s, x, lerp(-92, y, u * u), 3.2));
    };
    falls(PLOP - 0.55, PLOP, -9, -46);
    falls(GULP - 0.6, GULP, 0, 0);
    puffs(s, -9, -46, sec - PLOP, 0.5, "#58B4F4", -Math.PI / 2, 2.6);
    // What the flower thinks of it.
    const joy = sec - 3.3;
    if (joy > 0 && joy < 1.4) {
      s.fade(w * Math.sin((joy / 1.4) * Math.PI), () => {
        for (let i = 0; i < 5; i++) {
          const a = -2.7 + i * 0.56;
          const far = 17 + 9 * joy;
          const [x, y] = [9 + Math.cos(a) * far, -48 + Math.sin(a) * far * 0.8];
          const r = 2.2 + 0.7 * Math.sin(sec * 9 + i * 2);
          glint(s, x, y, r * 1.5, "#F2B62E");
        }
      });
    }
  },
};

// ── The mushroom's: lights out ──────────────────────────────────────────────

/** When the cap slips, and when it is pushed up again. */
const SLIP = 0.72;
const PUSH = 2.5;

/** The cap comes down over its eyes. Once it has found the brim, the light comes back, and a cloud of spores with it. */
const slip: Trick = {
  name: "slip",
  dur: 4.9,
  look(to, sec) {
    const dark = hump(sec, SLIP, SLIP + 0.12, PUSH - 0.05, PUSH + 0.05);
    const back = hump(sec, PUSH, PUSH + 0.15, 4.4, 4.8);
    // Something is moving up there.
    to("gazeY", 0.9 * hump(sec, 0.1, 0.35, SLIP, SLIP + 0.05) - 0.35 * hump(sec, 3.6, 3.9, 4.4, 4.7));
    // First one hand looks for the brim, then the other; both of them push.
    const grope = hump(sec, 1, 1.25, 1.95, 2.1);
    const push = hump(sec, 2.05, 2.3, PUSH + 0.35, PUSH + 0.7);
    to("wingL", grope * (0.5 + 0.34 * Math.sin(sec * 8)) + 1.16 * push);
    to("wingR", grope * (0.5 - 0.34 * Math.sin(sec * 8)) + 1.16 * push);
    to("open", lerp(1, 0.1, dark));
    to("eye", 1 + 0.15 * hump(sec, PUSH, PUSH + 0.12, 3.3, 3.6));
    if (sec > PUSH) to("gazeX", 0.8 * Math.sin((sec - PUSH) * 5) * hump(sec, PUSH + 0.1, PUSH + 0.3, 3.4, 3.7));
    to("blush", back * hump(sec, 3.4, 3.7, 4.4, 4.8));
    to("tilt", 0.1 * hump(sec, 3.5, 3.8, 4.4, 4.8));
    to("happy", 0.9 * hump(sec, 3.75, 3.95, 4.4, 4.7));
  },
  move(m, sec) {
    const fell = seg(sec, SLIP - 0.14, SLIP);
    const rose = seg(sec, PUSH - 0.16, PUSH + 0.06);
    // Down all at once; up past its place, and settled.
    m.own = fell * fell * (1 - rose) - 0.24 * hump(sec, PUSH - 0.04, PUSH + 0.06, PUSH + 0.16, PUSH + 0.6);
    // Who turned off the light?
    m.turn = 0.55 * Math.sin((sec - 0.95) * 4.6) * hump(sec, 0.95, 1.15, 1.8, 2);
    m.mouth = 0.34 * hump(sec, SLIP + 0.06, SLIP + 0.16, 1.9, 2.1);
    m.tall = 0.03 * hump(sec, 2.2, PUSH, PUSH + 0.1, PUSH + 0.4);
  },
  beats: [[SLIP, (k) => (k.squash(3), k.ruffle(4))], [PUSH + 0.02, (k) => k.squash(-2.6)], [3.55, (k) => k.blink()]],
  front(s, sec, w) {
    const age = sec - PUSH;
    if (age <= 0 || age > 2.3) return;
    const u = age / 2.3;
    const out = 1 - (1 - u) ** 3;
    // Out from under the brim, to both sides: a puff first, then every spore for itself.
    const cloud = clamp(age / 0.8, 0, 1);
    s.fade(0.5 * w * Math.min(1, age * 14) * (1 - cloud), () => {
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1;
        const a = 0.5 - 0.26 * i;
        const far = (7 + 17 * ((i * 0.43) % 1)) * (1 - (1 - cloud) ** 3);
        const r = 3.4 + 4.4 * cloud;
        s.dot(side * (34 + Math.cos(a) * far), -11 + Math.sin(a) * far, r, r * 0.9, "#F3CF7E");
      }
    });
    s.fade(w * Math.min(1, age * 9) * (1 - u) ** 0.7, () => {
      for (let i = 0; i < 28; i++) {
        const side = i % 2 ? 1 : -1;
        const a = 0.6 - 1.6 * ((i * 0.618) % 1);
        const far = (6 + 29 * ((i * 0.37) % 1)) * out;
        const x = side * (32 + Math.cos(a) * far * 0.8) + 2.6 * Math.sin(age * 3 + i);
        const y = -11 + Math.sin(a) * far - 17 * u * u;
        const r = 1.3 + 1.2 * ((i * 0.71) % 1);
        s.dot(x, y, r, r, i % 3 ? "#F2BE4A" : "#DE8A2C");
      }
    });
  },
};

/** What every mascot does now and then. */
export const EVERYONE: readonly Trick[] = [stretch, sneeze, firefly];

/** What only one does. */
// ── The tea glass's: the pour ───────────────────────────────────────────────

/** Filled from high up, in the thin stream of a tea garden, and not a drop beside it; then one proud clink of the spoon. */
const pour: Trick = {
  name: "pour",
  dur: 4.3,
  look(to, sec) {
    const up = hump(sec, 0.2, 0.6, 2.7, 3.1);
    to("gazeY", 0.95 * up);
    to("nod", -2.4 * up);
    to("eye", 1 + 0.12 * up);
    to("tuft", 0.7 * up);
    to("happy", hump(sec, 3.1, 3.4, 3.9, 4.25));
    to("blush", 0.7 * hump(sec, 2.6, 3.2, 3.9, 4.25));
  },
  move(m, sec) {
    // It fills to the brim, and what was too much is gone again by the end.
    m.own = hump(sec, 0.8, 2.6, 3.4, 4.25);
    m.tall = 0.02 * hump(sec, 0.3, 0.7, 2.7, 3.1);
  },
  beats: [[0.78, (k) => k.squash(1.4)], [2.78, (k) => k.squash(-1.4)], [3.2, (k) => k.flick(1, 10)], [3.3, (k) => k.blink()]],
  front(s, sec, w) {
    const head = seg(sec, 0.55, 0.8);
    const tail = seg(sec, 2.5, 2.75);
    if (head <= 0 || tail >= 1) return;
    const { ctx } = s;
    // Where it meets the tea, and where it comes from: above the window's edge.
    const to = teaLine(s) + s.headDy;
    const [y0, y1] = [lerp(-84, to, tail), lerp(-84, to, head)];
    const at = (y: number) => 5.6 * ((to - y) / (to + 84)) ** 2 + 0.5 * Math.sin(sec * 9 + y * 0.12);
    s.fade(w, () => {
      // Out of thin air: it is not there yet where the window ends.
      for (const [id, color, width] of [["dark", "#C9431A", 2.6], ["light", "#F5892F", 1.4]] as const) {
        const thin = s.grad(`pour/${id}`, (c) => {
          const g = c.createLinearGradient(0, -80, 0, -62);
          g.addColorStop(0, `${color}00`);
          g.addColorStop(1, `${color}ff`);
          return g;
        });
        ctx.beginPath();
        ctx.moveTo(at(y0), y0);
        for (let i = 1; i <= 8; i++) {
          const y = lerp(y0, y1, i / 8);
          ctx.lineTo(at(y), y);
        }
        ctx.strokeStyle = thin;
        ctx.lineWidth = width;
        ctx.stroke();
      }
      // Where it falls in: rings on the tea, and a drop or two that leap.
      if (head >= 1 && tail <= 0) {
        for (let i = 0; i < 2; i++) {
          const u = (sec * 1.7 + i * 0.5) % 1;
          ctx.globalAlpha *= 1 - u;
          s.strokes("#FFD9A8", 0.8, (c) => c.ellipse(0, to + 0.4, 2 + 9 * u, 0.6 + 1.6 * u, 0, 0, TAU));
          ctx.globalAlpha /= 1 - u;
          const hop = (sec * 2.3 + i * 0.37) % 1;
          s.dot((i ? 4.4 : -3.6) * hop, to - 6 * hop * (1 - hop) * 4 * 0.5, 0.9, 0.9, "#F5892F");
        }
      }
    });
  },
};

// ── The stag's: the leaf ────────────────────────────────────────────────────

const LEAF_FORM = shape([0, -5.4, 1], [3.4, -2.4], [3.8, 1.6], [0.8, 5, 1], [-3, 2.4], [-3.6, -1.6]);
/** Where the leaf lies on the one antler and on the other, and how high it flies between them. */
export const [FROM, TO, HIGH] = [[-36, -55], [35, -54], -70] as const;

/** A leaf comes down on one of its antlers. A shake of its head, and it is caught on the other. */
const toss: Trick = {
  name: "toss",
  dur: 4.6,
  look(to, sec) {
    const sees = hump(sec, 0.7, 1.1, 1.9, 2.1);
    const after = hump(sec, 2.2, 2.5, 3.1, 3.3);
    to("gazeX", -0.75 * sees + 0.8 * after - 0.75 * hump(sec, 0.1, 0.5, 0.7, 1.1) + 0.6 * hump(sec, 3.9, 4.1, 4.3, 4.6));
    to("gazeY", 0.9 * (hump(sec, 0.1, 0.5, 1.9, 2.1) + after));
    to("eye", 1 + 0.1 * sees);
    to("tuft", 0.6 * hump(sec, 0.5, 0.8, 3, 3.3));
    to("happy", hump(sec, 3.15, 3.35, 3.8, 4.05));
    to("blush", 0.5 * hump(sec, 3.1, 3.4, 3.9, 4.2));
  },
  move(m, sec) {
    // Down on that side, and up with a jerk: the leaf goes its own way.
    m.roll = -0.17 * hump(sec, 1.55, 2.02, 2.06, 2.2) + 0.2 * hump(sec, 2.04, 2.22, 2.4, 2.9) + 0.05 * swings(sec, 2.9, 2.4, 0.5);
    m.tall = -0.03 * hump(sec, 1.6, 2, 2.04, 2.14) + 0.03 * hump(sec, 2.06, 2.2, 2.5, 2.9) + 0.025 * hump(sec, 3.1, 3.3, 3.9, 4.2);
    m.wag = 0.16 * Math.sin((sec - 3.2) * TAU * 2.4) * hump(sec, 3.15, 3.3, 3.8, 4);
  },
  beats: [[1.02, (k) => k.flick(-1, 7)], [2.08, (k) => k.squash(-2.4)], [3.02, (k) => (k.flick(1, 8), k.squash(1.6))], [3.3, (k) => k.blink()]],
  front(s, sec, w) {
    const { ctx } = s;
    // It comes down, lies there, flies, lies again, and slips off.
    let [x, y, turn, a] = [0, 0, 0, 1];
    if (sec < 1) {
      const u = sec;
      x = FROM[0] + 10 * (1 - u) + 6 * Math.sin(u * 9);
      y = lerp(-80, FROM[1], u * u * (3 - 2 * u));
      turn = 0.9 * Math.sin(u * 9 + 1);
      a = seg(sec, 0.05, 0.3);
    } else if (sec < 2.1) {
      [x, y, turn] = [FROM[0] + 0.3 * Math.sin(sec * 3), FROM[1], -0.3];
    } else if (sec < 3) {
      const u = (sec - 2.1) / 0.9;
      x = lerp(FROM[0], TO[0], u);
      y = lerp(FROM[1], TO[1], u) + (HIGH - (FROM[1] + TO[1]) / 2) * 4 * u * (1 - u);
      turn = -0.3 + 7.4 * u;
    } else if (sec < 3.9) {
      [x, y, turn] = [TO[0], TO[1], 0.5];
    } else {
      const u = (sec - 3.9) / 0.7;
      x = TO[0] + 12 * u + 4 * Math.sin(u * 7);
      y = lerp(TO[1], -22, u * u);
      turn = 0.5 + 2.4 * u;
      a = 1 - seg(u, 0.5, 1);
    }
    s.fade(w * a, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      s.fill(LEAF_FORM, s.down2("toss/leaf", -5, 5, "#F2B33A", "#D9641E"));
      s.fade(s.d1, () => s.strokes("#9A4A12", 0.7, (c) => {
        c.moveTo(0, -4.6);
        c.lineTo(0.4, 6.6);
      }));
      ctx.restore();
    });
  },
};

// ── The paper boat's: boat, hat, dart, boat ─────────────────────────────────

/** Three folds in as many seconds, each through the flat and each landing with a small bounce: a hat, a dart, and a boat again. */
const refold: Trick = {
  name: "refold",
  dur: 4.3,
  look(to, sec) {
    to("eye", 1 + 0.07 * (hump(sec, 1, 1.1, 1.3, 1.5) + hump(sec, 2, 2.1, 2.3, 2.5)));
    to("gazeY", 0.4 * hump(sec, 0.1, 0.3, 0.45, 0.6));
    to("happy", hump(sec, 3.3, 3.5, 3.9, 4.2));
    to("blush", 0.6 * hump(sec, 3.2, 3.5, 3.9, 4.2));
  },
  move(m, sec) {
    const fold = (from: number): number => {
      const u = seg(sec, from, from + 0.56);
      return u * u * (3 - 2 * u);
    };
    m.own = (fold(0.5) + fold(1.5) + fold(2.5)) / 3;
    // The dart points to its right, so its face goes to its tail.
    m.turn = -0.5 * hump(sec, 1.72, 1.86, 2.66, 2.8);
    // A breath before each fold.
    m.tall = 0.03 * (hump(sec, 0.2, 0.4, 0.5, 0.6) + hump(sec, 1.2, 1.4, 1.5, 1.6) + hump(sec, 2.2, 2.4, 2.5, 2.6));
  },
  beats: [
    [1.06, (k) => (k.hop(3.4, 0.26), k.squash(1.6))], [2.06, (k) => (k.hop(3.4, 0.26), k.squash(1.6))], [3.06, (k) => (k.hop(4.4, 0.3), k.squash(2.2))],
    [3.4, (k) => k.blink()],
  ],
};

// ── The stork's: the twig on its bill ───────────────────────────────────────

const TWIG_FORM = shape([-11, 0.4, 1], [0, -1.6], [11, 0.2, 1], [0, 1]);

/** It picks up a twig, tosses it, catches it by the middle on its bill, and keeps it level there for as long as it can keep a straight face. */
const balance: Trick = {
  name: "balance",
  dur: 5.2,
  look(to, sec) {
    to("gazeY", -0.6 * hump(sec, 0.1, 0.4, 0.8, 1.1) + 0.9 * hump(sec, 1.5, 1.7, 2.4, 2.6));
    to("eye", 1 + 0.1 * hump(sec, 1.5, 1.7, 2.3, 2.5));
    to("wingL", 0.3 * hump(sec, 2.4, 2.7, 3.9, 4.2));
    to("wingR", 0.3 * hump(sec, 2.4, 2.7, 3.9, 4.2));
    to("happy", hump(sec, 4.4, 4.6, 4.9, 5.15));
    to("blush", 0.6 * hump(sec, 4.3, 4.6, 4.9, 5.2));
  },
  move(m, sec) {
    // Down for it, up with it, a flick of the head, and back under it as it comes down.
    m.own = -hump(sec, 0.2, 0.8, 0.95, 1.5) + hump(sec, 1.56, 1.72, 4.1, 4.5);
    m.other = -hump(sec, 0.86, 0.94, 1.6, 1.66) - hump(sec, 2.42, 2.46, 4.2, 4.3);
    m.lean = 0.02 * Math.sin((sec - 2.5) * 5.2) * hump(sec, 2.5, 2.7, 3.9, 4.1);
  },
  beats: [[0.9, (k) => k.squash(0.8)], [1.6, (k) => k.squash(-1.6)], [2.44, (k) => k.squash(1.4)], [4.4, (k) => k.blink()]],
  front(s, sec, w) {
    // In the air between the flick and the catch; and once more as it lets it slip off.
    const { ctx } = s;
    let [x, y, turn, a] = [0, 0, 0, 0];
    const [bx, by] = [3.4 + s.aside, -86 + s.headDy + 15 + 2];
    if (sec > 1.63 && sec < 2.44) {
      const u = (sec - 1.63) / 0.81;
      [x, y, turn, a] = [bx - 6 * (1 - u), by + 30 - 30 * u - 46 * u * (1 - u), 7.4 * (1 - u) * (1 - u), 1];
    } else if (sec > 4.26) {
      const u = (sec - 4.26) / 0.7;
      [x, y, turn, a] = [bx + 20 * u, by + 40 + 76 * u * u, 2.6 * u, 1 - Math.max(0, (u - 0.6) / 0.4)];
    }
    if (a <= 0) return;
    s.fade(w * a, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      s.fill(TWIG_FORM, "#6E4D2A");
      s.fade(s.d1, () => s.strokes("#A57A48", 1, (c) => {
        c.moveTo(-10, -0.2);
        c.quadraticCurveTo(0, -1.8, 10, -0.4);
      }));
      ctx.restore();
    });
  },
};

// ── The goldfish's: through a ring of bubbles ───────────────────────────────

/** Where the ring hangs over the bowl, and how wide it is. */
export const [RING_Y, RING_RX, RING_RY] = [-47, 15, 4.4] as const;

/** One half of the ring: the far side behind the fish, the near side before it. */
function bubbleRing(s: Stage, sec: number, w: number, near: boolean): void {
  // They come up out of the water one by one, hang in a ring, and burst as it goes through.
  const burst = seg(sec, 2.52, 2.8);
  if (sec < 0.5 || burst >= 1) return;
  s.fade(w * s.d1, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.3;
      if (Math.sin(a) > 0 !== near) continue;
      const u = seg(sec, 0.5 + 0.09 * i, 1.5 + 0.09 * i);
      if (u <= 0) continue;
      const rise = u * u * (3 - 2 * u);
      const [x, y] = [lerp(4 * Math.cos(a), RING_RX * Math.cos(a), rise), lerp(-10, RING_Y + RING_RY * Math.sin(a), rise) + 0.8 * Math.sin(sec * 3 + i)];
      const r = (near ? 2.6 : 2.1) * (0.6 + 0.4 * rise) * (1 + 0.9 * burst);
      s.fade(1 - burst, () => {
        s.strokes("#DFF8F6", 0.9, (c) => c.ellipse(x, y, r, r, 0, 0, TAU));
        s.dot(x - 0.3 * r, y - 0.3 * r, 0.3 * r, 0.3 * r, "#FFFFFF");
      });
    }
  });
}

/** It blows a ring of bubbles up out of its bowl, takes a run from the bottom, and goes through the middle of it. */
const leap: Trick = {
  name: "leap",
  dur: 4.4,
  look(to, sec) {
    to("gazeY", 0.9 * hump(sec, 0.6, 0.9, 2.1, 2.3));
    to("eye", 1 + 0.1 * hump(sec, 1.6, 1.9, 2.6, 2.9));
    to("happy", hump(sec, 3.2, 3.4, 3.9, 4.3));
    to("blush", 0.7 * hump(sec, 3.1, 3.4, 3.9, 4.3));
  },
  move(m, sec) {
    m.mouth = 0.7 * (hump(sec, 0.4, 0.5, 0.6, 0.7) + hump(sec, 0.8, 0.9, 1, 1.1) + hump(sec, 1.2, 1.3, 1.4, 1.5));
    // Down first, then up: right out of its bowl.
    const air = seg(sec, 2.2, 3.06);
    m.lift = -1.6 * hump(sec, 1.7, 2.1, 2.2, 2.3) + 9.6 * 4 * air * (1 - air);
    m.wag = 0.34 * Math.sin(sec * 23) * hump(sec, 1.9, 2.05, 2.3, 2.5);
  },
  beats: [[2.22, (k) => k.squash(-1.6)], [3.06, (k) => k.squash(2.6)], [3.5, (k) => k.blink()]],
  back: (s, sec, w) => bubbleRing(s, sec, w, false),
  front: (s, sec, w) => bubbleRing(s, sec, w, true),
};

// ── The tortoise's: a top ───────────────────────────────────────────────────

/** Everything in, and round it goes on its shell like a top: slowly, fast, slowly. It comes out and the room is still going round. */
const top: Trick = {
  name: "top",
  dur: 5.2,
  look(to, sec) {
    const giddy = hump(sec, 3.9, 4.1, 4.6, 5);
    to("gazeX", 0.8 * Math.sin((sec - 3.9) * 7.4) * giddy);
    to("gazeY", 0.3 * Math.cos((sec - 3.9) * 7.4) * giddy);
    to("eye", 1 + 0.1 * giddy);
    to("happy", hump(sec, 4.9, 5, 5.1, 5.2));
  },
  move(m, sec) {
    m.own = hump(sec, 0.2, 0.5, 3.4, 4);
    // Six times round in all; where the seams of its shell are is all that tells.
    const u = seg(sec, 0.7, 3.5);
    m.other = (6 * u * u * (3 - 2 * u)) % 1;
    const fast = hump(sec, 0.9, 1.5, 2.7, 3.4);
    m.lean = 0.05 * Math.sin(sec * 8.6) * fast;
    m.x = 2.4 * Math.sin(sec * 8.6 + 1.4) * fast;
    m.roll = 0.13 * Math.sin((sec - 3.9) * 7.4) * hump(sec, 3.9, 4.1, 4.5, 5);
  },
  beats: [[0.5, (k) => k.squash(2)], [4, (k) => (k.squash(-1.2), k.blink())], [4.7, (k) => k.blink()]],
  back(s, sec) {
    // The dust it raises.
    for (const [at, x, aim] of [[1.3, -40, Math.PI * 1.1], [1.9, 30, -0.1], [2.5, -40, Math.PI * 1.1]] as const) puffs(s, x, 46, sec - at, 0.6, "#C9BFA4", aim, 1);
  },
};

// ── The squirrel's: three acorns ────────────────────────────────────────────

/** Three acorns go round in the air over its hands; then one after the other they are in its cheeks, and it stands there with all three. */
const acorns: Trick = {
  name: "acorns",
  dur: 5.2,
  look(to, sec) {
    const juggles = hump(sec, 0.3, 0.6, 2.9, 3.4);
    to("gazeY", 0.7 * juggles);
    to("gazeX", 0.5 * Math.sin(sec * 7) * juggles);
    to("wingL", 0.34 * juggles + 0.1 * Math.sin(sec * 14) * juggles);
    to("wingR", 0.34 * juggles - 0.1 * Math.sin(sec * 14) * juggles);
    to("eye", 1 + 0.06 * juggles);
    to("happy", hump(sec, 4.2, 4.35, 4.8, 5.1));
    to("blush", 0.6 * hump(sec, 3.6, 4, 4.8, 5.1));
  },
  move(m, sec) {
    // One into its mouth, and another, and the third: its cheeks grow by each. Then all of it goes down.
    m.own = (hump(sec, 2.86, 2.96, 9, 9) + hump(sec, 3.16, 3.26, 9, 9) + hump(sec, 3.46, 3.56, 9, 9)) / 3 * (1 - hump(sec, 4.5, 4.7, 9, 9));
    m.mouth = 0.6 * (hump(sec, 2.78, 2.86, 2.9, 2.98) + hump(sec, 3.08, 3.16, 3.2, 3.28) + hump(sec, 3.38, 3.46, 3.5, 3.58));
    m.tall = 0.02 * hump(sec, 0.3, 0.6, 2.9, 3.4);
  },
  beats: [[2.94, (k) => k.squash(1)], [3.24, (k) => k.squash(1)], [3.54, (k) => k.squash(1.4)], [4.6, (k) => (k.squash(2), k.blink())]],
  front(s, sec, w) {
    s.fade(w, () => {
      for (let i = 0; i < 3; i++) {
        // Its turn to be caught.
        const caught = 2.8 + 0.3 * i;
        if (sec < 0.25 || sec > caught + 0.14) continue;
        const u = ((sec * 0.9 + i / 3) % 1 + 1) % 1;
        // Round a lying eight over its hands.
        let [x, y] = [19 * Math.sin(u * TAU), 34 - 16 * Math.abs(Math.cos(u * TAU))];
        const into = seg(sec, caught - 0.2, caught + 0.1);
        [x, y] = [lerp(x, 0, into), lerp(y, 6 + s.headDy, into)];
        s.fade(Math.min(1, (sec - 0.25) / 0.2) * (1 - seg(sec, caught + 0.04, caught + 0.14)), () => acorn(s, x + s.aside, y, 1 - 0.3 * into, u * 9));
      }
    });
  },
};

// ── The phoenix's: down to the egg, and up again ────────────────────────────

/** It burns right down to an egg of ash, lies there for a breath, and comes out of it in other colours; then in its own again, brighter than before. */
const rebirth: Trick = {
  name: "rebirth",
  dur: 5.6,
  look(to, sec) {
    to("open", 1 - 0.95 * hump(sec, 0.3, 0.9, 2.3, 2.6));
    to("tuft", 0.9 * hump(sec, 2.5, 2.7, 4.4, 5));
    to("wingL", 0.5 * hump(sec, 2.5, 2.8, 3.6, 4.4));
    to("wingR", 0.5 * hump(sec, 2.5, 2.8, 3.6, 4.4));
    to("eye", 1 + 0.1 * hump(sec, 2.5, 2.7, 3.2, 3.6));
    to("happy", hump(sec, 4.7, 4.9, 5.3, 5.55));
    to("blush", 0.6 * hump(sec, 4.4, 4.8, 5.3, 5.55));
  },
  move(m, sec) {
    // Dimmer and dimmer, and in; a breath; out, and bright; other colours, and its own.
    m.other = hump(sec, 0.5, 1.3, 2.3, 2.7) - hump(sec, 2.9, 3.3, 3.9, 4.5);
    m.own = -0.8 * hump(sec, 0.2, 1, 1.4, 1.6) + hump(sec, 2.4, 2.7, 4.6, 5.4);
    m.lift = 5 * hump(sec, 2.5, 2.9, 3.9, 4.6);
    m.tall = -0.04 * hump(sec, 0.5, 1.3, 2.3, 2.5) + 0.03 * hump(sec, 2.5, 2.8, 3.9, 4.6);
  },
  beats: [[1.34, (k) => k.squash(1.6)], [2.5, (k) => (k.squash(-3), k.ruffle(6))], [4.7, (k) => k.blink()]],
};

// ── The lokum's: over its four faces ────────────────────────────────────────

/** When each of its faces meets the floor: four to its side, four back. Faster and faster there, slower and slower home. */
const FACES = [[0.62, 1.06], [1.1, 1.42], [1.46, 1.74], [1.78, 2.04], [2.62, 2.9], [2.94, 3.24], [3.28, 3.62], [3.68, 4.08]] as const;
const LAST_FACE = FACES[7][1];

/** It tips over on its lower edge, rolls over its four faces to the side and back, and stands the right way up again, dizzy and proud. */
const dice: Trick = {
  name: "dice",
  dur: 5.6,
  look(to, sec) {
    const rolls = hump(sec, 0.5, 0.7, LAST_FACE - 0.2, LAST_FACE);
    const giddy = hump(sec, LAST_FACE, LAST_FACE + 0.15, 4.8, 5.1);
    to("gazeX", 0.7 * hump(sec, 0.1, 0.3, 0.5, 0.7) + 0.8 * Math.sin((sec - LAST_FACE) * 7.4) * giddy);
    to("gazeY", 0.3 * Math.cos((sec - LAST_FACE) * 7.4) * giddy);
    to("eye", 1 + 0.12 * rolls + 0.08 * giddy);
    to("wingL", 0.55 * rolls);
    to("wingR", 0.55 * rolls);
    to("happy", hump(sec, 5, 5.15, 5.45, 5.6));
    to("blush", 0.7 * hump(sec, 4.7, 5, 5.4, 5.6));
  },
  move(m, sec) {
    // A quarter of a turn to each face: slowly over the edge, and down on the next one all at once.
    let quarters = 0;
    FACES.forEach(([from, to], i) => (quarters += (i < 4 ? 1 : -1) * seg(sec, from, to) ** 2.2));
    m.own = -quarters / 4;
    m.x = 3.6 * quarters;
    // Back on the edge it will not go over, before it goes; and what is left of it all when it stands again.
    m.lean = -0.07 * hump(sec, 0.2, 0.45, 0.55, 0.7) + 0.06 * swings(sec, LAST_FACE, 2.1, 1.3);
    m.roll = 0.1 * Math.sin((sec - LAST_FACE) * 7.4) * hump(sec, LAST_FACE, LAST_FACE + 0.15, 4.7, 5.1);
    m.mouth = 0.5 * hump(sec, 0.9, 1.1, 1.9, 2.1);
  },
  beats: [
    ...FACES.map(([, at], i) => [at, (k: Kicks) => (k.squash(1.5 + 0.25 * (i % 4)), k.ruffle(2))] as const),
    [2.2, (k) => k.blink()], [LAST_FACE + 0.1, (k) => k.jolt(1.2)], [5, (k) => k.blink()],
  ],
  back(s, sec) {
    for (const [, at] of FACES) puffs(s, s.aside, 49, sec - at, 0.5, "#FFF3F8", -Math.PI / 2, 2.6);
  },
};

// ── The balloon's: the sun comes up in it ───────────────────────────────────

/** Its burner roars and it goes up; the sun comes up in its silk, from the first red to gold; it turns once round with all its stripes, comes down, and bows with its basket. */
const sunrise: Trick = {
  name: "sunrise",
  dur: 6.8,
  look(to, sec) {
    to("gazeY", 0.8 * hump(sec, 0.1, 0.5, 1.6, 2.2) - 0.7 * hump(sec, 5.3, 5.7, 6.1, 6.5));
    to("eye", 1 + 0.12 * hump(sec, 0.3, 0.8, 2, 2.4));
    to("open", 1 - 0.8 * hump(sec, 2.6, 3, 4, 4.4));
    to("happy", hump(sec, 2.4, 2.9, 4.3, 4.8) + hump(sec, 6.1, 6.3, 6.6, 6.8));
    to("nod", 2.6 * hump(sec, 5.4, 5.8, 6.1, 6.5));
    to("blush", 0.6 * hump(sec, 3, 3.6, 5, 5.6));
  },
  move(m, sec) {
    // Red while it climbs, gold once it is up, and it keeps the gold until it is down.
    m.own = -(0.45 * hump(sec, 0.3, 1.2, 4.8, 5.6) + 0.55 * hump(sec, 1.6, 2.8, 4.6, 5.4));
    m.lift = 15 * hump(sec, 0.6, 2.4, 4.3, 5.5) ** 1.3;
    const round = seg(sec, 2.3, 4.5);
    m.turn = Math.PI * 2 * round * round * (3 - 2 * round);
    m.roll = 0.05 * Math.sin(sec * 2.1) * hump(sec, 0.6, 1.4, 4.6, 5.4);
    m.other = -hump(sec, 5.45, 5.85, 6.1, 6.55);
  },
  beats: [[0.32, (k) => k.jolt(0.8)], [1.6, (k) => k.blink()], [5.5, (k) => k.squash(0.8)], [6.6, (k) => k.blink()]],
};

// ── The simit's: spun like a coin ───────────────────────────────────────────

/** When it lies flat, and when it is up again. */
const FLAT = [3.7, 4.5] as const;

/** It spins on its rim like a coin, faster and lower and lower, lies flat for a moment, and springs up again. */
const spindle: Trick = {
  name: "spindle",
  dur: 6.2,
  look(to, sec) {
    const giddy = hump(sec, FLAT[1] + 0.3, FLAT[1] + 0.5, 5.4, 5.8);
    to("eye", 1 + 0.12 * hump(sec, 0.1, 0.3, 0.5, 0.7) + 0.08 * giddy);
    to("open", 1 - 0.85 * hump(sec, 0.7, 1.1, FLAT[0], FLAT[0] + 0.2));
    to("gazeX", 0.8 * Math.sin((sec - FLAT[1]) * 7) * giddy);
    to("gazeY", 0.9 * hump(sec, FLAT[0] + 0.1, FLAT[0] + 0.3, FLAT[1] - 0.2, FLAT[1]) + 0.3 * Math.cos((sec - FLAT[1]) * 7) * giddy);
    to("happy", hump(sec, 5.6, 5.8, 6.05, 6.2));
    to("wingL", 0.5 * hump(sec, 0.2, 0.45, 0.6, 0.8));
    to("wingR", 0.5 * hump(sec, 0.2, 0.45, 0.6, 0.8));
  },
  move(m, sec) {
    // It sets itself going, and comes down as a coin does: slowly at first, and at the end all at once.
    m.other = sec < FLAT[1] ? seg(sec, 0.6, FLAT[0]) ** 1.7 : 1 - seg(sec, FLAT[1], FLAT[1] + 0.28) ** 0.7;
    m.lift = 9 * hump(sec, FLAT[1], FLAT[1] + 0.22, FLAT[1] + 0.3, FLAT[1] + 0.6);
    m.roll = 0.1 * Math.sin((sec - FLAT[1]) * 7) * hump(sec, FLAT[1] + 0.5, FLAT[1] + 0.7, 5.3, 5.8);
    m.lean = -0.06 * hump(sec, 0.2, 0.4, 0.5, 0.65);
  },
  beats: [[FLAT[0], (k) => (k.squash(1.2), k.jolt(0.6))], [FLAT[1] + 0.55, (k) => k.squash(1.4)], [5.5, (k) => k.blink()]],
  back(s, sec) {
    puffs(s, s.aside, 49, sec - FLAT[0], 0.5, "#F6E4B2", -Math.PI / 2, 3);
  },
};

// ── The hedgehog's: a ball, and a loop ──────────────────────────────────────

/** It rolls up, rolls out to one side and back past where it lay, and home; comes out, shakes its spines straight, and the room goes round. */
const ball: Trick = {
  name: "ball",
  dur: 5.6,
  look(to, sec) {
    const giddy = hump(sec, 3.7, 3.9, 4.8, 5.3);
    to("gazeX", 0.8 * Math.sin((sec - 3.7) * 7.2) * giddy);
    to("gazeY", 0.3 * Math.cos((sec - 3.7) * 7.2) * giddy);
    to("eye", 1 + 0.1 * giddy);
    to("open", 1 - hump(sec, 3.98, 4.06, 4.4, 4.5));
    to("happy", hump(sec, 5.2, 5.35, 5.5, 5.6));
    to("blush", 0.6 * hump(sec, 4.6, 5, 5.4, 5.6));
  },
  move(m, sec) {
    m.own = hump(sec, 0.15, 0.4, 3.3, 3.75);
    // Slow to set off and slow to turn, as a ball is: its spines go round by as much as it goes along.
    const u = seg(sec, 0.6, 3.2);
    m.x = 19 * Math.sin(TAU * u * u * (3 - 2 * u));
    // Out, and it shakes them straight.
    m.other = -hump(sec, 3.95, 4.05, 4.4, 4.55);
    m.roll = 0.12 * Math.sin((sec - 3.7) * 7.2) * hump(sec, 4.5, 4.7, 5, 5.4);
    m.tall = 0.03 * hump(sec, 3.6, 3.8, 4.4, 4.7);
  },
  beats: [[0.38, (k) => k.squash(2.2)], [3.72, (k) => (k.squash(-2), k.blink())], [4.05, (k) => k.ruffle(7)], [4.9, (k) => k.blink()]],
  back(s, sec) {
    // The dust where it turns.
    for (const [at, x, aim] of [[1.3, 44, -0.2], [2.5, -44, Math.PI + 0.2]] as const) puffs(s, x, 47, sec - at, 0.55, "#C9BBA4", aim, 1);
  },
};

// ── The seal's: a ball ──────────────────────────────────────────────────────

/** Up goes the ball and onto its nose; it turns right round under it; over its back with it, off its tail, and into its flippers. */
const beachball: Trick = {
  name: "beachball",
  dur: 6.2,
  look(to, sec) {
    const under = hump(sec, 0.9, 1.25, 3.3, 3.6);
    to("gazeY", 0.85 * under + 0.6 * hump(sec, 3.5, 3.8, 4.6, 5));
    to("nod", -3.6 * under + 2.6 * hump(sec, 3.4, 3.5, 3.6, 3.8));
    to("eye", 1 + 0.08 * hump(sec, 0.7, 0.9, 1.3, 1.6) + 0.08 * hump(sec, 3.5, 3.7, 4.9, 5.1));
    to("gazeX", 0.6 * hump(sec, 3.7, 4, 4.3, 4.6));
    to("happy", hump(sec, 5.1, 5.3, 5.8, 6.1));
    to("blush", 0.7 * hump(sec, 5, 5.4, 5.8, 6.1));
  },
  move(m, sec) {
    // There it is; and away again at the end, behind its flippers.
    m.other = hump(sec, 0.15, 0.4, 5.6, 5.95);
    // Where it is on its way (`ballAt` in meadow.ts): up, on its nose, over, off its tail, home.
    m.own = 0.16 * seg(sec, 0.7, 1.2) + 0.39 * seg(sec, 3.25, 3.5) + 0.17 * seg(sec, 3.5, 4.15) + 0.28 * seg(sec, 4.15, 5.05);
    m.hold = 0.5 * (hump(sec, 0.1, 0.4, 0.7, 0.9) + hump(sec, 4.8, 5.05, 5.7, 6));
    // Right round, under its ball.
    const u = seg(sec, 1.5, 3.1);
    m.face = TAU * u * u * (3 - 2 * u);
    m.roll = 0.06 * Math.sin(sec * 6.4) * hump(sec, 1.25, 1.5, 3.1, 3.3);
    m.tall = -0.05 * hump(sec, 0.5, 0.68, 0.72, 0.8) + 0.04 * hump(sec, 0.7, 0.85, 1, 1.2) - 0.05 * hump(sec, 3.3, 3.45, 3.5, 3.6) + 0.04 * hump(sec, 3.5, 3.6, 3.8, 4);
    m.wag = 0.4 * hump(sec, 4.05, 4.15, 4.2, 4.4);
  },
  beats: [[0.72, (k) => k.squash(-1.8)], [1.2, (k) => k.squash(1.2)], [3.5, (k) => k.squash(-2)], [4.15, (k) => k.squash(1.6)], [5.05, (k) => (k.squash(2.4), k.blink())]],
};

// ── The bee's: honey ────────────────────────────────────────────────────────

/** How far its right arm is up with the dipper, and how far it is to the side, at `sec`. */
const honeyArm = (sec: number): number => 0.5 * hump(sec, 0.8, 1.2, 9, 9) + 0.56 * seg(sec, 1.5, 2.7) * (1 - seg(sec, 2.9, 3.2)) - 0.1 * seg(sec, 2.9, 3.2);
const honeyAside = (sec: number): number => 13 * hump(sec, 0.15, 0.6, 0.8, 1.4) + 9 * hump(sec, 0.9, 1.4, 1.5, 2.1) - 10 * hump(sec, 2, 2.7, 2.9, 3.5);

/** Off for its honey dipper, and back with it. It draws a thread of honey in a bow over its head, tastes what is left, and is in heaven. */
const honey: Trick = {
  name: "honey",
  dur: 6,
  look(to, sec) {
    to("wingR", honeyArm(sec) * (1 - seg(sec, 5.2, 5.6)));
    to("gazeX", 0.8 * hump(sec, 0.1, 0.3, 0.7, 1) + 0.5 * hump(sec, 1.4, 1.6, 2, 2.3) - 0.5 * hump(sec, 2.2, 2.5, 2.8, 3));
    to("gazeY", 0.8 * hump(sec, 1.5, 1.9, 2.7, 2.9));
    to("eye", 1 + 0.1 * hump(sec, 3.3, 3.45, 3.6, 3.8));
    const bliss = hump(sec, 3.7, 4, 5.2, 5.6);
    to("happy", bliss);
    to("blush", hump(sec, 3.4, 3.9, 5.3, 5.8));
    to("tuft", 0.6 * hump(sec, 1.5, 1.8, 2.7, 3) - 0.5 * bliss);
  },
  move(m, sec) {
    m.x = honeyAside(sec);
    // It has it as it turns back from where it fetched it; and puts it away at the end.
    m.other = hump(sec, 0.55, 0.7, 5.3, 5.7);
    m.face = -0.9 * hump(sec, 0.15, 0.45, 0.75, 1.1);
    m.touch = hump(sec, 2.95, 3.3, 3.7, 4);
    m.mouth = 0.5 * (hump(sec, 3.25, 3.35, 3.45, 3.55) + hump(sec, 3.55, 3.65, 3.72, 3.82));
    // In heaven: up, slowly, and round with its eyes shut.
    const bliss = hump(sec, 3.8, 4.3, 5.1, 5.6);
    m.lift = 7 * bliss;
    m.roll = 0.14 * Math.sin((sec - 3.8) * 3.1) * bliss;
    m.lean = 0.05 * Math.sin((sec - 3.8) * 3.1) * bliss;
    m.own = 0.5 * hump(sec, 0.15, 0.3, 0.7, 0.9) + 0.6 * bliss;
    m.wag = 0.3 * Math.sin((sec - 3.8) * 6.2) * bliss;
  },
  beats: [[0.72, (k) => k.squash(0.9)], [3.35, (k) => k.squash(0.8)], [3.9, (k) => k.blink()], [5.65, (k) => (k.squash(1.4), k.blink())]],
  front(s, sec, w) {
    // The thread: it begins where the dipper was when the honey began to run, hangs lower the older it is, and is gone by the time it tastes.
    const [from, to] = [1.5, Math.min(sec, 2.8)];
    const there = 1 - seg(sec, 3, 3.9);
    if (to <= from || there <= 0) return;
    const at = (t: number): [number, number] => {
      const [x, y] = dipperEnd(s, honeyArm(t));
      const age = sec - t;
      return [x + (honeyAside(t) - honeyAside(sec)) * w, y + 9 * age ** 1.5];
    };
    s.fade(w * there, () => {
      for (const [color, wide] of [["#C9781A", 2.2], ["#FFC44A", 1.1]] as const) {
        s.strokes(color, wide, (c) => {
          c.moveTo(...at(from));
          for (let i = 1; i <= 14; i++) c.lineTo(...at(lerp(from, to, i / 14)));
        });
      }
      // The drop at its older end, and what shines in heaven.
      const [x, y] = at(from);
      s.dot(x, y + 1.2, 1.5, 2.1, "#F2A01E");
    });
    for (const [t, x, y] of [[4.1, -30, -34], [4.5, 31, -42], [4.9, -22, -52]] as const) {
      const u = (sec - t) / 0.8;
      if (u > 0 && u < 1) s.fade(w * Math.sin(Math.PI * u), () => glint(s, x + s.aside, y - s.lift, 4.4 * Math.sin(Math.PI * u), "#FFE9A8"));
    }
  },
};

export const OWN: Record<MascotTheme, Trick> = {
  owl: swivel,
  wolf: howl,
  hawk: hover,
  octopus: juggle,
  lion: shake,
  canary: sing,
  eagle: sun,
  fox: pounce,
  kangal: bone,
  vancat: yarn,
  panda: bamboo,
  penguin: fish,
  dragon: smoke,
  chameleon: tongue,
  robot: polish,
  ghost: vanish,
  astronaut: adrift,
  cloud: drip,
  lantern: moth,
  nazar: swing,
  cactus: drink,
  mushroom: slip,
  tea: pour,
  stag: toss,
  paperboat: refold,
  stork: balance,
  goldfish: leap,
  tortoise: top,
  squirrel: acorns,
  phoenix: rebirth,
  lokum: dice,
  balloon: sunrise,
  simit: spindle,
  hedgehog: ball,
  seal: beachball,
  bee: honey,
};
