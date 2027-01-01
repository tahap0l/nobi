// The signs a mascot makes in the air, in the round: the "!" of danger, the "?" of a question, z's, stars, hearts,
// the badge of a decision, and the six signs of what it has in mind with the cloud it dreams them in. The engine
// (owl.ts `drawParticles`) says where each is, how large and how faint, exactly as it says it to the drawn ones;
// here each is a small puffy token of glazed clay that turns a little as it stands there.
//
// A token is made once, 20 units across and white, and takes its colour and its size as it is shown. Round each
// lies a thin edge of the ground's own colour, as round the drawn signs: the same token once more, a little larger
// and just behind it.

import type { Sign } from "../../baykus/aim";
import { signColors } from "../../baykus/ground";
import type { Inks } from "../../baykus/signs";
import type { Form } from "../cast";
import { at, chain, size, turned } from "../figure";
import { ball, join, limb, rope, type Solid, type V3 } from "../solids";
import { AWAY, type Stuff } from "../studio";
import { tintOf, type Bit, type Shown } from "./kit";

const { sin, cos, abs, max, min, hypot, PI } = Math;
/** A token is made so large: what is shown `size` across is this, sized. */
const MADE = 20;

type Pt = readonly [number, number];
/** How far a place is from the edge of a flat shape with these corners: below 0 inside it. */
function outline(pts: readonly Pt[]): (x: number, y: number) => number {
  return (x, y) => {
    let best = Infinity;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j];
      const [bx, by] = pts[i];
      const [ex, ey] = [bx - ax, by - ay];
      const u = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9)));
      best = min(best, hypot(x - ax - ex * u, y - ay - ey * u));
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -best : best;
  };
}
/** Points along a curve with two handles, from a to d. */
const bezier = (a: Pt, b: Pt, c: Pt, d: Pt, n = 10): Pt[] => Array.from({ length: n }, (_, i) => { const t = i / n; const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]] as const; });
const bow = (a: Pt, b: Pt, c: Pt, n = 6): Pt[] => bezier(a, [a[0] + (2 / 3) * (b[0] - a[0]), a[1] + (2 / 3) * (b[1] - a[1])], [c[0] + (2 / 3) * (b[0] - c[0]), c[1] + (2 / 3) * (b[1] - c[1])], c, n);

/** A flat shape blown up like a cushion: `thick` at its middle, and round all along its edge. */
function puffed(flat: (x: number, y: number) => number, thick: number): Solid {
  return (x, y, z) => {
    const e = flat(x, y);
    const r = thick * (0.55 + 0.45 * min(1, max(0, -e / (1.6 * thick))));
    const [u, v] = [max(e + r, 0), max(abs(z) - thick + r, 0)];
    return hypot(u, v) + min(max(e + r, abs(z) - thick + r), 0) - r;
  };
}

const S = MADE;
const GLOSSY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.78, glows: 0.3 };
const token = (solid: Solid, half = 0.62 * S, deep = 5.5, fine = 1.25): Bit => {
  const form: Form = { solid, from: [-half - 3, -half - 3, -deep - 2], to: [half + 3, half + 3, deep + 2], fine, paint: () => [1, 1, 1] };
  return { form, stuff: GLOSSY };
};

const HEART = outline([...bezier([0, 0.44 * S], [-0.72 * S, 0.02 * S], [-0.42 * S, -0.64 * S], [0, -0.1 * S]), ...bezier([0, -0.1 * S], [0.42 * S, -0.64 * S], [0.72 * S, 0.02 * S], [0, 0.44 * S])]);
const star = (r: number, cx = 0, cy = 0): ((x: number, y: number) => number) => {
  const tips: Pt[] = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
  // Hollow sides, as a star of four points has them; not to its very middle, or it would be four threads.
  return outline(tips.flatMap((tip, i) => bow(tip, [cx + 0.16 * (tip[0] + tips[(i + 1) % 4][0] - 2 * cx), cy + 0.16 * (tip[1] + tips[(i + 1) % 4][1] - 2 * cy)], tips[(i + 1) % 4], 5)));
};
const DROP = outline([...bezier([0, -0.55 * S], [0.12 * S, -0.25 * S], [0.36 * S, -0.02 * S], [0.36 * S, 0.18 * S], 6), ...Array.from({ length: 9 }, (_, i): Pt => [0.36 * S * cos((i / 8) * PI), 0.18 * S + 0.36 * S * sin((i / 8) * PI)]), ...bezier([-0.36 * S, 0.18 * S], [-0.36 * S, -0.02 * S], [-0.12 * S, -0.25 * S], [0, -0.55 * S], 6)]);
const MOON = ((): ((x: number, y: number) => number) => {
  // A circle with another taken out of it, whose middle lies up and to the right.
  const [r, cutR, far, cx] = [0.48 * S, 0.4 * S, 0.26 * S, -0.07 * S];
  const [ox, oy] = [cx + far * cos(-0.5), far * sin(-0.5)];
  return (x, y) => max(hypot(x - cx, y) - r, cutR - hypot(x - ox, y - oy));
})();
const EYE = outline([...bow([-0.52 * S, 0], [0, -0.62 * S], [0.52 * S, 0], 10), ...bow([0.52 * S, 0], [0, 0.62 * S], [-0.52 * S, 0], 10)]);
const box = (w: number, h: number, r: number, cy = 0) => (x: number, y: number): number => hypot(max(abs(x) - w / 2 + r, 0), max(abs(y - cy) - h / 2 + r, 0)) + min(max(abs(x) - w / 2 + r, abs(y - cy) - h / 2 + r), 0) - r;

