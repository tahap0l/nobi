// Those of the woods and the old tales who came last: the stag (see cast.ts).

import { clamp, lerp } from "../core/anim";
import type { Character, Palette } from "./cast";
import { arm, COMMON, ear, mouth, onCrown, paws, scaled } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

// ── The stag ────────────────────────────────────────────────────────────────
// A young red deer: antlers wider than its head, the left one a point richer than the right, and two ears that
// stand out below them and never agree on where to listen. The ear on the side it looks to goes there; the other
// one stays with whoever sits in front of it. Its white tail goes up when it is alarmed.

const STAG_HEAD = new Outline(sym(
  [0, -40], [11, -39.4], [23, -36], [31.4, -27.6], [33.8, -16], [30.4, -5], [22.6, 4], [15.6, 10.6], [12.4, 16], [8, 20.4], [0, 21.4],
));
const STAG_BODY = new Outline(sym([0, -14], [13, -12], [22.4, 2], [28, 19], [28, 36], [19.8, 49], [8.6, 51], [0, 51]));
const STAG_EAR = shape([-6.4, 6], [-8.8, -5], [-4.6, -20, 1], [3.6, -17.6], [8.4, -6], [6.6, 6]);
const STAG_EAR_IN = shape([-3.4, 4], [-5, -5], [-3, -15.4, 1], [2.6, -12], [4.6, -4], [3.4, 4]);
const STAG_BLAZE = sym([0, -42], [7, -42], [6.6, -34], [4.6, -26], [3, -16], [0, -8]);
/** The pale round each eye, and the pale of its muzzle that runs up between them. */
const STAG_MUZZLE = sym([0, -10], [3.6, -7], [7.6, -1], [11.4, 6], [12.6, 13], [9.6, 19], [5, 22.4], [0, 23]);
/** A long nose: its bridge, the pale round its mouth, and the dark tip. */
const STAG_SNOUT = sym([0, -3], [4.6, -2], [8.4, 3.4], [9.8, 10], [8.6, 16], [5, 19.6], [0, 20.4]);
const STAG_LIPS = sym([0, 10.6], [3.4, 11], [7.4, 13.4], [7.6, 17], [4.6, 19.8], [0, 20.4]);
const STAG_NOSE = sym([0, 4.6], [3.8, 4], [6.4, 5.6], [5.8, 8.8], [3, 11.2], [0, 11.8]);
const STAG_BIB = sym([0, 1], [11, 3], [15.6, 11], [11.6, 17, 1], [12, 24], [7, 27.6, 1], [5.6, 33], [0, 39, 1]);
/** The shaggy neck of a stag, round its pale throat. */
const STAG_MANE = sym([0, -6], [15, -6], [24.6, 4], [26.6, 13, 1], [22, 13.6], [24, 21.6, 1], [18.6, 21], [19, 29, 1], [13.4, 27.6], [12, 35, 1], [7, 33], [4.6, 40, 1], [0, 37.6]);
const STAG_SCUT = shape([-3, 3], [-5, -5], [-1, -13], [6, -14.6], [10.4, -8], [8.6, 1], [3, 5]);
const STAG_SCUT_TOP = shape([-3.6, 1], [-5, -5], [-1, -13], [3, -12.4], [1.4, -6], [0.6, 1.6]);

/** Bone: dark and rough where it grows out of the head, paler and polished towards its points. Dark enough to stand on a light ground. */
const BONE = ["#5E4226", "#A88456", "#F1E2BC"] as const;
/** The lights of the long nights: what each of them is like, in turn. */
const BULBS = ["#FFD98A", "#FF7A6B", "#FFF1C4", "#7EE0B0"] as const;

/**
 * Where the tines stand on the beam (of sixteen steps along it), how long each is, how far it turns up from the beam,
 * and how it bends: the left antler has a point more than the right, and none stands where its fellow does.
 */
