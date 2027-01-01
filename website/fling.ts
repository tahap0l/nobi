// How a mascot flies when it is thrown, and what it comes to stand on: the desktop app's own sums
// (src-tauri/src/fling.rs), for a page. The whole way is worked out as it begins, everything goes by the mascot's own
// height, and each of them is built in its own way: a ghost sinks, a robot drops, a penguin slides on and on.
// tests/website-flight.test.mjs holds the builds to the app's.

import type { MascotTheme } from "../src/core/mascot-theme";

/** How somebody is built: its weight against the owl's, how much of its speed the floor gives back, and how much is left after a second of sliding. */
export type Build = readonly [weight: number, spring: number, slide: number];

export const BUILDS: Record<MascotTheme, Build> = {
  owl: [1, 0.28, 0.03], wolf: [1.1, 0.25, 0.02], hawk: [0.85, 0.26, 0.02], octopus: [0.95, 0.46, 0.01], lion: [1.25, 0.2, 0.02],
  canary: [0.55, 0.34, 0.02], eagle: [0.95, 0.24, 0.02], fox: [0.9, 0.28, 0.02], kangal: [1.3, 0.18, 0.02], vancat: [0.9, 0.1, 0.01],
  panda: [1.25, 0.34, 0.06], penguin: [1.05, 0.24, 0.2], dragon: [1.15, 0.24, 0.02], chameleon: [0.85, 0.16, 0.005], robot: [1.5, 0.12, 0.03],
  ghost: [0.16, 0.1, 0.05], astronaut: [0.34, 0.44, 0.04], cloud: [0.13, 0.1, 0.05], lantern: [1.1, 0.2, 0.04], nazar: [1.3, 0.52, 0.08],
  cactus: [1.2, 0.14, 0.01], mushroom: [0.75, 0.5, 0.02],
  tea: [1.2, 0.1, 0.12], stag: [1.05, 0.38, 0.015], paperboat: [0.22, 0.06, 0.07], stork: [0.7, 0.3, 0.04], goldfish: [1.35, 0.08, 0.1],
  tortoise: [1.7, 0.03, 0.015], squirrel: [0.6, 0.42, 0.01], phoenix: [0.4, 0.16, 0.03],
  lokum: [1.15, 0.4, 0.008],
  balloon: [0.11, 0.12, 0.06],
  simit: [0.72, 0.3, 0.28],
  hedgehog: [0.7, 0.4, 0.09],
  seal: [1.3, 0.14, 0.24], bee: [0.28, 0.2, 0.03],
};

/** A step of the way, and the longest way, in seconds. */
const STEP = 1 / 60;
const LONGEST = 6;
/** Falling, in its own heights a second and a second; the fastest throw, in heights a second; and what the air takes from an owl's speed in a second. */
const GRAVITY = 17;
const FASTEST = 16;
const AIR = 0.25;
/** The floor gives back less than this, in heights a second, and it stands; slower than that, in widths a second, it has stopped sliding. */
const STANDS = 1.4;
const STOPS = 0.4;
/** A somersault takes so long at least. */
const TURN_MS = 320;

export type Pair = readonly [x: number, y: number];

export interface Body {
  wide: number;
  tall: number;
}

/** What there is to stand on: how high up feet would stand at `x`, for each thing there; Infinity beside it. The last one is the floor, which is everywhere. */
export type Ground = readonly ((x: number) => number)[];

export interface Room {
  left: number;
  right: number;
  top: number;
}

export interface Course {
  /** Where its feet are at every sixtieth of a second. */
  feet: Pair[];
  ms: number;
  /** What it hits when (ms), and how hard (0 to 1). */
  hits: [at: number, hard: number][];
  /** Somersaults on the way to the first of them; to the left if less than none. */
  turns: number;
  dizzy: boolean;
  /** On which of the ground's things it stands in the end. */
  on: number;
}

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

