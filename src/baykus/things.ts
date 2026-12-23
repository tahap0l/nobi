// Those that are not animals: lantern, nazar, cactus and mushroom (see cast.ts).

import type { Character } from "./cast";
import { COMMON, onCrown } from "./parts";
import { Outline, shape, sym, type Shape, type Stage } from "./stage";

const TAU = Math.PI * 2;
const DOWN = Math.PI / 2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A ball with the light on it, in a frame of its own: its gradients are the same wherever it hangs. */
function ball(s: Stage, id: string, x: number, y: number, r: number, color: string, shade: string, more?: () => void): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 10, r / 10);
  s.dot(0, 0, 10, 10, color);
  s.solid(id, 0, 0, 11, shade, 0.55, 0.9);
  more?.();
  ctx.restore();
}

// ── The lantern ─────────────────────────────────────────────────────────────
// Nobi's own sign. Its face is the glass, and behind the glass burns a flame:
// upright however the lantern is held, high when it is startled, a spark when it
// sleeps, and in the colour of what is going on.

const GLASS = new Outline(sym([0, -39], [20, -39], [31.4, -35], [37, -21], [37.6, -3], [33.6, 12], [21, 18], [0, 18.6]));
/** The oil tank, wide and low, and the neck the glass stands in. */
const TANK = new Outline(sym([0, 12], [17, 12], [23, 16], [25, 20.6], [31.6, 24.6], [33.8, 32], [32.8, 41], [26.6, 47], [14, 48], [0, 48]));
/** The hood: a dome with a lip, and on it a chimney the light gets out of. */
const HOOD = sym([0, -49], [11, -48.6], [23, -46], [34, -39], [38.6, -32], [41, -27.6, 1], [24, -25.6], [0, -25]);
const CHIMNEY = sym([0, -55.2], [7, -54.8], [13, -51.9], [10.6, -48.8], [11.4, -45], [0, -44]);
/** A big flame, wide enough to have a face in front of it, with a lick on each side. */
const BLAZE = shape(
  [3, -49, 1], [6.4, -38], [12.6, -31], [17, -39, 1], [22, -28], [30, -18], [29.6, -4], [18, 2.4], [0, 3.4],
  [-18, 2.4], [-29.6, -4], [-30.2, -16], [-24, -26], [-21, -36, 1], [-14, -29.4], [-7.4, -33.4], [-3, -41],
);
const HEART = shape([2, -34, 1], [7, -26], [17, -20], [22, -10], [17, -1], [0, 2], [-17, -1], [-22, -9.4], [-16, -19], [-6, -24.6]);
/** The gallery: the brass ring the glass stands in. */
const GALLERY = sym([0, 14.4], [18, 12.8], [33, 5.6], [37.4, 7], [37, 12], [30, 17.6], [16, 21], [0, 21.8]);
/** Gloss on the enamel. */
const HOOD_GLOSS = shape([-32, -34.6], [-26, -41.6], [-13, -45.4], [-3, -45.8], [-12, -42.6], [-23, -37.6], [-30, -31.6]);
const TANK_GLOSS = shape([-27.6, 38], [-29.6, 31], [-26, 26.6], [-20, 25], [-24.4, 29], [-25.6, 34]);
const BOOT = sym([0, 43], [6.2, 43], [9.2, 46.4], [8.8, 50.6], [3, 51.6], [0, 51.6]);
const STAR = sym([0, 26.8, 1], [2, 31], [6.4, 31.4, 1], [3.2, 34.4], [4.2, 38.8, 1], [0, 36.4]);

/** How high the flame burns: 1 at rest. Behind glass it burns calmly: `flows` below says how fast its tip goes. */
function flameHeight(s: Stage): number {
  const flicker = 1 + s.live * (0.045 * Math.sin(s.t * 1.7) + 0.014 * Math.sin(s.t * 4.7 + 1));
  return clamp(1 + 0.1 * s.up - 0.2 * s.down + 0.12 * s.puff + 0.05 * s.happy - 0.56 * s.asleep + s.own, 0.2, 1.25) * flicker;
}

function flame(s: Stage, high: number): void {
  const { ctx } = s;
  const lean = s.wag * 0.9 + s.live * 0.08 * Math.sin(s.t * 1.1) - 0.8 * Math.tan(s.roll);
  ctx.save();
  // It stands inside the glass: a turning head carries it less far than the face.
  ctx.translate(s.at(0, -20), 17);
  ctx.transform(0.7 + 0.3 * high, 0, -lean, high, 0, 0);
  s.fill(BLAZE, s.down2("flame", -46, 4, "#FF7A14", "#FFB52E"));
  s.wash();
  s.fill(HEART, s.down2("flame/heart", -33, 2, "#FFCB4A", "#FFF6CF"));
  s.fade(0.42 + 0.34 * s.danger, () => s.wash());
  // Sparks go up and out.
  s.fade(s.d1 * s.d2, () => {
    for (let i = 0; i < 3; i++) {
      const u = s.still ? 0.3 + 0.2 * i : (s.t * 0.18 + i / 3) % 1;
      s.fade(Math.sin(u * Math.PI), () => s.dot((i - 1) * 15 + 3 * Math.sin(u * 5 + i * 2), -22 - 26 * u, 1.1 - 0.5 * u, 1.3 - 0.6 * u, "#FFE9A6"));
    }
  });
  ctx.restore();
}

const SCARF_END = shape([-5, -2], [-4.6, 6], [-6, 15, 1], [0.6, 13.6], [6.4, 15.6, 1], [5.4, 6], [5, -2]);

/** Lids by the light behind them: dim over a flame that has sunk. */
const LIDS = Array.from({ length: 9 }, (_, i) => {
  const mix = (a: number, b: number) => Math.round(a + ((b - a) * i) / 8).toString(16).padStart(2, "0");
  return `#${mix(0xf2, 0xb8)}${mix(0xa8, 0x5e)}${mix(0x3a, 0x1e)}`;
});

