// Things of glass, water and paper: the tea glass, the goldfish in its bowl and the paper boat (see cast.ts).
// Each of them shows how it is on itself: how much tea there is, and whether it steams.

import { clamp, lerp } from "../core/anim";
import type { Character } from "./cast";
import { signColors } from "./ground";
import { COMMON } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;

const smooth = (x: number): number => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

// ── The tea glass ───────────────────────────────────────────────────────────
// A thin-waisted glass of tea on its saucer, as it is set before a guest. What is in it is how it is: full to
// the brim and steaming when it is fresh, a finger of dark tea when it is worn out. The tea stays behind when
// it sets off and runs up the glass when it stops; its spoon stands in it, lies across it when its user wants
// quiet, and beside it when it sleeps under its lid.

/** How wide the glass is, half of it, from the lip down: wide at the lip, thin at the waist, round at the belly, on a small foot. */
const PROFILE: readonly (readonly [y: number, r: number])[] = [
  [-36, 30], [-32, 29.2], [-24, 26.4], [-14, 22.9], [-6, 21.3], [0, 21.5], [7, 24.2], [14, 28], [20, 30.3], [26, 30.2], [31, 26.8], [34.6, 21], [37, 16],
];
/** Half the width of the glass at a height. */
function wide(y: number): number {
  const p = PROFILE;
  if (y <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (y <= p[i][0]) {
      const u = (y - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
      return lerp(p[i - 1][1], p[i][1], u * u * (3 - 2 * u));
    }
  }
  return p[p.length - 1][1];
}
const LIP = -36;
const FOOT = 37.2;
/** Where the tea ends: below it the glass is thick, and clear. */
const BED = 32.4;

const TULIP = new Outline(sym(
  [0, LIP], [22, LIP], [30.6, -35.6, 1], [29.8, -30], [27, -22], [23.4, -13], [21.2, -5], [21, 1.4], [23.6, 7.6], [28.2, 14], [31, 21],
  [30.8, 27], [27, 32.4], [20.4, 36], [12, FOOT], [0, FOOT],
));
const SAUCER = new Outline(sym([0, 37.4], [26, 37.4], [40, 38.6], [46, 41.4, 1], [42.4, 45.6], [30, 49.4], [13, 50.8], [0, 51]));
const SAUCER_GLOSS = shape([-41, 42], [-34, 40], [-22, 39.4], [-27, 41.4], [-36, 44.2]);
/** The lid it sleeps under: a small saucer, upside down. */
const LID = sym([0, -47], [5.4, -47], [7.6, -44.8], [18, -42.6], [31, -39.2], [34.6, -36.4, 1], [29, -34.4], [13, -33.6], [0, -33.4]);
const LID_KNOB = sym([0, -52.2], [3.8, -51.8], [4.9, -49], [3.2, -46.6], [0, -46.4]);
/** A lump of sugar: its front, its top and its side. */
const LUMP_FRONT = shape([-5, -3.4, 1], [4.4, -3.4, 1], [4.4, 5, 1], [-5, 5, 1]);
const LUMP_TOP = shape([-5, -3.4, 1], [-2.8, -6.6, 1], [6.6, -6.6, 1], [4.4, -3.4, 1]);
const LUMP_SIDE = shape([4.4, -3.4, 1], [6.6, -6.6, 1], [6.6, 1.8, 1], [4.4, 5, 1]);

/** The brim: so high the tea stands when it has just been poured. */
const BRIM = -31.6;

/**
 * What a trick does with it (`Moves.own`): above nought it is poured full; below, its spoon goes round, and what
 * that leaves in the tea turns on for a while after the spoon has come to rest.
 */
const stirs = (s: Stage): number => clamp((-s.own - 0.4) / 0.6, 0, 1);
const whirls = (s: Stage): number => clamp(-s.own / 0.4, 0, 1);

/**
 * The path of what is in the glass between two levels: from a line through the middle at `top` that leans by `tilt`
 * (rad) down to one at `bottom` that leans by `under`. Along the glass on both sides, a little inside of it.
 */
function inGlass(ctx: CanvasRenderingContext2D, top: number, tilt: number, bottom: number, under = 0): void {
  const [slope, low] = [Math.tan(tilt), Math.tan(under)];
  const n = 14;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i <= n; i++) {
      // Down the left side, and up the right one.
      const u = side < 0 ? i / n : 1 - i / n;
      // Where each line meets the glass, worked out in two steps: the glass is not straight.
      let [from, to] = [top, bottom];
      for (let k = 0; k < 2; k++) {
        from = top + side * (wide(from) - 1.2) * slope;
        to = bottom + side * (wide(to) - 1.2) * low;
      }
      const y = lerp(Math.min(from, to), to, u);
      ctx.lineTo(side * (wide(y) - 1.2), y);
    }
  }
  ctx.closePath();
}

