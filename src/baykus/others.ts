// The rest of the cast: octopus, dragon and chameleon (see cast.ts).

import { roundRect } from "../core/round-rect";
import type { Character, Palette } from "./cast";
import { COMMON, onCrown, paws, scaled, tone } from "./parts";
import { flip, Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;
const DOWN = Math.PI / 2;

// ── The octopus ─────────────────────────────────────────────────────────────
// All head and arms: a tall mantle, and under it tentacles that curl on their own.

const MANTLE = new Outline(sym([0, -49], [16, -47.4], [31, -38], [39.4, -20], [38.4, 0], [31, 14], [17, 21.6], [0, 23]));
const OCTO_CORE = new Outline(sym([0, 0], [16, 2], [22, 14], [18, 28], [9, 36], [0, 37]));

/**
 * One tentacle with its suckers along the inside. `out` is the side it curls to;
 * on a stroll it goes `after` so much of a stride.
 */
function tentacle(
  s: Stage, C: Palette, x: number, y: number, long: number, wide: number, out: number, curl: number, phase: number, after: number,
): void {
  const sway = s.live * Math.sin(s.t * 1.7 + phase) * 0.34;
  const step = s.footfall(x, after);
  const angle = DOWN - out * (0.5 + 0.14 * s.puff) + sway * 0.24 - (1.3 * step.x) / long;
  s.taper(
    x, y + s.lag * 1.6, long + 1.3 * step.y, angle, wide, 3.4,
    (u) => -out * (curl * (0.3 + 2.1 * u) + sway * u * 1.6) + (out === 0 ? sway * 2 : 0),
  );
  const { ctx } = s;
  ctx.fillStyle = s.down2("arm", 8, 50, C.bodyTop, C.bodyBottom);
  ctx.fill();
  s.solid("tentacle", x + out * 8, 30, 20, C.shadow, 0.7, 0.3);
  suckers(s, C, out, wide);
}

function suckers(s: Stage, C: Palette, out: number, wide: number): void {
  s.fade(s.d1, () => {
    for (let i = 4; i <= 13; i += 3) {
      const [x, y] = [s.spine[2 * i], s.spine[2 * i + 1]];
      const [nx, ny] = [s.spine[2 * i + 2] - x, s.spine[2 * i + 3] - y];
      const l = Math.hypot(nx, ny) || 1;
      const off = wide * 0.16 * (1 - i / 22);
      const r = 1.9 * (1 - i / 24);
      s.dot(x + (out * ny * off) / l, y - (out * nx * off) / l, r, r, C.feet);
    }
  });
}

export const octopus: Character = {
  colors: {
    ...COMMON,
    headTop: "#8F4FD0", headBottom: "#C08BF0", bodyTop: "#8347C2", bodyBottom: "#B47BE8",
    belly: "#D8B4F8", bellyMark: "#8347C2", wing: "#8D4FCC", wingTip: "#C08BF0", wingEdge: "#E0C2FC",
    shadow: "#2A0A52", line: "#23103E", lid: "#A468DE", irisRim: "#1C0B34", iris: "#5AE0CC", pupil: "#12061F",
    beak: "#23103E", beakDark: "#23103E", nose: "#23103E", mouth: "#4A1650", feet: "#7CF0DE", crease: "#6A35A8",
    mark: "#7A3FBC", light: "#DDBBFB", inner: "#7A3FBC",
  },
  head: MANTLE,
  body: OCTO_CORE,
  eye: { x: 15.4, y: -2.4, r: 10 },
  flows: 11,
  shoulder: { x: 23, y: 15 },
  bust: [41, -50],
  signs: { drop: [42, -33], badge: -60 },
  // It is tall as it is.
  wears: { beanie: { y: -40.5, size: 0.9 }, party: { y: -44.6, size: 0.84 } },
  neck: 0.55,
  fluff: 0,
  blush: 0.8,
  torso(s, C) {
    // Joy curls them up, a low mood lets them hang.
    const c = 1.5 + 0.6 * s.happy + 0.3 * s.up - 0.7 * s.down;
    // It walks on them as others do on four legs, crosswise.
    tentacle(s, C, -16, 17, 41, 14, -1, 1.35 * c, 0, 0.5);
    tentacle(s, C, 16, 17, 41, 14, 1, 1.35 * c, 1.9, 0);
    tentacle(s, C, -7, 19, 35, 13.4, -1, 0.74 * c, 3.7, 0);
    tentacle(s, C, 7, 19, 35, 13.4, 1, 0.74 * c, 5.2, 0.5);
  },
  limb(s, C, raise, side) {
    const sway = s.live * Math.sin(s.t * 2.3 + side * 1.3) * 0.5;
    // Raised it curls up; held out to something it doesn't.
    const curl = (0.5 + 1.5 * raise) * (1 - s.pointing);
    s.taper(0, -3, 33, DOWN + 0.16, 11.4, 3.2, (u) => (0.5 + (curl - 0.5) * u + sway * u + s.lag * 1.2) * 1.5);
    const { ctx } = s;
    ctx.fillStyle = s.down2("limb", -3, 30, C.wing, C.wingTip);
    ctx.fill();
    s.solid("limb", -3, 10, 18, C.shadow, 0.6, 0.4);
    suckers(s, C, -1, 11);
  },
  crown: (s) => 1 + 0.09 * s.up - 0.08 * s.down + 0.06 * s.flick,
  face(s, C) {
    s.fade(s.d1 * 0.8, () => {
      for (const [x, y, r] of [[-20, -27, 4.4], [-11.6, -34.6, 2.6], [15, -32, 3.6], [24.6, -23, 2.4], [6.4, -37.6, 1.8]] as const) {
        const f = s.facing(x);
        if (f > 0.12) s.dot(s.at(x), y + s.py * 0.6, r * f, r * 0.92, C.light);
      }
    });
  },
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 8.6, 2.4 + 1.2 * o, 1 + 3.2 * o, C.mouth);
      return;
    }
    const curl = 3.4 + 1.6 * s.happy - 6 * Math.min(1, Math.max(0, -s.slant)) - 3.6 * Math.max(0, s.slant);
    s.strokes(C.line, 1.9, (c) => {
      c.moveTo(-4.4, 7.4);
      c.quadraticCurveTo(0, 7.4 + curl, 4.4, 7.4);
    });
  },
};