export const lantern: Character = {
  colors: {
    ...COMMON,
    // White-hot: red eyes would drown in a red flame.
    irisRed: "#FFEFC2",
    headTop: "#B4581A", headBottom: "#E8892A", bodyTop: "#3A8496", bodyBottom: "#153D4A",
    belly: "#FFDF94", bellyMark: "#5E3212", wing: "#A96F26", wingTip: "#E8B45A", wingEdge: "#FFF0C2",
    shadow: "#3A1420", line: "#3B1608", lid: LIDS[0], irisRim: "#2B1006", iris: "#7A3B16", pupil: "#170803",
    beak: "#3B1608", beakDark: "#3B1608", nose: "#3B1608", mouth: "#6B1E10", feet: "#C78E38", crease: "#5E3212",
    blush: "#FF7A4A", mark: "#7A4A1A", light: "#F6C868", inner: "#3A1A08",
  },
  head: GLASS,
  body: TANK,
  eye: { x: 14.4, y: -3.6, r: 9.8 },
  shoulder: { x: 27.6, y: 23 },
  bust: [41.5, -65.6, 20.5],
  signs: { bang: [49.6, -46], z: [33, -45], drop: [48, -30], voice: [41.6, -22], badge: -66 },
  // On the hood: a crown goes round the chimney, a paper cone stands beside the ring.
  wears: {
    beanie: { y: -36, size: 0.96 }, party: { x: -18, y: -45, tilt: -0.42, size: 0.85 }, crown: { x: 0, y: -46.5, tilt: 0.06, size: 0.96 },
    cap: { y: -37, dye: 1 }, beret: { y: -38 }, bow: { x: 15, y: -45, tilt: 0.36 },
    on(s, draw) {
      s.ctx.save();
      s.ctx.translate(0, -2.4 * s.up);
      draw();
      s.ctx.restore();
    },
  },
  limbsInFront: true,
  hasTail: true,
  flows: 12,
  fluff: 0,
  blush: 0.5,
  changes: 1,
  headChanges: true,
  neck: 0.3,
  lid: (s) => LIDS[Math.round(8 * clamp(s.asleep, 0, 1))],
  // Glass has no nape to crease.
  nape: () => {},
  tail(s) {
    // The light it gives.
    const { ctx } = s;
    const high = flameHeight(s);
    const { color } = s.glow;
    const id = s.tint > 0.3 ? color : "#FFB63A";
    s.fade(0.34 * s.d1 * high, () => {
      ctx.fillStyle = s.grad(`halo/${id}`, (c) => {
        const g = c.createRadialGradient(0, -6, 26, 0, -6, 62);
        g.addColorStop(0, `${id}ff`);
        g.addColorStop(0.45, `${id}5a`);
        g.addColorStop(1, `${id}00`);
        return g;
      });
      ctx.fillRect(-62, -68, 124, 124);
    });
  },
  torso(s, C) {
    s.fade(s.d1 * 0.3, () => s.fill(TANK_GLOSS, "#DDF6FF"));
    s.strokes(C.wingTip, 2.4, (c) => c.ellipse(0, 39.4, 31.4, 5, 0, 0.06 * Math.PI, 0.94 * Math.PI));
    s.fade(s.d1, () => {
      // A star cut into the tin lets some of the light out.
      s.fill(STAR, "#FFE28A");
      s.wash();
    });
    for (const side of [-1, 1]) {
      s.foot(side * 12.6, () => {
        s.fill(BOOT, C.feet);
        s.solid("boot", 0, 46, 9, C.shadow, 0.55, 0.6);
      });
    }
  },
  limb(s, C) {
    const { ctx } = s;
    // What it holds is further in than its hands hang.
    ctx.rotate(-0.24 * s.holding);
    s.taper(0, 0, 21 + 2 * s.holding, DOWN + 0.2, 7.4, 5.6, (u) => 0.4 * u + s.lag);
    ctx.fillStyle = s.down2("limb", -3, 26, C.wing, C.wingTip);
    ctx.fill();
    s.solid("limb", -3, 10, 16, C.shadow, 0.6, 0.4);
    s.dot(0, -0.4, 5, 5, C.wingTip);
    s.model("joint", 0, -0.4, 5.4, C.shadow, 0.6, 0.8);
    ball(s, "hand", s.spine[32], s.spine[33], 5.7, C.light, C.shadow);
  },
  face(s) {
    // Smoky glass: darkest at the top and round the edge, where the light doesn't reach.
    const { ctx } = s;
    const high = flameHeight(s);
    ctx.fillStyle = s.grad("glass/smoke", (c) => {
      const g = c.createRadialGradient(0, 6, 14, 0, 0, 46);
      g.addColorStop(0, "#2A0A0400");
      g.addColorStop(0.55, "#2A0A0466");
      g.addColorStop(1, "#2A0A04c8");
      return g;
    });
    ctx.fillRect(-42, -42, 84, 64);
    flame(s, high);
  },
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 9, 2.8 + 1.4 * o, 1 + 3 * o, C.mouth);
      return;
    }
    const curl = 3.4 + 1.6 * s.happy - 6 * Math.min(1, Math.max(0, -s.slant)) - 3.6 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4.4, 7.4);
      c.quadraticCurveTo(0, 7.4 + curl, 4.4, 7.4);
    });
  },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    // A scarf round the neck, with one end over the tank.
    s.fade(s.d1, () => {
      s.ctx.save();
      s.ctx.translate(11, y + 2);
      s.ctx.rotate(0.1 - s.lag * 0.5);
      s.fill(SCARF_END, accent);
      s.model("scarf", 0, 6, 12, "#1A1020", 0.9, 0.2);
      s.ctx.restore();
    });
    s.strokes(accent, Math.max(6.4, 2.2 * s.px), (c) => c.ellipse(0, y - 4.4, 26, 6.6, 0, 0.1 * Math.PI, 0.9 * Math.PI));
    s.fade(s.d1 * 0.5, () => s.strokes("#FFFFFF", 1, (c) => c.ellipse(0, y - 6.4, 26, 6.6, 0, 0.14 * Math.PI, 0.86 * Math.PI)));
  },
  cap(s, C) {
    const { ctx } = s;
    // The room, mirrored in the glass: it stays where it is, whichever way the head turns.
    s.fade(s.d1, () => {
      s.strokes("#FFFFFF66", 2.6, (c) => {
        c.moveTo(-30.4, -20);
        c.quadraticCurveTo(-33.4, -10, -31.6, 0);
      });
      s.strokes("#FFFFFF4d", 1.8, (c) => {
        c.moveTo(31.4, -2);
        c.quadraticCurveTo(30.6, 3, 28, 7);
      });
    });
    // Two posts of the frame, near the sides of the glass: they go round with it.
    for (const side of [-1, 1]) {
      const phi = side * 1.28 + s.yaw;
      if (Math.cos(phi) < -0.1) continue;
      const x = 37.8 * Math.sin(phi);
      s.strokes(C.wing, 4, (c) => {
        c.moveTo(x * 0.94, -31);
        c.quadraticCurveTo(x * 1.08, -10, x * 0.96, 9);
      });
      s.fade(s.d1, () => s.strokes(C.belly, 1.1, (c) => {
        c.moveTo(x * 0.94 - 0.9, -27);
        c.quadraticCurveTo(x * 1.08 - 0.9, -10, x * 0.96 - 0.9, 7);
      }));
    }
    s.fill(GALLERY, s.down2("gallery", 6, 22, C.light, C.wing));
    s.solid("gallery", 0, 8, 34, C.shadow, 0.5, 0.4);
    // The ring it is carried by.
    ctx.save();
    ctx.translate(0, -53);
    ctx.rotate(s.lag * 0.5 + s.quiver + s.flick * 0.6 + 1.2 * s.down);
    s.strokes(C.wing, 3.3 + 1.2 * s.small, (c) => c.ellipse(0, -5.4, 5.9, 5.9, 0, 0, TAU));
    s.fade(s.d1, () => s.strokes(C.belly, 1.2, (c) => c.arc(-0.4, -5.8, 6.1, Math.PI * 1.02, Math.PI * 1.6)));
    ctx.restore();
    ctx.save();
    ctx.translate(0, -2.4 * s.up);
    s.fill(CHIMNEY, s.down2("chimney", -55, -44, C.light, C.mark));
    s.solid("chimney", 0, -49, 12, C.shadow, 0.6, 0.6);
    s.fade(s.d1 * s.d2, () => {
      for (const x of [-5.4, 0, 5.4]) {
        s.dot(x, -49.8, 1.2, 1.6, "#FFE28A");
        s.wash();
      }
    });
    s.fill(HOOD, s.down2("hood", -49, -26, C.bodyTop, C.bodyBottom));
    s.solid("hood", 0, -35, 36, C.shadow, 0.6, 0.8);
    s.fade(s.d1 * 0.42, () => s.fill(HOOD_GLOSS, "#DDF6FF"));
    s.strokes(C.wingTip, 2.6, (c) => {
      c.moveTo(-39.4, -28);
      c.quadraticCurveTo(0, -23.4, 39.4, -28);
    });
    s.fade(s.d1, () => s.strokes(C.belly, 1, (c) => {
      c.moveTo(-38.4, -28.6);
      c.quadraticCurveTo(0, -24.2, 38.4, -28.6);
    }));
    ctx.restore();
  },
};