/** Where the tea stands in the glass: low at the waist when it is worn out, near the brim when it is fresh, and at it when it is poured. */
export function teaLine(s: Stage): number {
  const full = smooth((s.vigor - 0.14) / 0.72);
  return lerp(lerp(-2, -27.6, full), BRIM, clamp(s.own, 0, 1)) + 3 * s.asleep - 1.6 * s.lag + 0.6 * s.breath * s.live;
}

/** How much it steams: not at all when it is cold, more when it is fresh, stroked or startled. */
function steams(s: Stage): number {
  return clamp(1.25 * smooth((s.vigor - 0.3) / 0.45) + 0.6 * s.blush + 0.5 * s.puff + Math.max(0, s.own) - 1.2 * s.asleep - s.hush, 0, 1);
}

/** The spoon: where its bowl and the end of its handle are, in the glass's frame. */
function spoonAt(s: Stage): readonly [bx: number, by: number, tx: number, ty: number] {
  // Round the rim it goes with the glass's turn.
  const sway = s.lag * 0.5 + s.twitch(1) * 0.5 + s.twitch(-1) * 0.5 + s.quiver;
  // Standing in the glass: its bowl low on the far side, its handle over the lip on the near one.
  const lies = (phi: number): [number, number, number, number] => {
    const [sin, cos] = [Math.sin(phi), Math.cos(phi)];
    return [-10 * sin, 23 - 2 * cos, 28.6 * sin + 5 * sway, -52.6 + 2.6 * cos - 3 * s.up + 5 * s.down];
  };
  let stand = lies(0.86 + s.yaw);
  const stir = stirs(s);
  if (stir > 0.001) {
    // Stirring, it goes all the way round, and round again.
    const round = lies(s.t * 7.4);
    stand = [lerp(stand[0], round[0], stir), lerp(stand[1], round[1], stir), lerp(stand[2], round[2], stir), lerp(stand[3], round[3], stir)];
  }
  if (s.hush <= 0.001) return stand;
  // Across the glass: no more for me.
  const k = smooth(s.hush);
  return [lerp(stand[0], 28.6, k), lerp(stand[1], -38.6, k), lerp(stand[2], -34, k), lerp(stand[3], -39.8, k)];
}

/** The spoon from `from` to `to` of its length (0 its bowl, 1 the end of its handle), in the colours of where it is. */
function spoon(s: Stage, from: number, to: number, metal: string, shade: string): void {
  const { ctx } = s;
  const [bx, by, tx, ty] = spoonAt(s);
  const at = (u: number): [number, number] => [lerp(bx, tx, u), lerp(by, ty, u)];
  const turn = Math.atan2(ty - by, tx - bx);
  if (from <= 0.001) {
    // The bowl, seen a little from above.
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(turn);
    s.dot(1.6, 0, 6, 4, metal);
    s.fade(s.d1, () => s.dot(2.4, -0.6, 3.4, 1.8, shade));
    ctx.restore();
  }
  const [x0, y0] = at(Math.max(from, 0.05));
  const [x1, y1] = at(to);
  s.strokes(shade, 3.4, (c) => {
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
  });
  s.strokes(metal, 1.9, (c) => {
    c.moveTo(x0 - 0.5, y0 - 0.3);
    c.lineTo(x1 - 0.5, y1 - 0.3);
  });
  if (to >= 0.999) {
    // Its end is flat and wide, to be taken hold of.
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(turn);
    s.dot(-2.2, 0, 4.6, 2.9, shade);
    s.dot(-2.4, -0.3, 3.8, 2.2, metal);
    s.fade(s.d1, () => s.dot(-2.2, -0.8, 2, 0.8, "#FFFFFF"));
    ctx.restore();
  }
}