/** Every token there is. */
const T = {
  heart: token(puffed(HEART, 4.4)),
  star: token(puffed(star(0.5 * S), 3.2), 0.5 * S + 1),
  drop: token(puffed(DROP, 4.4)),
  dot: token(ball([0, 0, 0], 0.5 * S), 0.5 * S, 0.5 * S, 1.7),
  z: token(rope([[-0.5 * S, -0.5 * S, 0, 2.5], [0.5 * S, -0.5 * S, 0, 2.5], [-0.5 * S, 0.5 * S, 0, 2.5], [0.5 * S, 0.5 * S, 0, 2.5]], 0.6), 0.5 * S + 2.5, 3),
  bang: token(join(0, limb([0, -0.43 * S, 0], [0, 0.1 * S, 0], 0.15 * S, 0.075 * S), ball([0, 0.37 * S, 0], 0.11 * S)), 0.5 * S + 1, 3.4, 1.05),
  question: token(join(0, rope([...Array.from({ length: 8 }, (_, i): [number, number, number, number] => { const a = PI * (1.08 + (1.2 * i) / 7); return [0.24 * S * cos(a), -0.2 * S + 0.24 * S * sin(a), 0, 0.075 * S]; }), [0, 0.02 * S, 0, 0.075 * S], [0, 0.14 * S, 0, 0.075 * S]], 0.8), ball([0, 0.4 * S, 0], 0.1 * S)), 0.5 * S + 1, 2.6, 0.95),
  badge: token(puffed((x, y) => hypot(x, y) - 0.5 * S, 3.4), 0.5 * S + 1, 3.6, 1.5),
  /** A stroke of the tick or the cross, from 0 along x for the badge's width: it is stretched as it is drawn. */
  stroke: token(limb([0, 0, 0], [S, 0, 0], 0.11 * S), S + 2.4, 2.4, 1.1),
  moon: token(puffed(MOON, 4)),
  window: token(puffed((x, y) => max(box(1.04 * S, 0.82 * S, 0.13 * S)(x, y), -box(0.84 * S, 0.47 * S, 0.05 * S, 0.075 * S)(x, y)), 3.2), 0.55 * S, 3.4, 1.15),
  pane: token(puffed(box(0.9 * S, 0.53 * S, 0.06 * S, 0.075 * S), 1.7), 0.5 * S, 1.8, 1.5),
  lids: token(puffed((x, y) => abs(EYE(x, y) + 0.06 * S) - 0.06 * S, 2.6), 0.55 * S, 2.8, 1.05),
  white: token(puffed(EYE, 1.8), 0.55 * S, 1.9, 1.5),
  pupil: token(ball([0, 0, 0], 0.17 * S, 0.17 * S, 0.12 * S), 0.2 * S, 0.14 * S, 1.1),
  note: token(join(0.5, ((): Solid => { const head = ball([0, 0, 0], 0.25 * S, 0.18 * S, 0.17 * S); const [c, s] = [cos(-0.35), sin(-0.35)]; return (x, y, z) => { const [px, py] = [x + 0.15 * S, y - 0.3 * S]; return head(px * c + py * s, py * c - px * s, z); }; })(), rope([[0.07 * S, 0.24 * S, 0, 0.07 * S], [0.07 * S, -0.42 * S, 0, 0.07 * S], [0.3 * S, -0.3 * S, 0, 0.075 * S], [0.37 * S, -0.02 * S, 0, 0.06 * S]], 0.6)), 0.55 * S, 3.6, 0.95),
  /** The puffs of a cloud, 20 high: it is as wide as it is stretched. */
  cloud: token(join(2, ...([[-0.3, 0.1, 0.34], [-0.1, -0.14, 0.4], [0.18, -0.1, 0.37], [0.34, 0.1, 0.3], [0.04, 0.16, 0.38]] as const).map(([dx, dy, r]) => ball([dx * S * (30 / 21), dy * S, 0], r * S, r * S, 0.2 * S))), 0.82 * S, 0.22 * S, 1.9),
} satisfies Record<string, Bit>;

