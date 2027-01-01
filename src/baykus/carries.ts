// What a mascot on the desktop has with it, beside what it wears and works with: a satchel with what is still to come
// today, an hourglass for the timer that runs, a small door it holds open when it is time to go, and the watch it looks at
// before that. Somebody tells it how far each of them is (src/buddy/day.ts); how they come, swing and go is here, for the
// drawn mascots and for those in the round alike (src/clay/things/day.ts).
//
// Drawn in the way of its other props (props.ts): by weight, grown in place. To the right and to the left are the viewer's.

import { Ease, Spring, clamp, lerp, seg } from "../core/anim";
import { roundRect } from "../core/round-rect";
import type { Character } from "./cast";
import { shape, trace, type Stage } from "./stage";
import type { Trick } from "./tricks";
import { bump, go, there } from "./fidgets";

const TAU = Math.PI * 2;

/** So long it takes to turn the hourglass over (s). */
const TURNS = 0.95;
/** With the door open it stands so far beside it. */
const ASIDE = 9;

/** What there is to see of all that this frame. */
export interface Load {
  /** The satchel: how much of it is there, how full it is (0..1), and how many papers look out of it. */
  bag: number;
  full: number;
  papers: number;
  /** The hourglass: how much of it is there, how much sand is above (0..1), how far it is turned (rad), whether it stands on
   * the floor (0), goes along at its side (1) or is held up (2), and the sand that runs in it now. */
  glass: number;
  sand: number;
  turned: number;
  held: number;
  runs: boolean;
  /** The door: how much of it is there, and how far it stands open. */
  door: number;
  open: number;
}

export class Carries {
  /** How full the satchel is, 0: it has none. And how many papers look out of it. */
  full = 0;
  papers = 0;
  /** How much sand is above, 0 to 1; null: no timer runs. */
  sand: number | null = null;
  /** The hourglass is held up: time is over. */
  up = false;
  /** It is time to go. */
  door = false;
  /** On its way the hourglass goes along at its side. */
  away = false;

  private readonly bagW = new Spring(0, 0.5, 0.72);
  private readonly fullW = new Spring(0, 0.6, 0.6);
  private readonly glassW = new Spring(0, 0.42, 0.78);
  private readonly heldW = new Spring(0, 0.4, 0.7);
  private readonly doorW = new Spring(0, 0.5, 0.8);
  private readonly openW = new Spring(0, 0.6, 0.62);
  private turnT = -1;
  private above = 0;
  private still = false;

  /** A timer begins: it turns the hourglass over, once that is there. */
  turn(): void {
    this.turnT = 0;
  }

  step(dt: number, still: boolean): void {
    this.still = still;
    this.bagW.target = this.full > 0 ? 1 : 0;
    // An empty one goes as it was last seen.
    if (this.full > 0) this.fullW.target = this.full;
    this.glassW.target = this.sand !== null || this.up ? 1 : 0;
    if (this.sand !== null) this.above = this.sand;
    this.heldW.target = this.up ? 2 : this.away ? 1 : 0;
    this.doorW.target = this.door ? 1 : 0;
    // It opens once it is there, and closes before it goes.
    this.openW.target = this.door && this.doorW.value > 0.6 ? 1 : 0;
    for (const spring of [this.bagW, this.fullW, this.glassW, this.heldW, this.doorW, this.openW]) {
      if (spring.settled) spring.set(spring.target);
      // Where nothing may travel, it is where it belongs, and only what comes and goes does so softly.
      else if (still && (spring === this.heldW || spring === this.fullW || spring === this.openW)) spring.set(spring.target);
      else spring.step(dt);
    }
    if (this.turnT >= 0 && (this.turnT += dt) >= TURNS) this.turnT = -1;
    if (still) this.turnT = -1;
  }

  /** Nothing of it moves by itself. */
  get calm(): boolean {
    return this.turnT < 0 && [this.bagW, this.fullW, this.glassW, this.heldW, this.doorW, this.openW].every((spring) => spring.settled);
  }