// ── The dragon ──────────────────────────────────────────────────────────────

const DRAGON_HEAD = new Outline(sym([0, -40], [13, -39], [27, -35], [36, -22.6], [37, -6], [30, 7], [18, 14], [0, 16]));
const DRAGON_BODY = new Outline(sym([0, -14], [14, -12], [25, 2], [32, 20], [32, 39], [22, 50], [9, 51], [0, 51]));
const HORN = shape([-5, 6], [-5.4, -4], [-1.6, -14], [7, -23.4, 1], [6.6, -13], [5.4, -3], [5.4, 6]);
const FIN = shape([-2, -9], [6, -12], [16.4, -15.4, 1], [13.6, -6.6], [20.6, -1, 1], [13, 2], [14, 10.4, 1], [5, 9], [-2, 8]);
const FIN_WEB = shape([0, -5.4], [6, -7.6], [13, -10.6, 1], [10, -4], [15, -0.8, 1], [9.4, 0.8], [10, 6.4, 1], [4, 5], [0, 4.4]);
const SPINE_PLATE = shape([-3.6, 4], [-3, -3], [0.4, -11, 1], [3.4, -3], [3.6, 4]);
const DRAGON_SNOUT = sym([0, -9], [8.4, -9.4], [14, -3.6], [13.4, 4], [7, 8.6], [0, 9]);
const DRAGON_BELLY = sym([0, 2], [12, 5], [18.6, 18], [18.4, 36], [10, 48], [0, 49.4]);
const DRAGON_TAIL = shape([-4, 6], [12, 12], [30, 10], [38, -3], [36.6, -16], [32, -16], [28, -4], [18, 0], [2, -9]);
const SPADE = shape([34, -12], [28, -17.6], [27, -24], [34.6, -34, 1], [42.4, -24], [41, -17.6]);
const BONE = shape([1.6, -4], [-3, -4], [-15, 8], [-19, 24], [-20, 33, 1], [-15, 24], [-10, 10], [1, 3]);
const SAIL = shape([0, -3], [-12, 6], [-18, 22], [-20, 33, 1], [-14.6, 27.4], [-10, 34, 1], [-6.4, 26], [-0.6, 29.6, 1], [1, 18], [4, 4]);
const FLAME = shape([-3, 0], [-6.6, 8], [-2, 20, 1], [0.6, 14], [4, 22.6, 1], [7, 9], [3, 0]);