/** How far up the spoon the tea reaches. */
function wetTo(s: Stage): number {
  const [, by, , ty] = spoonAt(s);
  return clamp((teaLine(s) - by) / (ty - by), 0, 1);
}

/** Wisps over the glass: they rise slowly, sway, and are gone before they are high. */
function steam(s: Stage, much: number): void {
  if (much <= 0.02 || s.d1 <= 0.01) return;
  const { ctx } = s;
  const color = signColors().huff;
  for (let i = 0; i < 3; i++) {
    const u = s.still ? 0.25 + 0.22 * i : (s.t * 0.1 + i / 3 + 0.05 * Math.sin(s.t * 0.4 + i)) % 1;
    const a = much * Math.sin(Math.PI * u) * (0.75 - 0.2 * i);
    if (a < 0.02) continue;
    const x = (i - 1) * 9.4 - 3 + 3.4 * Math.sin(u * 3.6 + i * 2.1);
    const y = LIP - 4 - 22 * u;
    const curl = 4.8 * Math.sin(u * 4 + i);
    const path = (c: CanvasRenderingContext2D) => {
      c.moveTo(x, y + 7);
      c.quadraticCurveTo(x + curl, y + 3, x - 0.4 * curl, y - 1);
      c.quadraticCurveTo(x - curl, y - 4.4, x + 0.3 * curl, y - 8);
    };
    // A soft breath, and a brighter thread in it.
    ctx.globalAlpha = 0.26 * a * s.d1;
    s.strokes(color, 6.6 - 2 * u, path);
    ctx.globalAlpha = 0.6 * a * s.d1;
    s.strokes(color, 2.6 - 1.2 * u, path);
    ctx.globalAlpha = 1;
  }
}