// ── The nazar ───────────────────────────────────────────────────────────────
// The bead against the evil eye, poured glass in four rings: it is one great
// eye. It hangs on a cord and is strung together out of smaller beads. When
// something is dangerous it doesn't blink any more: it stares.

/** A round bead, as uneven as glass that was poured by hand. */
function bead(cx: number, cy: number, rx: number, ry: number, uneven = 0): Shape {
  return shape(...Array.from({ length: 18 }, (_, i): [number, number] => {
    const a = (i / 18) * TAU;
    const k = 1.015 + uneven * Math.sin(i * 2.3 + 1);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  }));
}

const DISC = new Outline(bead(0, -14.4, 37.4, 37, 0.006));
const MELON = new Outline(bead(0, 33, 20.6, 14));

const goldBead = (s: Stage, x: number, y: number, r: number) => ball(s, "gold", x, y, r, "#F4C660", "#8A5214");
/** One loop and one end of the ribbon round its neck, on the left. */
const BOW = shape([1, 0], [-5, -5.4], [-13, -7.6], [-15.4, -1], [-13, 5.4], [-5, 3.6]);
const BOW_END = shape([-1, 0], [-4.4, 5], [-10, 11.6, 1], [-4.6, 11], [-2.4, 14, 1], [0.6, 7], [2, 1]);

/** The path of an arc across the eye that is `k` of its radius high, up (−) or down (+). */
const lidArc = (r: number, y: number, k: number) => (c: CanvasRenderingContext2D) => {
  c.moveTo(-0.76 * r, y);
  c.quadraticCurveTo(0, y + 2 * k * r, 0.76 * r, y);
};

/** Lashes along such an arc: an eye that is shut could be taken for a mouth without them. */
function lashes(s: Stage, color: string, r: number, y: number, k: number, long: number): void {
  s.fade(s.d1, () =>
    s.strokes(color, 2.2, (c) => {
      for (const u of [0.1, 0.34, 0.66, 0.9]) {
        const x = (2 * u - 1) * 0.76 * r;
        const at = y + 4 * k * r * u * (1 - u);
        // Square to the arc, and a little outwards.
        const slope = (k * r * 4 * (1 - 2 * u)) / (1.52 * r);
        const n = Math.hypot(slope, 1);
        const way = Math.sign(k);
        c.moveTo(x, at);
        c.lineTo(x + ((-slope * way) / n + (2 * u - 1) * 0.5) * long, at + (way / n) * long);
      }
    }),
  );
}

