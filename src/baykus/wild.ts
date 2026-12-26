// Those of the woods, the roofs and the old tales who came last: the stag and the stork (see cast.ts).

import { clamp, lerp } from "../core/anim";
import type { Character, Palette } from "./cast";
import { arm, COMMON, ear, feathers, mouth, onCrown, paws, scaled } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

const smooth = (x: number): number => {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
};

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

// ── The stork ───────────────────────────────────────────────────────────────
// Back from a long way south: a small head on a long neck, a long red bill, black flight feathers and two long red
// legs, of which it stands on one. It drifts off its balance very slowly and puts itself right with a small jerk;
// on its way its head stays where it is in the air while its body walks on under it, and then comes after in one
// go. It has no voice: it throws its head back and clatters its bill. By evening there is a nest at its feet.

const STORK_HEAD = new Outline(sym([0, -59.8], [10.2, -58.7], [17.4, -51.5], [18.5, -41.7], [14.2, -32.7], [6.3, -28.9], [0, -28.4]));
const STORK_BODY = new Outline(sym([0, -4], [9.6, -3], [18.6, 3], [23, 13], [21.6, 23.6], [14, 31], [5, 33.6], [0, 34]));
const STORK_WING = shape([0, -5], [-8.4, -1], [-10.8, 10], [-9.2, 21], [-6.6, 31, 1], [-3.6, 26], [-0.6, 33.4, 1], [1.4, 27], [4.6, 30, 1], [5.6, 15], [4.4, 1]);
/** Its flight feathers: the black of it, which lies like roof tiles. */
const STORK_FLIGHT = shape([-10.6, 11.6, 1], [-5, 14.6], [0, 12.2], [5.6, 14, 1], [4.6, 30, 1], [1.4, 27], [-0.6, 33.4, 1], [-3.6, 26], [-6.6, 31, 1], [-9.2, 21]);
/** The feathers of its breast, where its neck goes into it; asleep, its bill is tucked in there. */
const STORK_BREAST = sym([0, -2], [7, -1], [11.6, 5], [9, 9.6, 1], [8.6, 14], [5, 13, 1], [3.6, 18.6], [0, 16.4, 1]);
const [NECK_TOP, NECK_BASE] = [-31.6, 8] as const;
/** Where the middle of its face is: its bill grows from there. */
const BILL_AT = -38.4;
const LEG = "#E8452C";
const TWIGS = ["#8A6238", "#A57A48", "#6E4D2A"] as const;

/** How far its head is thrown back for a clatter, and how far it is bent down to the ground (`Moves.own`, above and below nought). */
const thrown = (s: Stage): number => clamp(s.own, 0, 1);
const bent = (s: Stage): number => clamp(-s.own, 0, 1);

/**
 * Where its head is against where it rests: on its way it stays behind and then comes after in one go, thrown back
 * it lies on its shoulders, bent down it is at its feet, asleep it is sunk on its breast, and a fright or a hand
 * stretches its neck.
 */
function headAt(s: Stage): readonly [x: number, y: number] {
  const [back, down, sleeps] = [thrown(s), bent(s), smooth(s.asleep)];
  let x = 0;
  if (Math.abs(s.pace) > 0.004) {
    // Two steps to a stride, and a thrust of the head to each of them.
    const u = (((s.stride * 2) % 1) + 1) % 1;
    x = 7 * s.pace * (u < 0.76 ? 0.5 - u / 0.76 : smooth((u - 0.76) / 0.24) - 0.5);
  }
  const reach = 15 * Math.sin(Math.PI * Math.min(1, down * 1.1) * 0.5);
  return [x + reach - 5 * sleeps, 15 * back + 62 * down * down * (3 - 2 * down) + 24 * sleeps - 6.5 * s.scare - 4.5 * s.pet - 30 * s.stretch];
}

/** Which way its bill points, from straight down (rad, to our right is +): to the side it turns to, up when it clatters, down when it bends, into its breast asleep. */
function billWay(s: Stage): number {
  const rests = Math.atan2(0.46 + 2.3 * Math.sin(s.yaw), 1);
  return lerp(lerp(lerp(rests, Math.PI - 0.16, thrown(s)), 0.06, bent(s)), 0.62, smooth(s.asleep));
}

