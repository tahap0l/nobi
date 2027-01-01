// What a mascot has with it on the desktop, in the round (src/baykus/carries.ts has it drawn, and says how far each of it
// is): a satchel with what is still to come today, an hourglass for the timer that runs, a small door it holds open when
// it is time to go, the watch it looks at before that, and its glasses when it is bent over something.
//
// The satchel hangs on the body, on its surface whatever shape that has. Hourglass and door stand on the floor beside it.

import { clamp, lerp } from "../../core/anim";
import { clock, DOOR, glassAt, handsAt, sandHigh, watchAt, watchOut, type Load } from "../../baykus/carries";
import type { Character } from "../../baykus/cast";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import { at, chain, size, turned, type Bones, type Figure, type Pose } from "../figure";
import { ball, block, both, cut, front, join, limb, meet, ring, rope, swell, turned as lathe, type Solid, type V3 } from "../solids";
import type { M4, Studio } from "../studio";
import { handIn } from "./hands";
import { GLAZE, MATT, METAL, rounded, Shown, tintOf, VINYL, type Bit } from "./kit";
import { spectacles } from "./props";

const { sin, cos, abs, hypot, max, min, PI } = Math;

/** What there is of it this frame. */
export interface OnIt {
  who: Character;
  load: Load;
  /** It looks at its watch: so many seconds into that, and how much of it shows. */
  watch: readonly [sec: number, w: number] | null;
  /** Bent over something, so far: it has its glasses on for that, unless it has them on anyway. */
  stoops: number;
}

const fadeOf = (p: Pose, w: number): number => min(1, w * 1.6) * p.g.d1;
/** Grown about its own middle, as the other props are. */
const grown = (w: number): M4 => { const k = 0.5 + 0.5 * clamp(w, 0, 1.1); return size(k, k, k); };
const white = (): [number, number, number] => [1, 1, 1];

// ── The satchel ─────────────────────────────────────────────────────────────

const LEATHER: Bit["stuff"] = { ...VINYL, gloss: 0.34 };
const [BAG_W, BAG_H, BAG_D] = [9.6, 7.6, 4] as const;
const pouch = block([0, 0, 0], BAG_W, BAG_H, BAG_D, 2.8);
const bag: Bit = {
  form: { solid: pouch, from: [-BAG_W - 3, -BAG_H - 3, -BAG_D - 3], to: [BAG_W + 3, BAG_H + 3, BAG_D + 3], fine: 1.7, paint: rounded(fading(-BAG_H, BAG_H, "#96562F", "#552D1A")) },
  stuff: LEATHER,
};
/** Over its top and two thirds down its front, lower in the middle. */
const lappet: Solid = meet(0.8, swell(pouch, 1.3), (x, y, z) => max(y - 2.6 + 0.022 * x * x, -z - BAG_D + 1.4));
const flap: Bit = {
  form: {
    solid: cut(0.3, lappet, pouch), from: [-BAG_W - 4, -BAG_H - 4, -BAG_D - 4], to: [BAG_W + 4, 7, BAG_D + 4.5], fine: 1.1,
    paint: ((): Paint => {
      const [light, main, seam] = [rgb("#B86F3B"), rgb("#8A4C29"), rgb("#E8B87E")];
      // A seam along its edge.
      return (x, y) => { const edge = 2.6 - 0.022 * x * x - y; return mixed(mixed(main, light, soft(-y, -3, 8)), seam, 0.7 * soft(abs(edge - 1.7), 0.5, 0.15)); };
    })(),
  },
  stuff: LEATHER,
};
const buckle: Bit = { form: { solid: block([0, 0, 0], 2.5, 3.1, 1.2, 1), from: [-5.5, -6.1, -4.2], to: [5.5, 6.1, 4.2], fine: 0.9, paint: plain("#F2C25E") }, stuff: METAL };
const sheet: Bit = { form: { solid: block([0, 0, 0], 3.3, 7.4, 0.8, 0.7), from: [-6.4, -10.5, -3.8], to: [6.4, 10.5, 3.8], fine: 0.95, paint: white }, stuff: MATT };
const SHEETS = ["#FFF9EA", "#CFE3FF", "#FFEFB4", "#FFD3CB", "#D5EFCD"] as const;