export const dragon: Character = {
  colors: {
    ...COMMON,
    headTop: "#16895F", headBottom: "#4FCF94", bodyTop: "#137A56", bodyBottom: "#45C189",
    belly: "#F6EDB0", bellyMark: "#D3BE68", wing: "#0F6A4C", wingTip: "#2FA877", wingEdge: "#F2A25C",
    shadow: "#04283A", line: "#0C2A22", lash: "#FFF6C8", lid: "#2EA776", irisRim: "#08201A", iris: "#FFCB3A", pupil: "#0A0F0A",
    beak: "#F6EDB0", beakDark: "#D3BE68", nose: "#0C4E3A", mouth: "#5A1A2A", feet: "#3DB982", crease: "#17805A",
    claw: "#F6EDB0", mark: "#0F6A4C", light: "#6FE0AA", inner: "#F2A25C",
  },
  head: DRAGON_HEAD,
  body: DRAGON_BODY,
  eye: { x: 14.8, y: -14.6, r: 9.2, tall: 1.04, tilt: 0.16, slit: 0.95 },
  shoulder: { x: 20, y: 4 },
  bust: [47, -58],
  signs: { bang: [51, -45], question: [-46, -49], z: [40, -42], drop: [42, -37], voice: [39, -38], badge: -61 },
  wears: { cap: { dye: 1 }, flower: { x: 30, y: -36 } },
  hasTail: true,
  tailOut: 0.15,
  fluff: 0.35,
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(16, 40);
    ctx.rotate(s.wag);
    s.fill(DRAGON_TAIL, s.down2("tail", -20, 12, C.headBottom, C.bodyTop));
    s.solid("tail", 20, -2, 22, C.shadow, 0.7, 0.4);
    s.fill(SPADE, C.wingEdge);
    s.solid("spade", 35, -22, 12, "#7A2A1A", 0.7, 0.4);
    ctx.restore();
  },
  torso(s, C) {
    s.fill(DRAGON_BELLY, C.belly);
    s.model("belly", 0, 26, 26, "#8A5A20", 0.45, 0.2);
    s.fade(s.d1, () =>
      s.strokes(C.bellyMark, 1.3, (c) => {
        for (const [y, w] of [[21, 15], [28, 16.6], [35, 16], [42, 12.6]] as const) {
          c.moveTo(-w, y);
          c.quadraticCurveTo(0, y + 4, w, y);
        }
      }),
    );
    // Little arms, resting on the belly.
    for (const side of [-1, 1]) {
      s.ctx.save();
      s.ctx.translate(side * 19, 23);
      s.ctx.scale(-side, 1);
      s.ctx.rotate(-0.72 + 0.5 * s.happy - 0.2 * s.up);
      s.ctx.beginPath();
      roundRect(s.ctx, -3.6, -3, 7.2, 14.6, 3.6);
      s.ctx.fillStyle = C.wingTip;
      s.ctx.fill();
      s.model("arm", 0, 4, 9, C.shadow, 0.6, 0.4);
      s.fade(s.d1, () => {
        for (const k of [-1, 0, 1]) s.dot(k * 2.1, 11.4, 1, 1.5, C.claw);
      });
      s.ctx.restore();
    }
    paws(s, C, 12, 1, () =>
      s.fade(s.d1 * s.d2, () => {
        for (const k of [-1, 0, 1]) s.dot(k * 4.4, 50, 1.3, 1.5, C.claw);
      }),
    );
  },
  limb(s, C, raise) {
    // A wing that is folded at rest and spreads as it goes up, unless it is held out to something.
    s.ctx.scale(0.86 + 0.34 * Math.min(1, raise) * (1 - s.pointing) - 0.24 * s.pointing, 1.04);
    s.fill(SAIL, s.down2("sail", -3, 33, C.wingEdge, tone(C.wingEdge, -0.22)));
    s.solid("sail", -8, 14, 20, "#5A1A1A", 0.7, 0.3);
    s.fade(s.d1 * 0.5, () =>
      s.strokes(C.wing, 1.1, (c) => {
        c.moveTo(-1, 2);
        c.quadraticCurveTo(-9, 16, -10, 32);
        c.moveTo(0, 3);
        c.quadraticCurveTo(-3, 16, -1, 27);
      }),
    );
    s.fill(BONE, C.wing);
    s.model("bone", -10, 12, 18, C.shadow, 0.5, 0.5);
  },
  behind(s, C, head) {
    const { ctx } = s;
    for (let side = -1; side <= 1; side += 2) {
      const long = 1 + 0.08 * s.up;
      onCrown(s, head, side, 0.5, 5, () => {
        ctx.rotate(0.3 + s.quiver * 0.4);
        s.fill(scaled(HORN, long), s.down2("horn", -24, 6, "#FFFBE6", "#CDB26A"));
        s.solid("horn", 0, -8, 13, "#6A4A20", 0.7, 0.4);
      });
      // Webbed fins for ears.
      ctx.save();
      ctx.translate(s.a * Math.sin(side * 1.2 + s.yaw) * 0.97, -16 + s.lag);
      ctx.scale(side * (0.72 + 0.28 * Math.abs(Math.cos(s.yaw))), 1);
      ctx.rotate(-0.12 - 0.36 * s.up + 0.7 * s.down - s.quiver - s.twitch(side) * 0.8);
      s.fill(FIN, C.mark);
      s.fade(s.d1, () => s.fill(FIN_WEB, C.inner));
      ctx.restore();
    }
    for (let k = -1; k <= 1; k++) {
      onCrown(s, head, 1, 0.03, 4.4, () => {
        ctx.translate(k * 7, Math.abs(k) * 0.6);
        ctx.rotate(k * 0.22);
        ctx.scale(1, (k === 0 ? 1.2 : 0.9) * (1 + 0.3 * s.up - 0.2 * s.down));
        s.fill(SPINE_PLATE, C.inner);
      });
    }
  },
  out: 8,
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      // It breathes a little fire.
      s.dot(0, 3.4 + 2 * o, 6, 1 + 3.4 * o, C.mouth);
      const { ctx } = s;
      ctx.save();
      ctx.translate(0, 5);
      const fire = o * (1 - 0.5 * s.speaks);
      ctx.scale(fire * (1 + 0.1 * Math.sin(s.t * 40)), fire * (1 + 0.14 * Math.sin(s.t * 31)));
      s.fill(FLAME, "#FF8A2A");
      ctx.scale(0.56, 0.6);
      s.fill(FLAME, "#FFE36A");
      ctx.restore();
    }
    s.fade(s.d1 * 0.16, () => s.dot(0, 2, 15, 9, C.shadow));
    s.ctx.save();
    s.ctx.translate(0, -1.6 * o);
    s.fill(DRAGON_SNOUT, C.light);
    s.model("snout", 0, -1, 14, C.shadow, 0.55, 0.6);
    for (const side of [-1, 1]) s.dot(side * 4.6, -5.2, 1.5, 1.05, C.nose, side * 0.5);
    s.ctx.restore();
    if (o <= 0.02) {
      const curl = 2.6 + 1.6 * s.happy - 3.4 * Math.min(1, Math.abs(s.slant));
      s.fade(s.d1, () => {
        s.strokes(C.line, 1.4, (c) => {
          c.moveTo(-8, 1.6);
          c.quadraticCurveTo(0, 1.6 + curl, 8, 1.6);
        });
        for (const side of [-1, 1]) {
          const { ctx } = s;
          ctx.beginPath();
          ctx.moveTo(side * 5.8, 2.1);
          ctx.lineTo(side * 4.6, 5);
          ctx.lineTo(side * 3.4, 2.6);
          ctx.closePath();
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
        }
      });
    }
  },
  front(s) {
    // Cross, it lets off steam through its nose.
    if (s.danger < 0.05 || s.d1 < 0.5 || s.still) return;
    for (let i = 0; i < 4; i++) {
      const q = (s.t / 1.1 + i / 4) % 1;
      const side = i % 2 ? 1 : -1;
      s.fade(s.danger * 0.5 * (1 - q) * Math.min(1, q * 6), () =>
        s.dot(s.at(0, 8) + side * (8 + 15 * q), -5 - 7 * q, 1.8 + 3.8 * q, 1.6 + 3.4 * q, "#E8ECF4"),
      );
    }
  },
};