export const nazar: Character = {
  colors: {
    ...COMMON,
    headTop: "#2F63F0", headBottom: "#1237B8", bodyTop: "#3CCBE0", bodyBottom: "#1A93BC",
    belly: "#CFF7FC", bellyMark: "#0F6E96", wing: "#2550E0", wingTip: "#1E49D6", wingEdge: "#9CC4FF",
    shadow: "#050F4A", line: "#0A1748", lash: "#EAF3FF", lid: "#3E72F5", irisRim: "#0A1748", iris: "#5CC8F7", pupil: "#070B22",
    beak: "#EAF3FF", beakDark: "#0A1748", nose: "#0A1748", mouth: "#0A1040", feet: "#2AAFCB", crease: "#0F6E96",
    blush: "#FF9DB4", mark: "#D9B26A", light: "#FBFDFF", inner: "#0E2C9C",
  },
  head: DISC,
  body: MELON,
  eye: { x: 0, y: -18.6, r: 21 },
  shoulder: { x: 27, y: 10 },
  bust: [39, -64.6, 24],
  signs: { z: [31, -43], drop: [43, -31], badge: -66 },
  // Its eye goes almost up to its crown: hats are small and sit high, and a bow is tied to the loop.
  wears: {
    hat: { y: -47.4, size: 0.82, sag: 2.6 }, beanie: { size: 0.77, dye: 1 }, party: { x: -16, y: -45.4, tilt: -0.48, size: 0.9, sag: 3, dye: 1 }, crown: { x: 0, y: -48.6, tilt: 0.05 },
    flower: { x: 27, y: -46 }, bow: { x: 0, y: -52.6, tilt: 0, size: 0.9 },
  },
  limbsInFront: true,
  single: true,
  nape: () => {},
  fluff: 0,
  neck: 0.45,
  blush: 0.4,
  behind(s, C) {
    // The cord it hangs by: a loop, upright whichever way the bead is turned.
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, -50.6);
    ctx.rotate(-s.roll + s.lag * 0.5 + s.quiver + s.flick * 0.7 + 1.1 * s.down);
    ctx.scale(1, 1 + 0.12 * s.up);
    s.strokes(C.mark, 2.8 + 0.8 * s.small, (c) => {
      c.moveTo(-0.8, 0);
      c.bezierCurveTo(-8.2, -7, -5.2, -13.6, 0, -13.6);
      c.bezierCurveTo(5.2, -13.6, 8.2, -7, 0.8, 0);
    });
    ctx.restore();
  },
  torso(s, C) {
    // A melon bead: flutes from pole to pole.
    s.fade(s.d1 * 0.5, () => {
      for (const k of [0.34, 0.72]) s.strokes(C.belly, 1.5, (c) => c.ellipse(0, 33, 20 * k, 13.2, 0, 0, TAU));
    });
    for (const side of [-1, 1]) s.foot(side * 10, () => ball(s, "foot", 0, 45.8, 6.2, C.wing, C.shadow));
  },
  limb(s, C) {
    // Beads on a string: they trail what the body does.
    s.ctx.rotate(-0.1 * s.holding);
    s.taper(0, 0, 28, DOWN + 0.1, 2, 2, (u) => (0.35 + 0.9 * s.live * Math.sin(s.t * 1.9)) * u * 0.4 + s.lag * 1.4);
    const { ctx, spine } = s;
    ctx.fillStyle = C.mark;
    ctx.fill();
    goldBead(s, spine[4], spine[5], 2.6);
    ball(s, "turquoise", spine[14], spine[15], 5, C.bodyTop, C.shadow);
    goldBead(s, spine[22], spine[23], 2.8);
    ball(s, "hand", spine[32], spine[33], 7, C.wing, C.shadow, () =>
      s.fade(s.d1, () => {
        s.dot(0, 0, 5.6, 5.6, C.light);
        s.dot(0, 0, 3.2, 3.2, C.iris);
      }),
    );
  },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    // A ribbon, as one ties it round a charm.
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, y);
    const big = 1 + 0.3 * s.small;
    ctx.scale(big, big);
    s.fade(s.d1, () => {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(s.lag * 0.3);
        s.fill(BOW_END, accent);
        s.model("ribbon/end", 0, 0, 14, "#1A1020", 0.9, 0);
        ctx.restore();
      }
    });
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1 - 0.12 * s.lag);
      s.fill(BOW, accent);
      s.model("ribbon", -9, -2, 11, "#1A1020", 0.55, 0.9);
      ctx.restore();
    }
    s.dot(0, -0.6, 4, 4.2, accent);
    s.model("ribbon/knot", 0, -0.6, 5, "#1A1020", 0.7, 0.9);
    ctx.restore();
  },
  face(s, C) {
    const { ctx } = s;
    // Light goes through glass and gathers on the far side.
    ctx.fillStyle = s.grad("bead/through", (c) => {
      const g = c.createRadialGradient(13, 6, 2, 10, 2, 32);
      g.addColorStop(0, "#5FA0FFb0");
      g.addColorStop(0.5, "#3F7BFF55");
      g.addColorStop(1, "#3F7BFF00");
      return g;
    });
    ctx.fillRect(-40, -54, 80, 80);
    // The white ring stands, whatever the lids inside it do.
    const f = s.facing(0);
    if (f > 0.02) {
      const [x, y] = [s.at(0), -18.6 + s.py];
      const big = 1 + 0.14 * s.surprise;
      s.dot(x, y, 25.6 * f * big, 25.6 * big, C.inner);
      s.dot(x, y, 24.4 * f * big, 24.4 * big, C.light);
      s.fade(s.d1, () => {
        ctx.beginPath();
        ctx.ellipse(x, y, 24.4 * f * big, 24.4 * big, 0, 0, TAU);
        ctx.fillStyle = s.down2("nazar/white", -44, 8, "#A9C6F255", "#FFFFFF00");
        ctx.fill();
      });
    }
    if (s.blush > 0.02) {
      s.fade(0.62 * Math.min(1, s.blush), () => {
        for (const side of [-1, 1]) {
          const k = s.facing(side * 24);
          if (k > 0.1) s.dot(s.at(side * 24), 6.4 + s.py, 5 * k, 3, C.blush);
        }
      });
    }
  },
  eyeball(s, C, _side, r, open) {
    const { ctx } = s;
    const lash = C.lash ?? C.line;
    // The stare: wide open under a frown, whatever the lids were going to do. A lid
    // that hardly shows is out of the way altogether: on one eye it is a slot.
    const lids = Math.min(1, open * 1.08);
    const o = lids + (0.8 - lids) * Math.min(1, s.danger);
    const gx = s.gazeX;
    const { happy } = s;
    // Pleased, it looks over its own cheek.
    const gy = -s.gazeY - 0.4 * happy;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    s.dot(0, 0, r, r, C.light);
    // Each ring lies deeper than the one round it.
    const [ix, iy, ir] = [gx * r * 0.2, gy * r * 0.18, r * 0.77];
    s.dot(ix, iy, ir + 1, ir + 1, "#1B4FC0");
    s.dot(ix, iy, ir, ir, s.iris(1));
    s.fade(s.d1, () => {
      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(ir / 16, ir / 16);
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, TAU);
      ctx.fillStyle = s.grad("nazar/iris", (c) => {
        const g = c.createRadialGradient(2, 6, 2, 0, 0, 17);
        g.addColorStop(0, "#ffffff88");
        g.addColorStop(0.55, "#ffffff10");
        g.addColorStop(1, "#04104a55");
        return g;
      });
      ctx.fill();
      ctx.restore();
    });
    const pr = r * 0.41 * Math.max(0.42, Math.min(1.4, s.pupil)) * (1 - s.love) * (1 - s.dizzy);
    s.dot(gx * r * 0.31, gy * r * 0.28, pr, pr, C.pupil);
    if (s.love > 0.02) {
      ctx.save();
      ctx.translate(ix, iy);
      s.heartEye(r * 0.74);
      ctx.restore();
    }
    if (s.dizzy > 0.02) {
      s.fade(s.dizzy, () => {
        const turn = s.still ? 0 : s.t * 7;
        s.strokes(C.pupil, 2.6, (c) => {
          for (let i = 0; i <= 44; i++) {
            const u = i / 44;
            const a = u * 2.6 * TAU + turn;
            const rr = (0.08 + 0.84 * u) * r;
            if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
        });
      });
    }
    s.dot(gx * r * 0.12 - r * 0.28, gy * r * 0.12 - r * 0.34, r * 0.17, r * 0.2, "#FFFFFF", 0.5);
    s.fade(s.d2 * 0.85, () => s.dot(gx * r * 0.16 + r * 0.2, gy * r * 0.16 + r * 0.24, r * 0.08, r * 0.08, "#FFFFFF"));
    // The upper lid. A frown bends its middle down, worry bends it up.
    const y0 = -r + (1 - o) * 2 * r;
    const bend = s.slant * r * 0.36;
    const ends = y0 - bend * 0.5;
    const middle = y0 + bend + r * 0.5 * (1 - o) * (1 - Math.min(1, Math.abs(s.slant)));
    if (Math.max(ends, middle) > -r + 0.4) {
      const edge = (c: CanvasRenderingContext2D) => {
        c.moveTo(-r - 1, ends);
        c.bezierCurveTo(-r * 0.5, ends + bend * 0.5, -r * 0.22, middle, 0, middle);
        c.bezierCurveTo(r * 0.22, middle, r * 0.5, ends + bend * 0.5, r + 1, ends);
      };
      ctx.beginPath();
      edge(ctx);
      ctx.lineTo(r + 1, -r - 1);
      ctx.lineTo(-r - 1, -r - 1);
      ctx.closePath();
      ctx.fillStyle = s.down2("nazar/lid", -21, 18, "#2A5BEA", "#4E82FA");
      ctx.fill();
      if (o > 0.05) s.strokes(C.line, Math.max(2.2, 0.7 * s.px), edge);
    }
    if (o < 0.16) {
      s.fade(1 - o / 0.16, () => {
        s.strokes(lash, Math.max(3, s.px), lidArc(r, 0.04 * r, 0.26));
        lashes(s, lash, r, 0.04 * r, 0.26, 5);
      });
    }
    // Joy pushes the lower lid up in an arch, and the eye goes on looking over it. The ^
    // that two eyes smile with would be a mouth turned down on a face with one.
    if (happy > 0.02) {
      const edge = (c: CanvasRenderingContext2D) => {
        const [ends, top] = [r * (1.1 - 0.46 * happy), r * (1.3 - 1.2 * happy)];
        c.moveTo(-r - 1, ends);
        c.quadraticCurveTo(0, 2 * top - ends, r + 1, ends);
      };
      ctx.beginPath();
      edge(ctx);
      ctx.lineTo(r + 1, r + 1);
      ctx.lineTo(-r - 1, r + 1);
      ctx.closePath();
      ctx.fillStyle = s.down2("nazar/lid", -21, 18, "#2A5BEA", "#4E82FA");
      ctx.fill();
      s.fade(happy * 4, () => s.strokes(C.line, Math.max(2.2, 0.7 * s.px), edge));
    }
    ctx.restore();
  },
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 14, 4.2 + 1.4 * o, 2 + 3.4 * o, C.beak);
      s.dot(0, 14, 3 + 1.4 * o, 0.9 + 3.3 * o, C.mouth);
      s.dot(0, 14.4 + 1.6 * o, 1.9 + 0.8 * o, 1.5 * o, C.tongue);
      return;
    }
    const curl = 4 + 4.6 * s.happy - 7 * Math.min(1, Math.max(0, -s.slant)) - 4.6 * Math.max(0, s.slant);
    const wide = 5.4 + 3 * s.happy;
    const y = 11.8 - 0.6 * s.happy;
    s.strokes(C.beak, 2.1 + 0.4 * s.happy, (c) => {
      c.moveTo(-wide, y);
      c.quadraticCurveTo(0, y + 1.6 * curl - 2.4, wide, y);
    });
  },
  cap(s) {
    const { ctx } = s;
    // The room in the glass, and the gold the cord goes through.
    s.fade(s.d1, () => {
      ctx.beginPath();
      ctx.ellipse(-1, -15, 31.6, 31.6, 0, Math.PI * 1.04, Math.PI * 1.36);
      ctx.strokeStyle = "#FFFFFF80";
      ctx.lineWidth = 3.2;
      ctx.stroke();
      s.dot(-6.6, -46.2, 1.8, 1.5, "#FFFFFF99");
    });
    goldBead(s, 0, -51.4, 4);
  },
};