/** How high the satchel hangs. */
const HIP = 27;
/** How far round to the left it hangs (rad): to the front, before the arm on that side; at the side of one whose face is there. */
const [FRONT, SIDE] = [0.72, 1.32] as const;
/** From its middle outwards, how far something goes there; 4: there is nothing. */
function outTo(of: Solid, z: number, turn: number): number {
  let r = 60;
  for (; r > 4 && of(-r * sin(turn), HIP, z + r * cos(turn)) > 0; r -= 0.6);
  return r;
}
/** With less than that of it at the hip, it is no body to hang anything on: a tea glass, a balloon and a simit are all head. */
const SLIGHT = 12;
const trunks = new WeakMap<Figure, Solid>();
/** What it hangs on, glass and all (`solidOf` leaves that out): a bowl has a strap round it, and not its fish. */
function trunkOf(f: Figure): Solid {
  let it = trunks.get(f);
  if (!it) {
    const all = f.parts.filter((part) => part.on === "body").map((part) => (part.both ? both(part.form.solid) : part.form.solid));
    it = all.length === 0 ? f.head : all.length === 1 ? all[0] : join(0, ...all);
    if (outTo(it, f.bodyBall[2], FRONT) < SLIGHT) it = join(0, it, f.head);
    trunks.set(f, it);
  }
  return it;
}

interface Hangs { strap: Bit; at: V3; turn: number }
const hangs = new WeakMap<Figure, Hangs>();
/** Where it hangs on a figure, and the strap that holds it: on the body's surface, over the other shoulder and round its back. */
function hangsOn(f: Figure): Hangs {
  let it = hangs.get(f);
  if (it) return it;
  const body = trunkOf(f);
  const back: Solid = (x, y, z) => body(x, y, -z);
  const y = HIP;
  const mid = f.bodyBall[2];
  const isLow = f.eye.y + f.eye.r > 16;
  const turn = isLow || outTo(body, mid, FRONT) < SLIGHT ? SIDE : FRONT;
  const out = max(9, outTo(body, mid, turn)) + BAG_D + 0.4;
  const place: V3 = [-out * sin(turn), y, mid + out * cos(turn)];
  // Across to the other shoulder; where a face is in the way of that, up at its own side.
  const over = isLow ? 0.62 * place[0] : min(f.shoulder[0], 24) * 0.82;
  const [low, high]: [V3, V3] = [[place[0] + 1, y - BAG_H + 1.5, place[2] - 2], [over, isLow ? f.eye.y - f.eye.r - 9 : f.shoulder[1] - 4, 0]];
  const points: [number, number, number, number][] = [];
  for (const [of, way] of [[body, 1], [back, -1]] as const) {
    for (let i = 0; i <= 9; i++) {
      // Up in front of it, and down behind.
      const u = way > 0 ? i / 9 : 1 - i / 9;
      const [x, h] = [lerp(low[0] + 2, high[0], u), lerp(low[1], high[1], u) + 3 * sin(PI * u)];
      const z = front(of, x, h, 60, -60);
      if (z > -59) points.push([x, h, way * (z + 0.5), 1.35]);
    }
  }
  const xs = points.map((q) => q[0]), ys = points.map((q) => q[1]), zs = points.map((q) => q[2]);
  const strap: Bit = {
    form: {
      solid: points.length > 1 ? rope([...points, points[0]], 0.8) : ball([0, 0, 0], 1), under: (x, h, z) => body(x, h, z) + 0.5,
      from: [min(...xs) - 5, min(...ys) - 5, min(...zs) - 5], to: [max(...xs) + 5, max(...ys) + 5, max(...zs) + 5], fine: 1.5, paint: plain("#6E3D24"),
    },
    stuff: LEATHER,
  };
  hangs.set(f, (it = { strap, at: place, turn }));
  return it;
}

function satchel(shown: Shown, f: Figure, p: Pose, load: Load): void {
  if (load.bag < 0.02) return;
  const { g } = p;
  const { strap, at: place, turn } = hangsOn(f);
  const fade = fadeOf(p, load.bag);
  const { full } = load;
  shown.bones.shade("body");
  shown.bit(strap, shown.bones.body, fade);
  // It hangs by its strap, and swings as it goes.
  const swings = 0.5 * clamp(g.sway + 0.4 * g.lag, -0.3, 0.3);
  const bone = chain(shown.bones.body, at(place[0], place[1] - BAG_H, place[2]), turned([0, -min(turn, 0.85), 0]), turned([0, 0, 0.05 + swings]), at(0, BAG_H, 0), grown(load.bag));
  shown.bones.shade("limb");
  const thick = chain(bone, size(1 + 0.14 * full, 1 + 0.12 * full, 0.85 + 0.5 * full));
  for (let i = 0; i < load.papers; i++) {
    const u = load.papers > 1 ? i / (load.papers - 1) - 0.5 : 0.1;
    shown.bit(sheet, chain(bone, at(12 * u, -BAG_H - 1.5 - 2.4 * full - (i % 2 ? 1.6 : 0), 1.3 - 1.1 * (i % 3)), turned([0, 0, 0.4 * u + (i % 2 ? 0.07 : -0.05)])), fade, tintOf(SHEETS[i % SHEETS.length]));
  }
  shown.bit(bag, thick, fade);
  shown.bit(flap, thick, fade);
  shown.bit(buckle, chain(thick, at(0, 1.9, BAG_D + 1.9)), fade);
}

