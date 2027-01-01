// "Dance!": some seven seconds on the spot, with steps, wings or arms, and notes in the air. The
// figures are the same for everybody: from side to side, hands up, wilder from side to side, and a
// leap to finish. What becomes of them is up to whoever dances: a canary is quick and hops high, a
// panda rolls from one side to the other, a robot goes from pose to pose, and one that weighs
// next to nothing turns over in the air.
//
// A dance is a trick like the others (`tricks.ts`); it is only never played unasked.

import { clamp, lerp, seg } from "../core/anim";
import type { MascotTheme } from "../core/mascot-theme";
import { CAST } from "./cast";
import { hump, note, type Moves, type Trick } from "./tricks";

const TAU = Math.PI * 2;

/** How somebody dances. Lengths in owl units, angles in rad. */
interface Style {
  /** Beats a minute. */
  bpm: number;
  /** So high it hops, so far it sways and rolls its head. */
  hop: number;
  lean: number;
  roll: number;
  /** How high its wings or arms go. */
  arms: number;
  /** From pose to pose, not through them. */
  stiff?: true;
  /** What its last leap is: a somersault, or a look all round; without it, only high. */
  finish?: "over" | "round";
  /** Its last leap is no higher than this: its tip or its hat goes up with it. */
  leap?: number;
  /** It sings along. */
  sings?: true;
}

const STYLES: Record<MascotTheme, Style> = {
  owl: { bpm: 116, hop: 6, lean: 0.11, roll: 0.11, arms: 0.85, finish: "round" },
  wolf: { bpm: 112, hop: 5, lean: 0.13, roll: 0.14, arms: 0.8, sings: true },
  hawk: { bpm: 126, hop: 7, lean: 0.13, roll: 0.1, arms: 1.05 },
  octopus: { bpm: 104, hop: 3, lean: 0.17, roll: 0.2, arms: 1.1 },
  lion: { bpm: 98, hop: 4, lean: 0.11, roll: 0.2, arms: 0.8 },
  canary: { bpm: 152, hop: 8, lean: 0.12, roll: 0.14, arms: 1.1, sings: true },
  eagle: { bpm: 102, hop: 5, lean: 0.14, roll: 0.08, arms: 1.15 },
  fox: { bpm: 134, hop: 7, lean: 0.12, roll: 0.12, arms: 0.85 },
  kangal: { bpm: 94, hop: 3.5, lean: 0.16, roll: 0.2, arms: 0.7 },
  vancat: { bpm: 124, hop: 8, lean: 0.13, roll: 0.14, arms: 0.8 },
  panda: { bpm: 90, hop: 3, lean: 0.22, roll: 0.08, arms: 0.8 },
  penguin: { bpm: 120, hop: 3, lean: 0.21, roll: 0.06, arms: 1 },
  dragon: { bpm: 100, hop: 5, lean: 0.1, roll: 0.13, arms: 0.95 },
  chameleon: { bpm: 86, hop: 2, lean: 0.18, roll: 0.2, arms: 0.75, finish: "round" },
  robot: { bpm: 112, hop: 2.5, lean: 0.09, roll: 0.12, arms: 1.1, stiff: true, finish: "round" },
  ghost: { bpm: 84, hop: 7, lean: 0.24, roll: 0.14, arms: 1.1, finish: "over", leap: 9 },
  astronaut: { bpm: 78, hop: 12, lean: 0.14, roll: 0.1, arms: 0.9, finish: "over" },
  cloud: { bpm: 82, hop: 6, lean: 0.13, roll: 0.16, arms: 0.95 },
  lantern: { bpm: 106, hop: 4, lean: 0.2, roll: 0.04, arms: 1 },
  nazar: { bpm: 118, hop: 6, lean: 0.24, roll: 0.05, arms: 0.8, finish: "over" },
  cactus: { bpm: 96, hop: 5, lean: 0.13, roll: 0.14, arms: 1 },
  mushroom: { bpm: 130, hop: 9, lean: 0.13, roll: 0.12, arms: 0.8, leap: 13 },
  tea: { bpm: 108, hop: 3, lean: 0.16, roll: 0.07, arms: 0.9, finish: "round", leap: 7 },
  stag: { bpm: 122, hop: 8, lean: 0.1, roll: 0.13, arms: 0.8, leap: 10 },
  stork: { bpm: 96, hop: 5, lean: 0.09, roll: 0.16, arms: 1.1, leap: 8 },
  phoenix: { bpm: 100, hop: 6, lean: 0.12, roll: 0.14, arms: 1.15, finish: "round", leap: 9 },
  squirrel: { bpm: 148, hop: 8, lean: 0.1, roll: 0.12, arms: 0.9, leap: 10 },
  tortoise: { bpm: 84, hop: 2.4, lean: 0.1, roll: 0.18, arms: 0.5, leap: 4 },
  goldfish: { bpm: 124, hop: 4, lean: 0.06, roll: 0.14, arms: 0.9, leap: 6 },
  paperboat: { bpm: 110, hop: 4, lean: 0.1, roll: 0.1, arms: 0.7, finish: "round", leap: 8 },
  lokum: { bpm: 92, hop: 5, lean: 0.13, roll: 0.14, arms: 0.9, leap: 9 },
  balloon: { bpm: 76, hop: 4, lean: 0.12, roll: 0.1, arms: 0.8, finish: "round", leap: 9 },
  simit: { bpm: 138, hop: 6, lean: 0.12, roll: 0.16, arms: 0.95, finish: "over", leap: 10 },
  bee: { bpm: 144, hop: 6, lean: 0.12, roll: 0.1, arms: 0.9, finish: "over", leap: 8 },
  seal: { bpm: 104, hop: 5, lean: 0.17, roll: 0.12, arms: 1, finish: "round", leap: 8, sings: true },
  hedgehog: { bpm: 128, hop: 5, lean: 0.11, roll: 0.13, arms: 0.7, finish: "round", leap: 7 },
};