/** The tip of its bill, in the frame of its head, and how long the bill is. */
export function billTip(s: Stage): readonly [x: number, y: number, long: number, way: number] {
  const way = billWay(s);
  const long = (27 + 5 * Math.abs(Math.sin(way))) * (1 - 0.5 * smooth(s.asleep));
  const [dx, dy] = headAt(s);
  return [dx + long * Math.sin(way), dy + BILL_AT + long * Math.cos(way), long, way];
}

/** Its neck: from its breast to under its head, wherever that is. An S at rest, straight when it stretches. */
function neck(s: Stage, C: Palette, dx: number, dy: number): void {
  const { ctx } = s;
  const [tx, ty] = [dx, NECK_TOP + dy + 2];
  // The shorter the way, the more of an S it lies in.
  const slack = clamp(1 - Math.hypot(tx, ty - NECK_BASE) / 44, -0.2, 1);
  const curve = 3 + 13 * Math.max(0, slack);
  const n = 12;
  const side = (k: number, i: number): [number, number] => {
    const u = i / n;
    const mid = lerp(tx, 0, u) + curve * Math.sin(Math.PI * 2 * u) * (1 - 0.3 * u);
    return [mid + k * lerp(5, 8.8, u * u), lerp(ty, NECK_BASE, u)];
  };
  ctx.beginPath();
  for (let i = 0; i <= n; i++) ctx.lineTo(...side(-1, i));
  for (let i = n; i >= 0; i--) ctx.lineTo(...side(1, i));
  ctx.closePath();
  ctx.fillStyle = s.grad("stork/neck", (c) => {
    const g = c.createLinearGradient(-9, 0, 9, 0);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.55, C.headBottom);
    g.addColorStop(1, "#C5CEDD");
    return g;
  });
  ctx.fill();
  // Its edge, for a ground as white as it is.
  s.fade(0.55, () =>
    s.strokes("#93A1B9", 0.9, (c) => {
      for (const k of [-1, 1]) {
        c.moveTo(...side(k, 0));
        for (let i = 1; i <= n; i++) c.lineTo(...side(k, i));
      }
    }),
  );
}

/** One long red leg from the hip to the foot, and its three toes; `fold`: how far it is drawn up, `out`: stretched out to the side for its balance. */
function leg(s: Stage, side: number, fold: number, out: number): void {
  const { ctx } = s;
  const [hx, hy] = [side * 7, 30];
  const step = s.footfall(side * 8, side < 0 ? 0.5 : 0);
  // On the ground; drawn up under its belly; or held out to the side.
  let [fx, fy] = [side * 8 + step.x, 48 + step.y];
  [fx, fy] = [lerp(fx, side * 10.6, fold), lerp(fy, 38.6, fold)];
  [fx, fy] = [lerp(fx, side * 27, out), lerp(fy, 41, out)];
  const bend = (2 + 6.4 * fold) * (1 - out);
  const [kx, ky] = [(hx + fx) / 2 + side * bend, (hy + fy) / 2 - 1.4 * fold + 2 * out];
  s.strokes("#9C2617", 3.4, (c) => {
    c.moveTo(hx, hy);
    c.lineTo(kx, ky);
    c.lineTo(fx, fy);
  });
  s.strokes(LEG, 2.2, (c) => {
    c.moveTo(hx, hy);
    c.lineTo(kx, ky);
    c.lineTo(fx, fy);
  });
  s.dot(kx, ky, 2.1, 2.1, LEG);
  // A ring on the leg it stands on, in the session's colour: it has been counted.
  if (s.accent !== null && side > 0) {
    const [rx, ry] = [lerp(kx, fx, 0.45), lerp(ky, fy, 0.45)];
    s.strokes(s.accent, Math.max(3.6, 1.7 * s.px), (c) => {
      c.moveTo(rx - 1.9, ry);
      c.lineTo(rx + 1.9, ry);
    });
  }
  // Three toes: spread on the ground, hanging when the leg is up.
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(step.turn + side * (0.5 * fold + 0.9 * out));
  const hang = Math.max(fold, out);
  s.strokes(LEG, 1.9, (c) => {
    for (const k of [-1, 0, 1]) {
      c.moveTo(0, 0);
      c.lineTo(lerp(k * 5.4, k * 2, hang) + side * 0.8, lerp(k === 0 ? 2.4 : 1.6, 5, hang));
    }
  });
  ctx.restore();
}