// ── The cactus ──────────────────────────────────────────────────────────────
// Round and ribbed, in a clay pot with feet. Its flower says how it feels: shut
// tight when it worries, open when it is glad; and when it is startled every
// spine stands out.

const BARREL = new Outline(sym([0, -45], [13, -44.4], [26, -39.6], [34.6, -27], [36.8, -9], [33.4, 8], [24, 20], [0, 23]));
const POT = new Outline(sym([0, 13], [30, 13], [31.6, 18], [30, 28], [26.6, 40], [23, 46], [14, 47.4], [0, 47.4]));
const RIM = sym([0, 12.6], [22, 12.2], [34, 9.4], [36.6, 12], [36, 20], [32, 22.8], [16, 25.4], [0, 26]);
const POT_FOOT = sym([0, 43], [6, 43], [8.6, 46.6], [8, 50.6], [3, 51.6], [0, 51.6]);
/** Somebody dropped the pot once, and mended it with gold: the crack over the rim, and further down. */
const SEAM = [[-21.4, 11.6], [-18.4, 15.2], [-21, 19], [-18.2, 24.6]] as const;
const SEAM_BRANCH = [[-18.4, 15.2], [-13.8, 16.6], [-11.6, 19.8]] as const;
const SEAM_BELOW = [[-18.6, 24], [-20.6, 28], [-17.4, 31.4]] as const;

function seam(s: Stage, points: readonly (readonly [number, number])[]): void {
  s.strokes("#FFD773", 1.3, (c) => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))));
}

const PETAL = sym([0, 1], [3.4, -1.8], [5.4, -8], [3.4, -13.2], [0, -14.8, 1]);
/** The ribs, how far round each is: they go all the way about. */
const RIBS = Array.from({ length: 12 }, (_, i) => 0.262 + (i * TAU) / 12);
/** Where spines grow on them, face and back: how far round, how high. */
const AREOLES = [
  [-1.02, -30], [-0.52, -37], [0, -38.6], [0.52, -37], [1.02, -30], [-1.2, -14], [1.2, -14], [-1.14, 2], [1.14, 2], [-0.8, 12], [0.8, 12],
  [-2.1, -30], [-2.62, -36], [3.14, -38], [2.62, -36], [2.1, -30], [-2.4, -20], [2.4, -20], [3.14, -21], [-2.7, -6], [2.7, -6], [-2.1, 2], [2.1, 2],
  [3.14, 8],
] as const;
/** The same along the edge of the silhouette, on the right: the point, and which way they stand. */
const EDGE_SPINES = [[8, -44.2, -1.4], [19, -40.4, -1.1], [28, -33, -0.75], [33.6, -22.6, -0.36], [35.6, -11, -0.05], [34.2, 1, 0.3]] as const;

const SIDES = new Float32Array(4 * 17);

/** The path of a plump arm: from the origin it heads `angle` on a narrow stalk, bends by `bend` in all, and is round at both ends. */
function plump(s: Stage, length: number, angle: number, bend: number, stalk: number, thick: number): void {
  const { ctx, spine } = s;
  const n = 16;
  let a = angle;
  let [x, y] = [0, 0];
  for (let i = 0; i <= n; i++) {
    const k = Math.min(1, i / n / 0.45);
    const half = (stalk + (thick - stalk) * k * k * (3 - 2 * k)) / 2;
    const [nx, ny] = [-Math.sin(a) * half, Math.cos(a) * half];
    SIDES[4 * i] = x + nx;
    SIDES[4 * i + 1] = y + ny;
    SIDES[4 * i + 2] = x - nx;
    SIDES[4 * i + 3] = y - ny;
    spine[2 * i] = x;
    spine[2 * i + 1] = y;
    if (i === n) break;
    a += bend / n;
    x += (Math.cos(a) * length) / n;
    y += (Math.sin(a) * length) / n;
  }
  const mid = (i: number, j: number, k: number) => (SIDES[4 * i + k] + SIDES[4 * j + k]) / 2;
  ctx.beginPath();
  ctx.moveTo(SIDES[0], SIDES[1]);
  for (let i = 1; i < n; i++) ctx.quadraticCurveTo(SIDES[4 * i], SIDES[4 * i + 1], mid(i, i + 1, 0), mid(i, i + 1, 1));
  ctx.arc(x, y, thick / 2, a + DOWN, a - DOWN, true);
  for (let i = n - 1; i > 0; i--) ctx.quadraticCurveTo(SIDES[4 * i + 2], SIDES[4 * i + 3], mid(i, i - 1, 2), mid(i, i - 1, 3));
  ctx.lineTo(SIDES[2], SIDES[3]);
  ctx.arc(0, 0, stalk / 2, angle - DOWN, angle + DOWN, true);
  ctx.closePath();
}