/** Swaying it turns about its middle, so high over its feet: there is little room beside it in its window. */
const WAIST = 44;
/** The top of the window, seen from the middle of it. */
const CEILING = -77;
/** So long a dance is, about: each ends on a beat of its own. */
const LONG = 7.2;
const COLORS = ["#FFE36A", "#9EE8FF", "#FFB3D1", "#C6FF9E"];
/** The figures, by the part of the dance they begin at. */
const [UP, WILD, LEAP] = [0.32, 0.55, 0.84];

const ease = (x: number) => x * x * (3 - 2 * x);
/** There and back in a beat, like something thrown. */
const bounce = (beat: number) => {
  const u = ((beat % 1) + 1) % 1;
  return 4 * u * (1 - u);
};

function danceOf(theme: MascotTheme): Trick {
  const s = STYLES[theme];
  // Two steps make a pair, and it ends with one.
  const beats = 2 * Math.round((LONG * s.bpm) / 120);
  const dur = (beats * 60) / s.bpm;
  /** Which beat it is on. One that is stiff is at the next pose at once, and waits there. */
  const beatAt = (sec: number) => {
    const beat = (sec * s.bpm) / 60;
    const half = Math.floor(beat * 2) / 2;
    return s.stiff ? half + 0.5 * ease(Math.min(1, (beat - half) * 7)) : beat;
  };
  /** How much of each figure shows. */
  const figures = (sec: number) => {
    const p = sec / dur;
    const soft = 0.03;
    const from = (at: number) => seg(p, at - soft, at + soft);
    return { sides: 1 - from(UP) * (1 - from(WILD)) - from(LEAP), up: from(UP) * (1 - from(WILD)), wild: from(WILD) * (1 - from(LEAP)), leap: from(LEAP) };
  };
  /** The last leap: when it takes off and when it is down again, in seconds. */
  const [off, down] = [dur * (LEAP + 0.045), dur * 0.965];
  // As high as somebody of its weight comes, and no further than there is room for the top of its head.
  const high = Math.min(1.6 * s.hop + 9, s.leap ?? Infinity, CAST[theme].bust[1] - CEILING);
  // Whoever turns over does it with the arms close by.
  const out = s.finish === "over" ? 0.3 : 1.15;
  /** It sways once in two beats: to the right on the first of them. */
  const swing = (beat: number) => Math.sin(Math.PI * beat);

  return {
    name: "dance",
    dur,
    look(to, sec) {
      const f = figures(sec);
      const beat = beatAt(sec);
      const side = swing(beat);
      const air = hump(sec, off, off + 0.18, down - 0.12, down);
      // In turn; both at once, up on every beat; in turn again and higher; and out they go.
      const turn = (which: number) => 0.55 * s.arms * (0.5 + 0.5 * which * side) * f.sides + s.arms * (0.45 + 0.55 * bounce(beat)) * f.up +
        s.arms * (0.3 + 0.7 * Math.max(0, which * swing(beat * 2))) * f.wild + out * s.arms * air;
      to("wingL", turn(-1));
      to("wingR", turn(1));
      to("tilt", s.roll * side * (f.sides + 1.5 * f.wild) + 0.6 * s.roll * swing(beat * 2) * f.up);
      to("nod", 1.6 * bounce(beat + 0.5) * (f.sides + f.up) - 3 * air);
      to("tuft", 0.35 + 0.5 * bounce(beat) * f.up + 0.6 * air);
      to("gazeX", 0.5 * side * f.sides);
      // Smiling eyes when the hands are up, and at the end.
      to("happy", Math.max(f.up, seg(sec, off, off + 0.2)) * (1 - seg(sec, dur - 0.25, dur)));
      to("blush", 0.6 * clamp(f.wild + f.leap, 0, 1));
    },
    move(m: Moves, sec) {
      const f = figures(sec);
      const beat = beatAt(sec);
      const side = swing(beat);
      const on = seg(sec, 0, 0.3) * (1 - seg(sec, dur - 0.3, dur));
      m.steps = on * clamp(f.sides + f.up * 0.6 + f.wild, 0, 1);
      m.beat = beat;
      m.lean = on * s.lean * (side * (f.sides + 1.2 * f.wild) + 0.5 * swing(beat * 2) * f.up);
      m.x = -WAIST * m.lean;
      m.lift = on * s.hop * bounce(beat) * (0.3 * f.sides + f.up + 0.45 * f.wild);
      m.tall = on * -0.035 * (1 - bounce(beat)) * (f.sides + f.up + f.wild);
      m.wag = on * 0.28 * swing(beat * 2);
      if (s.sings) m.mouth = on * (0.3 + 0.55 * bounce(beat * 2)) * (f.up + 0.5 * f.wild);
      // Down into the knees, and up.
      const u = seg(sec, off, down);
      m.tall -= 0.09 * hump(sec, off - 0.22, off - 0.05, off - 0.02, off + 0.05);
      m.lift += 4 * high * u * (1 - u);
      if (s.finish === "over") m.spin = TAU * ease(seg(u, 0.08, 0.92));
      if (s.finish === "round") m.turn = TAU * ease(seg(u, 0.02, 0.98));
    },
    beats: [
      [down, (k) => (k.squash(8), k.ruffle(6))],
      [down + 0.1, (k) => k.blink()],
    ],
    front(stage, sec, w) {
      // A note a beat, to either side in turn, and a handful with the leap.
      const each = 60 / s.bpm;
      const live = 1.5;
      const one = (age: number, i: number, wide: number) => {
        if (age <= 0 || age >= live) return;
        const u = age / live;
        const x = (i % 2 ? 1 : -1) * lerp(16 + wide, 46, Math.sqrt(u)) + 3 * Math.sin(age * 6 + i);
        stage.fade(w * Math.min(1, 6 * u) * (1 - u * u), () => note(stage, x, 6 - 50 * u - 9 * (i % 3), 0.95 + 0.2 * (i % 2), COLORS[i % 4]));
      };
      for (let i = Math.max(0, Math.floor((sec - live) / each)); i < beats - 3 && i * each < sec; i++) one(sec - 0.2 - i * each, i, 3 * (i % 4));
      for (let i = 0; i < 4; i++) one(sec - off - 0.06 * i, i + 1, 8 * (i % 2));
    },
  };
}

const known = new Map<MascotTheme, Trick>();

/** The dance of one of them. */
export function dance(theme: MascotTheme): Trick {
  let made = known.get(theme);
  if (!made) known.set(theme, (made = danceOf(theme)));
  return made;
}