/** Which of its legs is drawn up: it stands on its right one unless its weight is all on the left; changing, both are down for a moment. */
function drawnUp(s: Stage): readonly [left: number, right: number] {
  const stands = (1 - Math.min(1, 2.5 * Math.abs(s.pace))) * (1 - clamp(s.aloft * 3, 0, 1));
  return [smooth((s.stance + 0.45) / 0.3) * stands, smooth((-s.stance - 0.55) / 0.3) * stands];
}

/** So much of its nest is built at this hour, 0..1: it begins again every morning, and by evening it is done. */
export const nestAt = (hour: number): number => (hour >= 20 || hour < 6 ? 1 : hour < 9 ? 0 : (hour - 8) / 12);
/** Where the twigs of its nest lie, one after the other: across, how high, how long, and turned how far. */
const NEST: readonly (readonly [x: number, y: number, long: number, turn: number])[] = [
  [-10, 50.8, 19, 0.07], [11, 51.2, 20, -0.1], [0, 52.6, 22, 0.03], [-20, 49.4, 13, -0.3], [21, 49.6, 14, 0.28], [-7, 49, 16, -0.16], [8, 48.8, 16, 0.2],
  [-25, 47.6, 10, 0.72], [25, 47.8, 10, -0.7],
];

export const stork: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFFFFF", headBottom: "#EDF1F7", bodyTop: "#FFFFFF", bodyBottom: "#E3E8F1",
    belly: "#FFFFFF", bellyMark: "#D9E0EC", wing: "#FFFFFF", wingTip: "#E6EBF3", wingEdge: "#FFFFFF",
    shadow: "#5A6C90", line: "#232733", lid: "#E4E9F1", irisRim: "#1F1A22", iris: "#A8672E", pupil: "#0F0A08",
    beak: "#F0492E", beakDark: "#A9281A", nose: "#A9281A", mouth: "#5A130C", feet: LEG, crease: "#9C2617",
    mark: "#1B202D", light: "#FFFFFF", inner: "#39445F",
  },
  head: STORK_HEAD,
  body: STORK_BODY,
  eye: { x: 8.5, y: -46, r: 5.9, tall: 1.04 },
  shoulder: { x: 19, y: 5 },
  bust: [26, -62, -8],
  signs: { bang: [27, -52], question: [-27, -52], z: [25, -58], dots: [25, -60], drop: [20, -47], voice: [26, -38], badge: -66, ring: 36 },
  wears: {
    hat: { y: -57, size: 0.58 }, party: { x: 0, size: 0.64 }, crown: { x: 0, size: 0.56 }, flower: { x: 16.5, y: -58.5, size: 0.6 }, bow: { neck: true, size: 0.62 },
    arms: 17,
  },
  collar: -11,
  limbsInFront: false,
  fluff: 0.7,
  neck: 0,
  hasTail: false,
  gait: { stride: 0.56, hold: 0.52, up: 9, bob: 1.2 },
  // On one leg it is never quite still: off its balance very slowly, and back with a small jerk, never after the same while.
  sways(s) {
    if (s.still || s.asleep > 0.5 || Math.abs(s.pace) > 0.01 || s.aloft > 0) return 0;
    const u = (s.t / 7.3 + 0.35 * Math.sin(s.t / 13.7)) % 1;
    const far = 0.014 + 0.008 * Math.sin(s.t / 23);
    return far * (u < 0.965 ? u / 0.965 : 1 - smooth((u - 0.965) / 0.035)) * (s.stance < -0.5 ? 1 : -1) * s.live;
  },
  floor(s) {
    // Its nest, as far as it has got today.
    const built = nestAt(s.hour);
    if (built <= 0 || s.d1 <= 0.01) return;
    const twigs = Math.max(1, Math.round(NEST.length * built));
    s.fade(s.d1, () => {
      for (let i = 0; i < twigs; i++) {
        const [x, y, long, turn] = NEST[i];
        const [ax, ay] = [(Math.cos(turn) * long) / 2, (Math.sin(turn) * long) / 2];
        s.strokes(TWIGS[i % 3], 2.1, (c) => {
          c.moveTo(x - ax, y - ay);
          c.quadraticCurveTo(x, y + (i % 2 ? -0.9 : 0.7), x + ax, y + ay);
        });
      }
    });
  },
  torso(s, C) {
    const [left, right] = drawnUp(s);
    // What a trick does with the leg that is up (`Moves.other` above nought): out to the side, for its balance.
    const out = clamp(s.other, 0, 1);
    leg(s, -1, left, left * out);
    leg(s, 1, right, right * out);
    // The lower edge of its belly over where its legs begin, and the feathers of its breast.
    s.fade(s.d1 * 0.5, () => s.strokes(C.bellyMark, 1.2, (c) => {
      c.moveTo(-12, 31.4);
      c.quadraticCurveTo(0, 35.6, 12, 31.4);
    }));
    // Its edge, for a ground as white as it is.
    s.fade(0.5, () => {
      STORK_BODY.path(s.ctx);
      s.ctx.strokeStyle = "#93A1B9";
      s.ctx.lineWidth = Math.max(0.9, 0.5 * s.px);
      s.ctx.stroke();
    });
    s.fill(STORK_BREAST, C.belly);
    s.model("breast", 0, 6, 13, C.shadow, 0.35, 0);
    s.fade(s.d1 * s.d2 * 0.6, () => feathers(s, C.bellyMark, [[20, 3, 8], [26, 2, 8]]));
  },
  limb(s, C) {
    s.fill(STORK_WING, s.down2("stork/wing", -4, 30, C.wing, C.wingTip));
    s.solid("stork/wing", -3, 10, 19, C.shadow, 0.6, 0.3);
    s.fill(STORK_FLIGHT, C.mark);
    s.fade(s.d1, () => {
      // A gloss on the black, and the edge of each feather.
      s.strokes(C.inner, 1, (c) => {
        for (const x of [-6.4, -2.4, 1.8]) {
          c.moveTo(x, 15.4);
          c.lineTo(x - 0.4, 25.4);
        }
      });
      s.fade(0.6, () => s.strokes("#93A1B9", 0.8, (c) => {
        c.moveTo(-0.6, -4.6);
        c.quadraticCurveTo(-9.6, -1, -10.8, 10);
      }));
    });
  },
  behind(s, C) {
    const { ctx } = s;
    const [dx, dy] = headAt(s);
    // Alone, in a small picture, there is no more of its neck than a head needs.
    if (!s.alone) neck(s, C, dx, dy);
    else {
      ctx.beginPath();
      ctx.rect(-5.6, NECK_TOP - 2, 11.2, 20);
      ctx.fillStyle = C.headBottom;
      ctx.fill();
    }
    ctx.translate(dx, dy);
  },
  face(s, C) {
    // A little grey over its eyes, as if it had drawn its brows together long ago.
    s.fade(s.d1 * 0.22, () => {
      for (const x of [-8.5, 8.5]) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), -52.6 + s.py, 7 * f, 2.2, C.shadow);
      }
    });
  },
  out: 0,
  muzzle(s, C) {
    const { ctx } = s;
    const way = billWay(s);
    const long = (27 + 5 * Math.abs(Math.sin(way))) * (1 - 0.5 * smooth(s.asleep));
    ctx.save();
    ctx.translate(0, BILL_AT);
    // Down is where it points at rest; from here on the bill lies along +y.
    ctx.rotate(-way);
    const gape = 0.5 * s.mouth;
    const half = (open: number, color: string | CanvasGradient, k: number) => {
      ctx.save();
      ctx.rotate(k * open);
      ctx.beginPath();
      ctx.moveTo(0, -1.4);
      ctx.quadraticCurveTo(k * 5.6, 1, k * 3.4, 0.46 * long);
      ctx.lineTo(k * 0.5, long);
      ctx.lineTo(0, long - 0.6);
      ctx.lineTo(0, -1.4);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    };
    if (gape > 0.01) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-Math.sin(gape * 0.9) * long * 0.8, long * 0.8);
      ctx.lineTo(Math.sin(gape * 0.9) * long * 0.8, long * 0.8);
      ctx.closePath();
      ctx.fillStyle = C.mouth;
      ctx.fill();
    }
    half(0.9 * gape, s.down2("stork/bill/low", 0, 30, "#DA3C26", C.beakDark), 1);
    half(0.9 * gape, s.down2("stork/bill/up", 0, 30, C.beak, "#C9321F"), -1);
    s.fade(s.d1, () => {
      if (gape <= 0.01) s.strokes(C.beakDark, 0.8, (c) => {
        c.moveTo(0, 1);
        c.lineTo(0, long - 1);
      });
      ctx.save();
      ctx.rotate(-0.9 * gape);
      s.fade(0.6, () => s.strokes("#FFB29C", 1, (c) => {
        c.moveTo(-3, 2.4);
        c.lineTo(-1.6, 0.56 * long);
      }));
      ctx.restore();
    });
    // What it has in it (`Moves.other` below nought): a twig, held by the middle.
    const holds = clamp(-s.other, 0, 1);
    if (holds > 0.02) {
      s.fade(holds, () => {
        const wobble = s.still ? 0 : 0.07 * Math.sin(s.t * 5.3) * thrown(s);
        ctx.save();
        ctx.translate(0, long - 1.4);
        ctx.rotate(wobble);
        s.strokes(TWIGS[2], 2.6, (c) => {
          c.moveTo(-11, 0.6);
          c.quadraticCurveTo(0, -1.2, 11, 0.4);
        });
        s.strokes(TWIGS[1], 1.2, (c) => {
          c.moveTo(-10.4, 0.1);
          c.quadraticCurveTo(0, -1.7, 10.4, -0.1);
          c.moveTo(5.4, -0.6);
          c.lineTo(8.6, -3.6);
        });
        ctx.restore();
      });
    }
    ctx.restore();
  },
  front(s, C) {
    // Asleep, its bill is in the feathers of its breast: these lie over it.
    const sleeps = smooth(s.asleep);
    if (sleeps < 0.3) return;
    const [x, y, long, way] = billTip(s);
    const [dx, dy] = headAt(s);
    s.fade((sleeps - 0.3) / 0.7, () => {
      const { ctx } = s;
      ctx.save();
      ctx.translate(x - dx - 0.3 * long * Math.sin(way), y - dy - 0.3 * long * Math.cos(way));
      s.dot(0, 0, 6.6, 5.6, C.belly);
      s.dot(-4.6, 2.6, 4.6, 4, C.belly);
      s.dot(4, 3.4, 5, 4.2, C.headBottom);
      s.fade(s.d1 * 0.6, () => feathers(s, C.bellyMark, [[0.6, 2, 6.4], [5, 2, 6]]));
      ctx.restore();
    });
  },
  nape(s, C, x, k) {
    s.strokes(C.bellyMark, 1.6, (c) => {
      for (const [y, half] of [[-48, 5], [-41, 4]] as const) {
        c.moveTo(x - half * k, y - 3.4);
        c.lineTo(x, y);
        c.lineTo(x + half * k, y - 3.4);
      }
    });
  },
  cap(s, _C, head) {
    s.fade(0.5, () => {
      head.path(s.ctx);
      s.ctx.strokeStyle = "#93A1B9";
      s.ctx.lineWidth = Math.max(0.9, 0.5 * s.px);
      s.ctx.stroke();
    });
  },
  neckwear() {},
};
