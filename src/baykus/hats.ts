// The hats that came after the first eight (`HATS` in src/core/outfit.ts), drawn flat: simply, each in its own frame
// as the first eight are (clothes.ts), the middle of its lower edge at 0, 0 and up as −y. The figure in the round has
// them as things of clay (src/clay/things/hats.ts); these stand in where there is no graphics card, and for whoever
// wants the mascots flat. Their gradients are kept under "on/", so that a hat never takes a character's own.

import { clamp, lerp } from "../core/anim";
import type { Outfit } from "../core/outfit";
import type { Stage } from "./stage";

const TAU = Math.PI * 2;

/** Half as wide as each of them is at its lower edge, how high it is, and half as wide as it is up there (`HALF` and `HIGH` in clothes.ts). */
export const LATER: Partial<Record<Outfit, readonly [half: number, high: number, broad: number]>> = {
  fes: [13.5, 19.5, 11], kalpak: [22, 21.5, 17], yazma: [22, 17.5, 6], toque: [17.6, 27, 19], mortar: [17, 13, 20], wreath: [19.6, 8, 22],
  nightcap: [22, 24, 12], helmet: [22, 18, 8], rainhat: [22, 17.5, 8],
};

/** The colour `k` of the way from one (#rrggbb) to another. */
function mix(from: string, to: string, k: number): string {
  const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => clamp(Math.round(lerp(part(from, i), part(to, i), k)), 0, 255).toString(16).padStart(2, "0")).join("");
}

/** Fills the path lighter at its top and darker below: all the shading a small flat hat needs. */
function shaded(s: Stage, id: string, y0: number, y1: number, main: string, dark: string): void {
  s.ctx.fillStyle = s.down2(`on/${id}${main}`, y0, y1, mix(main, "#FFFFFF", 0.16), mix(main, dark, 0.6));
  s.ctx.fill();
}

/** The path of something pulled on: `w` wide at its lower edge, which lies on a forehead, `top` wide at its height `h`. */
function pulled({ ctx }: Stage, w: number, h: number, top: number, sag: number, round = 0.7): void {
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.bezierCurveTo(-w * 1.04, -h * round, -top, -h, 0, -h);
  ctx.bezierCurveTo(top, -h, w * 1.04, -h * round, w, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -w, 0);
  ctx.closePath();
}

/** A cord from the top of a hat over its edge at x, y, and a tuft that hangs there and swings. */
function tassel(s: Stage, fromY: number, x: number, y: number, long: number, sway: number, color: string): void {
  const { ctx } = s;
  s.strokes(color, 1.5, (c) => {
    c.moveTo(0, fromY);
    c.quadraticCurveTo(x * 0.6, fromY - 1.6, x, y);
  });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.9 * sway + 0.2 * s.lag);
  s.strokes(color, 1.5, (c) => {
    c.moveTo(0, 0);
    c.lineTo(0, long - 4);
  });
  ctx.beginPath();
  ctx.moveTo(-1.2, long - 5);
  ctx.lineTo(1.2, long - 5);
  ctx.lineTo(2.4, long);
  ctx.lineTo(-2.4, long);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function fes(s: Stage, sag: number, sway: number): void {
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(-13.5, 0);
  ctx.lineTo(-10, -17);
  ctx.quadraticCurveTo(0, -19.4, 10, -17);
  ctx.lineTo(13.5, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -13.5, 0);
  ctx.closePath();
  shaded(s, "fes", -17, 2, "#C42436", "#6A0E20");
  s.dot(0, -17, 9.8, 2.2, "#D94055");
  tassel(s, -17.4, 11.6, -15.6, 14, sway, "#1C1622");
}

function kalpak(s: Stage, sag: number): void {
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.bezierCurveTo(-23, -10, -19, -19, -15, -19.5);
  // Its top is folded in along its middle.
  ctx.quadraticCurveTo(-5, -20.5, 0, -17);
  ctx.quadraticCurveTo(5, -20.5, 15, -19.5);
  ctx.bezierCurveTo(19, -19, 23, -10, 22, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -22, 0);
  ctx.closePath();
  shaded(s, "kalpak", -20, 3, "#3A3444", "#121018");
  // Curls of lambskin.
  s.fade(s.d1 * 0.6, () => {
    const at: [number, number][] = [];
    for (let j = 0; j < 3; j++) for (let i = -3; i <= 3; i++) at.push([i * 5.6 + (j % 2 ? 2.8 : 0), -4.4 - j * 4.8 + 0.5 * sag * (1 - (i / 4) ** 2)]);
    ctx.beginPath();
    for (const [x, y] of at) {
      ctx.moveTo(x + 1.5, y);
      ctx.arc(x, y, 1.5, 0, Math.PI);
    }
    ctx.strokeStyle = "#5F586C";
    ctx.lineWidth = Math.max(0.9, 0.4 * s.px);
    ctx.stroke();
  });
}

const OYA = ["#FF6F91", "#FFD66B", "#FFFFFF", "#B98AF0"] as const;