/** How far its flower is open. */
const bloom = (s: Stage) =>
  clamp(0.5 + 0.5 * s.happy + 0.16 * s.up - 0.9 * s.down - 0.75 * s.danger - 0.4 * s.asleep - 0.35 * s.puff + s.own, 0, 1);

function blossom(s: Stage): void {
  const { ctx } = s;
  const open = bloom(s);
  const N = 7;
  // From the back to the front, as they lie when it is open.
  for (const front of [false, true]) {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + 0.25;
      const depth = Math.sin(a);
      if (depth > 0.05 !== front) continue;
      // Shut, every petal points up; open, it lies in its own direction.
      const [x, y] = [Math.cos(a) * (0.24 + 0.76 * open), depth * 0.5 * open - (1 - open) * 0.95 - 0.16 * open];
      const far = Math.hypot(x, y);
      ctx.save();
      ctx.rotate(Math.atan2(x, -y));
      ctx.scale(1 - 0.12 * (1 - open), 0.42 + 0.62 * far);
      s.fill(PETAL, s.down2(front ? "petal/front" : "petal/back", -15, 1, front ? "#FFA3C0" : "#F26A97", front ? "#EE4F86" : "#C93570"));
      ctx.restore();
    }
    if (!front && open > 0.25) {
      s.fade((open - 0.25) * 3, () => {
        s.dot(0, -2.2 - 5 * (1 - open), 5, 3.6, "#FFD35C");
        s.fade(s.d1 * s.d2, () => {
          for (const [x, y] of [[-2.2, -3], [0.4, -4.2], [2.4, -2.6], [0, -1.4]] as const) s.dot(x, y, 0.9, 0.9, "#E89A1E");
        });
      });
    }
  }
}

export const cactus: Character = {
  colors: {
    ...COMMON,
    headTop: "#4F9F56", headBottom: "#8CCF78", bodyTop: "#D9774A", bodyBottom: "#A34A2A",
    belly: "#F6D9B0", bellyMark: "#8A3C22", wing: "#58A85C", wingTip: "#90D27C", wingEdge: "#C9F0B2",
    shadow: "#0C3A34", line: "#1C3320", lid: "#74BE6A", irisRim: "#1A2412", iris: "#8A4B2A", pupil: "#120A06",
    beak: "#1C3320", beakDark: "#1C3320", nose: "#1C3320", mouth: "#5A1E2A", feet: "#C0623A", crease: "#8A3C22",
    blush: "#FF8FA6", mark: "#3D8848", light: "#FFF6DC", inner: "#6B3A22",
  },
  head: BARREL,
  body: POT,
  eye: { x: 14, y: -12, r: 9.4 },
  shoulder: { x: 32, y: 3 },
  bust: [41, -58, 14],
  signs: { bang: [47, -46], drop: [43, -35], voice: [37, -46], badge: -66 },
  // Beside its own flower.
  wears: {
    under: true,
    hat: { x: -8, y: -40.4, tilt: -0.14, size: 0.92, side: -1 }, party: { x: -13, tilt: -0.28 }, crown: { x: -11, tilt: -0.2 },
    flower: { x: 26, y: -37 }, bow: { x: -16, y: -43, tilt: -0.34, dye: 1 },
  },
  limbsInFront: "holding",
  nape: () => {},
  fluff: 0,
  blush: 0.7,
  neck: 0.3,
  torso(s, C) {
    // The soil, and a band painted on the clay.
    s.dot(0, 15, 29, 6, C.inner);
    s.fade(s.d1, () => {
      s.strokes(C.belly, 1.8, (c) => {
        const n = 9;
        for (let i = 0; i <= n; i++) {
          const x = (i / n - 0.5) * 50;
          const y = 33.4 + 3.4 * Math.sqrt(Math.max(0, 1 - (x / 32) ** 2)) + (i % 2 ? 3 : -2);
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
      });
      seam(s, SEAM_BELOW);
    });
    for (const side of [-1, 1]) {
      s.foot(side * 11, () => {
        s.fill(POT_FOOT, C.feet);
        s.solid("potfoot", 0, 46, 8, "#4A1810", 0.6, 0.5);
      });
    }
  },
  limb(s, C, raise) {
    // An arm bends the way a cactus grows: out and up. Raised, it stretches; with
    // something to hold, it reaches down in front. The engine's own turn is taken
    // back, all but the waving.
    const { ctx } = s;
    const r = Math.min(raise, 1);
    ctx.scale(1, 1 / (1 - 0.24 * r));
    ctx.rotate(-(0.12 + raise * 2.05));
    // A book is held as firmly as a keyboard.
    const h = Math.min(1, s.holding * 1.25);
    const from = (Math.PI - 0.1) * (1 - h) + (DOWN + 0.62) * h + raise * 0.68 * (1 - h);
    const turn = 1.75 * (1 - h) * (1 - 0.62 * r) - 1.1 * h - s.lag * 0.6;
    plump(s, 27 + 7 * h + 3 * r, from, turn, 8, 12.4);
    ctx.fillStyle = s.down2("limb", -26, 14, C.wingTip, C.wing);
    ctx.fill();
    s.solid("limb", -8, -2, 22, C.shadow, 0.55, 0.6);
    s.fade(s.d1, () => {
      s.strokes(C.light, 0.9, (c) => {
        for (const i of [6, 11, 16]) {
          const [x, y] = [s.spine[2 * i], s.spine[2 * i + 1]];
          const [dx, dy] = [s.spine[2 * i] - s.spine[2 * i - 2], s.spine[2 * i + 1] - s.spine[2 * i - 1]];
          const a = Math.atan2(dy, dx) - DOWN;
          for (const k of [-0.5, 0, 0.5]) {
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(a + k) * 3.4, y + Math.sin(a + k) * 3.4);
          }
        }
      });
    });
  },
  behind(s) {
    // Spines stand out all round, and further when it is startled.
    s.fade(s.d1, () =>
      s.strokes("#C9A566", 1.2, (c) => {
        const long = 3.6 + 4.6 * Math.min(1.2, s.puff) + 1.4 * s.up;
        for (const side of [-1, 1]) {
          for (const [x, y, a] of EDGE_SPINES) {
            for (const k of [-0.3, 0.3]) {
              const way = a + k + s.quiver;
              c.moveTo(side * x, y);
              c.lineTo(side * (x + Math.cos(way) * long), y + Math.sin(way) * long);
            }
          }
        }
      }),
    );
  },
  face(s, C) {
    const { ctx } = s;
    // Ribs from pole to pole: they go round with the head.
    s.fade(s.d1 * 0.8, () => {
      for (const phi of RIBS) {
        const p = phi + s.yaw;
        if (Math.cos(p) < 0) continue;
        const w = 37 * Math.sin(p);
        s.strokes(C.mark, 1.2 + 2.2 * Math.cos(p), (c) => {
          c.moveTo(w * 0.1, -46);
          c.bezierCurveTo(w * 1.02, -38, w * 1.18, 0, w * 0.6, 24);
        });
      }
    });
    // The face itself is smooth.
    if (s.facing(0) > 0.05) {
      ctx.save();
      ctx.translate(s.at(0), s.py);
      ctx.scale(s.facing(0), 1);
      ctx.fillStyle = s.grad("cactus/face", (c) => {
        const g = c.createRadialGradient(0, -8, 8, 0, -8, 31);
        g.addColorStop(0, "#A9DE92ff");
        g.addColorStop(0.62, "#9AD685e0");
        g.addColorStop(1, "#8CCF7800");
        return g;
      });
      ctx.fillRect(-32, -40, 64, 64);
      ctx.restore();
    }
    s.fade(s.d1, () =>
      s.strokes(C.light, 1, (c) => {
        const long = 2.6 + 1.6 * Math.min(1.2, s.puff);
        for (const [phi, y] of AREOLES) {
          const p = phi + s.yaw;
          if (Math.cos(p) < 0.1) continue;
          const x = 36 * Math.sin(p) * Math.sqrt(Math.max(0, 1 - ((y + 11) / 46) ** 2));
          for (const k of [-2.2, -1.57, -0.94]) {
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(k) * long * Math.cos(p), y + Math.sin(k) * long);
          }
        }
      }),
    );
  },
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 3.4, 3 + 1.4 * o, 1 + 3.4 * o, C.mouth);
      s.dot(0, 3.8 + 1.8 * o, 1.9 + 0.8 * o, 1.6 * o, C.tongue);
      return;
    }
    const curl = 3.6 + 2 * s.happy - 6.6 * Math.min(1, Math.max(0, -s.slant)) - 4 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4.8, 1.6);
      c.quadraticCurveTo(0, 1.6 + curl, 4.8, 1.6);
    });
  },
  cap(s, _C, head) {
    const { ctx } = s;
    onCrown(s, head, 1, 0.2, 2.6, () => {
      ctx.rotate(0.14 + s.lag * 0.4 + s.flick * 0.5 + s.quiver);
      const big = (1 + 0.22 * s.small) * (0.9 + 0.12 * bloom(s));
      ctx.scale(big, big);
      blossom(s);
    });
  },
  rim(s, _C, accent) {
    s.fill(RIM, accent ?? s.down2("rim", 9, 26, "#F2A072", "#C4633A"));
    s.solid("rim", 0, 12, 34, "#4A1810", 0.6, 0.5);
    s.fade(s.d1 * 0.5, () => s.strokes("#FFE6CC", 1.3, (c) => {
      c.moveTo(-34, 12.4);
      c.quadraticCurveTo(0, 17.4, 34, 12.4);
    }));
    s.fade(s.d1, () => {
      seam(s, SEAM);
      seam(s, SEAM_BRANCH);
    });
  },
};