// ── The chameleon ───────────────────────────────────────────────────────────
// It takes on the colour of the risk, and each eye looks where it likes.

const CHAM_HEAD = new Outline(sym([0, -58], [6, -56], [13, -44], [25, -33], [36, -20], [38.6, -4], [32, 9], [18, 15.4], [0, 16.4]));
const CHAM_BODY = new Outline(sym([0, -14], [13, -12], [23, 2], [30, 20], [30, 38], [21, 49.6], [9, 51], [0, 51]));
const CASQUE = sym([0, -60], [6, -57], [10.6, -44], [12, -31], [7, -23], [0, -21]);
const CHAM_BELLY = sym([0, 4], [10, 7], [16.4, 20], [16, 38], [8, 48], [0, 49]);
const STRIPES = [
  shape([13, 4], [30, 9], [34, 15], [18, 10]), shape([15, 16], [33, 21], [36, 28], [18, 22]), shape([16, 28], [32, 33], [34, 40], [18, 34]),
].flatMap((p) => [p, flip(p)]);
const MITT = shape([-7, 0], [-7.6, 5], [-3, 8], [0, 5], [3.4, 8.4], [7.4, 5], [6.6, 0], [0, -2]);

export const chameleon: Character = {
  colors: {
    ...COMMON,
    headTop: "#5FA82A", headBottom: "#A8DC4C", bodyTop: "#559C28", bodyBottom: "#98D044",
    belly: "#EAF7B4", bellyMark: "#C3DE7A", wing: "#539626", wingTip: "#9BD248", wingEdge: "#D3F08C",
    shadow: "#0E3A2A", line: "#1E3312", lid: "#7FBF3A", irisRim: "#12200A", iris: "#FFD23A", pupil: "#0C1206",
    beak: "#1E3312", beakDark: "#1E3312", nose: "#2E5218", mouth: "#5A1A2E", feet: "#7FC03A", crease: "#4B8A22",
    mark: "#3FAF9A", light: "#C9EE74", inner: "#3FAF9A",
  },
  head: CHAM_HEAD,
  body: CHAM_BODY,
  eye: { x: 20.6, y: -14, r: 7.4, socket: 1.62 },
  shoulder: { x: 21.5, y: 12 },
  bust: [40, -57],
  signs: { badge: -66 },
  // Its head runs to a point: a crown and a cap go round that, a paper cone sits beside it.
  wears: {
    party: { x: -14, y: -42, tilt: -0.6, size: 0.86 }, crown: { x: 1, y: -44.5, tilt: 0.08, size: 1.08 },
    cap: { y: -38, size: 1.08, dye: 1 }, beret: { y: -42.6, size: 1.06 }, flower: { x: 19, y: -42 }, bow: { x: 12, y: -48, tilt: 0.5 }, shades: { size: 1.12 },
  },
  limbsInFront: true,
  hasTail: true,
  fluff: 0.2,
  changes: 1,
  tail(s, C) {
    // Rolled up; it unrolls a little when the mascot is startled.
    const { ctx } = s;
    ctx.save();
    ctx.translate(20, 39);
    ctx.rotate(s.wag * 0.6);
    s.taper(0, 0, 92, 0.5, 13, 3, (u) => -(3.4 + 11.5 * u) * (1 - 0.22 * s.puff));
    ctx.fillStyle = s.down2("tail", -30, 12, C.headBottom, C.bodyTop);
    ctx.fill();
    s.wash();
    s.solid("tail", 14, -10, 22, C.shadow, 0.6, 0.4);
    ctx.restore();
  },
  torso(s, C) {
    s.ctx.save();
    CHAM_BODY.path(s.ctx, 0, 1, true);
    s.ctx.clip();
    s.fade(s.d1 * 0.8, () => {
      for (const p of STRIPES) s.fill(p, C.mark);
    });
    s.ctx.restore();
    s.fill(CHAM_BELLY, C.belly);
    s.model("belly", 0, 26, 24, C.shadow, 0.35, 0);
    for (const side of [-1, 1]) {
      s.foot(side * 11.6, () => {
        s.ctx.translate(0, 43.4);
        s.ctx.scale(side * 1.2, 1);
        s.fill(MITT, C.feet);
        s.wash();
        s.solid("mitt", 0, 3, 8, C.shadow, 0.6, 0.3);
      });
    }
  },
  limb(s, C) {
    const { ctx } = s;
    ctx.beginPath();
    ctx.moveTo(0.6, -5);
    ctx.bezierCurveTo(-8, -3, -9.4, 9, -6.4, 19);
    ctx.quadraticCurveTo(-2, 23, 2.4, 19.6);
    ctx.bezierCurveTo(4.6, 12, 5.4, 1, 0.6, -5);
    ctx.fillStyle = s.down2("arm", -4, 26, C.wing, C.wingTip);
    ctx.fill();
    s.wash();
    s.solid("arm", -2, 8, 15, C.shadow, 0.65, 0.4);
    ctx.save();
    ctx.translate(-2, 19.6);
    ctx.scale(0.82, 0.9);
    s.fill(MITT, C.feet);
    s.wash();
    ctx.restore();
  },
  crown: (s) => 1 + 0.07 * s.up - 0.07 * s.down + 0.05 * s.flick,
  face(s, C) {
    s.fade(s.d1, () => {
      s.mark(CASQUE, s.down2("casque", -50, -20, C.mark, C.headBottom));
      s.wash();
    });
    s.fade(s.d1 * s.d2 * 0.8, () => {
      for (const [x, y, r] of [[-5, -28, 1.3], [5, -28, 1.3], [0, -34, 1.5], [-3.4, -40, 1.2], [3.4, -40, 1.2], [0, -46, 1.1]] as const) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), y + s.py * 0.6, r * f, r, C.light);
      }
    });
  },
  eyeball(s, C, side, r, open) {
    // A turret of skin with a small opening, which turns with the gaze. At rest
    // the two do not agree on where to look.
    const { ctx } = s;
    const R = r * 1.72;
    s.dot(0, 0, R, R, s.down2("turret", -13, 13, C.light, C.headBottom));
    s.wash();
    s.model("turret", 0, 0, R * 0.96, C.shadow, 0.7, 0.7);
    s.fade(s.d1 * s.d2 * 0.5, () => {
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.8, 0, TAU);
      ctx.strokeStyle = C.crease;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    });
    const own = s.live * (1 - s.approval) * (1 - s.danger) * (1 - s.asleep);
    // Dizzy, they roll round, each its own way.
    const roll = s.still ? side * 0.8 : s.t * 9 * side;
    // Asked to, each goes its own way on purpose (`Stage.apart`).
    const gx = Math.max(-1, Math.min(1, s.gazeX + side * s.apart + own * 0.9 * Math.sin(s.t * 0.7 + side * 1.9))) * (1 - s.dizzy) + Math.cos(roll) * s.dizzy;
    const gy = Math.max(-1, Math.min(1, s.gazeY + side * 0.8 * s.apart + own * 0.7 * Math.sin(s.t * 0.9 + side * 2.6))) * (1 - s.dizzy) + Math.sin(roll) * s.dizzy;
    const [x, y] = [gx * r * 0.62, -gy * r * 0.62];
    const closed = Math.max(1 - open, 0);
    ctx.save();
    ctx.translate(x, y);
    if (s.happy > 0.55 || closed > 0.9) {
      ctx.beginPath();
      const bend = s.happy > 0.55 ? -0.9 : 0.6;
      ctx.moveTo(-r * 0.8, bend < 0 ? r * 0.3 : 0);
      ctx.quadraticCurveTo(0, bend * r, r * 0.8, bend < 0 ? r * 0.3 : 0);
      ctx.strokeStyle = C.line;
      ctx.lineWidth = Math.max(2.4, 1 * s.px);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.rotate(-side * s.slant * 0.5);
    ctx.scale(1, 1 - closed * 0.9);
    s.dot(0, 0, r * 0.98, r * 0.98, C.irisRim);
    s.dot(0, 0, r * 0.8, r * 0.8, s.iris(side));
    s.dot(0, 0, r * 0.46 * (1 - s.love), r * 0.46 * (1 - s.love), C.pupil);
    s.heartEye(r * 0.86);
    s.fade(Math.max(s.d1, 0.6), () => s.dot(-r * 0.28, -r * 0.32, r * 0.22, r * 0.22, "#FFFFFF"));
    ctx.restore();
  },
  out: 5,
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      // The tongue darts out.
      s.dot(0, 3, 4.4 + 1.6 * s.speaks, 1 + 3 * o, C.mouth);
      const far = o * (1 - s.speaks);
      if (far < 0.02) return;
      const { ctx } = s;
      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.quadraticCurveTo(6 * far, 14 * far + 2, 20 * far, 9 * far + 3);
      ctx.strokeStyle = C.tongue;
      ctx.lineWidth = 3;
      ctx.stroke();
      s.dot(20 * far, 9 * far + 3, 3.2 * far, 2.8 * far, C.tongue);
      return;
    }
    const curl = 4.4 + 2.4 * s.happy - 6.4 * Math.min(1, Math.abs(s.slant));
    s.strokes(C.line, 1.7, (c) => {
      c.moveTo(-13, 0.6);
      c.quadraticCurveTo(0, 0.6 + curl, 13, 0.6);
    });
    s.fade(s.d1, () => {
      for (const side of [-1, 1]) s.dot(side * 2.6, -6.4, 0.9, 0.7, C.nose);
    });
  },
};

