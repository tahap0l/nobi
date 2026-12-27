// Things of glass, water and paper: the tea glass, the goldfish in its bowl and the paper boat (see cast.ts).
// Each of them shows how it is on itself: how much tea there is, and whether it steams.

import { clamp, lerp } from "../core/anim";
import type { Character } from "./cast";
import { signColors } from "./ground";
import { COMMON, spiral } from "./parts";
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

// ── The paper boat ──────────────────────────────────────────────────────────
// The boat every child folds from a page: a hull with two raised points and a sail in the middle. Paper does not
// squash, it folds: it rocks on the water of its puddle, turns about its keel, crumples when it is startled and lies
// flat as a sheet when it sleeps. What happens to it stays in it as creases for a while. Its face is drawn on it in
// pencil, and it rows with two toothpicks that it keeps inside.

const KEEL = 47.4;
/** Its points, the middle of its near and of its far side, the top and the foot of its sail, and half its keel. */
const [TIP_X, TIP_Y, NEAR_Y, FAR_Y, SAIL_Y, SAIL_X, KEEL_X] = [50, -10, 4, -3, -40, 22, 27] as const;
/** Where the edge of its sail goes behind its far side. */
const [MEET_X, MEET_Y] = [16.93, -5.37] as const;
const BOAT = new Outline(sym([0, SAIL_Y, 1], [MEET_X, MEET_Y, 1], [TIP_X, TIP_Y, 1], [KEEL_X, KEEL, 1], [0, KEEL, 1]));

/** Paper in the light, turned from it, and seen from inside; its edge, its folds, the lines it was ruled with, and where it has been wet. */
const PAPER = {
  lit: "#FFFFFF", plane: "#F0F3F9", side: "#D9E0EC", turn: "#C3CDDF", inside: "#8E9CB8", edge: "#8090AC", fold: "#A9B5CC", rule: "#8FB0EA", margin: "#EE93AB",
  wet: "#A9BEE2", crumple: "#8C99B3",
} as const;