/** What lies behind a token: the ground's own colour, unlit. */
const behind = (bit: Bit): Bit => ({ form: bit.form, stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 1 } });
const BACK = Object.fromEntries(Object.entries(T).map(([name, bit]) => [name, behind(bit)])) as Record<keyof typeof T, Bit>;

interface Thing { bit: Bit; x: number; y: number; z: number; size: V3; turn: V3; a: number; flip: number }
interface Shown1 {
  kind: keyof typeof T;
  x: number; y: number;
  /** How wide and how high it is, how far it is turned (rad about z), and how faint. */
  w: number; h: number; turn: number; a: number;
  color: string;
  /** The edge round it, in the picture's units; 0: none. */
  edge: number;
  /** How far before the others it stands, and whether it keeps still instead of turning a little. */
  z: number; calm: boolean;
}

/** So far before the figure the signs stand: before a snout, a beak, a hat's brim. */
const BEFORE = 50;

/**
 * What is in the air this frame. The engine fills it in as it goes through its signs; the tokens are shown in the
 * studio's picture, and what is only drawn (a voice's arcs, a huff) waits until that picture lies on the canvas.
 */
export class Air {
  /** What goes round the head is so far before and behind its middle: `z` for a token that circles it. */
  static round(front: number): number {
    return 36 * front - BEFORE;
  }

  private readonly all: Shown1[] = [];
  private readonly things: Thing[] = [];
  private readonly drawn: (() => void)[] = [];
  /** 1, or −1 where everything is the other way round, as a trick is that is done to the left. */
  side = 1;
  private readonly t: number;
  private readonly still: boolean;

  constructor(t: number, still: boolean) {
    this.t = t;
    this.still = still;
  }

  /** How far before the signs' own depth a token stands that is `z` before the figure's middle. */
  static before(z: number): number {
    return z - BEFORE;
  }

  /** A thing of its own: its middle at x, y as the canvas has them and `z` before the figure's middle, sized and turned (rad). */
  thing(bit: Bit, x: number, y: number, z: number, size: number | V3, turn: V3, a: number): void {
    if (a > 0.01) this.things.push({ bit, x: x * this.side, y, z, size: typeof size === "number" ? [size, size, size] : size, turn: [turn[0], turn[1] * this.side, turn[2] * this.side], a, flip: this.side });
  }

  /** A token `size` across with its middle at x, y, as the canvas has them. */
  put(kind: keyof typeof T, x: number, y: number, size: number, a: number, color: string, edge = 0, turn = 0, more: Partial<Shown1> = {}): void {
    if (a > 0.01 && size > 0.05) this.all.push({ kind, x: x * this.side, y, w: size, h: size, turn: turn * this.side, a, color, edge, z: 0, calm: false, ...more });
  }

  /** The badge of a decision: a disc with a tick that draws itself in two strokes (`d`: 0..1), or a cross. */
  badge(x: number, y: number, r: number, a: number, yes: boolean, d: number, edge: number): void {
    const FX = signColors();
    this.put("badge", x, y, 2 * r, a, yes ? FX.ok : FX.no, edge, 0, { calm: true });
    const stroke = (x0: number, y0: number, x1: number, y1: number) => {
      const long = hypot(x1 - x0, y1 - y0);
      if (long > 0.05 * r) this.put("stroke", x0, y0, 1, a, FX.ink, 0, Math.atan2(y1 - y0, x1 - x0), { w: long, h: r, z: 0.32 * r, calm: true });
    };
    if (yes) {
      const [p, q, e] = [[x - r * 0.45, y + r * 0.02], [x - r * 0.12, y + r * 0.34], [x + r * 0.5, y - r * 0.32]];
      const first = min(1, d / 0.35);
      stroke(p[0], p[1], p[0] + (q[0] - p[0]) * first, p[1] + (q[1] - p[1]) * first);
      if (d > 0.35) { const k = (d - 0.35) / 0.65; stroke(q[0], q[1], q[0] + (e[0] - q[0]) * k, q[1] + (e[1] - q[1]) * k); }
    } else {
      const arm = r * 0.4;
      const one = min(1, d * 2);
      stroke(x - arm, y - arm, x - arm + 2 * arm * one, y - arm + 2 * arm * one);
      if (d > 0.5) { const two = (d - 0.5) * 2; stroke(x + arm, y - arm, x + arm - 2 * arm * two, y - arm + 2 * arm * two); }
    }
  }