function yazma(s: Stage, sag: number, sway: number): void {
  const { ctx } = s;
  // Its two ends, tied behind: they show to one side of the head.
  ctx.save();
  ctx.translate(20, -1);
  ctx.rotate(-0.5 + 0.7 * sway);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(8.6, 3.4);
  ctx.lineTo(9.8, 8);
  ctx.lineTo(1.4, 4.4);
  ctx.closePath();
  ctx.fillStyle = "#0E5F68";
  ctx.fill();
  ctx.restore();
  pulled(s, 22, 15.6, 14.5, sag);
  shaded(s, "yazma", -15, 3, "#1FA6A0", "#0E5F68");
  s.fade(s.d1, () => {
    const spots: [number, number][] = [[-13, -5.6], [-5.4, -10.6], [3.4, -5.4], [11.6, -9.4], [-0.6, -1.6]];
    ctx.beginPath();
    for (const [x, y] of spots) {
      ctx.moveTo(x + 2.1, y);
      ctx.arc(x, y, 2.1, 0, TAU);
    }
    ctx.fillStyle = "#FFF6E6";
    ctx.fill();
    ctx.beginPath();
    for (const [x, y] of spots) {
      ctx.moveTo(x + 0.8, y);
      ctx.arc(x, y, 0.8, 0, TAU);
    }
    ctx.fillStyle = "#FF6F91";
    ctx.fill();
  });
  // The lace along its edge, a blossom of its own colour each.
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    s.dot((2 * u - 1) * 21, 4 * sag * u * (1 - u) + 0.8, 1.9, 1.7, OYA[i % OYA.length]);
  }
}

function toque(s: Stage, sag: number, sway: number): void {
  const { ctx } = s;
  // What stands on its band, full and soft: it leans after the head.
  ctx.save();
  ctx.translate(0, -8);
  ctx.rotate(0.28 * sway);
  ctx.beginPath();
  ctx.moveTo(-15.6, 0);
  ctx.bezierCurveTo(-27, -3, -25, -16.4, -13.4, -16.4);
  ctx.bezierCurveTo(-10, -21.6, 3, -22, 7, -17);
  ctx.bezierCurveTo(19, -19.6, 27.4, -8, 16.8, 0);
  ctx.closePath();
  shaded(s, "puff", -20, 0, "#FFFFFF", "#AEBBD4");
  s.fade(s.d1 * 0.5, () =>
    s.strokes("#B4C0D8", 0.9, (c) => {
      for (const x of [-9.4, 0, 9.4]) {
        c.moveTo(x, -1);
        c.quadraticCurveTo(x * 1.3, -8, x * 1.2, -13.6);
      }
    }),
  );
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-17.6, 0);
  ctx.lineTo(-17.6, -9);
  ctx.quadraticCurveTo(0, 2 * sag - 9, 17.6, -9);
  ctx.lineTo(17.6, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -17.6, 0);
  ctx.closePath();
  shaded(s, "toque", -9, 3, "#FFFFFF", "#BCC8DE");
}

function mortar(s: Stage, sag: number, sway: number): void {
  const { ctx } = s;
  pulled(s, 17, 8.4, 13, sag);
  shaded(s, "cap", -8, 3, "#2E2D3C", "#101018");
  // Its board, a corner to the front.
  ctx.beginPath();
  ctx.moveTo(-24.6, -9.6);
  ctx.lineTo(0, -14.4);
  ctx.lineTo(24.6, -9.6);
  ctx.lineTo(0, -5);
  ctx.closePath();
  shaded(s, "board", -14, -5, "#3A394C", "#15151E");
  s.dot(0, -10, 2.2, 1.2, "#F2C25E");
  tassel(s, -10, 19.6, -9.2, 13, sway, "#F2C25E");
}

const PETALS = ["#FF7C93", "#FFD66B", "#FFFFFF", "#B98AF0", "#FF9A5C"] as const;

function wreath(s: Stage, sag: number): void {
  const { ctx } = s;
  const at = (u: number): [number, number] => [(2 * u - 1) * 19.6, 4 * sag * u * (1 - u) - 2.2];
  s.strokes("#3F9552", 4.4, (c) => {
    c.moveTo(...at(0));
    c.quadraticCurveTo(0, 2 * sag - 2.2, ...at(1));
  });
  for (let i = 0; i < 5; i++) {
    const [x, y] = at(0.08 + 0.21 * i);
    // Five petals round a heart.
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU - 0.3;
      ctx.moveTo(x + 2.4 * Math.cos(a) + 2.1, y - 1 + 2.4 * Math.sin(a));
      ctx.arc(x + 2.4 * Math.cos(a), y - 1 + 2.4 * Math.sin(a), 2.1, 0, TAU);
    }
    ctx.fillStyle = PETALS[i % PETALS.length];
    ctx.fill();
    s.dot(x, y - 1, 1.5, 1.5, "#F6B422");
  }
}