// ── The mushroom ────────────────────────────────────────────────────────────
// Quiet, and pulls its cap low. The cap sits loose: it bobs when the mushroom is
// pleased, jumps when it is startled, comes down over its frown and slips over
// its eyes when it falls asleep. A leaf fell on it once; it never shook it off.

const STEM_FACE = new Outline(sym([0, -36], [15, -36], [26, -31], [31.4, -16], [31.2, 1], [26, 12], [15, 17], [0, 17.8]));
const BULB = new Outline(sym([0, 8], [15, 9], [24, 15], [30.4, 27], [31.4, 39], [25, 48.6], [11, 51], [0, 51]));
/** A slouch hat: its top leans to one side, and its brim turns out. */
const CAP = shape(
  [-7, -65], [4, -64], [15, -57], [28, -50], [40, -38], [46.4, -26], [49.4, -19.6], [44, -16.4], [26, -21], [0, -22.6],
  [-26, -21], [-44, -16.4], [-49.4, -19.6], [-46.6, -27], [-41, -39.6], [-31, -51.4], [-18, -61],
);
const CAP_GLOSS = shape([-39, -31], [-33.6, -42.4], [-23, -52.6], [-13, -58.6], [-17, -51.6], [-27, -41], [-34.6, -29.6]);
const RUFFLE = sym([0, 14.4], [18, 13.2], [26.6, 10], [29.6, 15], [25.4, 22.6], [20, 20.6], [15.4, 26], [10, 23], [5, 27.6], [0, 24.4]);
const RUFFLE_FOLDS = [[21.8, 14.4, 24.6, 20.8], [12.8, 16.2, 15, 24], [4.4, 17.4, 5, 25.6]] as const;
const LEAF = sym([0, -9.6, 1], [3.6, -5.4], [4.6, 0.6], [2.6, 5.4], [0, 7.4, 1]);
const NUB = sym([0, 42], [6.4, 42.2], [9, 46], [8.2, 50.6], [3, 51.6], [0, 51.6]);
/** Darker flecks on the cap, all the way round it: how far round, how high, how big. */
const FLECKS = [
  [0.1, -50, 1.1], [1.5, -52, 1], [2.9, -50.6, 1.1], [4.5, -52, 1], [-0.5, -42, 1.3], [0.62, -41, 1.2], [1.7, -42.6, 1.3], [2.8, -41, 1.2],
  [3.9, -42.4, 1.3], [5, -41.6, 1.2], [-1.05, -31.6, 1.5], [0.05, -30.6, 1.4], [1.05, -32, 1.5], [2.05, -31, 1.4], [3.1, -32, 1.5], [4.15, -30.8, 1.4],
] as const;

/** How low its cap is pulled. */
const low = (s: Stage): number => 4 * s.danger + 4.4 * s.down + 3 * s.asleep - 2.6 * s.up - 5 * s.surprise - 1.6 * s.happy + 5 * s.lag + 28.4 * s.own;

/** The cap's own frame: how low it is pulled, and how it wobbles. Its gills hang in the same one. */
function inCap(s: Stage, draw: () => void): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(0, low(s));
  ctx.translate(0, -24);
  ctx.rotate(-0.045 + s.wag * 0.42 + s.quiver * 0.6 + s.flick * 0.24 + 0.05 * s.down);
  ctx.scale(1 + 0.05 * s.lag, 1 - 0.1 * s.lag);
  ctx.translate(0, 24);
  draw();
  ctx.restore();
}