  /** One of the six signs of what it has in mind, in its own colour. */
  sign(what: Sign, x: number, y: number, s: number, a: number, inks: Inks, edge: number): void {
    const k = s / MADE;
    if (what === "heart") this.put("heart", x, y, s, a, inks.tint, edge);
    else if (what === "moon") this.put("moon", x, y, s, a, inks.tint, edge);
    else if (what === "note") this.put("note", x, y, s, a, inks.tint, edge);
    else if (what === "spark") {
      this.put("star", x - 0.08 * s, y + 0.07 * s, s, a, inks.tint, edge);
      this.put("star", x + 0.34 * s, y - 0.3 * s, 0.4 * s, a, inks.tint, edge);
    } else if (what === "window") {
      this.put("window", x, y, s, a, inks.tint, edge, 0, { calm: true });
      this.put("pane", x, y, s, a, inks.ground, 0, 0, { calm: true, z: -0.4 * k });
    } else {
      // Two lids, and what looks out between them.
      this.put("white", x, y, s, a, inks.ground, edge, 0, { calm: true });
      this.put("lids", x, y, s, a, inks.tint, 0, 0, { calm: true, z: 0.6 * k });
      this.put("pupil", x, y, s, a, inks.tint, 0, 0, { calm: true, z: 1.6 * k });
    }
  }

  /** The small cloud a sleeper dreams in, `w` wide and `h` high, and one of the bubbles that lead up to it. */
  cloud(x: number, y: number, w: number, h: number, a: number, fill: string, rim: string, wide: number): void {
    this.put("cloud", x, y, h, a, rim, 0, 0, { w: (w * 21) / 30 + 2 * wide, h: h + 2 * wide, z: -4, calm: true });
    this.put("cloud", x, y, h, a, fill, 0, 0, { w: (w * 21) / 30, z: -3, calm: true });
  }
  bubble(x: number, y: number, r: number, a: number, fill: string, rim: string, wide: number): void {
    this.put("dot", x, y, 2 * (r + wide), a, rim, 0, 0, { z: -4, calm: true });
    this.put("dot", x, y, 2 * r, a, fill, 0, 0, { z: -3 + r, calm: true });
  }

  /** What is only drawn, and lies over the figure: once its picture is on the canvas. */
  after(draw: () => void): void {
    this.drawn.push(draw);
  }

  /** The tokens, into the studio's picture: where the canvas would have them, and a little before the figure. */
  show(shown: Shown): void {
    if (shown.studio.shading) return;
    const ground = tintOf(signColors().edge);
    shown.bones.shade("head");
    for (const { bit, x, y, z, size: [sx, sy, sz], turn, a, flip } of this.things) {
      const k = 1 - z / AWAY;
      shown.bit(bit, chain(at(x * k, y * k, z), turned(turn), size(sx * k * flip, sy * k, sz * k)), a);
    }
    this.all.forEach((one, i) => {
      const z = BEFORE + one.z;
      // What is nearer looks larger: made smaller by as much, it is where and as large as it was drawn.
      const k = 1 - z / AWAY;
      const sway = this.still || one.calm ? 0 : 0.42 * sin(this.t * 1.7 + 1.9 * i);
      const deep = (min(one.w, one.h) / MADE) * k;
      const bone = (more: number, flat: number) => chain(at(one.x * k, one.y * k, z), turned([0, sway, one.turn]), size(((one.w + more) / MADE) * k, ((one.h + more) / MADE) * k, deep * flat));
      // Its edge is itself once more, wider and flatter, so that it looks out all round it and nowhere before it.
      // A faint sign has none, or it would be a smudge of its own.
      if (one.edge > 0) shown.bit(BACK[one.kind], bone(2 * one.edge, 0.5), one.a * one.a * one.a, ground);
      shown.bit(T[one.kind], bone(0, 1), one.a, tintOf(one.color));
    });
  }

  /** What was drawn meanwhile, now that the figure lies on the canvas. */
  done(): void {
    for (const draw of this.drawn) draw();
  }
}

/** Every token, for whoever counts their corners. */
export const tokens = (): Record<string, Bit[]> => Object.fromEntries(Object.entries(T).map(([name, bit]) => [name, [bit]]));