// ── The hourglass ───────────────────────────────────────────────────────────

/** One bulb over the waist at 0: how wide it is, by how high. */
const BULB: readonly (readonly [r: number, y: number])[] = [[1.1, 0], [2.4, -1.6], [5, -4.4], [6.2, -7.4], [5.8, -10.6]];
const bulb: Bit = { form: { solid: lathe([[0, 0], ...BULB, [0, -10.6]]), from: [-9.4, -13.6, -9.4], to: [9.4, 3, 9.4], fine: 1.35, paint: plain("#DCEBFF") }, stuff: { ...GLAZE, clear: 0.84 } };
/** What is in it: all of it above, and a heap of it below on its floor at 0. */
const sandPaint = fading(-10, 0, "#FFDC8E", "#E9A63C");
const sandAbove: Bit = { form: { solid: lathe([[0, 0], ...BULB.map(([r, y]) => [max(0.7, r - 0.9), y * 0.9] as const), [0, -9.6]]), from: [-8.6, -12.6, -8.6], to: [8.6, 3, 8.6], fine: 1.2, paint: sandPaint }, stuff: MATT };
const heap: Bit = { form: { solid: meet(0.6, ball([0, 0, 0], 5.4, 9.4, 5.4), (_x, y) => y - 0.2), from: [-8.4, -12.4, -8.4], to: [8.4, 3.2, 8.4], fine: 1.2, paint: sandPaint }, stuff: MATT };
const stream: Bit = { form: { solid: limb([0, 0, 0], [0, 9.6, 0], 0.55), from: [-3.4, -3.4, -3.4], to: [3.4, 13, 3.4], fine: 0.62, paint: plain("#F0B54E") }, stuff: MATT };
const WOOD: Bit["stuff"] = { ...VINYL, gloss: 0.4 };
const plate: Bit = { form: { solid: lathe([[0, -1.4], [7.6, -1.4], [8.4, 0], [7.6, 1.4], [0, 1.4]]), from: [-11.4, -4.4, -11.4], to: [11.4, 4.4, 11.4], fine: 1.4, paint: rounded(plain("#96603A")) }, stuff: WOOD };
const post: Bit = { form: { solid: limb([0, -11, 0], [0, 11, 0], 0.95), from: [-4, -15, -4], to: [4, 15, 4], fine: 0.95, paint: plain("#7C4B2B") }, stuff: WOOD };

function hourglass(shown: Shown, f: Figure, p: Pose, load: Load): void {
  if (load.glass < 0.02) return;
  const { g } = p;
  const fade = fadeOf(p, load.glass);
  const held = clamp(load.held, 0, 1);
  const on = glassAt(load);
  // In its hand as soon as it is taken up, where it has one; what has none has it float there.
  const hand = held > 0.01 ? handIn(shown.bones, f, p, -1) : null;
  const up = clamp(load.held - 1, 0, 1);
  const there: V3 = hand ? [max(-54, hand[0] - 3 * up), hand[1] - lerp(1, 12, up), hand[2] + 5] : [on.x + p.aside, on.y - p.lift, 14];
  const floor = glassAt({ ...load, held: 0 });
  const ringing = g.still ? 0 : clamp(load.held - 1.4, 0, 0.6) / 0.6;
  const bone = chain(
    at(lerp(floor.x, there[0], held), lerp(floor.y, there[1], held) - 7 * sin(load.turned) - 1.2 * ringing * abs(sin(g.t * 7)), lerp(13, there[2], held)),
    turned([0.12, 0.3, 0]), turned([0, 0, load.turned + 0.14 * ringing * sin(g.t * 14)]), grown(load.glass), size(0.96, 0.96, 0.96),
  );
  const upside = chain(bone, size(1, -1, 1));
  shown.bones.shade("foot");
  for (const end of [-1, 1]) shown.bit(plate, chain(bone, at(0, end * 11.9, 0)), fade, undefined);
  for (const a of [0.55, 0.55 + (2 * PI) / 3, 0.55 + (4 * PI) / 3]) shown.bit(post, chain(bone, at(7.2 * sin(a), 0, 7.2 * cos(a))), fade);
  const [above, below] = [sandHigh(load.sand), 1 - Math.sqrt(1 - clamp(1 - load.sand, 0, 1))];
  if (above > 0.03) shown.bit(sandAbove, chain(bone, size(above, above, above)), fade);
  if (below > 0.02) shown.bit(heap, chain(bone, at(0, 10.3, 0), size(min(1, 0.45 + 0.75 * below), below, min(1, 0.45 + 0.75 * below))), fade);
  if (load.runs) shown.bit(stream, bone, fade);
  shown.bit(bulb, bone, fade);
  shown.bit(bulb, upside, fade);
}