  /** How fast its quickest part goes, in hundredths of the mascot's width a second. */
  get speed(): number {
    if (this.turnT >= 0) return 120;
    const v = (spring: Spring, reach: number) => Math.abs(spring.velocity) * reach;
    return Math.max(v(this.bagW, 14), v(this.fullW, 8), v(this.glassW, 20), v(this.heldW, 50), v(this.doorW, 40), v(this.openW, 30), this.up && !this.still ? 30 : 0);
  }

  /** How far it steps aside for the door, and how far the wing at that door is out to it (0..1). */
  get aside(): number {
    return -ASIDE * (this.still ? Math.round(this.doorW.value) : clamp(this.doorW.value, 0, 1.1));
  }
  get holdsOpen(): number {
    return clamp(this.openW.value, 0, 1);
  }
  /** How far the other wing is with the hourglass: down to turn it over, up to show it (0..1). */
  get turnsIt(): number {
    return this.turnT >= 0 ? bump(this.turnT, 0, TURNS) : 0;
  }
  get showsIt(): number {
    return clamp(this.heldW.value - 1, 0, 1) * clamp(this.glassW.value, 0, 1);
  }

  load(): Load {
    const u = this.turnT >= 0 ? Ease.inOut(clamp(this.turnT / (0.86 * TURNS), 0, 1)) : 1;
    return {
      bag: this.bagW.value, full: clamp(this.fullW.value, 0, 1.1), papers: this.papers,
      glass: this.glassW.value, sand: clamp(this.above, 0, 1), turned: Math.PI * (1 - u), held: clamp(this.heldW.value, 0, 2.1),
      runs: this.sand !== null && this.sand > 0 && !this.up && this.turnT < 0,
      door: this.doorW.value, open: this.openW.value,
    };
  }
}