/** Let go of at `from` and so fast (px a second), in `room`, with `ground` under it. */
export function course(from: Pair, v: Pair, ground: Ground, room: Room, { wide, tall }: Body, [weight, spring, slide]: Build): Course {
  const [left, right] = [room.left + wide / 2, room.right - wide / 2];
  const top = room.top + tall;
  const raw = Math.hypot(v[0], v[1]);
  const speed = Math.min(raw, FASTEST * tall);
  const k = speed / Math.max(raw, 1);
  let [vx, vy] = [v[0] * k, v[1] * k];
  let [x, y] = [clamp(from[0], left, right), from[1]];
  const hard = (much: number) => clamp(Math.abs(much) / (14 * tall), 0.1, 1);
  const held = Math.exp((-AIR / weight) * STEP);
  const feet: Pair[] = [[x, y]];
  const hits: [number, number][] = [];
  let on = -1;
  for (let n = 1; n <= LONGEST / STEP; n++) {
    const ms = Math.round((n * 1000) / 60);
    if (on < 0) {
      // Whatever it is made of, nobody waits for it for ever.
      const hurry = 1 + (1.3 * Math.max(0, n * STEP - 1.1)) ** 2;
      const was = y;
      vy = (vy + GRAVITY * tall * weight * hurry * STEP) * held;
      vx *= held;
      [x, y] = [x + vx * STEP, y + vy * STEP];
      if (x < left || x > right) {
        hits.push([ms, 0.6 * hard(vx)]);
        x = clamp(x, left, right);
        vx *= -0.45;
      }
      if (y < top) {
        y = top;
        vy = 0.3 * Math.abs(vy);
      }
      // The first of them that its feet come through on the way down.
      let at = -1;
      if (vy > 0) {
        for (let i = 0; i < ground.length; i++) {
          const height = ground[i](x);
          if (was <= height + 0.5 && y >= height && (at < 0 || height < ground[at](x))) at = i;
        }
      }
      if (at >= 0) {
        y = ground[at](x);
        hits.push([ms, hard(vy)]);
        // Up on something there is little room: it holds on there.
        const holds = at < ground.length - 1;
        if (vy * spring >= STANDS * tall) {
          vy *= -spring;
          vx *= holds ? 0.25 : 0.6;
        } else {
          on = at;
          vx = holds ? 0 : vx;
        }
      }
    } else {
      vx *= slide ** STEP;
      x += vx * STEP;
      if (x < left || x > right) {
        x = clamp(x, left, right);
        vx = 0;
      }
      y = ground[on](x);
    }
    feet.push([x, y]);
    if (on >= 0 && Math.abs(vx) < STOPS * wide) break;
  }
  if (on < 0) {
    on = ground.length - 1;
    feet.push([x, ground[on](x)]);
  }
  const first = hits[0]?.[0] ?? 0;
  const most = speed < 6 * tall ? 0 : speed > 13 * tall ? 2 : 1;
  const turns = Math.min(most, Math.floor(first / TURN_MS));
  return { feet, ms: ((feet.length - 1) * 1000) / 60, hits, turns: v[0] < 0 ? -turns : turns, dizzy: turns !== 0 && speed > 8 * tall, on };
}

/** Where its feet are after `ms`, between two steps. */
export function along({ feet }: Course, ms: number): Pair {
  const at = clamp((ms * 60) / 1000, 0, feet.length - 1);
  const i = Math.min(feet.length - 2, Math.floor(at));
  if (i < 0) return feet[0];
  const [[x0, y0], [x1, y1]] = [feet[i], feet[i + 1]];
  return [x0 + (x1 - x0) * (at - i), y0 + (y1 - y0) * (at - i)];
}

/** How high feet stand that are `half` to either side of `x`, on something whose upper edge is known at every `step` px from `left` on; Infinity where there is nothing. */
export function standing(edge: Float32Array, left: number, step: number, half: number): (x: number) => number {
  return (x) => {
    let high = Infinity;
    const [from, to] = [Math.max(0, Math.ceil((x - half - left) / step)), Math.min(edge.length - 1, Math.floor((x + half - left) / step))];
    for (let i = from; i <= to; i++) if (edge[i] < high) high = edge[i];
    return high;
  };
}