/** A flat piece of it: straight edges, one tone. */
function facet(ctx: CanvasRenderingContext2D, color: string | CanvasGradient, ...at: number[]): void {
  ctx.beginPath();
  ctx.moveTo(at[0], at[1]);
  for (let i = 2; i < at.length; i += 2) ctx.lineTo(at[i], at[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Lines along folds, or the edge of a piece. */
function folds(s: Stage, color: string, width: number, ...lines: (readonly number[])[]): void {
  s.strokes(color, width, (c) => {
    for (const at of lines) {
      c.moveTo(at[0], at[1]);
      for (let i = 2; i < at.length; i += 2) c.lineTo(at[i], at[i + 1]);
    }
  });
}

/**
 * Which of its shapes it is in, and how far that is open: a trick (`Moves.own` above nought) takes it from boat to
 * hat to dart and to boat again, and between any two it lies flat for a moment. 0 the boat, 1 the hat, 2 the dart.
 */
function folded(s: Stage): readonly [shape: number, open: number] {
  const p = 3 * clamp(s.own, 0, 1);
  return [Math.round(p) % 3, Math.abs(Math.cos(Math.PI * p))];
}

/** A fright that is on it: one it was given, or eyes as wide as they go. */
const fright = (s: Stage): number => clamp(Math.max(s.scare, 2 * (s.surprise - 0.5)), 0, 1);

/** How much it is crumpled: by a fright that is on it, and by what it has not got over yet. A hand smooths it. */
function crumpled(s: Stage): number {
  return clamp(Math.max(fright(s), 0.5 * s.danger, 0.9 * s.ruffled) - 0.8 * s.pet, 0, 1);
}

/** Where it has been crumpled: the lines that stay. */
const CRUMPLES: readonly (readonly number[])[] = [
  [-31, 9, -23, 17, -27, 27], [-13, 29, -5, 37, -10, 44], [8, 13, 16, 22, 12, 30, 19, 39], [27, 3, 32, 14], [-6, -19, -1, -9, -5, 1], [5, -25, 9, -13],
  [-18, 12, -11, 20], [31, 21, 26, 30],
];

/** The boat: its near side in two planes that meet in the middle, its ends turned away, its far side seen from inside, and the sail. */
function boat(s: Stage): void {
  const { ctx } = s;
  // It gives by folding: its points go down and out when it lands, its sail goes up when it stretches.
  const give = clamp(s.squash, -1.5, 1.5);
  const up = 46 * s.stretch;
  const [tx, ty] = [TIP_X + 1.5 * give, TIP_Y + 3.2 * give - 0.7 * up];
  const top = SAIL_Y + 2.6 * give - up;
  // Where the fold of an end meets the rim.
  const [ex, ey] = [0.72 * tx, lerp(NEAR_Y, ty, 0.72)];
  const edge = (y: number): number => ex + ((KEEL_X - ex) * (y - ey)) / (KEEL - ey);
  // A dog-ear (`Moves.other`): its right point folds over along a line from the rim to its edge, and shows its other side.
  const bent = clamp(s.other, 0, 1);
  const [px, py] = [lerp(tx, KEEL_X, 0.25), lerp(ty, KEEL, 0.25)];
  const [bx, by] = [lerp(tx, 0.56 * tx, bent) + 5 * Math.sin(Math.PI * bent), lerp(ty, 5.4, bent) - 2 * Math.sin(Math.PI * bent)];
  // Where the far rim ends on that side.
  const [rx, ry] = [lerp(tx, ex + 3, bent), lerp(ty, ey - 2, bent)];
  facet(ctx, PAPER.inside, -tx, ty, 0, FAR_Y, rx, ry, 0, NEAR_Y);
  facet(ctx, PAPER.lit, 0, top, -SAIL_X, NEAR_Y + 1, 0, NEAR_Y + 2);
  facet(ctx, PAPER.side, 0, top, SAIL_X, NEAR_Y + 1, 0, NEAR_Y + 2);
  // One tone under all of the near side, so that no ground shows between two planes.
  facet(ctx, PAPER.side, -tx, ty, 0, NEAR_Y, ex, ey, px, py, KEEL_X, KEEL, -KEEL_X, KEEL);
  facet(ctx, PAPER.plane, -ex, ey, 0, NEAR_Y, 0, KEEL, -KEEL_X, KEEL);
  facet(ctx, PAPER.turn, ex, ey, px, py, KEEL_X, KEEL);
  s.fade(s.d1, () => {
    // Wet where it lies in the water.
    s.fade(0.55, () => facet(ctx, PAPER.wet, -edge(KEEL - 6) - 1.6, KEEL - 6, edge(KEEL - 6) + 1.6, KEEL - 6, KEEL_X, KEEL, -KEEL_X, KEEL));
    // The page it was: ruled, with a margin.
    s.fade(0.5 * s.d2 + 0.2, () => {
      s.strokes(PAPER.rule, 0.7, (c) => {
        for (let y = 12.6; y < KEEL - 7; y += 6.4) {
          c.moveTo(-edge(y) + 1.2, y);
          c.lineTo(-0.8, y);
          c.moveTo(0.8, y);
          c.lineTo(edge(y) - 1.2, y);
        }
      });
      folds(s, PAPER.margin, 0.8, [-29, 0.6, -29, 33]);
    });
    // The hem along its rim, folded over: the brightest of it.
    facet(ctx, "#FFFFFFc8", -tx, ty, 0, NEAR_Y, ex, ey, ex - 1, ey + 4.2, 0, NEAR_Y + 4.4, -tx + 3, ty + 4);
    folds(s, PAPER.fold, 0.8, [0, NEAR_Y, 0, KEEL], [0, top + 2, 0, NEAR_Y], [-ex, ey, -KEEL_X, KEEL], [ex, ey, KEEL_X, KEEL], [-tx + 3, ty + 4, 0, NEAR_Y + 4.4, ex - 1, ey + 4.2]);
    // Ironed by a hand: glossy for a moment.
    if (s.pet > 0.02) s.fade(0.7 * s.pet, () => facet(ctx, "#FFFFFF", -23, 6, -14, 6.8, -22, KEEL - 7, -30, KEEL - 7));
  });
  // In the session's colour: a line drawn along the hem, however small it is.
  if (s.accent !== null) folds(s, s.accent, Math.max(2.6, 1.3 * s.px), [-tx + 5, ty + 6.4, 0, NEAR_Y + 7, ex - 2, ey + 6.6]);
  // The point itself: turned away as it stands, its other side once it is over.
  facet(ctx, bent > 0.5 ? PAPER.lit : PAPER.turn, ex, ey, bx, by, px, py);
  // Its edge: what a light ground would swallow.
  const meets = (MEET_Y - top) / (NEAR_Y + 1 - top);
  s.fade(0.75, () =>
    folds(s, PAPER.edge, 1, [0, top, SAIL_X * meets, MEET_Y, rx, ry], [ex, ey, bx, by, px, py, KEEL_X, KEEL, -KEEL_X, KEEL, -tx, ty, -SAIL_X * meets, MEET_Y, 0, top]),
  );
}

/** The hat it can be folded into: a peak, and a brim turned up. */
function paperHat(s: Stage): void {
  const { ctx } = s;
  facet(ctx, PAPER.plane, 0, -32, -39, 30, 0, 30);
  facet(ctx, PAPER.side, 0, -32, 39, 30, 0, 30);
  facet(ctx, PAPER.lit, -45, 27, 45, 27, 42, KEEL, -42, KEEL);
  facet(ctx, PAPER.turn, 45, 27, 34, 27, 31, KEEL, 42, KEEL);
  s.fade(s.d1, () => folds(s, PAPER.fold, 0.8, [0, -32, 0, 27], [-45, 27, 45, 27], [-34, 27, -31, KEEL]));
  s.fade(0.75, () => folds(s, PAPER.edge, 1, [0, -32, 37, 27, 45, 27, 42, KEEL, -42, KEEL, -45, 27, -37, 27, 0, -32]));
}

/** The dart it can be folded into, from its side: a wing, and the keel it is held by. Never its resting shape. */
function dart(s: Stage): void {
  const { ctx } = s;
  facet(ctx, PAPER.turn, 47, 36, -45, -16, -33, -22);
  facet(ctx, PAPER.plane, 47, 36, -45, -16, -43, 27);
  facet(ctx, PAPER.side, 47, 36, -43, 27, -41, KEEL);
  s.fade(s.d1, () => folds(s, PAPER.fold, 0.8, [47, 36, -43, 27], [47, 36, -45, -16]));
  s.fade(0.75, () => folds(s, PAPER.edge, 1, [47, 36, -33, -22, -45, -16, -41, KEEL, 47, 36]));
}

/** The sheet it is when it sleeps, with the folds of a boat still in it. */
function sheet(s: Stage): void {
  const { ctx } = s;
  const top = -64;
  facet(ctx, PAPER.plane, -41, top, 41, top, 41, KEEL, -41, KEEL);
  facet(ctx, PAPER.side, 0, top, 41, top, 41, KEEL, 0, KEEL);
  facet(ctx, PAPER.lit, -41, top, 0, top, -41, -8);
  facet(ctx, PAPER.turn, 41, top, 0, top, 41, -8);
  s.fade(s.d1, () => {
    s.fade(0.5, () =>
      s.strokes(PAPER.rule, 1.6, (c) => {
        for (let y = top + 9; y < KEEL - 3; y += 12) {
          c.moveTo(-39, y);
          c.lineTo(39, y);
        }
      }),
    );
    folds(s, PAPER.fold, 0.9, [0, top, 0, KEEL], [-41, -8, 41, -8], [-41, -8, 0, top, 41, -8], [-41, -8, 0, KEEL, 41, -8]);
  });
  s.fade(0.75, () => folds(s, PAPER.edge, 1, [-41, top, 41, top, 41, KEEL, -41, KEEL, -41, top]));
}

export const paperboat: Character = {
  colors: {
    ...COMMON,
    // Its eyes are drawn in pencil, and in crayon when something is up.
    irisAmber: "#E8891A", irisRed: "#E23B4A", blush: "#FFA9BC",
    headTop: PAPER.lit, headBottom: PAPER.plane, bodyTop: PAPER.lit, bodyBottom: PAPER.plane,
    belly: PAPER.lit, bellyMark: PAPER.side, wing: "#E9CFA2", wingTip: "#B88F56", wingEdge: "#FFFFFF",
    shadow: "#5F7096", line: "#39404F", lid: PAPER.plane, irisRim: "#39404F", iris: "#39404F", pupil: "#39404F",
    beak: "#39404F", beakDark: "#232833", nose: "#39404F", mouth: "#4B5263", feet: PAPER.side, crease: PAPER.fold,
    mark: PAPER.fold, light: "#FFFFFF", inner: PAPER.inside,
  },
  head: BOAT,
  eye: { x: 12.8, y: 17, r: 6.8 },
  shoulder: { x: 23, y: -2 },
  bust: [51.5, -41.5, 50],
  signs: { bang: [34, -32], question: [-34, -32], z: [34, -27], dots: [32, -32], drop: [42, -21], voice: [52, -9], badge: -60, ring: 50 },
  // On the top of its sail, small; a blossom at its rim; a bow under its sail.
  wears: {
    hat: { x: 0, y: -27, size: 0.66, sag: 0.6 }, party: { x: 0, y: -31, size: 0.72 }, crown: { x: 0, y: -29, size: 0.64 }, flower: { x: 33, y: -4 },
    bow: { neck: true, size: 0.8 }, arms: 24,
  },
  collar: 7,
  limbsInFront: true,
  fluff: 0,
  neck: 0,
  hasTail: false,
  glides: true,
  light: 1.5,
  // It gives by folding, and the face that is drawn on it goes no further round than its near side is wide.
  stiff: 1,
  round: 31,
  nape: () => {},
  torso() {},
  neckwear() {},
  limb(s, _C, raise) {
    // A toothpick with a slip of paper round its end: out only while there is something to do with it.
    const out = clamp(Math.max(2.6 * raise, s.holding, s.pointing, 2.4 * Math.abs(s.pace)), 0, 1) * (1 - s.asleep);
    if (out < 0.03 || folded(s)[0] !== 0) return;
    const { ctx } = s;
    s.fade(out, () => {
      ctx.scale(1, 0.5 + 0.5 * out);
      folds(s, "#A77F47", 2.4, [0, -6, -0.8, 27]);
      folds(s, "#EBD3A8", 1.1, [-0.4, -6, -1.2, 27]);
      facet(ctx, PAPER.lit, -6, 21.6, 2.6, 20.6, 4, 34.6, -5, 36.4);
      facet(ctx, PAPER.side, 2.6, 20.6, 5, 22.4, 6.2, 35.6, 4, 34.6);
      s.fade(0.7, () => folds(s, PAPER.edge, 0.8, [-6, 21.6, 2.6, 20.6, 5, 22.4, 6.2, 35.6, 4, 34.6, -5, 36.4, -6, 21.6]));
    });
  },
  behind(s) {
    const { ctx } = s;
    const [, open] = folded(s);
    const flat = smooth(s.asleep);
    // It rocks on its water with every breath, about its keel, and dips its bow to where it turns.
    const rock = 0.042 * s.breath * (1 - flat) + 0.1 * Math.sin(s.yaw) * s.c0;
    const small = 1 - 0.3 * fright(s) - 0.07 * s.danger;
    ctx.translate(0, KEEL);
    ctx.rotate(rock);
    // Asleep it is a sheet on the floor, seen from a little above: its edges lift with its breath.
    if (flat > 0) ctx.transform(1, 0, -0.42 * flat, 1, 0, 0);
    ctx.scale(small * (1 + 0.06 * flat), small * Math.max(0.04, open) * lerp(1, 0.25 + 0.016 * s.breath, flat));
    ctx.translate(0, -KEEL);
  },
  skin(s) {
    const [shape] = folded(s);
    const flat = smooth(s.asleep);
    const unfolded = clamp((flat - 0.5) / 0.3, 0, 1);
    if (unfolded > 0) s.fade(unfolded, () => sheet(s));
    if (unfolded < 1) s.fade(1 - unfolded, () => (shape === 0 ? boat(s) : shape === 1 ? paperHat(s) : dart(s)));
    // What has happened to it is still in it.
    const creases = crumpled(s);
    if (creases > 0.03) s.fade(0.85 * creases * s.d1, () => folds(s, PAPER.crumple, 0.8, ...CRUMPLES));
  },
  eyeball(s, _C, side, r, open) {
    // Pencil, and the crayon of what is going on.
    const color = s.iris(side);
    const width = Math.max(1.7, 0.8 * s.px);
    if (s.dizzy > 0.02) s.fade(s.dizzy, () => spiral(s, r, side, color));
    if (s.dizzy > 0.98) return;
    if (s.love > 0.5) return s.heartEye(r);
    if (s.happy > 0.5 || open < 0.24) {
      // Glad: an arc that smiles. Shut: a short line, hollow like a lid.
      const glad = s.happy > 0.5;
      s.strokes(color, width, (c) => {
        c.moveTo(-0.84 * r, glad ? 0.3 * r : -0.06 * r);
        c.quadraticCurveTo(0, glad ? -0.86 * r : 0.5 * r, 0.84 * r, glad ? 0.3 * r : -0.06 * r);
      });
      return;
    }
    // A dot pressed hard, taller than wide: it goes where it looks.
    const big = 0.62 + 0.38 * s.pupil;
    const [x, y] = [0.36 * r * s.gazeX, -0.3 * r * s.gazeY];
    s.dot(x, y, 0.6 * r * big, 0.84 * r * big * Math.min(1, 1.2 * open), color);
    s.fade(Math.max(s.d1, 0.6), () => s.dot(x - 0.2 * r, y - 0.3 * r, 0.2 * r, 0.24 * r, "#FFFFFF"));
    // Wide with wonder: a ring round it.
    if (s.surprise > 0.2) s.fade(s.surprise, () => s.strokes(color, 0.6 * width, (c) => c.ellipse(0, 0, 1.05 * r, 1.2 * r, 0, 0, TAU)));
  },
  brow(s, C, side, r) {
    // A stroke over each eye when there is something to say with it.
    const much = clamp(Math.max(2.4 * Math.abs(s.slant), s.surprise, s.thinking, s.question, s.error), 0, 1);
    if (much < 0.06 || s.happy > 0.6) return;
    const [inner, lift] = [-side * 0.9 * r, -1.5 * r - 0.3 * r * s.surprise];
    s.fade(much, () =>
      s.strokes(C.line, 1.5, (c) => {
        c.moveTo(-inner, lift - 0.34 * r * s.slant);
        c.lineTo(inner, lift + 0.5 * r * s.slant);
      }),
    );
  },
  out: 0,
  muzzle(s, C) {
    const y = 31.4;
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, y + 0.8 * o, 2.8 + 1.2 * o, 1 + 3.2 * o, C.mouth);
      return;
    }
    const curl = 2.6 + 2.2 * s.happy - 5 * Math.min(1, Math.max(0, -s.slant)) - 3.2 * Math.max(0, s.slant);
    s.strokes(C.line, 1.6, (c) => {
      c.moveTo(-4.4, y - 1);
      c.quadraticCurveTo(0, y - 1 + curl, 4.4, y - 1);
    });
  },
  cap(s) {
    // Glad, it runs up a flag: a toothpick mast with a pennant.
    const up = clamp(Math.max(s.joy, s.finished, 1.3 * s.happy - 0.3, s.love), 0, 1) * (1 - s.asleep) * (1 - s.hat);
    if (up < 0.03 || folded(s)[0] !== 0) return;
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, SAIL_Y + 2.6 * clamp(s.squash, -1.5, 1.5) - 46 * s.stretch + 2);
    ctx.rotate(-0.12 + 0.2 * s.lag);
    ctx.scale(1, up);
    folds(s, "#A77F47", 1.8, [0, 2, 0, -21]);
    const wave = 1.6 * s.breath;
    facet(ctx, "#E5484D", 0, -21, 13, -16.4 + wave, 0, -11.6);
    s.fade(s.d1 * 0.5, () => facet(ctx, "#FF8A8E", 0, -21, 13, -16.4 + wave, 0, -17.8));
    ctx.restore();
  },
  under(s) {
    // The water it lies on: a thin sheet of it, and rings that go out from the boat as it rocks. It stays where the boat was lifted from.
    const there = (1 - s.aloft) * (1 - 0.6 * smooth(s.asleep));
    if (there < 0.02) return;
    const { ctx } = s;
    s.fade(there, () => {
      ctx.save();
      ctx.translate(0, KEEL + 1.8);
      s.dot(0, 0, 44, 4.6, s.grad("boat/puddle", (c) => {
        const g = c.createRadialGradient(0, 0, 4, 0, 0, 44);
        g.addColorStop(0, "#6FB4F5d0");
        g.addColorStop(0.7, "#5A9BE8a8");
        g.addColorStop(1, "#4F8EDC40");
        return g;
      }));
      s.fade(s.d1, () => {
        // Rings: one that goes out with its breath, more when it has just come down or a trick stirs the water.
        const stir = clamp(Math.abs(s.squash) + Math.max(0, -s.own), 0, 1);
        const u = s.still ? 0.4 : 0.5 + 0.5 * s.breath;
        s.fade(0.75 * (1 - 0.7 * u) + 0.25 * stir, () => s.strokes("#E4F1FF", 0.9, (c) => c.ellipse(s.aside, 0, 29 + 9 * u + 4 * stir, 2.5 + 1.1 * u, 0, 0, TAU)));
        if (stir > 0.04) s.fade(stir, () => s.strokes("#E4F1FF", 0.8, (c) => c.ellipse(s.aside, 0, 22 + 16 * ((s.t * 1.3) % 1), 1.8 + 1.6 * ((s.t * 1.3) % 1), 0, 0, TAU)));
        s.fade(0.8, () => s.strokes("#FFFFFF", 0.9, (c) => c.ellipse(-8, 0.6, 30, 3.4, 0, 0.62 * Math.PI, 0.86 * Math.PI)));
      });
      ctx.restore();
    });
  },
};