/** Grows a thing in its place. */
function grown(s: Stage, w: number, x: number, y: number, draw: () => void): void {
  if (w <= 0.02 || s.d1 <= 0.01) return;
  const { ctx } = s;
  const k = 0.5 + 0.5 * Math.min(w, 1.1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  s.fade(Math.min(1, w * 1.6) * s.d1, draw);
  ctx.restore();
}

// ── The satchel ─────────────────────────────────────────────────────────────

const LEATHER = { light: "#BE7A44", main: "#96572F", dark: "#552D1A", strap: "#7A4528" } as const;
const PAPERS = ["#FFF9EA", "#DCEBFF", "#FFF3C9", "#FFE1DC", "#E4F5DF"] as const;

/** Where it hangs: at the hip to the left, as wide as the body is there. */
export function hip(who: Character): { x: number; y: number } {
  const wide = (who.body ?? who.head).a;
  return { x: -clamp(0.66 * wide, 15, 27), y: 27 };
}

/** Its strap, from the other shoulder across the chest: under the head, and under the wings. */
export function strap(s: Stage, who: Character, load: Load): void {
  if (load.bag <= 0.02) return;
  const { ctx } = s;
  const { x, y } = hip(who);
  const over = Math.min(who.shoulder.x, 26);
  s.fade(Math.min(1, load.bag * 1.6) * s.d1, () => {
    for (const [color, wide] of [[LEATHER.dark, 4.2], [LEATHER.strap, 2.8]] as const) {
      ctx.beginPath();
      ctx.moveTo(over, Math.min(who.shoulder.y, 12) - 3);
      ctx.quadraticCurveTo(0.35 * over, 0.62 * y + 2, x + 6, y - 5);
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.stroke();
    }
  });
}

/** A bag with a flap and a buckle; the fuller it is the rounder, and the more looks out of it. */
export function satchel(s: Stage, who: Character, load: Load): void {
  const { ctx } = s;
  const { x, y } = hip(who);
  grown(s, load.bag, x, y, () => {
    const full = load.full;
    const wide = 9.4 + 1.7 * full;
    const tall = 7.2 + 1.6 * full;
    ctx.rotate(0.06 + 0.5 * clamp(s.sway + 0.4 * s.lag, -0.3, 0.3));
    for (let i = load.papers - 1; i >= 0; i--) {
      // Side by side, each a little askew and a little higher than the next.
      const at = load.papers > 1 ? i / (load.papers - 1) - 0.5 : 0.1;
      ctx.save();
      ctx.translate(1.3 * wide * at, -tall);
      ctx.rotate(0.42 * at + (i % 2 ? 0.07 : -0.05));
      ctx.beginPath();
      roundRect(ctx, -3.3, -5.4 - 2.6 * full - (i % 2 ? 1.5 : 0), 6.6, 13, 0.9);
      ctx.fillStyle = PAPERS[i % PAPERS.length];
      ctx.fill();
      ctx.strokeStyle = "#8A7F6A66";
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    roundRect(ctx, -wide, -tall, 2 * wide, 2 * tall, 3.4 + 1.2 * full);
    ctx.fillStyle = s.down2("bag", -9, 9, LEATHER.main, LEATHER.dark);
    ctx.fill();
    // The flap: over two thirds of it, and a little askew when there is much below.
    ctx.beginPath();
    ctx.moveTo(-wide - 0.4, -tall + 2.4);
    ctx.quadraticCurveTo(-wide - 0.2, -tall - 1, -wide + 3, -tall - 1);
    ctx.lineTo(wide - 3, -tall - 1);
    ctx.quadraticCurveTo(wide + 0.2, -tall - 1, wide + 0.4, -tall + 2.4);
    ctx.lineTo(wide - 0.6, 1.2);
    ctx.quadraticCurveTo(0, 5.2, -wide + 0.6, 1.2);
    ctx.closePath();
    ctx.fillStyle = s.down2("flap", -9, 5, LEATHER.light, LEATHER.main);
    ctx.fill();
    ctx.strokeStyle = LEATHER.dark;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.beginPath();
    roundRect(ctx, -2, 0.4, 4, 5, 1.1);
    ctx.fillStyle = "#F2C25E";
    ctx.fill();
  });
}

// ── The hourglass ───────────────────────────────────────────────────────────

/** Where it stands, by its middle, and half its height. */
const FLOOR = { x: -50, y: 36 } as const;
const HALF = 13;
/** At its side, and held up beside its face. */
const SIDE = { x: -43, y: 20 } as const;
const HIGH = { x: -49, y: -15 } as const;
/** One bulb, above the waist; the sand in it stands as high as there is of it. */
const BULB = shape([-0.9, 0], [-6.4, -4.6], [-6.2, -10.6, 1], [6.2, -10.6, 1], [6.4, -4.6], [0.9, 0]);
const SAND = { light: "#FFD987", main: "#EDB04A" } as const;

/** Where it is, by how it is held: on the floor, at its side or up. The body's own lift goes with what it holds. */
export function glassAt(load: Load): { x: number; y: number } {
  const [a, b] = [clamp(load.held, 0, 1), clamp(load.held - 1, 0, 1)];
  return { x: lerp(lerp(FLOOR.x, SIDE.x, a), HIGH.x, b), y: lerp(lerp(FLOOR.y, SIDE.y, a), HIGH.y, b) };
}

/** How high sand stands in a bulb that is `share` full, as a part of the bulb: narrow at the waist, it is soon some way up. */
export const sandHigh = (share: number): number => Math.sqrt(clamp(share, 0, 1));

export function hourglass(s: Stage, load: Load): void {
  const { ctx } = s;
  const { x, y } = glassAt(load);
  const ringing = clamp(load.held - 1.4, 0, 0.6) / 0.6;
  // Half a turn lifts it off the floor.
  const lifted = y - 7 * Math.sin(load.turned) - (s.still ? 0 : 1.2 * ringing * Math.abs(Math.sin(s.t * 7)));
  grown(s, load.glass, x, lifted, () => {
    ctx.rotate(load.turned + (s.still ? 0 : 0.14 * ringing * Math.sin(s.t * 14)));
    for (const way of [1, -1]) {
      ctx.save();
      // Below it is the same bulb, upside down.
      ctx.scale(1, way);
      s.fill(BULB, "#DCEBFF59");
      ctx.beginPath();
      const share = way > 0 ? load.sand : 1 - load.sand;
      if (share > 0.004) {
        ctx.save();
        const high = 9.6 * sandHigh(share);
        ctx.rect(-8, way > 0 ? -high : -10.6, 16, way > 0 ? high + 0.4 : 9.6 * (1 - Math.sqrt(1 - share)) + 0.2);
        ctx.clip();
        s.fill(BULB, s.down2(way > 0 ? "sand" : "sand/low", -10, 0, SAND.light, SAND.main));
        ctx.restore();
      }
      s.strokes("#8FA6C8", 1, (c) => trace(c, BULB, BULB.length / 2));
      ctx.restore();
    }
    if (load.runs) s.strokes(SAND.main, 1.1, (c) => { c.moveTo(0, -0.6); c.lineTo(0, 9.4); });
    s.strokes("#FFFFFFb0", 1.1, (c) => { c.moveTo(-3.9, -9); c.quadraticCurveTo(-4.7, -6.6, -3.6, -4.4); });
    for (const end of [-1, 1]) {
      ctx.beginPath();
      roundRect(ctx, -8.4, end > 0 ? 10.2 : -HALF, 16.8, 2.8, 1.3);
      ctx.fillStyle = end > 0 ? "#7A4A2A" : "#9A623A";
      ctx.fill();
    }
    for (const side of [-1, 1]) s.strokes("#8A5330", 1.3, (c) => { c.moveTo(side * 7.4, -10.4); c.lineTo(side * 7.4, 10.4); });
  });
}

// ── The door ────────────────────────────────────────────────────────────────

/** Where its opening is: from there to there, and from the floor up. A press in it goes in. */
export const DOOR = { left: 35, right: 61, top: -9, floor: 50.5 } as const;

/** A small door in its frame, with the light of the other side behind it. */
export function doorway(s: Stage, load: Load): void {
  const { ctx } = s;
  const { left, right, top, floor } = DOOR;
  const middle = (left + right) / 2;
  grown(s, load.door, middle, floor, () => {
    ctx.translate(-middle, -floor);
    const arch = (by: number) => {
      const r = (right - left) / 2 + by;
      ctx.beginPath();
      ctx.moveTo(left - by, floor);
      ctx.lineTo(left - by, top + (right - left) / 2);
      ctx.arc(middle, top + (right - left) / 2, r, Math.PI, TAU);
      ctx.lineTo(right + by, floor);
      ctx.closePath();
    };
    arch(3);
    ctx.fillStyle = s.down2("door/frame", top, floor, "#8E5D38", "#5F3A20");
    ctx.fill();
    arch(0);
    const light = clamp(load.open, 0, 1);
    ctx.fillStyle = "#3A2A3E";
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= light;
    ctx.fillStyle = s.grad("door/light", (c) => {
      const g = c.createLinearGradient(0, top, 0, floor);
      g.addColorStop(0, "#FFF6D6");
      g.addColorStop(0.7, "#FFD886");
      g.addColorStop(1, "#FFB95C");
      return g;
    });
    ctx.fill();
    ctx.restore();
    // The leaf hangs on the right, and comes towards whoever looks as it opens: narrower, and its free edge taller.
    ctx.save();
    arch(0);
    ctx.clip();
    const angle = 1.18 * clamp(load.open, 0, 1.15);
    const free = right - (right - left) * Math.cos(angle);
    const near = 5 * Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(right, top + 2);
    ctx.lineTo(free, top + 1 - near);
    ctx.lineTo(free, floor + near);
    ctx.lineTo(right, floor);
    ctx.closePath();
    ctx.fillStyle = s.down2("door/leaf", top, floor, "#4F8FD8", "#2F62A8");
    ctx.fill();
    ctx.strokeStyle = "#1F4378";
    ctx.lineWidth = 1;
    ctx.stroke();
    const along = (u: number) => free + (right - free) * u;
    if (right - free > 6) {
      s.strokes("#9CC6F5", 1, (c) => { c.moveTo(along(0.24), top + 14); c.lineTo(along(0.78), top + 14); c.lineTo(along(0.78), 16); c.lineTo(along(0.24), 16); c.closePath(); });
    }
    s.dot(along(0.14), 23, 1.7 * Math.max(0.5, Math.cos(angle)), 1.7, "#FFD66B");
    ctx.restore();
  });
}

// ── The watch ───────────────────────────────────────────────────────────────

/** What time the watch shows; a picture that must always come out the same has its own. */
export const clock = { now: () => new Date() };
/** The hands of a watch at `date` (rad from the twelve, clockwise). */
export function handsAt(date: Date): { hour: number; minute: number } {
  const minute = date.getMinutes() + date.getSeconds() / 60;
  return { hour: (((date.getHours() % 12) + minute / 60) / 12) * TAU, minute: (minute / 60) * TAU };
}

/** How far out it has taken its watch, `sec` seconds into the look at it. */
export const watchOut = (sec: number): number => there(sec, 0.1, 0.55, 2.1, 2.55, 0, 0.08);
/** Where it holds it, under its face wherever that is, and how large it is. */
const WATCH = { x: 15, y: 18, r: 7.6 } as const;
export const watchAt = (who: Character): readonly [x: number, y: number] => [WATCH.x, Math.max(WATCH.y, Math.min(37, who.eye.y + who.eye.r + 9))];

/** The watch in its hand, `sec` seconds into the look at it. */
export function watch(s: Stage, who: Character, sec: number, w: number): void {
  const out = watchOut(sec) * w;
  if (out <= 0.02) return;
  const [there, high] = watchAt(who);
  const [x, y] = [lerp(there - 9, there, out), lerp(high + 12, high, out)];
  s.strokes("#D9A441", 1.1, (c) => { c.moveTo(4, high + 15); c.quadraticCurveTo(8, high + 24, x, y + 6); });
  grown(s, out, x, y, () => {
    s.dot(0, -WATCH.r - 1.2, 1.7, 1.7, "#D9A441");
    s.dot(0, 0, WATCH.r + 1.4, WATCH.r + 1.4, "#B97A2A");
    s.dot(0, 0, WATCH.r + 0.5, WATCH.r + 0.5, "#F2C25E");
    s.dot(0, 0, WATCH.r - 0.9, WATCH.r - 0.9, "#FFFDF4");
    const { hour, minute } = handsAt(clock.now());
    for (const [turn, long, wide] of [[hour, 3.2, 1.6], [minute, 4.9, 1.1]] as const) {
      s.strokes("#2B2F42", wide, (c) => { c.moveTo(0, 0); c.lineTo(Math.sin(turn) * long, -Math.cos(turn) * long); });
    }
  });
}

/** It looks at its watch, and up again: is it time? Only ever asked for (`OwlEngine.act`). */
export const LOOKS_AT_WATCH: Trick = {
  name: "watch",
  dur: 2.7,
  small: true,
  look(to, sec) {
    const down = there(sec, 0.15, 0.5, 1.85, 2.2, 0, 0.04);
    const up = there(sec, 1.9, 2.2, 2.5, 2.68, 0, 0);
    to("gazeX", 0.5 * down);
    to("gazeY", -0.95 * down + 0.3 * up);
    to("nod", 3 * down - 1 * up);
    to("wingR", 0.16 * watchOut(sec));
    to("tuft", 0.25 * down + 0.5 * up);
    to("eye", 1 + 0.07 * up);
  },
  move(m, sec) {
    m.hold = 0.4 * watchOut(sec);
    m.roll = 0.07 * there(sec, 0.15, 0.5, 1.85, 2.2);
    // A foot that won't wait.
    m.tall = -0.012 * seg(sec, 0.7, 0.8) * (1 - seg(sec, 1.7, 1.8)) * Math.abs(Math.sin(sec * 12));
    m.lean = 0.012 * go(sec, 0.2, 0.7) * (1 - seg(sec, 2, 2.5));
  },
  beats: [[1.9, (k) => k.blink()]],
};
