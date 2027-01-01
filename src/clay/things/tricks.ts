// What a trick brings along, in the round: the bone, the ball of wool, the bamboo, the fish, the acorns, the bubbles an
// octopus juggles, the firefly and the moon a wolf howls at. Each is where the drawn one is (src/baykus/tricks.ts says
// where, and is asked here), at a depth of its own: what is held lies before the belly, the moon far behind.
//
// What is an effect and no thing stays a drawing: dust, crumbs, a splash, the light about a firefly. It is drawn as it
// always was, before or behind the figure's picture.

import type { Stage } from "../../baykus/stage";
import { bump } from "../../baykus/fidgets";
import { penAt } from "../../baykus/quirks-others";
import { SHAKEN } from "../../baykus/quirks-treats";
import {
  BUMPS, fishAt, fly, FROM, glint, gnat, GULP, HIGH, HOIST, HOOK_Y, hump, LICK, LOOP, mothAt, OFF, PLOP, puffs, REACH, RING_RX, RING_RY, RING_Y, SETTLED,
  shine, swingAt, TO, yarnAt,
} from "../../baykus/tricks";
import { mixed, plain, rgb, soft } from "../cast";
import { ball, join, limb, rope } from "../solids";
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

/** One wing of a moth, to its right, lying flat: it is turned about the body to flap. */
const mothWing: Bit = {
  form: {
    solid: join(0.8, ball([4.4, -2.6, 0], 4.4, 3.5, 0.75), ball([3.6, 2.6, 0], 3.3, 3, 0.75)), from: [-1.5, -7.6, -2.2], to: [10.4, 7.2, 2.2], fine: 0.55,
    paint: (() => { const [pale, spot] = [rgb("#EBD3AE"), rgb("#A8683F")]; return (x, y) => (hypot(x - 5.6, y + 2.8) < 1.3 || hypot(x - 4.2, y - 2.8) < 0.95 ? spot : pale); })(),
  },
  stuff: MATT,
};
const mothBody: Bit = { form: { solid: join(0.4, ball([0, 0.2, 0], 1.4, 3.6, 1.4), limb([0.5, -3, 0], [3, -6.4, 0], 0.45), limb([-0.5, -3, 0], [-3, -6.4, 0], 0.45)), from: [-4.5, -8, -3], to: [4.5, 5.4, 3], fine: 0.5, paint: plain("#8A5A42") }, stuff: MATT };
const autumn: Bit = {
  form: {
    solid: join(0.5, ball([0, 0, 0], 3.7, 5.3, 0.9), limb([0, 4.6, 0], [0.5, 7.2, 0], 0.55)), from: [-5.6, -7.4, -2.6], to: [5.6, 9.2, 2.6], fine: 0.6,
    paint: (() => { const [top, low, vein] = [rgb("#F2B33A"), rgb("#D9641E"), rgb("#9A4A12")]; return (x, y) => mixed(mixed(top, low, soft(y, -5, 5)), vein, 0.8 * (1 - soft(abs(x), 0.25, 0.7))); })(),
  },
  stuff: MATT,
};
const twig: Bit = {
  form: { solid: rope([[-11, 0.4, 0, 0.8], [-4, -0.9, 0, 1.15], [3, -0.8, 0, 1.2], [11, 0.2, 0, 0.75]], 0.8), from: [-13.5, -3.6, -3], to: [13.5, 3.2, 3], fine: 0.6, paint: (_x, y) => mixed(rgb("#A57A48"), rgb("#6E4D2A"), soft(y, -1.2, 0.4)) },
  stuff: MATT,
};
const feather: Bit = {
  form: {
    solid: join(0.5, ball([0, 0, 0], 8, 3.6, 0.85), limb([-8.6, 0, 0], [7, 0, 0], 0.55)), from: [-11, -5.6, -2.6], to: [10, 5.6, 2.6], fine: 0.62,
    paint: (() => { const [glow, rib] = [rgb("#FFB23A"), rgb("#FFE9A8")]; return (_x, y) => mixed(rib, glow, soft(abs(y), 0.3, 0.9)); })(),
  },
  stuff: { ...MATT, glows: 0.5 },
};
const coin: Bit = {
  form: {
    solid: ball([0, 0, 0], 6.6, 6.6, 1.5), from: [-8.6, -8.6, -3.4], to: [8.6, 8.6, 3.4], fine: 0.95,
    paint: (() => { const [gold, rim] = [rgb("#FFD54A"), rgb("#B8791A")]; return (x, y) => mixed(gold, rim, soft(hypot(x, y), 4.9, 5.7)); })(),
  },
  stuff: { ...GLAZE, gloss: 0.95 },
};
const pen: Bit = {
  form: {
    solid: join(0.3, limb([-5, 0, 0], [3.6, 0, 0], 1.5), limb([3.6, 0, 0], [6.4, 0, 0], 1.3, 0.45)), from: [-8, -3.4, -3.4], to: [8.6, 3.4, 3.4], fine: 0.62,
    paint: (() => { const [body, cap, tip] = [rgb("#FFB54A"), rgb("#22304A"), rgb("#E8ECF4")]; return (x) => (x > 3.8 ? tip : x < -3.2 ? cap : body); })(),
  },
  stuff: VINYL,
};

