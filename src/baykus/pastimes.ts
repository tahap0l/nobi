// What a mascot does with its own hands (src/core/pastime.ts): the hat it knits while the user focuses, and the
// umbrella it holds while it rains. Drawn by weight `w` (0..1) like what it works with (props.ts), and moved as
// little as can be: a run lasts for hours, and so does a wet day.

import { clamp, lerp, seg } from "../core/anim";
import { roundRect } from "../core/round-rect";
import type { Stage } from "./stage";

/** Wool for a hat: itself, its shade, the cuff, what is knitted into it and the bobble, that one's shade, and a lighter stitch. */
export interface Wool {
  main: string;
  dark: string;
  cuff: string;
  yarn: string;
  fluff: string;
  light: string;
}

/** In turn, one a run, from the second on: the first and the last are the wool of the hat it may have from the season (clothes.ts). */
export const YARNS: readonly Wool[] = [
  { main: "#E3A02F", dark: "#7A3E10", cuff: "#BF7A1C", yarn: "#FFF3DC", fluff: "#A8845C", light: "#F3C365" },
  { main: "#3F9470", dark: "#17463A", cuff: "#2E7658", yarn: "#FFF1D6", fluff: "#A8906C", light: "#74C09F" },
  { main: "#4C88CC", dark: "#1C3E72", cuff: "#376CAA", yarn: "#FFF1D6", fluff: "#A8906C", light: "#86B5EA" },
  { main: "#EDE0CA", dark: "#A08863", cuff: "#D3BF9E", yarn: "#CB4462", fluff: "#6E1838", light: "#FFFAF0" },
  { main: "#9066C8", dark: "#432A78", cuff: "#714BA8", yarn: "#FFE9CC", fluff: "#A8845C", light: "#B898E2" },
  { main: "#CB4462", dark: "#6E1838", cuff: "#A42F50", yarn: "#FFE9CC", fluff: "#A8745C", light: "#E97B93" },
];

/** A stitch every two seconds, and a moment of it is all that moves. */
const STITCH = 2;
const MOVES = 0.36;

/** How far the needles have dipped, −1..1: the one and the other in turn. */
export function dip(t: number): number {
  const u = t % STITCH;
  return u < MOVES ? Math.sin((u / MOVES) * Math.PI) * (Math.floor(t / STITCH) % 2 ? -1 : 1) : 0;
}
/** Seconds until they dip again; 0 while they do. */
export const untilDip = (t: number): number => (t % STITCH < MOVES ? 0 : STITCH - (t % STITCH));

/** How much of it shows, `w` of it taken up: like clothes, and unlike a laptop, in the folded island as well. */
const seen = (s: Stage, w: number): number => Math.min(1, w * 1.6) * seg(100 / s.px, 20, 24);

/** Where the work hangs on the needles, and how much of it hangs there at the end. */
const TOP = 32;
const LONG = 21;
const CUFF = 6;
/** The ball lies here. */
const BALL = { x: 26, floor: 53 } as const;

/** A hat in the making: the cuff first, then the rest of it, with a zigzag knitted into it. `done`: 0 to 1. */
export function knitting(s: Stage, w: number, done: number, yarn: number): void {
  const { ctx } = s;
  const C = YARNS[yarn % YARNS.length];
  const id = `knit/${yarn % YARNS.length}`;
  s.fade(seen(s, w), () => {
    ctx.save();
    // Grown in place, like the props; in the pill it is a little larger than itself.
    const k = (0.5 + 0.5 * w) * (1 + 0.2 * s.small);
    ctx.translate(0, 40);
    ctx.scale(k, k);
    ctx.translate(0, -40);
    const beat = s.still ? 0 : dip(s.t);
    const long = lerp(3, LONG, clamp(done, 0, 1));
    const end = TOP + long;
    // What is left of the ball, and the thread that comes of it.
    const r = lerp(6.8, 3.6, done);
    s.strokes(C.main, 1.3, (c) => {
      c.moveTo(BALL.x - r * 0.4, BALL.floor - 1.7 * r);
      c.quadraticCurveTo(BALL.x - 3, 38 + 1.4 * Math.abs(beat), 12, TOP - 1);
    });
    s.dot(BALL.x, BALL.floor - r, r, r, s.down2(`${id}/ball`, BALL.floor - 13, BALL.floor, C.light, C.cuff));
    s.strokes(C.dark, 0.8, (c) => {
      for (const k of [-0.5, 0.1, 0.7]) {
        c.moveTo(BALL.x - r * 0.75, BALL.floor - r + k * r);
        c.quadraticCurveTo(BALL.x, BALL.floor - r + k * r - r * 0.6, BALL.x + r * 0.75, BALL.floor - r + k * r * 0.8);
      }
    });
    // The work: what has just been knitted is at the needles, the cuff at its lower edge.
    const cuff = Math.min(CUFF, long);
    if (long > cuff) {
      ctx.beginPath();
      ctx.rect(-12, TOP, 24, long - cuff + 1);
      ctx.fillStyle = s.down2(`${id}/cloth`, TOP, TOP + LONG, C.light, C.main);
      ctx.fill();
      // The zigzag goes round as on the hat, eight units above the cuff.
      const y = end - CUFF - 6.5;
      if (y > TOP + 1.6) {
        s.strokes(C.yarn, 1.7, (c) => {
          for (let i = 0; i <= 8; i++) (i ? c.lineTo : c.moveTo).call(c, -12 + i * 3, y + (i % 2 ? -1.7 : 1.7));
        });
      }
    }
    ctx.beginPath();
    roundRect(ctx, -13.2, end - cuff, 26.4, cuff, 2.2);
    ctx.fillStyle = C.cuff;
    ctx.fill();
    s.strokes(C.dark, 0.7, (c) => {
      for (let x = -10; x <= 10; x += 4) {
        c.moveTo(x, end - cuff + 1.2);
        c.lineTo(x, end - 1.2);
      }
    });
    // The needles cross where the work is, a bead at the end of each. Dark at the edges, or on a belly of straw nobody sees them.
    for (const [color, width] of [["#5E3A1E", 3.6], ["#F0CE98", 1.9]] as const) {
      s.strokes(color, width, (c) => {
        for (const side of [-1, 1]) {
          c.moveTo(-15 * side, TOP + 1.6 + side * beat * 1.6);
          c.lineTo(18 * side, TOP - 10 - side * beat * 1.6);
        }
      });
    }
    for (const side of [-1, 1]) s.dot(18 * side, TOP - 10 - side * beat * 1.6, 2.3, 2.3, "#5E3A1E");
    ctx.restore();
  });
}