export const mushroom: Character = {
  colors: {
    ...COMMON,
    headTop: "#EAD3D0", headBottom: "#FBEDE2", bodyTop: "#EBD2CA", bodyBottom: "#F8E8DC",
    belly: "#FFFFFF", bellyMark: "#D9BFC4", wing: "#E6C9C0", wingTip: "#F7E6DA", wingEdge: "#FFFFFF",
    shadow: "#8A4258", line: "#3A1730", lid: "#DDBCC2", irisRim: "#2C1024", iris: "#6F9A3C", pupil: "#140810",
    beak: "#3A1730", beakDark: "#3A1730", nose: "#3A1730", mouth: "#5E1C3A", feet: "#DDB0AE", crease: "#C9A3AE",
    blush: "#F58FA8", mark: "#6A2450", light: "#E0A3C3", inner: "#F6D9DE",
  },
  head: STEM_FACE,
  body: BULB,
  eye: { x: 14.2, y: -5.4, r: 9.8 },
  shoulder: { x: 25.6, y: 20 },
  bust: [46, -61, 18.4],
  limbsInFront: true,
  nape: () => {},
  hasTail: true,
  fluff: 0,
  blush: 0.75,
  neck: 0.4,
  signs: { bang: [49, -49], question: [-44, -44], z: [30, -44], dots: [36, -49], drop: [50, -35], voice: [41, -44], badge: -66 },
  // High on its own cap, small and at an angle; across from the leaf.
  wears: {
    hat: { x: -20, y: -52.4, tilt: -0.52, sag: 3.2, side: -1 }, beanie: { size: 0.76, dye: 1 }, party: { x: -21.4, y: -52, tilt: -0.58, size: 0.9 },
    crown: { size: 0.84 }, cap: { x: -19, tilt: -0.46, size: 0.8, dye: 1 }, beret: { x: -19, tilt: -0.46, size: 0.84, dye: 1 },
    flower: { x: -27, y: -45 }, bow: { x: -22, y: -52, tilt: -0.5, dye: 1 },
    under: "shades",
    on: inCap,
    rise: low,
  },
  // What is under the cap stays under it when that slips.
  crown: (s) => 1 - 0.52 * Math.max(0, s.own),
  torso(s, C) {
    for (const side of [-1, 1]) {
      s.foot(side * 10.6, () => {
        s.fill(NUB, C.feet);
        s.solid("nub", 0, 46, 9, C.shadow, 0.5, 0.5);
      });
    }
  },
  limb(s, C, raise) {
    const { ctx } = s;
    ctx.rotate(-0.2 * s.holding);
    plump(s, 17 + 5 * s.holding + 3 * Math.min(1, raise), DOWN + 0.14, 0.35 + s.lag * 0.8, 9.6, 11);
    ctx.fillStyle = s.down2("limb", -4, 26, C.wing, C.wingTip);
    ctx.fill();
    s.solid("limb", -2, 9, 16, C.shadow, 0.55, 0.5);
  },
  behind(s, C) {
    // The underside of the cap: gills that all run to the middle.
    inCap(s, () => {
      s.dot(0, -18.6, 45.4, 13.4, s.down2("gills", -20, -6, "#B9789C", C.inner));
      s.fade(s.d1, () =>
        s.strokes("#A65C86", 1, (c) => {
          for (let i = 0; i <= 18; i++) {
            const a = (Math.PI * i) / 18;
            if (Math.abs(Math.cos(a)) < 0.62) continue;
            c.moveTo(Math.cos(a) * 26, -18.6 + Math.sin(a) * 5);
            c.lineTo(Math.cos(a) * 44.4, -18.6 + Math.sin(a) * 12.8);
          }
        }),
      );
    });
  },
  face(s) {
    // The cap keeps the light off its forehead.
    const { ctx } = s;
    s.fade(s.d1, () => {
      ctx.fillStyle = s.down2("mushroom/shade", -26, -3, "#5A2346c0", "#5A234600");
      ctx.fillRect(-34, -38, 68, 36);
    });
  },
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 7.6, 2.8 + 1.3 * o, 1 + 3.2 * o, C.mouth);
      s.dot(0, 8 + 1.6 * o, 1.8 + 0.7 * o, 1.5 * o, C.tongue);
      return;
    }
    const curl = 3 + 2 * s.happy - 5.6 * Math.min(1, Math.max(0, -s.slant)) - 3.4 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4, 5.8);
      c.quadraticCurveTo(0, 5.8 + curl, 4, 5.8);
    });
  },
  cap(s, C) {
    const { ctx } = s;
    inCap(s, () => {
      s.fill(CAP, s.grad("cap", (c) => {
        const g = c.createRadialGradient(-6, -56, 4, 0, -34, 54);
        g.addColorStop(0, "#A2487F");
        g.addColorStop(0.55, "#873468");
        g.addColorStop(0.86, "#6A2450");
        g.addColorStop(1, "#8E3F70");
        return g;
      }));
      s.solid("cap", 0, -36, 46, "#2E0A26", 0.75, 0.6);
      s.fade(s.d1 * 0.6, () => {
        for (const [phi, y, big] of FLECKS) {
          const p = phi + s.yaw;
          const f = Math.cos(p);
          if (f < 0.12) continue;
          const wide = 46 * Math.pow(Math.max(0, 1 - (-y - 18) / 46), 0.62);
          s.dot(wide * Math.sin(p), y + 5 * f, 3 * big * f, 1.5 * big, "#541A40", 0.5 * Math.sin(p));
        }
      });
      s.fade(s.d1 * 0.32, () => s.fill(CAP_GLOSS, "#FFE3F2"));
      // The rim curls a little, and is paler there.
      s.strokes(C.light, 2.4, (c) => {
        c.moveTo(-47.4, -18.4);
        c.quadraticCurveTo(-41, -16.4, -26, -20);
        c.quadraticCurveTo(0, -24, 26, -20);
        c.quadraticCurveTo(41, -16.4, 47.4, -18.4);
      });
      // The leaf.
      const p = 0.62 + s.yaw;
      if (Math.cos(p) > -0.2) {
        ctx.save();
        ctx.translate(37 * Math.sin(p), -45 + 3 * Math.cos(p));
        ctx.rotate(1.02 + 0.5 * Math.sin(p) + s.lag * 0.7 + s.flick * 0.8);
        ctx.scale(1.12, 1.12 * (0.5 + 0.5 * Math.max(0.2, Math.cos(p))));
        s.fill(LEAF, s.down2("leaf", -10, 8, "#FFC94F", "#D98A1E"));
        s.fade(s.d1, () => s.strokes("#9A5A12", 0.9, (c) => {
          c.moveTo(0, -8);
          c.quadraticCurveTo(0.6, 0, 0, 11);
        }));
        ctx.restore();
      }
    });
  },
  rim(s, _C, accent) {
    s.fill(RUFFLE, accent ?? s.down2("ruffle", 9, 26, "#C983A9", "#EBBBD2"));
    s.solid("ruffle", 0, 12, 30, "#5A2346", 0.6, 0.3);
    s.fade(s.d1 * 0.4, () =>
      s.strokes("#5A2346", 0.9, (c) => {
        for (const side of [-1, 1]) {
          for (const [x0, y0, x1, y1] of RUFFLE_FOLDS) {
            c.moveTo(side * x0, y0);
            c.quadraticCurveTo(side * (x0 + 0.4), (y0 + y1) / 2, side * x1, y1);
          }
        }
      }),
    );
  },
};