/** Every thing a trick brings, by its name: for a sheet of them, and for whoever counts their corners. */
export const brought = (): Record<string, Bit[]> => ({ bone: [bone], wool: [wool], bamboo: [joint, leaf], fish: [fish], acorn: [acorn], moon: [moon], moth: [mothWing, mothBody], leaf: [autumn], twig: [twig], feather: [feather], coin: [coin], pen: [pen] });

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
  moth: {
    show({ air, s, over }, sec, w) {
      // What a bump against the glass sounds like, for the eye.
      for (const [i, at] of BUMPS.entries()) {
        const u = (sec - at) / 0.35;
        if (u <= 0 || u >= 1) continue;
        over((st) => st.fade(w * (1 - u), () => st.strokes("#FFE9A6", 1.5, (c) => {
          const [x, y] = [37, i ? -5 : -14];
          for (const a of [-0.9, 0, 0.9]) {
            c.moveTo(x + cos(a) * (4 + 6 * u), y + sin(a) * (4 + 6 * u));
            c.lineTo(x + cos(a) * (7 + 8 * u), y + sin(a) * (7 + 8 * u));
          }
        })));
      }
      let [x, y] = mothAt(sec);
      const sits = sec > SETTLED && sec < OFF;
      // It sits on a head that tilts: it goes round with it, about the neck.
      const on = s.roll * hump(sec, 2.3, SETTLED, OFF, OFF + 0.4);
      [x, y] = [x * cos(on) - (y - 8) * sin(on), 8 + x * sin(on) + (y - 8) * cos(on)];
      // Sitting, it opens and folds its wings slowly; they go up about its body, as wings do.
      const flap = sits ? 0.62 + 0.3 * sin((sec - SETTLED) * 3.6) : 0.3 + 0.7 * abs(sin(sec * 27));
      const a = w * clamp(sec * 5, 0, 1) * (1 - seg(sec, 6, 6.3));
      const turn = sits ? 0.34 : 0.3 * sin(sec * 7);
      // Where it sits it is on the hood; on its way there it is before everything.
      const z = lerp(46, 8, hump(sec, 2.5, SETTLED, OFF, OFF + 0.3));
      for (const k of [-1, 1]) air.thing(mothWing, x, y, z, [k, 1, 1], [0, -k * Math.acos(clamp(flap, 0, 1)), turn], a);
      air.thing(mothBody, x, y, z + 0.6, 1, [0, 0, turn], a);
    },
  },
  toss: {
    show({ air, front }, sec, w) {
      // It comes down, lies there, flies, lies again, and slips off.
      let [x, y, turn, a] = [0, 0, 0, 1];
      if (sec < 1) {
        const u = sec;
        [x, y, turn, a] = [FROM[0] + 10 * (1 - u) + 6 * sin(u * 9), lerp(-80, FROM[1], u * u * (3 - 2 * u)), 0.9 * sin(u * 9 + 1), seg(sec, 0.05, 0.3)];
      } else if (sec < 2.1) [x, y, turn] = [FROM[0] + 0.3 * sin(sec * 3), FROM[1], -0.3];
      else if (sec < 3) {
        const u = (sec - 2.1) / 0.9;
        [x, y, turn] = [lerp(FROM[0], TO[0], u), lerp(FROM[1], TO[1], u) + (HIGH - (FROM[1] + TO[1]) / 2) * 4 * u * (1 - u), -0.3 + 7.4 * u];
      } else if (sec < 3.9) [x, y, turn] = [TO[0], TO[1], 0.5];
      else {
        const u = (sec - 3.9) / 0.7;
        [x, y, turn, a] = [TO[0] + 12 * u + 4 * sin(u * 7), lerp(TO[1], -22, u * u), 0.5 + 2.4 * u, 1 - seg(u, 0.5, 1)];
      }
      // On an antler's tip: as far to the front as those are.
      air.thing(autumn, x, y, min(front, 12), 1, [0.5 * sin(turn * 1.3), 0.6 * turn, turn], w * a);
    },
  },
  balance: {
    show({ air, s }, sec, w) {
      // In the air between the flick and the catch; and once more as it lets it slip off.
      let [x, y, turn, a] = [0, 0, 0, 0];
      const [bx, by] = [3.4 + s.aside, -86 + s.headDy + 15 + 2];
      if (sec > 1.63 && sec < 2.44) {
        const u = (sec - 1.63) / 0.81;
        [x, y, turn, a] = [bx - 6 * (1 - u), by + 30 - 30 * u - 46 * u * (1 - u), 7.4 * (1 - u) * (1 - u), 1];
      } else if (sec > 4.26) {
        const u = (sec - 4.26) / 0.7;
        [x, y, turn, a] = [bx + 20 * u, by + 40 + 76 * u * u, 2.6 * u, 1 - max(0, (u - 0.6) / 0.4)];
      }
      if (a > 0) air.thing(twig, x, y, 44, 1, [0, 0.4 * turn, turn], w * a);
    },
  },
  tongue: {
    show({ air }, sec, w) {
      const [x, y] = gnat(min(sec, LICK));
      const out = clamp((sec - LICK) / 0.08, 0, 1) * (1 - clamp((sec - LICK - 0.12) / 0.12, 0, 1));
      const mouth = [0, 8] as const;
      const caught = sec > LICK + 0.08;
      const [tx, ty] = [lerp(mouth[0], x, out), lerp(mouth[1], y, out)];
      if (out > 0) {
        air.put("stroke", mouth[0], mouth[1], 1, w, "#FF7D93", 0, atan2(ty - mouth[1], tx - mouth[0]), { w: hypot(tx - mouth[0], ty - mouth[1]), h: 15, calm: true });
        air.put("dot", tx, ty, 7, w, "#FF7D93", 0, 0, { z: 1, calm: true });
      }
      if (caught && out <= 0) return;
      const [fx, fy] = caught ? [tx, ty] : [x, y];
      const a = w * clamp(sec * 4, 0, 1);
      for (const k of [-1, 1]) air.put("dot", fx + k * 2.3, fy - 2, 4, 0.7 * a, "#EAF4FF", 0, k * -0.5, { w: 5, h: 1.2 + 2.4 * abs(sin(sec * 70)), z: 2, calm: true });
      air.put("dot", fx, fy, 3.5, a, "#2A2F3D", 0, 0, { z: 3, calm: true });
    },
  },
  swing: {
    front: true,
    show({ air }, sec, w) {
      // A cord comes down for it, and goes up again without it: behind it, as the hook is.
      const down = hump(sec, 0, 0.5, 4.75, 5.15);
      const a = swingAt(sec);
      const up = hump(sec, 0.55, 0.95, 4.35, 4.75);
      const top = 48 - HOIST * up - REACH + (REACH - LOOP) * cos(a);
      const [ax, ay, bx, by] = [0, HOOK_Y - 12, -(REACH - LOOP) * sin(a), lerp(HOOK_Y - 12, top, down)];
      if (hypot(bx - ax, by - ay) > 0.5) air.put("stroke", ax, ay, 1, w, "#D9B26A", 0, atan2(by - ay, bx - ax), { w: hypot(bx - ax, by - ay), h: 9, z: Air.before(-6), calm: true });
      air.put("dot", bx, by, 4.6, w, "#F4C660", 0, 0, { z: Air.before(-5), calm: true });
    },
  },
  drink: {
    show({ air, over }, sec, w) {
      const falls = (from: number, at: number, x: number, y: number) => {
        const u = (sec - from) / (at - from);
        if (u > 0 && u < 1) air.put("drop", x, lerp(-92, y, u * u) - 1.5, 8.6, w * min(1, u * 5), "#58B4F4", 0, 0, { calm: true });
      };
      falls(PLOP - 0.55, PLOP, -9, -46);
      falls(GULP - 0.6, GULP, 0, 0);
      over((st) => {
        puffs(st, -9, -46, sec - PLOP, 0.5, "#58B4F4", -PI / 2, 2.6);
        // What the flower thinks of it.
        const joy = sec - 3.3;
        if (joy <= 0 || joy >= 1.4) return;
        st.fade(w * sin((joy / 1.4) * PI), () => {
          for (let i = 0; i < 5; i++) {
            const a = -2.7 + i * 0.56;
            const far = 17 + 9 * joy;
            glint(st, 9 + cos(a) * far, -48 + sin(a) * far * 0.8, (2.2 + 0.7 * sin(sec * 9 + i * 2)) * 1.5, "#F2B62E");
          }
        });
      });
    },
  },
  leap: {
    show({ air, s }, sec, w) {
      // They come up out of the water one by one, hang in a ring, and burst as it goes through: a ring that has a far side.
      const burst = seg(sec, 2.52, 2.8);
      if (sec < 0.5 || burst >= 1) return;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.3;
        const u = seg(sec, 0.5 + 0.09 * i, 1.5 + 0.09 * i);
        if (u <= 0) continue;
        const rise = u * u * (3 - 2 * u);
        const [x, y] = [lerp(4 * cos(a), RING_RX * cos(a), rise), lerp(-10, RING_Y + RING_RY * sin(a), rise) + 0.8 * sin(sec * 3 + i)];
        const r = (sin(a) > 0 ? 2.6 : 2.1) * (0.6 + 0.4 * rise) * (1 + 0.9 * burst);
        air.put("dot", x, y, 2 * r, 0.85 * w * s.d1 * (1 - burst), "#DFF8F6", 0, 0, { z: Air.before(RING_RX * sin(a) * rise), calm: true });
      }
    },
  },
  peck: {
    show({ air, front }, sec) {
      // What is left of them.
      for (const [i, x] of [-7, 2, 9].entries()) air.put("dot", x, 50.2, 2.6, clamp(sec * 6, 0, 1) * (1 - seg(sec, 0.4 + i * 0.45, 0.46 + i * 0.45)), "#C9A45C", 0, 0, { w: 3, h: 2.2, z: Air.before(front + 6), calm: true });
    },
  },
  shiver: {
    show({ air, over }, sec, w) {
      // A few flakes come down with it, turning.
      for (const [i, x] of [-30, -8, 16, 34].entries()) {
        const u = (sec - 0.1 - i * 0.17) / 1.9;
        if (u <= 0 || u >= 1) continue;
        air.put("star", x + 3 * sin(u * 7 + i), -52 + 96 * u, 6.4, w * sin(PI * u), "#EAF4FF", 0, u * 2 + i);
      }
      over((st) => puffs(st, 0, 12, sec - 2.02, 0.6, "#E8ECF4", PI / 2 - 0.4, 0.9));
    },
  },
  coin: {
    show({ air, front, over }, sec, w) {
      const shown = hump(sec, 0.35, 0.6, 2.35, 2.6);
      if (shown <= 0.01) return;
      // It turns in the light.
      const y = lerp(36, 25, shown);
      air.thing(coin, 0, y, front + 8, 1, [0, (sec - 0.6) * 2.6, 0], w * shown);
      const gleam = bump(sec, 1.05, 1.5) + bump(sec, 1.9, 2.3);
      if (gleam > 0.02) over((st) => st.fade(w * shown, () => glint(st, 3.4, y - 3.6, 5 * gleam, "#FFFFFF")));
    },
  },
  pen: {
    show({ air }, sec, w) {
      const shown = hump(sec, 0.35, 0.5, 2.05, 2.15);
      if (shown <= 0.01) return;
      const [x, y] = penAt(sec);
      air.thing(pen, x, y, 40, 1, [0.6 * sec, 0, 0.5 + (sec - 0.4) * 1.5], w * shown);
    },
  },
  stash: {
    show({ air, s, front, over }, sec, w) {
      // In its hands, and then on its way into the ground.
      const gone = hump(sec, 1.9, 2.3, 9, 9);
      over((st) => puffs(st, -27, 47, sec - 2.3, 0.5, "#C9B9A0", -PI / 2, 1.6));
      if (sec < 0.15 || gone >= 1) return;
      air.thing(acorn, -23 * gone + s.aside, 27 + 20 * gone, front + 7, 1.1, [0, 0, -0.9 * gone], w * min(1, (sec - 0.15) / 0.15) * (1 - gone));
    },
  },
  nibble: {
    show({ air, s }, sec, w) {
      const there = hump(sec, 0.2, 0.4, 1.7, 1.9);
      if (there > 0) air.thing(acorn, 3 + s.aside, 12.6 + s.headDy, 44, 1 - 0.4 * hump(sec, 0.8, 1.8, 9, 9), [0, 2 * sec, 0.5 * sin(sec * 9)], w * there);
    },
  },
  plume: {
    show({ air }, sec, w) {
      if (sec < 0.92) return;
      // It floats down, rocking, and goes out as it lies.
      const fall = min(1, (sec - 0.92) / 1.5);
      const dim = max(0, (sec - 2.7) / 1);
      air.thing(feather, 30 + 7 * sin(fall * 6.4), 12 + 35 * fall, 30, 1, [0.5 * sin(fall * 5), 0, 0.5 + 1.1 * sin(fall * 5) * (1 - fall) + 1.2 * fall], w * (1 - dim));
    },
  },
  sesame: {
    show({ air, s }, sec, w) {
      const age = sec - 0.45;
      if (age <= 0) return;
      SHAKEN.forEach(([aim, fast, size], i) => {
        // They fly up and out and fall; the first is caught in its right hand, and stays there until it is eaten.
        const caught = i === 0 && age > 1.45;
        const u = caught ? 1.45 : age;
        if (!caught && u > 1.5) return;
        const x = s.aside + sin(aim) * fast * u * (i === 0 ? 0.87 : 1);
        const y = (i === 0 ? -10 : -6) - cos(aim) * fast * u * 1.5 + 0.5 * 62 * u * u;
        if (y > 50) return;
        const a = w * (caught ? 1 - seg(sec, 2.2, 2.5) : 1 - seg(u, 1.1, 1.5));
        // A seed is longer than it is wide, and tumbles as it flies.
        air.put("dot", x, caught ? y - 4 * seg(sec, 2, 2.3) : y, 3.4 * size, a, "#F6E4B2", 0, aim + 5 * u, { w: 3.4 * size, h: 2 * size, calm: true });
      });
    },
  },
  hum: {
    show({ air, s }, sec, w) {
      for (const [at, side] of [[0.7, 1], [1.4, -1], [2.1, 1]] as const) {
        const u = (sec - at) / 1.3;
        if (u <= 0 || u >= 1) continue;
        air.put("note", side * (30 + 12 * Math.sqrt(u)) + s.aside + 2.4 * sin(sec * 6 + at), -16 - 38 * u - s.lift, 12, w * min(1, 5 * u) * (1 - u * u), side > 0 ? "#FFE36A" : "#FFC8A0");
      }
    },
  },
};

/** What the trick of this name brings along in the round; undefined: nothing that is a thing, its drawings stay. */
export const broughtBy = (name: string): Brings | undefined => BROUGHT[name];