// ── The goldfish ────────────────────────────────────────────────────────────
// A goldfish in a round bowl: the one who lives inside something that is not itself. The bowl stands; what is alive
// in it swims: to the glass when something is worth a look, after a finger that strokes the glass, down to the
// bottom when it is tired, behind its frond when it is startled, and right out of the water when it is glad. The
// water stays behind when the bowl is moved, and swings to rest.

/** The bowl: where its middle is and how wide it is, how high the water stands in it, and where its gravel begins. */
const [BOWL_Y, BOWL_R, LIP_Y, SURFACE, BED_Y] = [9, 38.6, -29, -9, 40] as const;
const BOWL = new Outline(sym([0, LIP_Y], [20, LIP_Y], [25.4, -29.6, 1], [23.4, -25.4], [30.6, -17], [37, -3], [38.6, 10], [36, 25], [28.6, 38.6], [17, 46.6], [0, 47.8]));
const FISH = new Outline(sym([0, -13], [7.6, -12.4], [13.6, -6.4], [14.8, 1.4], [12, 9], [6, 12.8], [0, 13.2]));
const FISH_BELLY = sym([0, 2], [6.4, 3], [9.6, 7.4], [6, 11.6], [0, 12.4]);
const FIN = shape([0, -3], [-6, -1.4], [-9.6, 5, 1], [-7.4, 10], [-3, 12.6, 1], [1.4, 9], [3, 2]);
const [GOLD, DEEP, PALE] = ["#FFA62B", "#F4621A", "#FFE0A0"] as const;
/** How large the fish is in its bowl, against how it is drawn by itself. */
const FISH_SIZE = 1.14;

