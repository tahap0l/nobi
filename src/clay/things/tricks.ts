// What a trick brings along, in the round: the bone, the ball of wool, the bamboo, the fish, the acorns, the bubbles an
// octopus juggles, the firefly and the moon a wolf howls at. Each is where the drawn one is (src/baykus/tricks.ts says
// where, and is asked here), at a depth of its own: what is held lies before the belly, the moon far behind.
//
// What is an effect and no thing stays a drawing: dust, crumbs, a splash, the light about a firefly. It is drawn as it
// always was, before or behind the figure's picture.

import type { Stage } from "../../baykus/stage";
import { fishAt, fly, hump, puffs, shine, yarnAt } from "../../baykus/tricks";
import { mixed, plain, rgb, soft } from "../cast";
import { ball, join, limb } from "../solids";
import { GLAZE, MATT, VINYL, WOOL, type Bit } from "./kit";
import { Air } from "./signs";

const { sin, cos, abs, floor, min, max, hypot, atan2, PI } = Math;
const TAU = 2 * PI;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp = (v: number, a: number, b: number): number => max(a, min(b, v));
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);

/** What a trick's things are told: the air they are put in, the stage, and how far before the figure's middle its belly ends. */
export interface On {
  air: Air;
  s: Stage;
  front: number;
  /** What is only drawn: behind the figure at once, or over it once its picture lies on the canvas. */
  behind(draw: (s: Stage) => void): void;
  over(draw: (s: Stage) => void): void;
}
/** The things of one trick; and which of its drawings stay as they are, because nothing in them is a thing. */
export interface Brings {
  show(on: On, sec: number, w: number): void;
  front?: true;
  back?: true;
}

// ── The things ──────────────────────────────────────────────────────────────