// ── The door ────────────────────────────────────────────────────────────────

const [HALF, TALL] = [(DOOR.right - DOOR.left) / 2, DOOR.floor - DOOR.top] as const;
/** An arch over the floor at 0, half as wide as `half` and so high, as thick as twice `deep`. */
const arch = (half: number, tall: number, deep: number, round = 0.8): Solid => {
  const flat = (x: number, y: number) => (y > half - tall ? max(abs(x) - half, y) : hypot(x, y - half + tall) - half);
  return meet(round, (x, y) => flat(x, y), (_x, _y, z) => abs(z) - deep);
};
const frame: Bit = {
  form: {
    solid: cut(0.6, arch(HALF + 2.9, TALL + 2.9, 2.6), arch(HALF, TALL, 9, 0.1)), from: [-HALF - 6.4, -TALL - 6.4, -6], to: [HALF + 6.4, 3.4, 6], fine: 1.7,
    paint: rounded(fading(-TALL, 0, "#A76E43", "#6B4226")),
  },
  stuff: WOOD,
};
/** The light of the other side. */
const beyond: Bit = { form: { solid: arch(HALF - 0.1, TALL - 0.1, 0.9, 0.3), from: [-HALF - 3, -TALL - 3, -4.2], to: [HALF + 3, 3, 4.2], fine: 1.6, paint: fading(-TALL, 0, "#FFF6D8", "#FFBE62") }, stuff: { ...MATT, glows: 0.86 } };
/** The leaf, hung on its right edge at 0, with a small window and a knob. */
const pane = block([-HALF, 12 - TALL + 5, 0], 4.6, 5.6, 6, 1.6);
const leaf: Bit = {
  form: {
    solid: ((): Solid => { const whole = arch(HALF - 0.4, TALL - 0.4, 1.3); return (x, y, z) => whole(x + HALF, y, z); })(), from: [-2 * HALF - 3, -TALL - 3, -4.6], to: [3, 3, 4.6], fine: 1.5,
    paint: ((): Paint => {
      const [blue, deep, glass, line] = [fading(-TALL, 0, "#63A4EC", "#3A74BF"), rgb("#2C5A99"), rgb("#FFE9AE"), rgb("#2C5A99")];
      return (x, y, z, nx, ny, nz) => {
        const d = pane(x, y, 0);
        if (abs(nz) > 0.5 && d < 1.1) return d < 0 ? glass : line;
        const panel = max(abs(x + HALF) - 7.4, abs(y + 13.5) - 8.4);
        return mixed(blue(x, y, z, nx, ny, nz), deep, abs(nz) > 0.5 ? 0.75 * soft(abs(panel), 0.9, 0.3) : 0);
      };
    })(),
  },
  stuff: { ...VINYL, gloss: 0.5 },
};
const knob: Bit = { form: { solid: ball([0, 0, 0], 1.9), from: [-5, -5, -5], to: [5, 5, 5], fine: 0.95, paint: plain("#FFD66B") }, stuff: METAL };