/** Half the width of the bowl inside, at a height. */
function inside(y: number): number {
  if (y < -24) return 21;
  return Math.max(0, Math.sqrt(Math.max(0, BOWL_R * BOWL_R - (y - BOWL_Y) * (y - BOWL_Y))) - 1.6);
}

/** How its water lies: where the middle of its surface is, and how it leans (rad). Level however the bowl leans, behind when the bowl is moved, up when the bowl comes down hard. */
function water(s: Stage): readonly [y: number, tilt: number] {
  return [SURFACE - 2 * s.squash + 0.5 * s.breath * s.live, clamp(s.slosh - s.lean, -0.5, 0.5)];
}

/**
 * Where the fish is in its bowl, against the middle of the bowl's frame, and how near (1 as it rests; more is
 * nearer the glass, and larger). It goes where it looks; after a hand; to the bottom tired and asleep; behind its
 * frond in a fright; out of the water with every hop; and what a trick does with it (`Moves.own`: to the glass,
 * `Moves.other`: round in a circle).
 */
export function fishAt(s: Stage): readonly [x: number, y: number, near: number] {
  if (s.alone) return [0, 0, 1];
  const sleeps = smooth(s.asleep);
  // By itself it is never quite in one place: slowly here and there, never the same way round.
  const drift = s.still ? 0 : s.live * (1 - sleeps);
  let x = drift * 6.4 * Math.sin(s.t / 5.3 + 1.7 * Math.sin(s.t / 11.9));
  let y = 15 + drift * 3.6 * Math.sin(s.t / 7.1 + 1);
  let near = FISH_SIZE;
  // Where it looks is where it goes, and what it looks at closely it comes close to.
  const keen = Math.min(1, Math.hypot(s.gazeX, s.gazeY));
  x += 11 * s.gazeX;
  y -= 7 * s.gazeY;
  near += 0.12 * keen + 0.1 * s.surprise;
  // A hand on the glass: it swims after it.
  x = lerp(x, 17 * s.petAt, s.pet);
  y = lerp(y, 9, s.pet);
  near += 0.14 * s.pet;
  // Something in its fins: it is at it, low and in front.
  y = lerp(y, 17, s.holding);
  x = lerp(x, 0, s.holding);
  // Worn out it keeps low; asleep it hangs over the gravel.
  const low = Math.max(sleeps, clamp((0.34 - s.vigor) / 0.24, 0, 1) * 0.6, 0.5 * s.ruffled);
  y = lerp(y, 27, low);
  near -= 0.1 * low;
  // A fright: behind its frond, and round it with one eye.
  const hides = clamp(Math.max(s.scare, 0.8 * s.danger), 0, 1);
  x = lerp(x, -12.5, hides);
  y = lerp(y, 23, hides);
  near -= 0.1 * hides;
  // To the glass, and round in a circle.
  const close = clamp(s.own, 0, 1);
  x = lerp(x, 9 * clamp(5 * Math.sin(s.yaw), -1, 1), close);
  y = lerp(y, 12, close);
  near += 0.36 * close;
  if (s.other !== 0) {
    const round = Math.PI * 2 * s.other;
    x += 10 * Math.sin(round);
    near -= 0.1 * (1 - Math.cos(round));
  }
  // Out of the water with every hop: far higher than a bowl could.
  y -= 6.4 * Math.max(0, s.lift);
  // No further than the glass lets it.
  const room = Math.max(0, inside(Math.max(y, SURFACE + 8)) - 13 * near);
  return [clamp(x, -room, room), Math.min(y, BED_Y - 12.4 * near), near];
}

