// Those that are not animals: lantern (see cast.ts).

import type { Character } from "./cast";
import { COMMON } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;
const DOWN = Math.PI / 2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ── The lantern ─────────────────────────────────────────────────────────────
// Nobi's own sign. Its face is the glass, and behind the glass burns a flame:
// upright however the lantern is held, high when it is startled, a spark when it
// sleeps, and in the colour of what is going on.

const GLASS = new Outline(sym([0, -39], [20, -39], [31.4, -35], [37, -21], [37.6, -3], [33.6, 12], [21, 18], [0, 18.6]));
/** The oil tank, wide and low, and the neck the glass stands in. */
const TANK = new Outline(sym([0, 12], [17, 12], [23, 16], [25, 20.6], [31.6, 24.6], [33.8, 32], [32.8, 41], [26.6, 47], [14, 48], [0, 48]));
/** The hood: a dome with a lip, and on it a chimney the light gets out of. */
const HOOD = sym([0, -49], [11, -48.6], [23, -46], [34, -39], [38.6, -32], [41, -27.6, 1], [24, -25.6], [0, -25]);
const CHIMNEY = sym([0, -57], [7, -56.6], [13, -53.4], [10.6, -49.8], [11.4, -45], [0, -44]);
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

/** How high the flame burns: 1 at rest. */
function flameHeight(s: Stage): number {
  const flicker = 1 + s.live * (0.03 * Math.sin(s.t * 9.1) + 0.022 * Math.sin(s.t * 14.7 + 1));
  return clamp(1 + 0.1 * s.up - 0.2 * s.down + 0.12 * s.puff + 0.05 * s.happy - 0.56 * s.asleep + s.own, 0.2, 1.25) * flicker;
}

function flame(s: Stage, high: number): void {
  const { ctx } = s;
  const lean = s.wag * 0.9 + s.live * 0.05 * Math.sin(s.t * 2.3) - 0.8 * Math.tan(s.roll);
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
      const u = s.still ? 0.3 + 0.2 * i : (s.t * 0.42 + i / 3) % 1;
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
  bust: [41.5, -68, 20.5],
  limbsInFront: true,
  hasTail: true,
  fluff: 0,
  blush: 0.5,
  changes: 1,
  headChanges: true,
  plainBack: true,
  neck: 0.3,
  lid: (s) => LIDS[Math.round(8 * clamp(s.asleep, 0, 1))],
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
      s.ctx.save();
      s.ctx.translate(side * 12.6, 0);
      s.fill(BOOT, C.feet);
      s.solid("boot", 0, 46, 9, C.shadow, 0.55, 0.6);
      s.ctx.restore();
    }
  },
  limb(s, C) {
    const { ctx } = s;
    // What it holds is further in than its hands hang.
    ctx.rotate(-0.24 * s.hold);
    s.taper(0, 0, 21 + 2 * s.hold, DOWN + 0.2, 7.4, 5.6, (u) => 0.4 * u + s.lag);
    ctx.fillStyle = s.down2("limb", -3, 26, C.wing, C.wingTip);
    ctx.fill();
    s.solid("limb", -3, 10, 16, C.shadow, 0.6, 0.4);
    s.dot(0, -0.4, 5, 5, C.wingTip);
    s.model("joint", 0, -0.4, 5.4, C.shadow, 0.6, 0.8);
    const [x, y] = [s.spine[32], s.spine[33]];
    s.dot(x, y, 5.8, 5.6, C.light);
    s.solid("hand", x, y, 6, C.shadow, 0.5, 0.8);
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
    ctx.translate(0, -55);
    ctx.rotate(s.lag * 0.5 + s.quiver + s.flick * 0.6 + 1.2 * s.down);
    s.strokes(C.wing, 3.4 + 1.2 * s.small, (c) => c.ellipse(0, -6, 6.2, 6.2, 0, 0, TAU));
    s.fade(s.d1, () => s.strokes(C.belly, 1.2, (c) => c.arc(-0.4, -6.4, 6.4, Math.PI * 1.02, Math.PI * 1.6)));
    ctx.restore();
    ctx.save();
    ctx.translate(0, -2.4 * s.up);
    s.fill(CHIMNEY, s.down2("chimney", -57, -44, C.light, C.mark));
    s.solid("chimney", 0, -50, 12, C.shadow, 0.6, 0.6);
    s.fade(s.d1 * s.d2, () => {
      for (const x of [-5.4, 0, 5.4]) {
        s.dot(x, -50.6, 1.2, 1.7, "#FFE28A");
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