const TINES: Record<3 | 4, readonly (readonly [at: number, long: number, off: number, bend: number])[]> = {
  3: [[2.6, 8.6, -1.62, 0.34], [7.2, 14, -0.84, 0.22], [12.2, 11.4, -0.62, 0.16]],
  4: [[2.2, 9, -1.56, 0.36], [6.2, 14.6, -0.9, 0.24], [11.4, 12.4, -0.66, 0.16], [13.2, 8.4, 0.62, -0.3]],
};

/**
 * One antler, in the frame of where it grows (x runs outwards, up is −y): a beam that sweeps out and then up, and
 * `points` tines that stand on it. With `lit`, the lights of the new year are wound along it.
 */
function antler(s: Stage, points: 3 | 4, sway: number, lit: number, first: number): void {
  const { ctx, spine } = s;
  const fill = s.grad("antler", (c) => {
    const g = c.createLinearGradient(0, 4, 9, -36);
    g.addColorStop(0, BONE[0]);
    g.addColorStop(0.34, BONE[1]);
    g.addColorStop(1, BONE[2]);
    return g;
  });
  const lean = -0.2 + sway;
  const bend = -1.2;
  // Its edge first, a shade darker: that is what stands against a light ground.
  const edged = () => {
    ctx.fillStyle = fill;
    ctx.fill();
    s.fade(0.8, () => {
      ctx.strokeStyle = "#4A3219";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  };
  s.taper(0, 2.6, 42, lean, 10.4, 2.6, () => bend);
  edged();
  const stands = TINES[points].map(([at, long, off, curl]) => {
    const [i, u] = [Math.floor(at), at - Math.floor(at)];
    return [lerp(spine[2 * i], spine[2 * i + 2], u), lerp(spine[2 * i + 1], spine[2 * i + 3], u), long, lean + (bend * at) / 16 + off, curl] as const;
  });
  // Where the lights hang: along the beam, kept before the tines write over it.
  const along: [number, number][] = [];
  if (lit > 0.02) for (const i of [3, 6, 9, 12, 15]) along.push([spine[2 * i], spine[2 * i + 1]]);
  for (const [x, y, long, way, curl] of stands) {
    s.taper(x, y, long, way, 5.6, 1.3, () => curl);
    edged();
  }
  // The beam once more over where they grow out of it, and the burr it grows from itself.
  s.taper(0, 2.6, 42, lean, 8.6, 1.6, () => bend);
  ctx.fillStyle = fill;
  ctx.fill();
  s.dot(0.4, 3.2, 6.6, 3, BONE[0]);
  s.fade(s.d1 * 0.5, () => s.dot(-0.4, 2.2, 4.4, 1.3, BONE[1]));
  // Polished: a light along its upper side.
  s.fade(s.d1 * 0.55, () => {
    s.taper(-0.6, 0.4, 36, lean - 0.035, 2, 0.5, () => bend);
    ctx.fillStyle = "#FFF8E6";
    ctx.fill();
  });
  if (!along.length) return;
  s.fade(lit, () => {
    s.strokes("#2E2418", 0.8, (c) => {
      c.moveTo(1, 1.4);
      for (const [x, y] of along) c.quadraticCurveTo(x + 4.4, y + 5.4, x + 1.6, y + 1.2);
    });
    along.forEach(([x, y], i) => {
      const color = BULBS[(first + i) % BULBS.length];
      // Each comes and goes by itself, slowly.
      const glow = s.still ? 0.85 : 0.7 + 0.3 * Math.sin(s.t * 1.1 + (first + i) * 2.4);
      ctx.save();
      ctx.translate(x + 2, y + 2.4);
      s.fade(0.5 * glow * s.d1, () => s.dot(0, 0, 6, 6, s.grad(`bulb/${color}`, (c) => {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 6);
        g.addColorStop(0, `${color}ff`);
        g.addColorStop(1, `${color}00`);
        return g;
      })));
      s.fade(0.75 + 0.25 * glow, () => {
        s.dot(0, 0, 1.9, 2.4, color);
        s.fade(s.d1, () => s.dot(-0.5, -0.8, 0.6, 0.8, "#FFFFFF"));
      });
      ctx.restore();
    });
  });
}

/** A cloven hoof: the cleft down its middle. */
function cleft(s: Stage, x: number, from: number, to: number): void {
  s.fade(s.d1, () =>
    s.strokes("#7A6256", 0.9, (c) => {
      c.moveTo(x, from);
      c.lineTo(x, to);
    }),
  );
}

/** Long lashes at the outer corner of a gentle eye. */
function lashes(s: Stage, color: string, side: number, r: number): void {
  if (s.open < 0.3 || s.happy > 0.5) return;
  s.fade(s.d1 * s.d2 * 0.9, () =>
    s.strokes(color, 1, (c) => {
      for (const [a, long] of [[-0.52, 3.2], [-0.82, 3.6], [-1.12, 3]] as const) {
        const [x, y] = [side * Math.cos(a) * (r + 0.6), Math.sin(a) * (r + 0.6) + (1 - s.open) * r];
        c.moveTo(x, y);
        c.quadraticCurveTo(x + side * long * 0.7, y - long * 0.5, x + side * long, y - long * 0.2);
      }
    }),
  );
}

export const stag: Character = {
  colors: {
    ...COMMON,
    headTop: "#A25A2E", headBottom: "#CD8A52", bodyTop: "#9A5329", bodyBottom: "#C6834E",
    belly: "#F5E6CC", bellyMark: "#DDC49E", wing: "#955A30", wingTip: "#BB7E4E", wingEdge: "#E6B585",
    shadow: "#3A1628", line: "#2A1810", lid: "#B4733F", irisRim: "#1E120C", iris: "#8F5A22", pupil: "#120A06",
    beak: "#2A1810", beakDark: "#1C0E08", nose: "#2B1B17", mouth: "#4A1E1C", feet: "#3A2A24", crease: "#3A2A24",
    mark: "#6B3D22", light: "#F8EAD2", inner: "#F0CBB2",
  },
  head: STAG_HEAD,
  body: STAG_BODY,
  eye: { x: 15.4, y: -15.6, r: 8.9, tall: 1.06, tilt: -0.05 },
  shoulder: { x: 20.4, y: 11 },
  bust: [47, -70, 22],
  signs: { bang: [53, -30], question: [-53, -30], z: [48, -34], dots: [49, -38], drop: [41, -20], voice: [41, -12], badge: -58, ring: 43 },
  // Between its antlers there is room for something small.
  wears: {
    hat: { size: 0.7, y: -38.6 }, party: { x: 0, size: 0.74 }, crown: { x: 0, size: 0.66 }, flower: { x: 29, y: -35 },
    bow: { neck: true, size: 0.8 },
  },
  limbsInFront: true,
  hasTail: true,
  // Its habit: when something stirs beside it, it stops in the middle of what it was at.
  heeds: "halt",
  gait: { stride: 0.62, hold: 0.46, up: 9.4, bob: 1.8 },
  tail(s, C) {
    // Short, white underneath, and up when something alarms it.
    const { ctx } = s;
    const up = clamp(Math.max(s.danger, s.scare, 0.7 * s.surprise), 0, 1);
    // Up, its white shows: so it does when it flags of its own accord.
    const white = clamp(Math.max(up, -1.3 * s.wag), 0, 1);
    ctx.save();
    ctx.translate(23.6, 37);
    ctx.rotate(0.5 + s.wag * 1.6 - 1.25 * up);
    ctx.scale(1 + 0.2 * white, 1 + 0.5 * white);
    s.fill(STAG_SCUT, "#FFFFFF");
    s.solid("scut", 2, -5, 9, C.shadow, 0.4, 0.3);
    s.fade(1 - 0.8 * white, () => s.fill(STAG_SCUT_TOP, C.bodyTop));
    ctx.restore();
  },
  torso(s, C) {
    s.fade(0.5, () => s.fill(STAG_MANE, C.mark));
    s.fill(STAG_BIB, s.down2("stag/bib", 2, 46, C.belly, C.bellyMark));
    s.model("bib", 0, 20, 22, C.shadow, 0.3, 0);
    paws(s, C, 10, 0.94, () => cleft(s, 0, 44, 50.6));
  },
  limb(s, C) {
    arm(s, C);
    cleft(s, -1.2, 20, 28.6);
  },
  behind(s, C, head) {
    const { ctx } = s;
    // The antlers: the left one has a point more.
    for (const side of [-1, 1]) {
      onCrown(s, head, side, 0.33, 3, (facing) => {
        // Turned away it is seen from its end: no wider than the window is.
        ctx.scale(1.1 * (0.3 + 1.75 * (facing - 0.6)), 1.03);
        antler(s, side < 0 ? 4 : 3, 0.1 * s.lag, s.lights ? 1 - s.asleep : 0, side < 0 ? 0 : 2);
      });
    }
    // Each ear by itself: the one on the side it looks to goes there, the other stays with whoever is in front of it.
    for (const side of [-1, 1]) {
      // Asleep, one ear stays up: it still hears.
      const down = side > 0 ? s.down * (1 - 0.75 * s.asleep) : s.down;
      const long = 1 + 0.1 * s.up - 0.14 * down;
      const towards = clamp(side * s.gazeX, 0, 1);
      // And what a trick does with them (`Moves.own`): the one forward, the other back.
      const lean = 1.12 - 0.34 * s.up + 0.62 * down - 0.42 * towards + 0.16 * clamp(-side * s.gazeX, 0, 1) - 0.62 * side * s.own;
      ear(s, head, side, 1.04, 9, lean, scaled(STAG_EAR, long), s.down2("stag/ear", -20, 6, C.mark, C.headTop), scaled(STAG_EAR_IN, long), C.inner);
    }
  },
  face(s, C) {
    // Darker down its forehead, pale round its eyes and up from its muzzle.
    s.fade(0.32, () => s.mark(STAG_BLAZE, C.mark));
    s.fade(s.d1 * 0.85, () => {
      for (const x of [-15.4, 15.4]) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), -16.4 + s.py, 12.4 * f, 12.6, s.grad("stag/ring", (c) => {
          const g = c.createRadialGradient(0, 0, 7, 0, 0, 12.6);
          g.addColorStop(0, `${C.light}c0`);
          g.addColorStop(1, `${C.light}00`);
          return g;
        }));
      }
    });
    s.mark(STAG_MUZZLE, s.down2("stag/muzzle", -10, 23, `${C.light}00`, `${C.light}b0`));
  },
  out: 12,
  muzzle(s, C) {
    // A long nose, the colour of its face: pale only round its mouth, and dark at the tip.
    s.fade(s.d1 * 0.12, () => s.dot(0, 12, 11.4, 9, C.shadow));
    s.fill(STAG_SNOUT, s.down2("stag/snout", -3, 20, C.headBottom, "#E2B88A"));
    s.model("snout", 0, 8, 12, C.shadow, 0.5, 0.6);
    s.fill(STAG_LIPS, C.light);
    mouth(s, C, 17.4, 3.8);
    s.fill(STAG_NOSE, C.nose);
    s.fade(s.d1 * 0.75, () => s.dot(-1.8, 6, 2.2, 0.9, "#FFFFFF", -0.2));
    s.fade(s.d1 * s.d2 * 0.6, () => {
      for (const side of [-1, 1]) s.dot(side * 3, 8.6, 1, 0.7, "#100806", side * 0.5);
    });
  },
  brow: (s, C, side, r) => lashes(s, C.line, side, r),
};

export type { Palette };