/** The path of the water: from its surface down along the glass on both sides. */
function waterPath(ctx: CanvasRenderingContext2D, top: number, tilt: number): void {
  const slope = Math.tan(tilt);
  const n = 14;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i <= n; i++) {
      const u = side < 0 ? i / n : 1 - i / n;
      let from = top;
      for (let k = 0; k < 2; k++) from = top + side * inside(from) * slope;
      const y = lerp(from, 46.2, u);
      ctx.lineTo(side * inside(y), y);
    }
  }
  ctx.closePath();
}

/** Its frond: three leaves from the gravel, which go with the water. */
function frond(s: Stage, [, tilt]: readonly [number, number]): void {
  const { ctx } = s;
  const sway = (s.still ? 0 : 0.06 * Math.sin(s.t * 0.9)) + 0.5 * tilt + 0.2 * s.lag;
  for (const [x, long, lean, wide, color] of [[-26, 25, -0.3, 6.4, "#2F8F58"], [-17.4, 33, 0.05, 7.4, "#3FAE68"], [-22, 29, -0.12, 6.8, "#57C47C"]] as const) {
    s.taper(x, BED_Y + 2, long, -Math.PI / 2 + lean + sway, wide, 1.2, (u) => 0.5 * Math.sin(u * 3 + x) + 1.6 * sway);
    ctx.fillStyle = color;
    ctx.fill();
    s.fade(s.d1 * 0.5, () => {
      s.taper(x, BED_Y + 1, long - 3, -Math.PI / 2 + lean + sway, 1.2, 0.4, (u) => 0.5 * Math.sin(u * 3 + x) + 1.6 * sway);
      ctx.fillStyle = "#C9F2D0";
      ctx.fill();
    });
  }
}