export const tea: Character = {
  colors: {
    ...COMMON,
    // Hot, not angry: a red eye would drown in red tea.
    irisRed: "#FFD9A0",
    headTop: "#F4FAFF", headBottom: "#DCE9F5", bodyTop: "#FFFFFF", bodyBottom: "#E4E9F1",
    belly: "#F2702C", bellyMark: "#A82A12", wing: "#FBFCFE", wingTip: "#D5DCE8", wingEdge: "#FFFFFF",
    shadow: "#7C8CAA", line: "#FFE7C7", lid: "#D04A22", irisRim: "#4A130C", iris: "#FFF4E2", pupil: "#35100A",
    beak: "#FFE7C7", beakDark: "#4A130C", nose: "#4A130C", mouth: "#420E08", feet: "#E9EDF4", crease: "#B7C0CE",
    blush: "#FFB08A", mark: "#C8102E", light: "#FFFFFF", inner: "#8E1C10",
  },
  head: TULIP,
  body: SAUCER,
  eye: { x: 11.6, y: 14.6, r: 8.8 },
  shoulder: { x: 27.6, y: 23.4 },
  bust: [33, -55, 40],
  signs: { bang: [46, -36], question: [-44, -36], z: [38, -36], dots: [40, -40], drop: [40, -20], voice: [38, -8], badge: -60, ring: 39 },
  // On the lip of the glass, small: the spoon stands beside it.
  wears: {
    hat: { x: -4, y: -35, size: 0.9, sag: 1.4 }, party: { x: -10, y: -35.6, tilt: -0.22, size: 0.86 }, crown: { x: -3, y: -35.4, size: 0.86 },
    flower: { x: -24, y: -34 }, bow: { neck: true, size: 0.8 },
    under: true,
    arms: 22,
  },
  limbsInFront: true,
  fluff: 0,
  blush: 0.4,
  neck: 0.34,
  // What is tied round it is tied round its waist.
  collar: -1.6,
  sloshes: true,
  hasTail: false,
  nape: () => {},
  // Steam is slow: what moves fastest of its own accord is the tea that swings to rest.
  flows: (s) => 4.8 * steams(s) + 40 * whirls(s),
  torso(s, C) {
    const { ctx } = s;
    // The saucer from above: its two lines, and the well the glass stands in.
    s.dot(0, 40.4, 44, 4.9, s.down2("tea/dish", 36, 45, "#FFFFFF", "#E3E9F2"));
    s.fade(0.6 + 0.4 * s.d1, () => s.strokes(C.mark, 1.7, (c) => c.ellipse(0, 40.5, 39.6, 4.1, 0, 0, TAU)));
    s.fade(s.d1, () => s.strokes("#D9A441", 0.9, (c) => c.ellipse(0, 40.6, 36.2, 3.6, 0, 0, TAU)));
    s.dot(0, 40.4, 21, 2.7, s.down2("tea/well", 38, 43, "#C5CEDD", "#E4EAF2"));
    // Its edge, for a ground as white as it is.
    s.fade(0.5, () => s.strokes("#9AABC4", 0.8, (c) => {
      c.ellipse(0, 40.4, 44, 4.9, 0, Math.PI, TAU);
      c.moveTo(-45.4, 41.6);
      c.quadraticCurveTo(-43, 46, -30, 49.4);
      c.quadraticCurveTo(0, 52.6, 30, 49.4);
      c.quadraticCurveTo(43, 46, 45.4, 41.6);
    }));
    s.fade(s.d1 * 0.8, () => s.fill(SAUCER_GLOSS, "#FFFFFF"));
    // Asleep, its spoon lies beside it.
    if (s.asleep > 0.02) {
      s.fade(s.asleep, () => {
        ctx.save();
        ctx.translate(-12, 42.8);
        ctx.rotate(0.07);
        s.strokes("#8496AE", 3, (c) => {
          c.moveTo(-18, 0);
          c.lineTo(2, -0.6);
        });
        s.strokes("#EEF3F9", 1.6, (c) => {
          c.moveTo(-18, -0.4);
          c.lineTo(2, -1);
        });
        s.dot(5.6, -0.4, 5.4, 2.5, "#EEF3F9");
        s.dot(6.2, -0.8, 3, 1.2, "#8496AE");
        s.dot(-19.4, 0, 3.2, 1.8, "#EEF3F9");
        ctx.restore();
      });
    }
  },
  limb(s, _C, raise) {
    const { ctx } = s;
    // Its hands are the two lumps of sugar it was served with: on the saucer while they rest, in the air when it has something to say.
    // Held up, it is further out than it lies; held out to show something, no further than its window goes.
    ctx.translate(-1.4, lerp(15.4 + 2 * s.holding + 9 * Math.min(1, raise), 17, s.pointing));
    // A lump stays the right way up, more or less, wherever it is held.
    ctx.rotate(-0.86 * (0.12 + 2.05 * Math.min(raise, 1.5)) + 0.5 * s.lag);
    s.fill(LUMP_SIDE, "#C2CDDD");
    s.fill(LUMP_TOP, "#FFFFFF");
    s.fill(LUMP_FRONT, s.down2("tea/lump", -4, 6, "#FFFFFF", "#E2E8F1"));
    s.fade(0.5 + 0.5 * s.d1, () =>
      s.strokes("#9AABC4", 0.75, (c) => {
        c.moveTo(-5, -3.4);
        c.lineTo(-5, 5);
        c.lineTo(4.4, 5);
        c.lineTo(6.6, 1.8);
        c.lineTo(6.6, -6.6);
        c.lineTo(-2.8, -6.6);
        c.closePath();
      }),
    );
    s.fade(s.d1 * s.d2, () => {
      for (const [x, y] of [[-2.6, -0.6], [1.6, 2.4], [-1, 3.2], [2.4, -1.4], [0.6, -5]] as const) s.dot(x, y, 0.5, 0.5, "#B9C6D8");
    });
  },
  behind(s) {
    // It tilts on its foot, not about its middle: the saucer stays under it.
    s.ctx.translate((FOOT - 8) * Math.sin(s.roll) * 0.9, 0);
  },
  skin(s) {
    // The glass: a breath on the air, cool at the edges, so that it is there on a dark ground and on a light one.
    const { ctx } = s;
    ctx.fillStyle = s.grad("tea/glass", (c) => {
      const g = c.createLinearGradient(-28, 0, 28, 0);
      g.addColorStop(0, "#BFD4EA66");
      g.addColorStop(0.2, "#EAF4FF2e");
      g.addColorStop(0.72, "#DCEBFA24");
      g.addColorStop(1, "#9FB8D470");
      return g;
    });
    ctx.fill();
  },
  face(s) {
    const { ctx } = s;
    const line = teaLine(s);
    const half = wide(line) - 1.2;
    // It lies level however the glass leans, and swings after every move.
    const tilt = clamp(s.slosh - s.roll - s.lean, -0.62, 0.62);
    // The tea, as far up as it stands: brightest where the glass is thin, darkest in its middle.
    inGlass(ctx, line, tilt, BED);
    ctx.fillStyle = s.grad("tea/tea", (c) => {
      const g = c.createLinearGradient(0, -30, 0, BED);
      g.addColorStop(0, "#F5822F");
      g.addColorStop(0.34, "#E0531E");
      g.addColorStop(0.7, "#B82C12");
      g.addColorStop(1, "#8A1A0D");
      return g;
    });
    ctx.fill();
    ctx.fillStyle = s.grad("tea/thin", (c) => {
      const g = c.createLinearGradient(-31, 0, 31, 0);
      g.addColorStop(0, "#FFB24AD0");
      g.addColorStop(0.2, "#FF9A3A00");
      g.addColorStop(0.72, "#FF9A3A00");
      g.addColorStop(1, "#FFA84AB0");
      return g;
    });
    ctx.fill();
    // Below it the glass is thick, and clear.
    ctx.beginPath();
    for (const [side, from, to] of [[-1, BED, FOOT], [1, FOOT, BED]] as const) {
      for (let i = 0; i <= 3; i++) {
        const y = lerp(from, to, i / 3);
        ctx.lineTo(side * (wide(y) - 0.6), y);
      }
    }
    ctx.closePath();
    ctx.fillStyle = s.down2("tea/foot", BED - 1, FOOT, "#F2F8FFd8", "#BFD2E6c0");
    ctx.fill();
    // The spoon in it, as tea lets it be seen.
    const wet = wetTo(s);
    if (wet > 0.02) s.fade(0.5, () => spoon(s, 0, wet, "#F0B58A", "#7A2412"));
    // Its surface: a bright ring, seen a little from above.
    ctx.save();
    ctx.translate(0, line);
    ctx.rotate(tilt);
    s.dot(0, 0, half, 3.8, s.down2("tea/top", -3.8, 3.8, "#C23A16", "#FF9A48"));
    s.fade(s.d1, () => s.strokes("#FFD9A8", 1.1, (c) => c.ellipse(0, 0.2, half - 0.6, 3.6, 0, 0.08 * Math.PI, 0.92 * Math.PI)));
    const whirl = whirls(s);
    if (whirl > 0.02) {
      // What the spoon has left in it: a hollow in the middle, and the tea going round it.
      s.fade(whirl, () => {
        s.dot(0, 0.2, 0.42 * half, 1.5, "#8E1D0E");
        const at = s.t * 9;
        s.strokes("#FFD9A8", 0.9, (c) => {
          for (const off of [0, Math.PI]) c.ellipse(0, 0.1, 0.72 * half, 2.5, 0, at + off, at + off + 1.5);
        });
      });
    }
    ctx.restore();
    // Startled, the glass fogs over above the tea.
    if (s.puff > 0.03 || s.scare > 0.03) {
      s.fade(Math.min(0.7, 0.6 * s.puff + 0.6 * s.scare), () => {
        inGlass(ctx, LIP + 0.5, 0, line, tilt);
        ctx.fillStyle = "#EEF4FA";
        ctx.fill();
      });
    }
    // The room in the glass: one long light down its left side, a short one on the right.
    s.fade(s.d1, () => {
      s.strokes("#FFFFFF8c", 3.2, (c) => {
        c.moveTo(-wide(-30) + 5.6, -30);
        for (let y = -24; y <= 4; y += 4) c.lineTo(-wide(y) + 5.4, y);
      });
      s.strokes("#FFFFFF4d", 1.5, (c) => {
        c.moveTo(-wide(-28) + 10, -27);
        for (let y = -22; y <= -4; y += 6) c.lineTo(-wide(y) + 9.8, y);
      });
      s.strokes("#FFFFFF52", 2.2, (c) => {
        c.moveTo(wide(-28) - 5, -28);
        for (let y = -23; y <= -8; y += 5) c.lineTo(wide(y) - 4.8, y);
      });
      // And the belly's own, low on the left.
      s.strokes("#FFFFFF47", 2, (c) => {
        c.moveTo(-wide(8) + 4.6, 8);
        for (let y = 12; y <= 27; y += 3) c.lineTo(-wide(y) + 4.2, y);
      });
    });
  },
  muzzle(s, C) {
    const o = s.mouth;
    const y = 27;
    if (o > 0.02) {
      s.dot(0, y + 0.6 * o, 3 + 1.3 * o, 1.1 + 3 * o, C.mouth);
      s.fade(s.d1, () => s.strokes(C.line, 0.9, (c) => c.ellipse(0, y + 0.6 * o, 3 + 1.3 * o, 1.1 + 3 * o, 0, 0, TAU)));
      return;
    }
    const curl = 3 + 2 * s.happy - 5.4 * Math.min(1, Math.max(0, -s.slant)) - 3.2 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4.2, y - 1.6);
      c.quadraticCurveTo(0, y - 1.6 + curl, 4.2, y - 1.6);
    });
  },
  cap(s, C) {
    const { ctx } = s;
    // The edge of the glass, on both sides: what a light ground would swallow.
    s.fade(0.5 + 0.3 * s.d1, () =>
      s.strokes("#8FA6C0", 1.15, (c) => {
        for (const side of [-1, 1]) {
          c.moveTo(side * wide(LIP + 1), LIP + 1);
          for (let y = -32; y <= 37; y += 3) c.lineTo(side * wide(y), y);
        }
      }),
    );
    // The light of what is going on, down its right side.
    if (s.glow.a > 0.02) {
      s.fade(0.8 * s.glow.a * s.d1, () =>
        s.strokes(s.glow.color, 2.2, (c) => {
          c.moveTo(wide(-34) - 1, -34);
          for (let y = -30; y <= 36; y += 3) c.lineTo(wide(y) - 1, y);
        }),
      );
    }
    // Its foot is thick glass.
    s.fade(s.d1 * 0.8, () => s.strokes("#FFFFFFc8", 1.2, (c) => c.ellipse(0, 35.6, 14, 1.4, 0, 0.1 * Math.PI, 0.9 * Math.PI)));
    // What stands out of the tea of the spoon.
    const awake = 1 - s.asleep;
    if (awake > 0.02) s.fade(awake, () => spoon(s, wetTo(s), 1, "#EEF3F9", "#8496AE"));
    // The lip: the far side of it, and then the near one.
    s.strokes("#B9CBDD", 1.2, (c) => c.ellipse(0, LIP + 0.6, 29.4, 4, 0, Math.PI, TAU));
    s.strokes("#FFFFFF", 1.8, (c) => c.ellipse(0, LIP + 0.6, 29.4, 4, 0, 0.04 * Math.PI, 0.96 * Math.PI));
    if (s.asleep > 0.02) {
      // The lid that keeps it warm comes down on it.
      ctx.save();
      ctx.translate(0, -18 * (1 - smooth(s.asleep)));
      s.fade(smooth(s.asleep * 1.4), () => {
        s.fill(LID, s.down2("tea/lid", -47, -33, "#FFFFFF", "#D6DCE7"));
        s.solid("tea/lid", 0, -38, 33, "#5A6A84", 0.5, 0.7);
        s.strokes(C.mark, 1.3, (c) => {
          c.moveTo(-29.4, -37.2);
          c.quadraticCurveTo(0, -33.8, 29.4, -37.2);
        });
        s.fill(LID_KNOB, "#FFFFFF");
        s.solid("tea/knob", 0, -49.4, 5.4, "#5A6A84", 0.5, 0.8);
        // Its edge, for a ground as white as it is.
        s.fade(0.55, () => {
          s.path(LID);
          ctx.strokeStyle = "#9AABC4";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        });
      });
      ctx.restore();
    }
    // It steams straight up, however the glass leans.
    ctx.save();
    ctx.translate(0, LIP);
    ctx.rotate(-s.roll - s.lean);
    ctx.translate(0, -LIP);
    steam(s, steams(s));
    ctx.restore();
  },
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // A ribbon round its waist, in the session's colour.
    const y = -2.6;
    s.strokes(accent, Math.max(4.4, 2 * s.px), (c) => {
      c.moveTo(-wide(y) + 0.6, y - 1.4);
      c.quadraticCurveTo(0, y + 3.6, wide(y) - 0.6, y - 1.4);
    });
    s.fade(s.d1 * 0.5, () =>
      s.strokes("#FFFFFF", 0.9, (c) => {
        c.moveTo(-wide(y) + 2, y - 2.6);
        c.quadraticCurveTo(0, y + 2.2, wide(y) - 2, y - 2.6);
      }),
    );
  },
};
