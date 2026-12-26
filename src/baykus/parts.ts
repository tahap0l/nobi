// Parts more than one character has: ears that stand on the crown, paws and
// talons, wings and arms, snouts and beaks. Each is drawn in the frame it hangs
// in; what makes a character its own (cast.ts) is which it has, in what shape.

import { shape, sym, type Outline, type Shape, type Stage } from "./stage";
import type { Palette } from "./cast";

const GROUND = 48;

/** What every palette starts from: how eyes answer to a request, and flesh tones. */
export const COMMON = {
  irisAmber: "#FF9A1C",
  irisRed: "#FF3F4E",
  blush: "#FF8FA6",
  tongue: "#F27C86",
  claw: "#3A2A22",
} as const;

/** A lighter or darker neighbour of a colour, for the second tone of a part. */
export function tone(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = by > 0 ? 255 : 0;
  const k = Math.abs(by);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Stands something on the crown, `phi` round from the middle: it slides with the
 * head's turn and narrows towards the edge. Inside `draw`, x runs outwards.
 */
export function onCrown(
  s: Stage, head: Outline, side: number, phi: number, sink: number, draw: (facing: number) => void,
): void {
  const { ctx } = s;
  const p = side * phi + s.yaw;
  const sn = Math.sin(p);
  const x = s.a * sn;
  ctx.save();
  ctx.translate(x, head.topAt(x) + sink);
  // What stands in the middle keeps its side while the head only trembles to rest: a spring comes to nought from both sides.
  if (sn < -1e-4) ctx.scale(-1, 1);
  draw(0.6 + 0.4 * Math.abs(Math.cos(p)));
  ctx.restore();
}

/** An ear: the outer shape, and what is inside it. */
export function ear(
  s: Stage, head: Outline, side: number, phi: number, sink: number, lean: number,
  outer: Shape, outerFill: string | CanvasGradient, inner?: Shape, innerFill?: string, more?: () => void,
): void {
  const { ctx } = s;
  onCrown(s, head, side, phi, sink, (facing) => {
    ctx.rotate(lean + s.quiver + s.lag * 0.5 + s.twitch(side) * 0.9);
    const big = 1 + 0.2 * s.small;
    ctx.scale(facing * big, big);
    s.fill(outer, outerFill);
    if (inner && innerFill) s.fade(s.d1, () => s.fill(inner, innerFill));
    if (more) s.fade(s.d1, more);
  });
}

// ── Feet ────────────────────────────────────────────────────────────────────

const PAW = sym([0, 42.6], [6, 42.6], [9, 46], [8.2, 50.4], [3, 51.4], [0, 51.4]);

export function paws(s: Stage, C: Palette, x = 11, wide = 1, more?: () => void): void {
  for (let side = -1; side <= 1; side += 2) {
    s.foot(side * x, () => {
      s.ctx.save();
      s.ctx.scale(wide, 1);
      s.fill(PAW, C.feet);
      s.solid("paw", 0, 46, 8, C.shadow, 0.55, 0);
      s.fade(s.d1 * s.d2, () =>
        s.strokes(C.crease, 0.9, (c) => {
          for (let k = -1; k <= 1; k += 2) {
            c.moveTo(k * 2.7, 46.6);
            c.quadraticCurveTo(k * 2.9, 48.6, k * 2.5, 50.2);
          }
        }),
      );
      s.ctx.restore();
      more?.();
    });
  }
}

/** A bird's feet: three toes forward, with claws on a big mascot. */
export function talons(s: Stage, C: Palette, x = 10, claws = true): void {
  for (let side = -1; side <= 1; side += 2) {
    s.foot(side * x, () => {
      for (let k = -1; k <= 1; k++) {
        const cx = k * 3.9;
        s.dot(cx, GROUND - 0.4 + (k === 0 ? 0.7 : 0), 2.5, 2.9, C.feet, k * -0.18);
        if (claws && s.d2 > 0.01) s.fade(s.d2, () => s.dot(cx + k * 0.3, GROUND + 2 + (k === 0 ? 0.7 : 0), 1.1, 1.2, C.claw));
      }
    });
  }
}

// ── Limbs (drawn hanging down from the shoulder, outwards is −x) ────────────

const ARM = shape([0, -5], [-7.5, -1], [-9.6, 12], [-8, 23], [-2.4, 29], [4, 26.4], [5.6, 14], [5, 1]);
const ARM_PAW = shape([-7.6, 19.4], [-1.6, 17.4], [4.2, 19.8], [4.6, 25.4], [-0.8, 29.6], [-6.8, 26.8]);

/** A furry arm and its paw; `sock` colours the fur from the elbow down. */
export function arm(s: Stage, C: Palette, sock?: string): void {
  s.fill(ARM, s.down2("arm", -4, 28, C.wing, C.wingTip));
  s.solid("arm", -2, 10, 17, C.shadow, 0.7, 0.35);
  if (sock) {
    s.fade(s.d1, () => {
      s.fill(SOCK, sock);
    });
  }
  s.fill(ARM_PAW, C.feet);
  s.fade(s.d1 * s.d2, () =>
    s.strokes(C.crease, 0.9, (c) => {
      c.moveTo(-3.6, 25.4);
      c.lineTo(-3.4, 28.2);
      c.moveTo(0, 25.6);
      c.lineTo(0.1, 28.6);
    }),
  );
}
const SOCK = shape([-9.2, 12, 1], [-5, 14.6], [-2, 11.6], [1.6, 14.8], [5.8, 12, 1], [4.6, 26], [-1.6, 29.4], [-7.6, 25]);

const WING = shape(
  [0, -5], [-9.4, -1], [-12.4, 11], [-10.4, 22], [-7.4, 31, 1], [-5, 27], [-1.4, 33.4, 1], [0.4, 28], [4.4, 30, 1], [5.8, 16], [4.6, 1],
);
const WING_EDGE = shape([-1, -3.6], [-8, 0.4], [-11, 11], [-9.4, 21], [-7.6, 28, 1], [-7.4, 20], [-8.2, 11], [-5.4, 2.6]);

/** A feathered wing: three quills at the tip, and coverts on a big mascot. */
export function wing(s: Stage, C: Palette): void {
  s.fill(WING, s.down2("wing", -4, 32, C.wing, C.wingTip));
  s.solid("wing", -3, 12, 19, C.shadow, 0.75, 0.4);
  s.fade(s.d1 * 0.75, () => s.fill(WING_EDGE, C.wingEdge));
  s.fade(s.d1 * s.d2 * 0.8, () =>
    s.strokes(C.wingEdge, 1, (c) => {
      for (let r = 0; r < 3; r++) {
        const y = 7 + r * 6.4;
        c.moveTo(-5.6, y);
        c.quadraticCurveTo(-3.6, y + 3.4, -1.4, y + 0.3);
        c.quadraticCurveTo(0.6, y + 3.2, 3.4, y - 0.3);
      }
    }),
  );
}

// ── Noses and mouths (x = 0 is where the snout points) ─────────────────────

const NOSE = sym([0, -2.5], [2.4, -2.9], [3.9, -1.6], [2.6, 1.1], [0.9, 2.5], [0, 2.7]);

export function nose(s: Stage, C: Palette, y: number, k = 1): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(k * (1 + 0.25 * s.small), k * (1 + 0.25 * s.small));
  s.fill(NOSE, C.nose);
  s.fade(s.d1 * 0.65, () => s.dot(-1.2, -1.5, 1.3, 0.7, "#FFFFFF", -0.35));
  ctx.restore();
}