/** A fin that is half light: a veil with rays in it. */
function veil(s: Stage, x: number, y: number, long: number, way: number, wide: number, bend: number, id: string): void {
  const { ctx } = s;
  s.taper(x, y, long, way, wide * 0.5, wide, (u) => bend * (0.6 + 0.8 * u));
  ctx.fillStyle = s.grad(`fish/veil/${id}`, (c) => {
    const g = c.createRadialGradient(0, 0, 3, 0, 0, 30);
    g.addColorStop(0, `${DEEP}ff`);
    g.addColorStop(0.55, `${GOLD}e8`);
    g.addColorStop(1, `${PALE}c8`);
    return g;
  });
  ctx.fill();
  s.fade(s.d1 * 0.55, () => {
    for (const off of [-0.22, 0, 0.22]) {
      s.taper(x, y, long - 2, way + off, 0.8, 0.5, (u) => bend * (0.6 + 0.8 * u));
      ctx.fillStyle = "#FFF1CC";
      ctx.fill();
    }
  });
}

export const goldfish: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFB23A", headBottom: "#F9701C", bodyTop: "#EAF4FF38", bodyBottom: "#CFE4F748",
    belly: PALE, bellyMark: "#FFC56A", wing: GOLD, wingTip: PALE, wingEdge: "#FFF1CC",
    shadow: "#5F7FA8", line: "#5A1E08", lid: "#FF9A2E", irisRim: "#3A1608", iris: "#2FA7B8", pupil: "#0A1A20",
    beak: "#5A1E08", beakDark: "#3A1206", nose: "#5A1E08", mouth: "#5A1608", feet: "#D9C59A", crease: "#B79F72",
    blush: "#FF7A8A", mark: DEEP, light: "#FFF1CC", inner: "#FFD58A",
  },
  head: FISH,
  body: BOWL,
  eye: { x: 6.6, y: -1.8, r: 4.9, tall: 1.06 },
  shoulder: { x: 12.4, y: 5 },
  bust: [22, -22, 16],
  signs: { bang: [36, -40], question: [-36, -40], z: [32, -38], dots: [33, -42], drop: [40, -22], voice: [44, -12], badge: -58, ring: 42 },
  // What it wears it wears under water; a bow goes round the neck of its bowl.
  wears: {
    hat: { y: -10.4, size: 0.5, sag: 1 }, party: { x: 0, size: 0.5 }, crown: { x: 0, size: 0.46 }, flower: { x: 11.4, y: -13.4, size: 0.44 }, bow: { neck: true, size: 0.9 },
    arms: 13,
  },
  collar: -21.6,
  limbsInFront: true,
  fluff: 0,
  neck: 0,
  hasTail: true,
  glides: true,
  sloshes: true,
  // The bowl is of glass: it neither gives nor hops. What is alive in it does.
  stiff: 1,
  rooted: true,
  nape: () => {},
  // Bubbles rise as fast as this; the rest of it is no quicker than its breath.
  flows: (s) => 12 * Math.max(s.thinking, s.speaks, -s.own),
  limbsAt: fishAt,
  within(s, part) {
    // Behind the glass, all of it: its tail and its fins too. Over the rim it is in the open.
    if (s.alone) return;
    const [x, y, near] = fishAt(s);
    // Its fins reach the glass only where it is close to it.
    if (part === "limb" && Math.abs(x) + 24 * near < inside(clamp(y + 6, SURFACE, 30)) && y + 19 * near < 46) return;
    const { ctx } = s;
    const n = 12;
    ctx.beginPath();
    ctx.moveTo(-90, -200);
    ctx.lineTo(90, -200);
    ctx.lineTo(90, LIP_Y + 1);
    for (let i = 0; i <= n; i++) ctx.lineTo(inside(lerp(LIP_Y + 1, 47, i / n)) + 0.6, lerp(LIP_Y + 1, 47, i / n));
    for (let i = n; i >= 0; i--) ctx.lineTo(-inside(lerp(LIP_Y + 1, 47, i / n)) - 0.6, lerp(LIP_Y + 1, 47, i / n));
    ctx.lineTo(-90, LIP_Y + 1);
    ctx.closePath();
    ctx.clip();
  },
  torso(s) {
    const { ctx } = s;
    const level = water(s);
    const [top, tilt] = level;
    // The far side of the lip, seen through the opening.
    s.strokes("#9DB4CC", 1.1, (c) => c.ellipse(0, LIP_Y + 1, 22.6, 3.6, 0, Math.PI, TAU));
    waterPath(ctx, top, tilt);
    ctx.fillStyle = s.grad("fish/water", (c) => {
      const g = c.createLinearGradient(0, SURFACE, 0, 47);
      g.addColorStop(0, "#8FE3DCd8");
      g.addColorStop(0.5, "#4FBFC8d8");
      g.addColorStop(1, "#2C8FAEe0");
      return g;
    });
    ctx.fill();
    // Gravel, and the light the surface throws on it: it goes with the water.
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const y = lerp(BED_Y, 46.6, Math.sin((Math.PI * i) / 10));
      ctx.lineTo(lerp(-inside(BED_Y), inside(BED_Y), i / 10), i === 0 || i === 10 ? BED_Y : y);
    }
    ctx.closePath();
    ctx.fillStyle = s.down2("fish/gravel", BED_Y, 47, "#E9D8AE", "#BFA778");
    ctx.fill();
    s.fade(s.d1, () => {
      for (const [x, y, r, color] of [[-17, 42.6, 2.2, "#F4E6C2"], [-8, 44, 2.6, "#C9B48A"], [3, 43.4, 2.2, "#A9C2D6"], [12, 44, 2.6, "#F4E6C2"], [20, 42.4, 2, "#C9B48A"], [-25, 41.6, 1.8, "#A9C2D6"]] as const) {
        s.dot(x, y, r, r * 0.74, color);
      }
      s.fade(0.5, () =>
        s.strokes("#EFFFF9", 1.1, (c) => {
          for (const x of [-9, 6, 19]) {
            const at = x + 26 * tilt;
            c.moveTo(at - 5, BED_Y + 1.4);
            c.quadraticCurveTo(at, BED_Y - 1.2, at + 5, BED_Y + 1.6);
          }
        }),
      );
    });
    // Its surface, seen a little from above.
    ctx.save();
    ctx.translate(0, top);
    ctx.rotate(tilt);
    const half = inside(top);
    s.dot(0, 0, half, 3.6, s.down2("fish/top", -3.6, 3.6, "#5CC6CC", "#C4F4EE"));
    ctx.restore();
  },
  limb(s, C, raise) {
    // A fin: half light, and fanning.
    const { ctx } = s;
    const fan = s.still ? 0 : 0.14 * Math.sin(s.t * 2.3) * s.live * (1 - s.asleep);
    ctx.rotate(-0.5 + fan - 0.5 * Math.min(1, raise));
    s.fill(FIN, s.down2("fish/fin", -3, 12, `${C.wing}e8`, `${C.wingTip}b8`));
    s.fade(s.d1 * 0.6, () =>
      s.strokes(C.wingEdge, 0.7, (c) => {
        for (const [x, y] of [[-7.4, 6], [-5, 9.6], [-1.6, 10.6]] as const) {
          c.moveTo(-0.6, -0.4);
          c.lineTo(x, y);
        }
      }),
    );
  },
  behind(s) {
    const { ctx } = s;
    const [x, y, near] = fishAt(s);
    ctx.translate(x, y);
    // Near the glass it looks larger than it is, and wider than tall.
    ctx.scale(near * (1 + 0.012 * Math.abs(x)), near);
    // Its tail: two veils that stream to the side it is not turned to, and its back fin.
    const away = -Math.sin(s.yaw + 0.5);
    const side = away < 0 ? -1 : 1;
    const out = Math.abs(away);
    const sway = 0.5 * s.wag + 0.3 * s.lag;
    // Right at the glass its tail is behind it.
    // Its head alone: a hint of them, inside its frame.
    const shown = (1 - 0.75 * clamp(s.own, 0, 1)) * (s.alone ? 0.4 : 1);
    if (s.c0 > -0.3) {
      for (const [up, long, id] of [[-0.5, 24, "a"], [0.56, 20, "b"]] as const) {
        veil(s, side * 9 * out, 2.4 + 3 * up, long * (0.45 + 0.55 * out) * shown, (side > 0 ? 0 : Math.PI) + side * (up + sway), s.alone ? 7 : 12, side * 0.7 * up + 0.6 * sway, id);
      }
    }
    veil(s, -1, -10.4, s.alone ? 5 : 9.6, -Math.PI / 2 - 0.3 + 0.4 * sway, s.alone ? 8 : 12, 0.5, "c");
  },
  skin(s, C) {
    // Its own gold, and its own shade: the bowl's is of glass.
    const { ctx } = s;
    ctx.fillStyle = s.down2("fish/skin", -13, 13, C.headTop, C.headBottom);
    ctx.fill();
    s.solid("fish", 0, 0, 15, "#9A2C08", 0.7, 0.9);
  },
  face(s, C) {
    s.mark(FISH_BELLY, s.down2("fish/belly", 2, 13, `${C.belly}40`, `${C.belly}e0`));
    // Scales: three small arcs on each cheek.
    s.fade(s.d1 * s.d2 * 0.5, () =>
      s.strokes(C.light, 0.8, (c) => {
        for (const side of [-1, 1]) {
          for (const [x, y] of [[9.4, 3.6], [11, -1], [8.4, -6.6]] as const) {
            const at = s.at(side * x);
            c.moveTo(at - 1.6, y - 1.4 + s.py);
            c.quadraticCurveTo(at + side * 1.4, y + s.py, at - 1.6, y + 1.4 + s.py);
          }
        }
      }),
    );
  },
  out: 2,
  muzzle(s, C) {
    // No lips: a small round mouth, which opens and shuts.
    const o = s.mouth;
    const y = 7.6;
    if (o > 0.02) {
      s.dot(0, y + 0.3 * o, 1.7 + 0.9 * o, 0.9 + 2.2 * o, C.mouth);
      return;
    }
    const curl = 1.3 + 1.3 * s.happy - 2.6 * Math.min(1, Math.max(0, -s.slant)) - 1.6 * Math.max(0, s.slant);
    s.strokes(C.line, 1.2, (c) => {
      c.moveTo(-2.4, y - 0.6);
      c.quadraticCurveTo(0, y - 0.6 + curl, 2.4, y - 0.6);
    });
  },
  rim(s, _C, accent) {
    const { ctx } = s;
    const level = water(s);
    const [top, tilt] = level;
    // The frond stands in front of whoever hides behind it.
    frond(s, level);
    // Bubbles: what it thinks, and what it says.
    const bubbles = Math.max(s.thinking, s.speaks, clamp(-s.own, 0, 1));
    if (bubbles > 0.03 && !s.alone) {
      const [fx, fy, near] = fishAt(s);
      s.fade(bubbles, () => {
        for (let i = 0; i < 4; i++) {
          const u = s.still ? 0.2 + 0.2 * i : (s.t * 0.42 + i * 0.25) % 1;
          const y = lerp(fy + 6 * near, top + 1, u);
          if (y > fy + 8 * near) continue;
          const r = (1.3 + 0.5 * (i % 2)) * (0.7 + 0.6 * u);
          const x = fx + 2.4 * Math.sin(u * 7 + i * 2);
          s.fade(Math.min(1, 6 * (1 - u)), () => {
            s.strokes("#F2FFFD", 0.8, (c) => c.ellipse(x, y, r, r, 0, 0, TAU));
            s.dot(x - 0.3 * r, y - 0.3 * r, 0.3 * r, 0.3 * r, "#FFFFFF");
          });
        }
      });
    }
    // The water before the fish, as thin as a breath, and where its surface meets the glass in front.
    waterPath(ctx, top, tilt);
    ctx.fillStyle = "#6FD0D01c";
    ctx.fill();
    ctx.save();
    ctx.translate(0, top);
    ctx.rotate(tilt);
    s.fade(0.5 + 0.5 * s.d1, () => s.strokes("#EFFFFB", 1.2, (c) => c.ellipse(0, 0.3, inside(top) - 0.4, 3.5, 0, 0.06 * Math.PI, 0.94 * Math.PI)));
    // Rings where it has gone through the surface.
    const rings = clamp(Math.abs(s.squash) + Math.min(1, s.lift / 4), 0, 1);
    if (rings > 0.04) {
      const u = s.still ? 0.5 : (s.t * 1.5) % 1;
      s.fade(rings * (1 - u), () => s.strokes("#EFFFFB", 0.9, (c) => c.ellipse(0, 0, 5 + 14 * u, 0.8 + 2 * u, 0, 0, TAU)));
    }
    ctx.restore();
    // The glass: its edge, for a ground as light as it is; a long light on its left, a short one low on its right.
    s.fade(0.55 + 0.25 * s.d1, () => {
      BOWL.path(ctx);
      ctx.strokeStyle = "#8FA6C0";
      ctx.lineWidth = Math.max(1.1, 0.5 * s.px);
      ctx.stroke();
    });
    s.fade(s.d1, () => {
      s.strokes("#FFFFFF9c", 3.4, (c) => c.arc(0, BOWL_Y, BOWL_R - 6.4, 1.02 * Math.PI, 1.3 * Math.PI));
      s.strokes("#FFFFFF5c", 1.6, (c) => c.arc(0, BOWL_Y, BOWL_R - 10.6, 1.06 * Math.PI, 1.22 * Math.PI));
      s.strokes("#FFFFFF60", 2.2, (c) => c.arc(0, BOWL_Y, BOWL_R - 5.6, 0.1 * Math.PI, 0.24 * Math.PI));
    });
    // In the session's colour: a ribbon round its neck.
    if (accent !== null) {
      s.strokes(accent, Math.max(3.6, 1.7 * s.px), (c) => {
        c.moveTo(-23.6, -24.6);
        c.quadraticCurveTo(0, -20.6, 23.6, -24.6);
      });
    }
    // The near side of its lip.
    s.strokes("#FFFFFF", 1.9, (c) => c.ellipse(0, LIP_Y + 1, 22.6, 3.6, 0, 0.04 * Math.PI, 0.96 * Math.PI));
    if (s.glow.a > 0.02) s.fade(0.8 * s.glow.a * s.d1, () => s.strokes(s.glow.color, 2.2, (c) => c.arc(0, BOWL_Y, BOWL_R - 1, -0.2 * Math.PI, 0.36 * Math.PI)));
  },
};