function doorway(shown: Shown, p: Pose, load: Load): void {
  if (load.door < 0.02) return;
  const fade = fadeOf(p, load.door);
  const bone = chain(at(DOOR.left + HALF, DOOR.floor, -12), grown(load.door));
  shown.bones.shade("foot");
  shown.bit(frame, bone, fade);
  const open = clamp(load.open, 0, 1.12);
  if (open > 0.01) shown.bit(beyond, chain(bone, at(0, 0, -1.6)), fade);
  // Its free edge comes towards whoever looks.
  const hung = chain(bone, at(HALF, 0, 1), turned([0, 1.18 * open, 0]));
  shown.bit(leaf, hung, fade);
  shown.bit(knob, chain(hung, at(-2 * HALF + 4, -21, 2.6)), fade);
}

// ── The watch ───────────────────────────────────────────────────────────────

const R = 7.4;
const disc = (r: number, deep: number, z = 0): Solid => meet(0.7, (x, y) => hypot(x, y) - r, (_x, _y, d) => abs(d - z) - deep);
const watchCase: Bit = {
  form: {
    solid: join(0.5, cut(0.5, disc(R + 1, 1.9), disc(R - 0.9, 1.6, 1.7)), ring([0, -R - 2.7, 0], 1.9, 0.75, "z")), from: [-R - 4, -R - 8.5, -5], to: [R + 4, R + 4, 5], fine: 0.95,
    paint: fading(-R, R, "#FFD984", "#C98A32"),
  },
  stuff: METAL,
};
const dial: Bit = {
  form: {
    solid: disc(R - 0.7, 0.8), from: [-R - 3, -R - 3, -3.8], to: [R + 3, R + 3, 3.8], fine: 0.85,
    paint: ((): Paint => {
      const [face, ink] = [rgb("#FFFDF4"), rgb("#8A7B62")];
      return (x, y) => (hypot(x, y) > R - 2.3 && hypot(x, y) < R - 1.2 && min(abs(x), abs(y)) < 0.6 ? ink : face);
    })(),
  },
  stuff: MATT,
};
const pointer = (long: number, r: number): Bit => ({ form: { solid: limb([0, 0, 0], [0, -long, 0], r), from: [-3.4, -long - 3.4, -3.4], to: [3.4, 3.4, 3.4], fine: 0.6, paint: plain("#23283A") }, stuff: MATT });
const [hourHand, minuteHand] = [pointer(2.9, 0.78), pointer(4.6, 0.58)];

function watch(shown: Shown, f: Figure, p: Pose, who: Character, [sec, w]: readonly [number, number]): void {
  const out = watchOut(sec) * w;
  if (out < 0.02) return;
  const [x, high] = watchAt(who);
  const body = trunkOf(f);
  const hand = handIn(shown.bones, f, p, 1);
  // Over the hand that has it, its face to you; before the belly where there is none.
  const place: V3 = hand ? [lerp(hand[0], min(hand[0], x + 4), 0.5), min(hand[1] - 6, high + 8), hand[2] + 5] : [x + p.aside, high - p.lift, max(6, front(body, x, high)) + 5];
  const bone = chain(at(place[0], place[1] + 5 * (1 - out), place[2]), turned([-0.2, -0.16, 0]), grown(out));
  const fade = fadeOf(p, out);
  shown.bones.shade("foot");
  shown.bit(watchCase, bone, fade);
  shown.bit(dial, chain(bone, at(0, 0, 0.9)), fade);
  const { hour, minute } = handsAt(clock.now());
  shown.bit(hourHand, chain(bone, at(0, 0, 2), turned([0, 0, hour])), fade);
  shown.bit(minuteHand, chain(bone, at(0, 0, 2.4), turned([0, 0, minute])), fade);
}

/** Draws all of it, for `pose` to call beside what the figure wears and holds (`carry`). False: something of it is still being cast. */
export function bearing(studio: Studio, bones: Bones, f: Figure, p: Pose, has: OnIt, wait = false): boolean {
  if (!bones.limbs) return true;
  const shown = new Shown(studio, bones, p, wait);
  doorway(shown, p, has.load);
  satchel(shown, f, p, has.load);
  hourglass(shown, f, p, has.load);
  if (has.watch) watch(shown, f, p, has.who, has.watch);
  if (has.stoops > 0.02) spectacles(shown, f, p, has.stoops, has.who.frames ?? "#2B2F42");
  shown.end();
  return !shown.lacks;
}

/** Its pieces, for whoever counts their corners. */
export const dayThings = (f: Figure): Record<string, Bit[]> => ({
  satchel: [bag, flap, buckle, sheet, hangsOn(f).strap], hourglass: [bulb, sandAbove, heap, stream, plate, post], door: [frame, beyond, leaf, knob], watch: [watchCase, dial, hourHand, minuteHand],
});