function nightcap(s: Stage, sag: number, sway: number): void {
  const { ctx } = s;
  // Up from its cuff and over to one side, where its bobble hangs: lower the sleepier it is.
  const down = 6 * s.asleep + 9 * Math.abs(sway);
  ctx.beginPath();
  ctx.moveTo(-20, -5);
  ctx.bezierCurveTo(-19, -17, -6, -25, 8, -23);
  ctx.bezierCurveTo(19, -22, 27, -17, 29.6, -8 + down);
  ctx.bezierCurveTo(23, -15, 18, -12.4, 20, -5);
  ctx.closePath();
  shaded(s, "nightcap", -24, -4, "#3E6FD8", "#1E3A8A");
  s.fade(s.d1, () =>
    s.strokes("#FFFFFF", 2.2, (c) => {
      for (const [x0, y0, x1, y1] of [[-14.6, -5.4, -15.6, -13.6], [-5, -5.4, -4.4, -22], [6, -5.4, 8.4, -22.6], [15.4, -9, 19.6, -20.4]]) {
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
      }
    }),
  );
  s.dot(30, -5 + down, 4.6, 4.6, "#FFFFFF");
  ctx.beginPath();
  ctx.moveTo(-23, 0.6);
  ctx.quadraticCurveTo(-24.4, -3.6, -22.4, -7);
  ctx.quadraticCurveTo(0, 2 * sag - 7, 22.4, -7);
  ctx.quadraticCurveTo(24.4, -3.6, 23, 0.6);
  ctx.quadraticCurveTo(0, 2 * sag + 1.2, -23, 0.6);
  ctx.closePath();
  shaded(s, "cuff", -7, 3, "#FFFFFF", "#B9C6DE");
}

function helmet(s: Stage, sag: number): void {
  const { ctx } = s;
  pulled(s, 22, 15.8, 15, sag, 0.78);
  shaded(s, "helmet", -15, 3, "#F07A22", "#98400C");
  s.fade(s.d1, () =>
    s.strokes("#FFF3DC", 2.4, (c) => {
      c.moveTo(0, -15.6);
      c.lineTo(0, -10);
    }),
  );
  // Its rim, a peak in front.
  ctx.beginPath();
  ctx.moveTo(-24.6, 0.4);
  ctx.quadraticCurveTo(0, 2 * sag + 5.4, 24.6, 0.4);
  ctx.quadraticCurveTo(0, 2 * sag + 0.6, -24.6, 0.4);
  ctx.closePath();
  ctx.fillStyle = "#C2560F";
  ctx.fill();
  // The lamp: dull by day; at night it burns.
  const y = sag - 7.4;
  s.dot(0, y, 5.2, 5.2, "#3A4260");
  if (s.night > 0.02) s.fade(0.4 * s.night, () => s.dot(0, y, 9.4, 9.4, "#FFD98A"));
  s.dot(0, y, 3.7, 3.7, mix("#C9D4E8", "#FFE9A8", clamp(s.night, 0, 1)));
}

function rainhat(s: Stage, sag: number, drip: number): void {
  const { ctx } = s;
  // Its brim, all round: behind the head first.
  ctx.beginPath();
  ctx.ellipse(0, 1.4, 31, 6.4 + 0.5 * sag, 0, 0, TAU);
  ctx.fillStyle = "#D9900E";
  ctx.fill();
  pulled(s, 22, 15.4, 14.6, sag, 0.78);
  shaded(s, "rainhat", -15, 3, "#FFD02E", "#C98208");
  ctx.beginPath();
  ctx.ellipse(0, 2.4, 31, 6.2 + 0.5 * sag, 0, 0.04 * Math.PI, 0.96 * Math.PI);
  ctx.quadraticCurveTo(0, 2 * sag + 1.4, 22.4, 0.6);
  ctx.closePath();
  ctx.fillStyle = "#FFDF5C";
  ctx.fill();
  // A drop at its edge: it falls when the hat is shaken, and another gathers.
  const falls = drip >= 0 && drip < 0.7;
  const grown = drip >= 0.7 ? (drip - 0.7) / 0.3 : 1;
  s.fade(falls ? 1 - 0.5 * (drip / 0.7) : 1, () => s.dot(-19, 8.4 + 0.3 * sag + (falls ? 40 * (drip / 0.7) ** 2 : 0), 1.5 * grown, 2.1 * grown, "#9FD8FF"));
}

/** Draws one of them, in its own frame. `sway`: how far what hangs on it swings after the head; `drip`: a drop that fell off a rain hat, 0 to 1 through its fall, −1 for none. False: it is not one of them. */
export function laterHat(s: Stage, piece: Outfit, sag: number, sway: number, drip: number): boolean {
  if (piece === "fes") fes(s, sag, sway);
  else if (piece === "kalpak") kalpak(s, sag);
  else if (piece === "yazma") yazma(s, sag, sway);
  else if (piece === "toque") toque(s, sag, sway);
  else if (piece === "mortar") mortar(s, sag, sway);
  else if (piece === "wreath") wreath(s, sag);
  else if (piece === "nightcap") nightcap(s, sag, sway);
  else if (piece === "helmet") helmet(s, sag);
  else if (piece === "rainhat") rainhat(s, sag, drip);
  else return false;
  return true;
}