/** What a dizzy eye of radius `r` shows, turning its own way on each side. */
export function spiral(s: Stage, r: number, side: number, color: string): void {
  const turns = 1.6 + 0.8 * s.d1;
  const rot = s.still ? 0 : s.t * 7 * side;
  s.strokes(color, Math.max(1.6, 0.7 * s.px), (c) => {
    for (let i = 0; i <= 36; i++) {
      const u = i / 36;
      const a = u * turns * Math.PI * 2 + rot;
      const far = (0.12 + 0.76 * u) * r;
      if (i === 0) c.moveTo(Math.cos(a) * far, Math.sin(a) * far);
      else c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    }
  });
}

/** The line from the nose and a small smile, or the mouth when it opens. */
export function mouth(s: Stage, C: Palette, y: number, w = 4.6, line = C.line): void {
  const o = s.mouth;
  if (o > 0.02) {
    s.dot(0, y + 1.6 * o, w * (0.72 + 0.1 * o), 0.8 + 3.8 * o, C.mouth);
    s.dot(0, y + 0.8 + 3.4 * o, w * 0.46, 1.9 * o, C.tongue);
    return;
  }
  // Pleased, the corners go up; low or stern, they come down.
  const curl = 1.9 + 1.2 * s.happy - 1.5 * Math.min(1, Math.abs(s.slant));
  s.fade(s.d1, () =>
    s.strokes(line, 1.25, (c) => {
      c.moveTo(0, y - 2.4);
      c.lineTo(0, y);
      c.moveTo(-w, y - 0.6);
      c.quadraticCurveTo(-w * 0.5, y + curl, 0, y);
      c.quadraticCurveTo(w * 0.5, y + curl, w, y - 0.6);
    }),
  );
}

