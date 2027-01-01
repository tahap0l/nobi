// The letter a mascot brings when a long run has ended (core/letter.ts): an envelope in its hand, whose seal says how
// sure the result is, in its colour and in its sign, for whoever can't tell the colours apart. And the note it runs off
// with, when it is sent to put an agent to work. The engine (owl.ts) says where the hand is and how far what it holds is
// out; nothing else of the drawing stands anywhere else.

import type { Seal } from "../core/letter";
import { roundRect } from "../core/round-rect";
import type { Stage } from "./stage";

/** Half its width and its height, in hundredths of the mascot's width, and how far its seal reaches. */
export const HALF: readonly [x: number, y: number] = [18, 12.5];
const SEAL = 7.4;

/** The wax, its light side and its dark one, and the sign in it. What holds in part only is a pale one. */
export const WAX: Record<Seal, readonly [light: string, dark: string, sign: string]> = {
  verified: ["#43C987", "#15804C", "#FFFFFF"],
  partly: ["#EAF8EF", "#B5E0C6", "#15804C"],
  untested: ["#A9B3C7", "#66728C", "#FFFFFF"],
  asks: ["#FFB648", "#C97500", "#FFFFFF"],
  failed: ["#F4716A", "#B3261E", "#FFFFFF"],
  said: ["#B98A62", "#7C5230", "#FFFFFF"],
};

/** The sign in the wax, round 0, 0. */
function sign(c: CanvasRenderingContext2D, seal: Seal): void {
  switch (seal) {
    case "verified": case "partly":
      c.moveTo(-3.1, 0.3);
      c.lineTo(-0.8, 2.7);
      c.lineTo(3.3, -2.3);
      break;
    case "untested":
      c.moveTo(-3, 0);
      c.lineTo(3, 0);
      break;
    case "asks":
      c.moveTo(-1.9, -1.9);
      c.bezierCurveTo(-1.7, -4.3, 2.3, -4.1, 2.1, -1.6);
      c.bezierCurveTo(2, -0.3, 0.1, -0.1, 0.1, 1.5);
      c.moveTo(0.1, 3.6);
      c.lineTo(0.1, 3.7);
      break;
    case "failed":
      c.moveTo(-2.4, -2.4);
      c.lineTo(2.4, 2.4);
      c.moveTo(2.4, -2.4);
      c.lineTo(-2.4, 2.4);
      break;
    // Nothing to say of it: a ring, as a stamp leaves one.
    case "said":
      c.moveTo(2.6, 0);
      c.arc(0, 0, 2.6, 0, Math.PI * 2);
      break;
  }
}

/** With its middle at `x, y`, so far out (`w`, 0–1), and leaning by `turn`. */
export function envelope(s: Stage, w: number, seal: Seal, x: number, y: number, turn: number): void {
  const { ctx } = s;
  const [a, b] = HALF;
  s.fade(Math.min(1, w * 1.7) * s.d1, () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const k = 0.4 + 0.6 * w;
    ctx.scale(k, k);
    // What lies behind it is in its shade.
    ctx.beginPath();
    roundRect(ctx, -a + 0.6, -b + 1.5, 2 * a, 2 * b, 2.6);
    ctx.fillStyle = "#1A14103A";
    ctx.fill();
    ctx.beginPath();
    roundRect(ctx, -a, -b, 2 * a, 2 * b, 2.4);
    ctx.fillStyle = s.down2("letter/paper", -b, b, "#FFFDF6", "#EADFC8");
    ctx.fill();
    // The two folds below, and the flap over them.
    s.strokes("#CDBE9F", 0.9, (c) => {
      c.moveTo(-a + 1.4, b - 1.2);
      c.lineTo(-3.4, 1.6);
      c.moveTo(a - 1.4, b - 1.2);
      c.lineTo(3.4, 1.6);
    });
    ctx.beginPath();
    ctx.moveTo(-a + 0.8, -b + 0.7);
    ctx.lineTo(-2, 1.6);
    ctx.quadraticCurveTo(0, 3.2, 2, 1.6);
    ctx.lineTo(a - 0.8, -b + 0.7);
    ctx.closePath();
    ctx.fillStyle = s.down2("letter/flap", -b, 3, "#FFF9EA", "#F0E4CA");
    ctx.fill();
    s.strokes("#C9B893", 0.9, (c) => {
      c.moveTo(-a + 0.8, -b + 0.7);
      c.lineTo(-2, 1.6);
      c.quadraticCurveTo(0, 3.2, 2, 1.6);
      c.lineTo(a - 0.8, -b + 0.7);
    });
    // The seal holds the flap down.
    const [light, dark, mark] = WAX[seal];
    ctx.translate(0, 1.2);
    s.dot(0.3, 0.9, SEAL, SEAL, "#1A141040");
    s.dot(0, 0, SEAL, SEAL, s.grad(`letter/wax/${seal}`, (c) => {
      const wax = c.createRadialGradient(-2.4, -2.8, 0.5, 0, 0, SEAL);
      wax.addColorStop(0, light);
      wax.addColorStop(1, dark);
      return wax;
    }));
    s.strokes(mark, 1.9, (c) => sign(c, seal));
    ctx.restore();
  });
}

/** The note: a sheet with a few lines on it and a corner turned down. The same place, and the same way out. */
export function note(s: Stage, w: number, x: number, y: number, turn: number): void {
  const { ctx } = s;
  const [a, b] = [11, 13.5];
  const ear = 6;
  s.fade(Math.min(1, w * 1.7) * s.d1, () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const k = 0.4 + 0.6 * w;
    ctx.scale(k, k);
    const sheet = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(-a + dx, -b + dy);
      ctx.lineTo(a - ear + dx, -b + dy);
      ctx.lineTo(a + dx, -b + ear + dy);
      ctx.lineTo(a + dx, b + dy);
      ctx.lineTo(-a + dx, b + dy);
      ctx.closePath();
    };
    sheet(0.6, 1.5);
    ctx.fillStyle = "#1A14103A";
    ctx.fill();
    sheet(0, 0);
    ctx.fillStyle = s.down2("note/paper", -b, b, "#FFFDF6", "#EFE6D2");
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(a - ear, -b);
    ctx.lineTo(a - ear, -b + ear);
    ctx.lineTo(a, -b + ear);
    ctx.closePath();
    ctx.fillStyle = "#D9CBAC";
    ctx.fill();
    s.strokes("#8C98B4", 1.7, (c) => {
      for (const [line, long] of [[-3.5, 14], [1, 14], [5.5, 8]] as const) {
        c.moveTo(-7, line);
        c.lineTo(-7 + long, line);
      }
    });
    ctx.restore();
  });
}