const bone: Bit = {
  form: {
    solid: join(1.8, limb([-13, 0, 0], [13, 0, 0], 2.7), ...([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).map(([i, j]) => ball([i * 16.6, j * 3.2, 0], 3.7))),
    from: [-23, -9.5, -6], to: [23, 9.5, 6], fine: 1.15,
    paint: (() => { const [pale, warm] = [rgb("#FFF6E2"), rgb("#E9CFA4")]; return (x, _y, _z, _nx, ny) => mixed(pale, warm, 0.6 * soft(ny, 0.1, 0.9) + 0.25 * soft(abs(x), 12, 20)); })(),
  },
  stuff: VINYL,
};
const wool: Bit = {
  form: {
    solid: ball([0, 0, 0], 9), from: [-11.5, -11.5, -11.5], to: [11.5, 11.5, 11.5], fine: 1.45,
    // Wound three ways, as a ball of wool is: each winding a band of darker lines.
    paint: (() => {
      const [pink, deep] = [rgb("#F0647F"), rgb("#B52C4C")];
      const line = (v: number) => 1 - soft(abs(((v * 0.9) % 1 + 1) % 1 - 0.5), 0.1, 0.3);
      return (x, y, z) => mixed(pink, deep, 0.75 * (z > 3 ? line(x + 0.4 * y) : y < -2 ? line(z - 0.5 * x) : line(y + 0.6 * x)));
    })(),
  },
  stuff: WOOL,
};
/** One joint of a bamboo's stalk, from 0 along x, with the ring it ends in. */
const joint: Bit = {
  form: {
    solid: join(0.5, limb([0.6, 0, 0], [9.5, 0, 0], 2.7), ball([9.5, 0, 0], 1, 3.2, 3.2)), from: [-3.5, -4.6, -4.6], to: [12, 4.6, 4.6], fine: 0.95,
    paint: (() => { const [green, dark, light] = [rgb("#7CC04B"), rgb("#4E8F2C"), rgb("#A6DC72")]; return (x, y) => mixed(mixed(green, light, soft(-y, 0, 2.6) * 0.6), dark, soft(x, 8.3, 9.1)); })(),
  },
  stuff: { ...VINYL, gloss: 0.5 },
};
const leaf: Bit = { form: { solid: ball([6.5, 0, 0], 6.5, 1.9, 1.05), from: [-1.5, -3.5, -2.6], to: [14.5, 3.5, 2.6], fine: 0.62, paint: plain("#93D65C") }, stuff: MATT };
const fish: Bit = {
  form: {
    solid: join(0.8, ball([0, 0, 0], 8, 4.4, 2.7), limb([-6.6, 0, 0], [-11.4, -4, 0], 1.2, 1.5), limb([-6.6, 0, 0], [-11.4, 4, 0], 1.2, 1.5)),
    from: [-14.5, -7.2, -4.6], to: [10, 7.2, 4.6], fine: 0.9,
    paint: (() => {
      const [blue, pale, tail, eye] = [rgb("#9CCBF0"), rgb("#DDF0FF"), rgb("#6FA9D8"), rgb("#14233F")];
      return (x, y) => (hypot(x - 4.2, y + 0.9) < 1.05 ? eye : mixed(mixed(blue, pale, soft(y, 0, 3.6)), tail, soft(-x, 5.6, 7.4)));
    })(),
  },
  stuff: GLAZE,
};
const acorn: Bit = {
  form: {
    solid: join(0.5, ball([0, 1.6, 0], 3.7, 4.2, 3.7), ball([0, -2.3, 0], 4.3, 2.7, 4.3), limb([0, -4.4, 0], [0.8, -6.6, 0], 0.75)), from: [-6.3, -9, -6.3], to: [6.3, 7.8, 6.3], fine: 0.95,
    paint: (() => { const [nut, low, cup] = [rgb("#D9A050"), rgb("#A8692A"), rgb("#6E4526")]; return (_x, y) => (y < -0.7 ? cup : mixed(nut, low, soft(y, -1, 5.6))); })(),
  },
  stuff: { ...VINYL, gloss: 0.55 },
};
const moon: Bit = {
  form: {
    solid: ball([0, 0, 0], 14), from: [-17, -17, -17], to: [17, 17, 17], fine: 2.1,
    paint: (() => {
      const [pale, grey] = [rgb("#F2F6FF"), rgb("#C2D0EC")];
      const pits = [[-4, -4, 3.4], [4.6, 2, 2.4], [-2.6, 6, 1.9]] as const;
      return (x, y, z) => mixed(pale, grey, z > 0 ? 0.6 * max(...pits.map(([px, py, r]) => 1 - soft(hypot(x - px, y - py), r * 0.7, r * 1.15))) : 0);
    })(),
  },
  stuff: { ...MATT, glows: 0.55 },
};

/** Every thing a trick brings, by its name: for a sheet of them, and for whoever counts their corners. */
export const brought = (): Record<string, Bit[]> => ({ bone: [bone], wool: [wool], bamboo: [joint, leaf], fish: [fish], acorn: [acorn], moon: [moon] });

// ── Where each is ───────────────────────────────────────────────────────────

const BROUGHT: Record<string, Brings> = {
  firefly: {
    show({ air, s, over }, sec, w) {
      const [x, y] = fly(sec);
      const beat = s.still ? 1 : 0.72 + 0.28 * sin(sec * 7.5);
      // Its light is light and no thing; it has a body, and two wings that are a blur.
      over((st) => st.fade(w * beat, () => shine(st, "fly", x, y, 15, "#F6FF8A")));
      const flap = sec > 3.1 && sec < 4.5 ? 0.35 : abs(sin(sec * 60));
      for (const k of [-1, 1]) air.put("dot", x + k * 2.2, y - 1.7, 3.6, 0.55 * w, "#FFFFFF", 0, k * -0.5, { w: 4.4, h: 1.4 + 2.2 * flap, calm: true });
      air.put("dot", x, y, 3.4, w, "#FFF6B0", 0, 0, { w: 3, h: 3.8, z: 1, calm: true });
    },
  },
  howl: {
    front: true,
    show({ air, behind }, sec, w) {
      const up = hump(sec, 0, 0.9, 3.7, 4.4);
      const y = lerp(-14, -47, up);
      behind((st) => st.fade(w * up, () => shine(st, "moon", 33, y, 32, "#CFE0FF")));
      air.thing(moon, 33, y, -70, 1, [0, 0.25 * sin(sec * 0.6), 0], w * up);
    },
  },
  juggle: {
    show({ air, over }, sec, w) {
      const COLORS = ["#7FE9FF", "#FFB3E6", "#C7FF9E"];
      for (let i = 0; i < 3; i++) {
        const q = sec / 0.9 + i / 1.5;
        const n = floor(q);
        const u = q - n;
        const x = (n % 2 ? 1 : -1) * lerp(-31, 31, u);
        const y = 6 - 4 * 64 * u * (1 - u);
        const born = clamp((sec - 0.25 - i * 0.25) * 4, 0, 1);
        const gone = clamp((sec - 4 - i * 0.16) * 8, 0, 1);
        // In the end they burst, one after the other: what flies off then is drawn.
        if (gone > 0 && gone < 1) {
          over((st) => st.fade(w * (1 - gone), () => st.strokes(COLORS[i], 1.4, (c) => {
            for (let k = 0; k < 7; k++) {
              const a = (k / 7) * TAU;
              c.moveTo(x + cos(a) * (6 + 5 * gone), y + sin(a) * (6 + 5 * gone));
              c.lineTo(x + cos(a) * (8 + 8 * gone), y + sin(a) * (8 + 8 * gone));
            }
          })));
        }
        if (gone > 0) continue;
        // They go over its head: as far before it as its signs are. A glint on each, as glass has it.
        air.put("dot", x, y, 13.2, 0.62 * w * born, COLORS[i], 0, 0, { calm: true });
        air.put("dot", x - 2.3, y - 2.6, 3, 0.9 * w * born, "#FFFFFF", 0, -0.6, { w: 3.4, h: 2.4, z: 6.4, calm: true });
      }
    },
  },
  bone: {
    show({ air, front }, sec, w) {
      const up = hump(sec, 0.1, 0.5, 4, 4.5);
      air.thing(bone, 0, lerp(40, 24.5, up) + 0.8 * sin(sec * 9) * up, front + 11, 1.12, [0, 0, 0.1 * sin(sec * 6.5)], w * up);
    },
  },
  yarn: {
    show({ air, front }, sec, w) {
      const x = yarnAt(sec);
      const a = w * hump(sec, 0, 0.3, 3.5, 3.9);
      air.thing(wool, x, 39, front + 6, 1, [0, 0, x / 9], a);
      // Its end stays behind: a thread along the ground.
      const [ax, ay, bx, by] = [x + 6, 46.5, 62, 48.5];
      air.put("stroke", ax, ay, 1, a, "#E8506E", 0, atan2(by - ay, bx - ax), { w: hypot(bx - ax, by - ay), h: 6.5, z: Air.before(front + 6), calm: true });
    },
  },
  bamboo: {
    show({ air, front, over }, sec, w) {
      const up = hump(sec, 0.15, 0.6, 4.3, 4.8);
      // Four bites, each a joint shorter.
      const bites = min(4, max(0, floor((sec - 0.6) / 0.85)));
      const left = 46 - bites * 9.5;
      const [ox, oy, turn] = [lerp(26, 5, up), lerp(40, 12, up), 0.62];
      const along = (d: number, off = 0): [number, number] => [ox + d * cos(turn) - off * sin(turn), oy + d * sin(turn) + off * cos(turn)];
      for (let d = 0; d < left - 0.1; d += 9.5) {
        const [x, y] = along(d);
        air.thing(joint, x, y, front + 6, [min(1, (left - d) / 9.5), 1, 1], [0, 0, turn], w * up);
      }
      for (const [d, k] of [[left - 6, -1], [left - 12, 1], [left - 2, 1]] as const) {
        if (d < 3) continue;
        const [x, y] = along(d, k * 2.4);
        air.thing(leaf, x, y, front + 6 + k, 1, [0, 0, turn + k * 0.75], w * up);
      }
      over((st) => { for (let i = 0; i < 4; i++) puffs(st, 4, 15, sec - 0.6 - (i + 1) * 0.85, 0.4, "#A9E07A", PI / 2, 1.8); });
    },
  },
  fish: {
    show({ air, front, over }, sec, w) {
      // The splash it left.
      over((st) => puffs(st, -52, 46, sec - 0.02, 0.6, "#BFE2FF", -PI / 2, 1.9));
      if (sec > 1.74) return;
      const [x, y] = fishAt(sec);
      const [nx, ny] = fishAt(sec + 0.02);
      // It wriggles: its tail goes from side to side as it flies.
      air.thing(fish, x, y, front + 10, [1, 1 + 0.12 * sin(sec * 30), 1], [0, 0.5 * sin(sec * 30), atan2(ny - y, nx - x)], w * clamp(sec * 6, 0, 1));
    },
  },
  acorns: {
    show({ air, s, front }, sec, w) {
      for (let i = 0; i < 3; i++) {
        // Its turn to be caught.
        const caught = 2.8 + 0.3 * i;
        if (sec < 0.25 || sec > caught + 0.14) continue;
        const u = ((sec * 0.9 + i / 3) % 1 + 1) % 1;
        // Round a lying eight over its hands.
        let [x, y] = [19 * sin(u * TAU), 34 - 16 * abs(cos(u * TAU))];
        const into = seg(sec, caught - 0.2, caught + 0.1);
        [x, y] = [lerp(x, 0, into), lerp(y, 6 + s.headDy, into)];
        const a = w * min(1, (sec - 0.25) / 0.2) * (1 - seg(sec, caught + 0.04, caught + 0.14));
        air.thing(acorn, x + s.aside, y, front + 7, 1 - 0.3 * into, [0, u * 5, u * 9], a);
      }
    },
  },
};

/** What the trick of this name brings along in the round; undefined: nothing that is a thing, its drawings stay. */
export const broughtBy = (name: string): Brings | undefined => BROUGHT[name];