/** Whiskers: three a side, only on a big mascot; they lift with joy. */
export function whiskers(s: Stage, color: string, x: number, y: number, len = 13): void {
  s.fade(s.d1 * s.d2 * 0.7, () =>
    s.strokes(color, 0.7, (c) => {
      for (let side = -1; side <= 1; side += 2) {
        for (let k = -1; k <= 1; k++) {
          const rise = k * 2.6 - 2 * s.happy + 2 * s.down;
          c.moveTo(side * x, y + k * 1.5);
          c.quadraticCurveTo(side * (x + len * 0.55), y + k * 2 + rise * 0.3 - 0.8, side * (x + len), y + k * 1.6 + rise);
        }
      }
    }),
  );
}

const scaledCache = new Map<Shape, Map<number, Shape>>();

/** A part stretched along its length, kept in 24 steps so a blend makes no garbage. */
export function scaled(part: Shape, ky: number): Shape {
  const step = Math.round(ky * 24);
  if (step === 24) return part;
  let kept = scaledCache.get(part);
  if (!kept) scaledCache.set(part, (kept = new Map()));
  let out = kept.get(step);
  if (!out) kept.set(step, (out = part.map((v, i) => (i % 2 && v < 0 ? (v * step) / 24 : v))));
  return out;
}

/** A small beak that drops its lower half to call. */
export function beak(s: Stage, C: Palette, upper: Shape): void {
  const { ctx } = s;
  const o = s.mouth;
  if (o > 0.02) {
    s.dot(0, -1.6 + 3 * o, 4.4, 1 + 4.6 * o, C.mouth);
    s.dot(0, -1 + 6.4 * o, 2.7, 1.4 * o + 0.3, C.beakDark);
  }
  ctx.save();
  ctx.translate(0, -1.6 * o);
  s.fill(upper, C.beak);
  s.model("beak", 0, -6, 8, C.beakDark, 0.9, 0.9);
  ctx.restore();
}

/** Rows of little arcs, like the tips of breast feathers. */
export function feathers(s: Stage, color: string, rows: readonly (readonly [y: number, n: number, gap: number])[]): void {
  s.strokes(color, 1.35, (c) => {
    for (const [y, n, gap] of rows) {
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * gap;
        c.moveTo(x - 2.5, y - 1.2);
        c.quadraticCurveTo(x, y + 3.2, x + 2.5, y - 1.2);
      }
    }
  });
}