// ── The umbrella ────────────────────────────────────────────────────────────

/** Half its width, how high it arches, and its panels. */
const WIDE = 45;
const ARCH = 24;
const PANELS = 5;
/** How far it leans over whoever holds it. */
const LEAN = 0.34;

/** Held in the right hand, behind everything else of the mascot. `roof`: no higher than this is there room. */
export function umbrella(s: Stage, w: number, shoulder: { x: number; y: number }, roof: number, grip?: readonly [number, number]): void {
  const { ctx } = s;
  // The hand is where the limb ends that is a little raised (owl.ts `drawLimb`), as far out as the rim has room; or where it says it is.
  const [gx, gy] = grip ?? [Math.min(shoulder.x + 13, 47), shoulder.y + 19];
  // The middle of its rim, as high as the arch, leaning, has room for.
  const up = Math.hypot(WIDE * Math.sin(LEAN), ARCH * Math.cos(LEAN));
  const rim = roof + up + 2;
  const long = (gy - rim) / Math.cos(LEAN);
  s.fade(seen(s, w), () => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-LEAN - (1 - w) * 0.5);
    s.strokes("#8A5A2B", 2.4, (c) => {
      c.moveTo(0, -long * w);
      c.lineTo(0, 9);
      c.quadraticCurveTo(0, 14, -4, 14);
      c.quadraticCurveTo(-7, 14, -7, 10.6);
    });
    ctx.translate(0, -long * w);
    // It opens as it is taken up.
    ctx.scale(0.3 + 0.7 * w, 1);
    const at = (i: number) => -WIDE + (2 * WIDE * i) / PANELS;
    // From rib to rib the cloth hangs in a bow; the ribs meet at the top.
    const edge = (c: CanvasRenderingContext2D, from: number, to: number) => {
      for (let i = from; i > to; i--) c.quadraticCurveTo((at(i) + at(i - 1)) / 2, -6.5, at(i - 1), 0);
    };
    ctx.beginPath();
    ctx.moveTo(-WIDE, 0);
    ctx.bezierCurveTo(-WIDE * 0.86, -ARCH * 0.92, -WIDE * 0.4, -ARCH, 0, -ARCH);
    ctx.bezierCurveTo(WIDE * 0.4, -ARCH, WIDE * 0.86, -ARCH * 0.92, WIDE, 0);
    edge(ctx, PANELS, 0);
    ctx.closePath();
    ctx.fillStyle = s.down2("umbrella", -ARCH, 0, "#FFCF5C", "#F0A32E");
    ctx.fill();
    // Every other panel is in the shade.
    ctx.beginPath();
    for (let i = 1; i < PANELS; i += 2) {
      const bow = (x: number) => x * 0.72;
      ctx.moveTo(0, -ARCH);
      ctx.quadraticCurveTo(bow(at(i)), -ARCH * 0.86, at(i), 0);
      ctx.quadraticCurveTo((at(i) + at(i + 1)) / 2, -6.5, at(i + 1), 0);
      ctx.quadraticCurveTo(bow(at(i + 1)), -ARCH * 0.86, 0, -ARCH);
    }
    ctx.fillStyle = "#D9822A66";
    ctx.fill();
    s.strokes("#8A5A2B", 2.2, (c) => {
      c.moveTo(0, -ARCH);
      c.lineTo(0, -ARCH - 2.4);
    });
    ctx.restore();
  });
}
