// Those of the woods, the roofs, the gardens and the old tales who came last: the stag, the stork, the tortoise, the squirrel and the phoenix (see cast.ts).

import { clamp, lerp } from "../core/anim";
import type { Character, Palette } from "./cast";
import { arm, beak, COMMON, ear, feathers, mouth, onCrown, paws, scaled, talons, whiskers, wing } from "./parts";
import { NECK_Y, Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;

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

// ── The tortoise ────────────────────────────────────────────────────────────
// The heaviest of them, and the one who takes the house along: a high dome of horn plates, a small head on a long
// neck beside it, four stubby feet at the corners. Its neck goes first and its body long after; in a fright all of
// it is inside, and it comes out again a little at a time, sooner for somebody it knows. At night it carries a
// short candle on its back, as tortoises did in the old gardens.

/** The dome: its middle, half its width at the rim, its top, and how high it is; the rim under it. */
const [SHELL_X, SHELL_RX, SHELL_TOP, SHELL_H, SHELL_RIM] = [-7, 39, -25, 54, 34.6] as const;
const SHELL = new Outline(shape(
  [SHELL_X, SHELL_TOP], [8, -22.6], [21, -14], [29.6, 0], [33.4, 15], [35.4, 27.6, 1], [32, SHELL_RIM, 1], [-44, SHELL_RIM, 1], [-48.6, 27.6, 1], [-46.6, 15], [-43, 0],
  [-35, -14], [-22, -22.6],
));
/** Its head, drawn round its own middle: where that is in the picture is `tortoiseHead`. */
const TORTOISE_HEAD = new Outline(sym([0, -11], [6.6, -10.4], [11.4, -5], [12, 1.6], [9, 7.6], [3.8, 9.8], [0, 10]));
const TORTOISE_LEG = shape([-6.4, -2], [-7.4, 8], [-7, 15.6, 1], [-2, 17.4], [4.6, 16.6, 1], [6.4, 8], [5.6, -2]);
/** The front of its shell, which lies over whatever is drawn in. */
const SHELL_LIP = shape([11, 12, 1], [21, 3], [29.6, 0], [33.4, 15], [35.4, 27.6, 1], [32, SHELL_RIM, 1], [9, SHELL_RIM, 1]);
const [HORN_LIGHT, SEAM, SKIN, SKIN_DARK] = ["#E4B850", "#3A3C1C", "#C9AC6A", "#8E7A48"] as const;

/** How far in it is, 0 out to 1 all of it inside: a fright, sleep, what it has not got over yet (the less the better it knows its user), and what a trick does (`Moves.own` above nought). */
function tucked(s: Stage): number {
  if (s.alone) return 0;
  // Thrown or dropped a while ago: it comes out as that wears off, a little at a time, sooner for a friend.
  const wary = smooth((s.ruffled - (0.18 + 0.5 * s.fond)) / 0.24);
  return clamp(Math.max(1.3 * s.scare, smooth(s.asleep), wary, s.own), 0, 1);
}

/** How far its neck is stretched up, 0..1: a trick's (`Moves.own` below nought), a joy, or a hand it leans into. */
const craned = (s: Stage): number => clamp(Math.max(-s.own, 0.8 * s.joy, 0.5 * s.pet, 0.7 * s.question, 0.5 * s.listening), 0, 1) * (1 - tucked(s));

/** Where the middle of its head is, and how large: out beside its shell, up on its neck, or in under the front of it. */
function tortoiseHead(s: Stage): readonly [x: number, y: number, size: number] {
  if (s.alone) return [0, 0, 1];
  const [inn, up] = [tucked(s), craned(s)];
  const x = lerp(lerp(40.6, 38, up), 20, inn) + 3 * s.gazeX * (1 - inn);
  // Inside, it neither nods nor breathes where anybody could see it.
  const y = lerp(lerp(4, -22, up), 21.6, inn) - 2.4 * s.gazeY * (1 - inn) + 0.5 * s.breath * s.live * (1 - inn) - s.headDy * inn;
  return [x, y, lerp(1, 0.74, inn)];
}

/** A point of the dome: `turn` round it from the middle of what we see (rad), `down` from its top (0) to its rim (1). */
function onShell(turn: number, down: number): readonly [x: number, y: number] {
  const a = (down * Math.PI) / 2;
  return [SHELL_X + SHELL_RX * Math.sin(turn) * Math.sin(a) * (1 + 0.1 * down), SHELL_TOP + SHELL_H * (1 - Math.cos(a))];
}

/**
 * The plates of its shell: eight seams from the crown down, a ring round the crown, and the small plates of its rim.
 * `spun`: how far the shell has turned about itself, in turns: the plates go round with it.
 */
function plates(s: Stage, spun: number): void {
  const { ctx } = s;
  const seams: number[] = [];
  for (let i = 0; i < 8; i++) {
    let turn = (((i + 0.5) / 8 + spun) % 1) * TAU;
    if (turn > Math.PI) turn -= TAU;
    if (Math.abs(turn) < Math.PI / 2 - 0.04) seams.push(turn);
  }
  seams.sort((a, b) => a - b);
  const RING = 0.44;
  // Each plate is a little raised in its middle: a dry light there.
  s.fade(s.d1 * 0.7, () => {
    const edges = [-Math.PI / 2, ...seams, Math.PI / 2];
    for (let i = 0; i + 1 < edges.length; i++) {
      const mid = (edges[i] + edges[i + 1]) / 2;
      const wide = Math.cos(mid) * (edges[i + 1] - edges[i]);
      const [x, y] = onShell(mid, 0.74);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(Math.max(0.2, wide), 1);
      s.dot(0, 0, 13, 9.4, s.grad("tortoise/plate", (c) => {
        const g = c.createRadialGradient(-2, -3, 0, 0, 0, 13);
        g.addColorStop(0, `${HORN_LIGHT}f0`);
        g.addColorStop(0.6, `${HORN_LIGHT}50`);
        g.addColorStop(1, `${HORN_LIGHT}00`);
        return g;
      }));
      ctx.restore();
    }
    const [cx, cy] = onShell(0, 0.2);
    s.dot(cx, cy, 15, 5.4, s.grad("tortoise/crown", (c) => {
      const g = c.createRadialGradient(-3, -2, 0, 0, 0, 15);
      g.addColorStop(0, `${HORN_LIGHT}e0`);
      g.addColorStop(1, `${HORN_LIGHT}00`);
      return g;
    }));
  });
  const lines = (c: CanvasRenderingContext2D, off: number) => {
    for (const turn of seams) {
      for (let i = 0; i <= 6; i++) {
        const [x, y] = onShell(turn, lerp(RING, 0.93, i / 6));
        if (i === 0) c.moveTo(x + off, y);
        else c.lineTo(x + off, y);
      }
    }
    // The ring round its crown, seen a little from above, and the line its rim begins at.
    const [rx, ry] = onShell(Math.PI / 2, RING);
    c.moveTo(2 * SHELL_X - rx, ry + off);
    c.quadraticCurveTo(SHELL_X, ry + 5.4 + off, rx, ry + off);
    const [bx, by] = onShell(Math.PI / 2, 0.93);
    c.moveTo(2 * SHELL_X - bx + 1, by + off);
    c.quadraticCurveTo(SHELL_X, by + 3.4 + off, bx - 1, by + off);
  };
  s.strokes(SEAM, 2, (c) => lines(c, 0));
  s.fade(s.d1 * 0.45, () => s.strokes(HORN_LIGHT, 0.8, (c) => lines(c, 1.3)));
  // The small plates of its rim: twice as many, and they go round as well.
  s.fade(0.5 + 0.5 * s.d1, () =>
    s.strokes(SEAM, 1.3, (c) => {
      for (let i = 0; i < 16; i++) {
        let turn = ((i / 16 + spun) % 1) * TAU;
        if (turn > Math.PI) turn -= TAU;
        if (Math.abs(turn) > Math.PI / 2 - 0.12) continue;
        const [x, y] = onShell(turn, 0.93);
        c.moveTo(x, y + 1.6);
        c.lineTo(x + 1.6 * Math.sin(turn), SHELL_RIM - 0.8);
      }
    }),
  );
}

/** One of its legs, hanging from under its shell: `far` for the two on its other side; drawn in when it is. */
function tortoiseLeg(s: Stage, C: Palette, far: boolean): void {
  const { ctx } = s;
  // Drawn in, there is nothing of it to see.
  const out = 1 - tucked(s);
  if (out < 0.04) return;
  ctx.scale(1, out);
  s.fill(TORTOISE_LEG, far ? SKIN_DARK : s.down2("tortoise/leg", -2, 17, C.wing, C.wingTip));
  if (far) return;
  s.solid("tortoise/leg", -1, 7, 11, C.shadow, 0.6, 0.3);
  s.fade(s.d1, () => {
    // Scales, and three claws.
    s.strokes(SKIN_DARK, 0.9, (c) => {
      for (const y of [3, 8]) {
        c.moveTo(-5.4, y);
        c.quadraticCurveTo(-0.6, y + 2.2, 4.6, y);
      }
    });
    for (const x of [-4.6, -1, 2.6]) s.dot(x, 16.6, 1.5, 1.3, C.claw);
  });
}

export const tortoise: Character = {
  colors: {
    ...COMMON,
    headTop: "#D2B874", headBottom: "#B89C5A", bodyTop: "#9A9044", bodyBottom: "#5E5F2C",
    belly: "#D9C27E", bellyMark: "#A8925A", wing: SKIN, wingTip: "#A38E56", wingEdge: "#E4D29A",
    shadow: "#2E3A1C", line: "#3A3018", lid: "#BFA868", irisRim: "#231C0E", iris: "#7A9A3A", pupil: "#12100A",
    beak: "#3A3018", beakDark: "#231C0E", nose: "#3A3018", mouth: "#4A2618", feet: SKIN, crease: SKIN_DARK,
    claw: "#4A3C22", mark: SEAM, light: HORN_LIGHT, inner: "#2A2A16",
  },
  head: TORTOISE_HEAD,
  body: SHELL,
  eye: { x: 5.6, y: -2.4, r: 4.1, tall: 1.04 },
  shoulder: { x: 20, y: 30.6 },
  bust: [13.4, -12.4, 11.4],
  signs: { bang: [54, -22], question: [-48, -36], z: [50, -16], dots: [52, -22], drop: [55, -9], voice: [56, -9], badge: -50, ring: 48 },
  // On its small head; a bow goes on its neck.
  wears: {
    hat: { y: -9, size: 0.42, sag: 1 }, party: { x: 0, size: 0.46 }, crown: { x: 0, size: 0.42 }, flower: { x: 9.6, y: -11.6, size: 0.4 }, bow: { x: -6.6, y: -11.4, size: 0.4, tilt: -0.3 },
    arms: 11,
  },
  // And so does what it wears round it: under its chin, and put away while its head is in.
  throat: (s) => {
    const [x, y, k] = tortoiseHead(s);
    return [x - 1, y + 8.6 * k, 0.5 * k * (1 - clamp(2 * tucked(s), 0, 1))];
  },
  limbsInFront: false,
  fluff: 0,
  neck: 0,
  hasTail: true,
  // Horn does not give: what a landing does to it is taken by its legs.
  stiff: 0.8,
  gait: { stride: 0.52, hold: 0.62, up: 4.4, bob: 0.5 },
  // Something stirs beside it: its neck goes up for a long look, long before the rest of it does anything.
  heeds: "crane",
  // In, it lies on the ground: its shell comes down as far as its legs were long.
  floats: (s) => -(48 - SHELL_RIM) * tucked(s),
  // Its umbrella stands under the rim of its shell, held by a forefoot; and stands where it stood when the shell comes down.
  grip: (s) => [24, 33.4 - (48 - SHELL_RIM) * tucked(s)],
  limbsAt: () => [SHELL_X + 2, 0, 1],
  tail(s, C) {
    const { ctx } = s;
    const inn = tucked(s);
    // Its two far legs, a step behind the near ones; its neck, from under the front of its shell; and a small pointed tail.
    for (const [x, after] of [[-20 + SHELL_X + 9, 0], [20 + SHELL_X + 9, 0.5]] as const) {
      const step = s.footfall(x, after);
      ctx.save();
      ctx.translate(x + step.x, 30.6 + step.y - 1.4);
      tortoiseLeg(s, C, true);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(-46, 27);
    ctx.rotate(0.5 + 1.2 * s.wag);
    ctx.scale(1 - 0.7 * inn, 1);
    ctx.beginPath();
    ctx.moveTo(2, -3);
    ctx.quadraticCurveTo(-6, -1.6, -10.6, 2.4);
    ctx.quadraticCurveTo(-4, 3.4, 2, 3);
    ctx.closePath();
    ctx.fillStyle = SKIN_DARK;
    ctx.fill();
    ctx.restore();
    if (s.alone) return;
    const [hx, hy, k] = tortoiseHead(s);
    // The neck: wrinkled, and as long as it has to be.
    const [bx, by] = [22, 24];
    const [tx, ty] = [hx - 3.4 * k, hy + 6.6 * k];
    const bow = 5 + 0.1 * Math.hypot(tx - bx, ty - by);
    ctx.beginPath();
    ctx.moveTo(bx - 5.4, by - 3.4);
    ctx.quadraticCurveTo((bx + tx) / 2 - 2.4, (by + ty) / 2 - bow * 0.2, tx - 4.4 * k, ty - 2.6 * k);
    ctx.lineTo(tx + 4.6 * k, ty + 2.4 * k);
    ctx.quadraticCurveTo((bx + tx) / 2 + 7, (by + ty) / 2 + bow, bx + 3.6, by + 6);
    ctx.closePath();
    ctx.fillStyle = s.down2("tortoise/neck", -20, 30, C.headBottom, SKIN_DARK);
    ctx.fill();
    s.fade(s.d1 * (1 - inn), () =>
      s.strokes(SKIN_DARK, 0.9, (c) => {
        for (const u of [0.3, 0.52, 0.74]) {
          const [x, y] = [lerp(bx, tx, u), lerp(by, ty, u) + bow * 0.4 * Math.sin(Math.PI * u)];
          c.moveTo(x - 3.6, y - 2.2);
          c.quadraticCurveTo(x + 1.6, y + 0.6, x + 4.4, y + 3.4);
        }
      }),
    );
  },
  torso(s) {
    // What a trick does with its shell (`Moves.other`): round about itself, a turn for each.
    plates(s, s.other);
    // Its edge, for a ground as dark as it is; and the dry light on its crown.
    s.fade(s.d1 * 0.6, () => s.strokes("#FFF4C8", 1.4, (c) => {
      const [x0, y0] = onShell(-0.9, 0.3);
      const [x1, y1] = onShell(-0.5, 0.12);
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + 4, y1 - 1, x1, y1);
    }));
    // At night: a short candle on its crown, and its light on the shell.
    const lit = s.night * (1 - smooth(s.asleep)) * (1 - clamp(Math.abs(s.other) * 4, 0, 1));
    if (lit > 0.02) {
      const { ctx } = s;
      s.fade(lit, () => {
        const [x, y] = [SHELL_X, SHELL_TOP + 0.6];
        s.fade(0.55 * s.d1, () => {
          ctx.save();
          ctx.translate(x, y - 8);
          s.dot(0, 0, 22, 22, s.grad("tortoise/glow", (c) => {
            const g = c.createRadialGradient(0, 0, 0, 0, 0, 22);
            g.addColorStop(0, "#FFD27AB0");
            g.addColorStop(0.5, "#FFB84A38");
            g.addColorStop(1, "#FFB84A00");
            return g;
          }));
          ctx.restore();
        });
        s.dot(x, y + 0.4, 6, 1.9, "#E9E2CC");
        ctx.beginPath();
        ctx.rect(x - 3.2, y - 6.4, 6.4, 6.6);
        ctx.fillStyle = s.down2("tortoise/candle", y - 7, y, "#FFF8E4", "#D9CFAE");
        ctx.fill();
        s.strokes("#5A4A2A", 0.9, (c) => {
          c.moveTo(x, y - 6.4);
          c.lineTo(x + 0.3, y - 8.6);
        });
        // The flame leans back when it walks, and with whatever moves the shell.
        ctx.save();
        ctx.translate(x + 0.3, y - 8.4);
        ctx.rotate(-0.5 * s.pace - 0.6 * s.lag + (s.still ? 0 : 0.05 * s.breath));
        ctx.beginPath();
        ctx.moveTo(0, 1.4);
        ctx.quadraticCurveTo(-3.6, -2, 0, -9);
        ctx.quadraticCurveTo(3.6, -2, 0, 1.4);
        ctx.fillStyle = s.down2("tortoise/flame", -9, 1.4, "#FFF3B0", "#FF9A2E");
        ctx.fill();
        s.dot(0, -1.6, 1.2, 2.2, "#FFFDF0");
        ctx.restore();
      });
    }
  },
  limb(s, C, _raise, side) {
    // Its near legs: each takes its step, a planted one at a time, the far one of the other end with it.
    const { ctx } = s;
    const step = s.footfall(side * 20 + SHELL_X + 2, side < 0 ? 0.5 : 0);
    ctx.rotate(-0.12);
    ctx.translate(side < 0 ? step.x : -step.x, step.y);
    tortoiseLeg(s, C, false);
  },
  behind(s) {
    const [x, y, k] = tortoiseHead(s);
    s.ctx.translate(x, y);
    s.ctx.scale(k, k);
  },
  face(s, C) {
    // Darker over its crown, and a wrinkle under each eye.
    s.fade(0.3, () => s.dot(s.at(0), -9.6 + s.py, 9, 4.4, SKIN_DARK));
    s.fade(s.d1 * s.d2 * 0.7, () =>
      s.strokes(C.crease, 0.7, (c) => {
        for (const side of [-1, 1]) {
          const x = s.at(side * 5.6);
          c.moveTo(x - 3, 3 + s.py);
          c.quadraticCurveTo(x, 4.6 + s.py, x + 3, 3 + s.py);
        }
      }),
    );
  },
  out: 3,
  muzzle(s, C) {
    // A horny beak: a wide, dry line, and two small nostrils over it.
    const y = 6;
    const o = s.mouth;
    s.fade(s.d1, () => {
      for (const k of [-1, 1]) s.dot(k * 1.6, y - 3.6, 0.7, 0.5, C.nose);
    });
    if (o > 0.02) {
      s.dot(0, y + 0.8 * o, 4.4 + 0.6 * o, 0.8 + 2.4 * o, C.mouth);
      return;
    }
    const curl = 1.4 + 1.3 * s.happy - 2.8 * Math.min(1, Math.max(0, -s.slant)) - 1.6 * Math.max(0, s.slant);
    s.strokes(C.line, 1.2, (c) => {
      c.moveTo(-5.6, y - 0.8);
      c.quadraticCurveTo(0, y - 0.8 + curl, 5.6, y - 0.8);
    });
  },
  cap(s, C) {
    // The front of its shell lies over whatever is drawn in under it.
    const inn = tucked(s);
    if (inn < 0.04 || s.alone) return;
    const { ctx } = s;
    const [x, y, k] = tortoiseHead(s);
    ctx.save();
    // Back in the frame of its body: the shell does not nod with the head that is inside it.
    ctx.scale(1 / k, 1 / k);
    ctx.translate(-x, -y);
    ctx.translate(0, NECK_Y);
    ctx.rotate(-s.roll);
    ctx.translate(0, -NECK_Y - s.headDy);
    // No further than the shell itself goes.
    SHELL.path(ctx);
    ctx.clip();
    s.fill(SHELL_LIP, s.down2("body", SHELL.top, 48, C.bodyTop, C.bodyBottom));
    s.model("body", 0, 20, 34, C.shadow, 0.8, 0.4);
    ctx.save();
    s.path(SHELL_LIP);
    ctx.clip();
    plates(s, s.other);
    ctx.restore();
    // The dark it has gone into.
    s.fade(0.5 * inn, () => s.strokes("#1E2410", 1.6, (c) => {
      c.moveTo(10, 13);
      c.lineTo(8, SHELL_RIM);
    }));
    ctx.restore();
  },
  nape: () => {},
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // In the session's colour: the edge of its shell, all the way along.
    s.strokes(accent, Math.max(3, 1.5 * s.px), (c) => {
      c.moveTo(-45.6, SHELL_RIM - 1.6);
      c.lineTo(32.6, SHELL_RIM - 1.6);
    });
  },
};

// ── The squirrel ────────────────────────────────────────────────────────────
// A red squirrel: a tail as large as the rest of it, standing in an S over its back with a pale edge, tufted ears,
// and its hands held before it. It is still, then does three things at once, and is still again. Its tail is a
// second face: a hook when it wonders, bristling when it is alarmed, a blanket when it sleeps. What it carries it
// carries in its cheeks.

const SQUIRREL_HEAD = new Outline(sym([0, -38], [10, -37.6], [21, -33], [28.6, -23], [29.8, -11], [25, 0.6], [15.6, 8], [6, 10.6], [0, 11]));
const SQUIRREL_BODY = new Outline(sym([0, -8], [10.6, -6.6], [18.6, 4], [22.8, 19], [22.4, 36], [15.8, 48], [7, 50.6], [0, 51]));
const SQUIRREL_EAR = shape([-6.6, 6], [-8, -4], [-3.6, -17, 1], [3, -13], [7.4, -3], [6.6, 6]);
const SQUIRREL_EAR_IN = shape([-3.6, 4], [-4.6, -3], [-2.4, -11, 1], [2, -7.6], [4, -1], [3.4, 4]);
/** The cream of its chin and cheeks, and of its breast and belly. */
const SQUIRREL_MASK = sym([0, -6], [4.6, -4], [10.6, -1], [18.6, 1], [21.4, 5.6], [15, 9.8], [6, 11], [0, 11.2]);
const SQUIRREL_SNOUT = sym([0, -3], [5, -2.4], [8.4, 1.4], [7, 5.6], [3.2, 8], [0, 8.4]);
const SQUIRREL_BIB = sym([0, -3], [9.6, -1], [13.6, 9], [14.6, 22], [11, 36], [5, 44.6], [0, 46]);

/** How full its cheeks are (`Moves.own`). */
const cheeks = (s: Stage): number => clamp(s.own, 0, 1);

/** The two sides of its tail, as it was last laid out: the side by its body, and the outer one. */
const TAIL_IN = new Float32Array(2 * 41);
const TAIL_OUT = new Float32Array(2 * 41);

/**
 * Its tail: narrow where it grows, by the ground; up beside its back, as wide as the rest of it at half its height;
 * and curled outward at the top, its bushy tip free in the air beside its ears. The tip curls the more the less it
 * knows what to think, and all of it is thicker when it is alarmed. `edge`: how much wider the outer side is drawn,
 * for the pale edge it has there.
 */
function squirrelTail(s: Stage, edge: number): void {
  const wonders = clamp(Math.max(s.question, 0.8 * s.thinking, 0.6 * s.error), 0, 1);
  const bristles = 1 + 0.2 * clamp(Math.max(s.danger, s.scare, s.puff), 0, 1);
  // It comes after the body, and its tip after the rest of it.
  const swing = 0.5 * s.wag + (s.still ? 0 : 0.5 * s.quiver);
  const tired = clamp((0.36 - s.vigor) / 0.26, 0, 1);
  const n = 40;
  const long = 102;
  let a = -Math.PI / 2 + 0.9 + 0.1 * swing;
  let [x, y] = [16, 47];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    // Round at its tip, and bushiest just before it.
    const round = u > 0.88 ? Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2)) : 1;
    const half = (3 + 9.4 * smooth(u / 0.46) - 2.6 * smooth((u - 0.5) / 0.4)) * bristles * round;
    const [nx, ny] = [-Math.sin(a), Math.cos(a)];
    TAIL_OUT[2 * i] = x + nx * (half + edge * Math.min(1, 3 * u) * round);
    TAIL_OUT[2 * i + 1] = y + ny * (half + edge * Math.min(1, 3 * u) * round);
    TAIL_IN[2 * i] = x - nx * half;
    TAIL_IN[2 * i + 1] = y - ny * half;
    const bend = u < 0.34 ? -2.3 + 0.5 * tired : u < 0.7 ? 0.2 * tired : 6.4 + 2.6 * wonders + 1.2 * tired;
    a += (bend + 1.6 * swing * u) / n;
    x += (Math.cos(a) * long) / n;
    y += (Math.sin(a) * long) / n;
  }
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(TAIL_IN[0], TAIL_IN[1]);
  for (let i = 1; i <= n; i++) ctx.lineTo(TAIL_IN[2 * i], TAIL_IN[2 * i + 1]);
  for (let i = n; i >= 0; i--) ctx.lineTo(TAIL_OUT[2 * i], TAIL_OUT[2 * i + 1]);
  ctx.closePath();
}

export const squirrel: Character = {
  colors: {
    ...COMMON,
    headTop: "#C4562A", headBottom: "#E0783C", bodyTop: "#BC5026", bodyBottom: "#DA7238",
    belly: "#FFF1DC", bellyMark: "#EAD2B2", wing: "#B84C24", wingTip: "#D86E36", wingEdge: "#F4A268",
    shadow: "#4A1420", line: "#2E140C", lid: "#C45C2E", irisRim: "#1E0E08", iris: "#7A4418", pupil: "#0E0704",
    beak: "#2E140C", beakDark: "#1E0E08", nose: "#6A2E26", mouth: "#4A1A18", feet: "#7A3520", crease: "#4E2014",
    mark: "#8E3416", light: "#FFF4E2", inner: "#F2B79A",
  },
  head: SQUIRREL_HEAD,
  body: SQUIRREL_BODY,
  eye: { x: 12.6, y: -13.6, r: 8.5, tall: 1.06, tilt: 0.06 },
  shoulder: { x: 16.4, y: 7 },
  bust: [36, -62, 12],
  signs: { bang: [56, -64], z: [50, -58], dots: [51, -60], drop: [34, -32], voice: [50, -14], badge: -58 },
  wears: { flower: { x: 27, y: -34 } },
  neckwear(s, _C, accent, y) {
    if (accent === null) return;
    // In the session's colour: a band at its neck.
    s.strokes(accent, Math.max(4.2, 1.9 * s.px), (c) => {
      c.moveTo(-13.6, y - 1.6);
      c.quadraticCurveTo(0, y + 3.4, 13.6, y - 1.6);
    });
  },
  limbsInFront: true,
  hasTail: true,
  gait: { stride: 0.36, hold: 0.46, up: 7.4, bob: 5.6, leaps: true },
  // Still, then three things at once, then still again; and a flick of its tail for whatever stirs beside it.
  bursts: true,
  heeds: "flicks",
  tailOut: 0.12,
  tail(s, C) {
    const { ctx } = s;
    // Asleep it has it over itself: what stands behind it goes, and comes again when it wakes.
    const stands = 1 - smooth(s.asleep);
    if (stands < 0.02) return;
    s.fade(stands, () => {
      squirrelTail(s, 2.8);
      ctx.fillStyle = C.light;
      ctx.fill();
      squirrelTail(s, 0);
      ctx.fillStyle = s.grad("squirrel/tail", (c) => {
        const g = c.createLinearGradient(14, 46, 56, -36);
        g.addColorStop(0, C.wing);
        g.addColorStop(0.5, C.headBottom);
        g.addColorStop(1, "#F0975A");
        return g;
      });
      ctx.fill();
      s.solid("squirrel/tail", 40, 0, 44, C.shadow, 0.5, 0.25);
      // Long loose hair, lit from behind, along its outer side.
      s.fade(s.d1 * s.d2 * 0.7, () =>
        s.strokes(C.wingEdge, 0.9, (c) => {
          for (let i = 8; i < 37; i += 4) {
            const [x, y] = [TAIL_OUT[2 * i], TAIL_OUT[2 * i + 1]];
            const [dx, dy] = [TAIL_OUT[2 * i + 2] - x, TAIL_OUT[2 * i + 3] - y];
            const far = 1.4 / Math.max(0.5, Math.hypot(dx, dy));
            c.moveTo(x + 3.4 * far * dy, y - 3.4 * far * dx);
            c.lineTo(x + 2 * far * dy + 2.6 * far * dx, y - 2 * far * dx + 2.6 * far * dy);
          }
        }),
      );
    });
  },
  torso(s, C) {
    s.fill(SQUIRREL_BIB, s.down2("squirrel/bib", -2, 46, C.belly, C.bellyMark));
    s.model("bib", 0, 20, 20, C.shadow, 0.3, 0);
    paws(s, C, 10.4, 1.16);
  },
  limb(s, C, raise) {
    // Its hands are before its breast when there is nothing for them to do.
    const rests = (1 - Math.min(1, 2 * raise)) * (1 - s.pointing);
    s.ctx.rotate(-0.4 * rests);
    s.ctx.scale(0.84, 0.8);
    arm(s, C);
  },
  behind(s, C, head) {
    for (const side of [-1, 1]) {
      const long = 1 + 0.12 * s.up - 0.16 * s.down;
      ear(s, head, side, 0.6, 5, 0.14 - 0.2 * s.up + 0.8 * s.down, scaled(SQUIRREL_EAR, long), s.down2("squirrel/ear", -17, 6, C.mark, C.headTop), scaled(SQUIRREL_EAR_IN, long), C.inner, () =>
        // The tufts that stand on them.
        s.strokes(C.mark, 1.5, (c) => {
          for (const [dx, far] of [[-2.6, 8], [-0.4, 10.4], [2, 8.4]] as const) {
            c.moveTo(-3.2 + 0.3 * dx, -15.6 * long);
            c.quadraticCurveTo(-3.6 + dx, (-15.6 - 0.6 * far) * long, -3.2 + 1.5 * dx, (-15.6 - far) * long);
          }
        }),
      );
    }
  },
  face(s, C) {
    s.mark(SQUIRREL_MASK, C.light);
    // A pale ring round each eye; and its cheeks, as full as what it has in them.
    const full = cheeks(s);
    for (const side of [-1, 1]) {
      const f = s.facing(side * 12.6);
      if (f <= 0.1) continue;
      s.fade(s.d1 * 0.8, () => s.dot(s.at(side * 12.6), -13.8 + s.py, 11.4 * f, 12, s.grad("squirrel/ring", (c) => {
        const g = c.createRadialGradient(0, 0, 7.4, 0, 0, 12);
        g.addColorStop(0, `${C.light}d0`);
        g.addColorStop(1, `${C.light}00`);
        return g;
      })));
      if (full > 0.02) s.dot(s.at(side * 14.4), 4 + s.py, (5 + 6.4 * full) * f, 4.6 + 4.4 * full, C.light);
    }
  },
  out: 9,
  muzzle(s, C) {
    s.fade(s.d1 * 0.14, () => s.dot(0, 3.4, 9.6, 6.6, C.shadow));
    s.fill(SQUIRREL_SNOUT, C.light);
    s.model("snout", 0, 1, 9, C.shadow, 0.45, 0.5);
    mouth(s, C, 5.4, 3.4);
    s.dot(0, -1, 2.7, 1.9, C.nose);
    s.fade(s.d1 * 0.7, () => s.dot(-0.9, -1.7, 0.9, 0.5, "#FFFFFF", -0.3));
  },
  front(s, C) {
    whiskers(s, C.line, 9.4, 3.4, 11);
  },
  rim(s, C) {
    // Asleep: its tail round it like a blanket, from behind its back across its breast.
    const over = smooth(s.asleep);
    if (over < 0.02) return;
    const { ctx } = s;
    s.fade(over, () => {
      for (const [wide, out, fill] of [[21, 2.6, C.light], [19, 0, s.down2("squirrel/blanket", 8, 50, "#EE9456", C.wing)]] as const) {
        s.taper(27 + out, 47 - out, 74, -Math.PI / 2 + 0.3, wide, 0.7 * wide, (u) => -2.2 - 2.6 * u);
        ctx.fillStyle = fill;
        ctx.fill();
      }
      s.solid("squirrel/blanket", 0, 26, 34, C.shadow, 0.45, 0.2);
    });
  },
};

// ── The phoenix ─────────────────────────────────────────────────────────────
// The Zümrüdüanka of the old tales, small: a body like a drop, a crest of three plumes swept back, three long tail
// plumes that curl to one side like ribbons, and emerald eyes. It is made of light, not of flame: it glows from
// within, brightest at its edges, as bright as it is fresh. It does not stand, it settles on its own warmth. Its
// sleep is burning down: an egg of ash with one seam of ember in it, out of which it comes brighter than it went in.

const PHOENIX_HEAD = new Outline(sym([0, -38], [10, -37], [20, -32], [26, -22], [26.6, -11], [21, -1], [12, 5.6], [5, 8], [0, 8.4]));
const PHOENIX_BODY = new Outline(sym([0, -6], [9, -5], [17, 3], [21.6, 16], [20, 31], [13, 42], [5, 46.6], [0, 47]));
const PHOENIX_BEAK = sym([0, -3.6], [3.8, -2.8], [4.6, 0.6], [1.8, 4.8], [0, 6.6]);
const PHOENIX_BREAST = sym([0, 2], [8, 4], [12, 14], [10.6, 28], [5, 38], [0, 40]);
const PHOENIX_EGG = sym([0, -15], [12, -13.4], [22.6, -3], [29, 14], [28, 32], [19, 45], [8, 49.4], [0, 50]);
const [EMBER, FLAME, GOLD_LIGHT, ASH] = ["#B3122A", "#F26A1C", "#FFD45A", "#8C8A92"] as const;

/** How bright it is, 0 dull coals to about 1.4: as fresh as it is, lower after something went wrong, more under a hand, in a joy, and as it comes out of its egg. */
function bright(s: Stage): number {
  const fresh = 0.3 + 0.7 * smooth((s.vigor - 0.12) / 0.7);
  const wakes = Math.sin(Math.PI * clamp(s.asleep, 0, 1));
  return clamp(fresh * (1 - 0.5 * s.error) + 0.3 * s.pet + 0.35 * s.joy + 0.3 * s.happy + 0.5 * wakes + 0.55 * s.own + 0.3 * s.scare, 0.12, 1.4);
}

/** How much of an egg it is, 0..1: asleep, or burnt down by a trick (`Moves.other` above nought). */
const burnt = (s: Stage): number => (s.alone ? 0 : clamp(Math.max(smooth(s.asleep), s.other), 0, 1));
/** Its tips in other colours for a breath (`Moves.other` below nought). */
const strange = (s: Stage): number => clamp(-s.other, 0, 1);

/** One long plume: a ribbon from x, y that sets out one way and curls; its light runs along its edge. */
function ribbon(s: Stage, x: number, y: number, long: number, way: number, wide: number, curl: number, id: string, eyed = false): void {
  const { ctx } = s;
  const lit = bright(s);
  const wave = (u: number): number => curl * (0.4 + 1.5 * u) + 1.4 * s.lag * u + 0.9 * s.wag * u;
  s.taper(x, y, long, way, wide, 0.5 * wide, wave);
  ctx.fillStyle = s.grad(`phoenix/ribbon/${id}`, (c) => {
    const g = c.createLinearGradient(x, y, x + long * 0.8 * Math.cos(way + curl), y + long * 0.8 * Math.sin(way + curl));
    g.addColorStop(0, EMBER);
    g.addColorStop(0.5, FLAME);
    g.addColorStop(1, "#FFB23A");
    return g;
  });
  ctx.fill();
  // Other colours at its tip, for a breath.
  const odd = strange(s);
  if (odd > 0.02) s.fade(0.85 * odd, () => {
    ctx.fillStyle = s.grad(`phoenix/odd/${id}`, (c) => {
      const g = c.createLinearGradient(x, y, x + long * 0.8 * Math.cos(way + curl), y + long * 0.8 * Math.sin(way + curl));
      g.addColorStop(0.2, "#1FB8A000");
      g.addColorStop(1, "#3BE0C8ff");
      return g;
    });
    ctx.fill();
  });
  // Dull when it is worn out.
  if (lit < 0.95) s.fade(0.5 * (1 - lit), () => {
    ctx.fillStyle = "#2A0810";
    ctx.fill();
  });
  s.fade(Math.min(1, 0.25 + 0.75 * lit) * (0.5 + 0.5 * s.d1), () => {
    s.taper(x, y, long - 2, way, 0.3 * wide, 0.8, wave);
    ctx.fillStyle = GOLD_LIGHT;
    ctx.fill();
  });
  if (!eyed || long < 12) return;
  // At its end a drop of gold with an emerald in it, as the tales have it.
  const { spine } = s;
  const [ex, ey] = [spine[32], spine[33]];
  const turn = Math.atan2(ey - spine[29], ex - spine[28]);
  const big = Math.min(1, long / 30);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(turn);
  s.dot(1, 0, 0.74 * wide * big, 0.52 * wide * big, FLAME);
  s.dot(1.4, 0, 0.52 * wide * big, 0.34 * wide * big, GOLD_LIGHT);
  s.fade(0.35 + 0.65 * Math.min(1, lit), () => s.dot(2, 0, 0.24 * wide * big, 0.18 * wide * big, strange(s) > 0.3 ? "#FF5A8A" : "#17B89A"));
  if (lit < 0.95) s.fade(0.4 * (1 - lit), () => s.dot(1, 0, 0.74 * wide * big, 0.52 * wide * big, "#2A0810"));
  ctx.restore();
}

export const phoenix: Character = {
  colors: {
    ...COMMON,
    irisAmber: "#FFE9A8",
    headTop: "#D22A22", headBottom: "#F5781E", bodyTop: "#C01E26", bodyBottom: "#EE6A1C",
    belly: "#FFC84A", bellyMark: "#F59A2A", wing: "#B81428", wingTip: "#F0641C", wingEdge: GOLD_LIGHT,
    shadow: "#5A0618", line: "#3A0A10", lid: "#D8401E", irisRim: "#2A0A0E", iris: "#17B89A", pupil: "#04201C",
    beak: "#FFD45A", beakDark: "#C9861A", nose: "#C9861A", mouth: "#5A1208", feet: "#E9A63A", crease: "#B0701A",
    claw: "#8A4A10", mark: EMBER, light: GOLD_LIGHT, inner: "#FF9A3A",
  },
  head: PHOENIX_HEAD,
  body: PHOENIX_BODY,
  eye: { x: 11, y: -14.4, r: 7.9, tall: 1.05, tilt: 0.12 },
  shoulder: { x: 17.6, y: 6 },
  bust: [36, -60, 10],
  signs: { bang: [44, -50], question: [-44, -46], z: [34, -52], dots: [38, -56], drop: [36, -30], voice: [40, -16], badge: -62 },
  wears: { hat: { y: -35.6, size: 0.78 }, flower: { x: 24, y: -33 } },
  fluff: 0.6,
  hasTail: true,
  light: 1.5,
  // Something stirs beside it: it brightens.
  heeds: "glow",
  // It settles on its own warmth: down a little as it breathes out, up again as it breathes in.
  floats: (s) => (4.4 + 1.8 * s.breath) * (1 - burnt(s)) * (1 - 0.6 * clamp((0.36 - s.vigor) / 0.26, 0, 1)),
  under(s) {
    // The warm light it lies in: wider and stronger the brighter it is. Not where it has been lifted from.
    const lit = bright(s) * (1 - s.aloft) * (1 - 0.7 * burnt(s));
    if (lit < 0.03 || s.d1 <= 0.01) return;
    const { ctx } = s;
    s.fade(Math.min(1, 0.55 * lit) * s.d1, () => {
      ctx.save();
      ctx.translate(s.aside, 49);
      ctx.scale(1, 0.2);
      s.dot(0, 0, 44, 44, s.grad("phoenix/pool", (c) => {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 44);
        g.addColorStop(0, "#FFC060e0");
        g.addColorStop(0.5, "#FF8A2A70");
        g.addColorStop(1, "#FF6A1A00");
        return g;
      }));
      ctx.restore();
    });
  },
  tail(s) {
    // Three long plumes that curl to its right, one over the other; burnt down, there is none of them.
    const out = 1 - burnt(s);
    if (out < 0.04) return;
    // The light it stands in when it is at its brightest.
    const halo = clamp(bright(s) - 0.9, 0, 0.5) * out * s.d1;
    if (halo > 0.02) s.fade(1.2 * halo, () => s.dot(0, 6, 58, 58, s.grad("phoenix/halo", (c) => {
      const g = c.createRadialGradient(0, 6, 14, 0, 6, 58);
      g.addColorStop(0, "#FFD45Ac0");
      g.addColorStop(0.5, "#FF9A3A50");
      g.addColorStop(1, "#FF7A1A00");
      return g;
    })));
    const sway = s.still ? 0 : 0.05 * s.breath;
    ribbon(s, 8, 36, 62 * out, -0.1 + sway, 11, -1.7, "a", true);
    ribbon(s, 9, 39, 50 * out, 0.2 + sway, 10.4, -1.3, "b", true);
    ribbon(s, 7, 41, 38 * out, 0.56 + sway, 9.6, -0.9, "c", true);
  },
  torso(s, C) {
    const { ctx } = s;
    const lit = bright(s);
    s.fill(PHOENIX_BREAST, s.down2("phoenix/breast", 2, 40, C.belly, C.bellyMark));
    s.fade(s.d1 * s.d2 * 0.7, () => feathers(s, "#FFE9A8", [[12, 2, 7], [19, 3, 6.4], [26, 2, 7]]));
    // It glows from within; and where a hand has been it is warm for a while.
    s.fade(0.5 * lit * s.d1, () => s.dot(0, 22, 15, 19, s.grad("phoenix/core", (c) => {
      const g = c.createRadialGradient(0, 22, 0, 0, 22, 19);
      g.addColorStop(0, "#FFF3C0ff");
      g.addColorStop(1, "#FFD45A00");
      return g;
    })));
    if (lit < 0.95) s.fade(0.45 * (1 - lit), () => {
      PHOENIX_BODY.path(ctx);
      ctx.fillStyle = "#2A0810";
      ctx.fill();
    });
    if (s.pet > 0.02) s.fade(0.6 * s.pet * s.d1, () => {
      ctx.save();
      ctx.translate(14 * s.petAt, 14);
      s.dot(0, 0, 13, 13, s.grad("phoenix/warm", (c) => {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 13);
        g.addColorStop(0, "#FFF6D0e0");
        g.addColorStop(1, "#FFD45A00");
        return g;
      }));
      ctx.restore();
    });
    // The edge of it is where it is brightest.
    s.fade(Math.min(1, 0.2 + 0.7 * lit), () => {
      PHOENIX_BODY.path(ctx);
      ctx.strokeStyle = GOLD_LIGHT;
      ctx.lineWidth = Math.max(1.3, 0.45 * s.px);
      ctx.stroke();
    });
    s.fade(1 - burnt(s), () => talons(s, C, 7, false));
  },
  limb(s, C) {
    // Burnt down, it has them in: and they are in before the egg has closed over them.
    const out = 1 - smooth(1.7 * burnt(s));
    if (out < 0.03) return;
    s.fade(out, () => wing(s, C));
    const lit = bright(s);
    if (lit < 0.95) s.fade(0.4 * (1 - lit) * out, () => s.dot(-3, 14, 9.6, 17, "#2A0810"));
  },
  behind(s, C, head) {
    const { ctx } = s;
    const egg = burnt(s);
    // Burnt down, its head is drawn in and down.
    if (egg > 0.01) {
      ctx.translate(0, 24 * egg);
      ctx.scale(1 - 0.22 * egg, 1 - 0.22 * egg);
    }
    // Its crest: three plumes swept back, which come after its head.
    const up = 1 + 0.14 * s.up - 0.2 * s.down;
    for (const [phi, long, way, curl, id] of [[-0.16, 25, -1.9, 1.5, "d"], [0.1, 30, -1.66, 1.7, "e"], [0.36, 24, -1.34, 1.8, "f"]] as const) {
      onCrown(s, head, 1, phi, 4, () => ribbon(s, 0, 0, long * up * (1 - egg), way + 0.5 * s.twitch(1) + 0.4 * s.quiver, 6.4, curl, id));
    }
    void C;
  },
  skin(s, C) {
    const { ctx } = s;
    const lit = bright(s);
    ctx.fillStyle = s.down2("phoenix/head", -38, 8.4, C.headTop, C.headBottom);
    ctx.fill();
    s.solid("phoenix/head", 0, -15, 34, C.shadow, 0.7, 0.8);
    if (lit < 0.95) s.fade(0.45 * (1 - lit), () => {
      PHOENIX_HEAD.path(ctx);
      ctx.fillStyle = "#2A0810";
      ctx.fill();
    });
    PHOENIX_HEAD.path(ctx);
  },
  face(s, C) {
    // Gold round its eyes and down its cheeks: the light comes through there.
    const lit = bright(s);
    s.fade(Math.min(1, 0.35 + 0.6 * lit), () => {
      for (const side of [-1, 1]) {
        const f = s.facing(side * 11);
        if (f > 0.1) s.dot(s.at(side * 11), -12 + s.py, 11.6 * f, 12.6, s.grad("phoenix/cheek", (c) => {
          const g = c.createRadialGradient(0, 0, 6, 0, 0, 12.6);
          g.addColorStop(0, `${C.belly}e8`);
          g.addColorStop(1, `${C.belly}00`);
          return g;
        }));
      }
    });
  },
  out: 6,
  muzzle(s, C) {
    s.ctx.translate(0, -1.6);
    beak(s, C, PHOENIX_BEAK);
  },
  cap(s, _C, head) {
    const { ctx } = s;
    s.fade(Math.min(1, 0.2 + 0.7 * bright(s)), () => {
      head.path(ctx);
      ctx.strokeStyle = GOLD_LIGHT;
      ctx.lineWidth = Math.max(1.3, 0.45 * s.px);
      ctx.stroke();
    });
  },
  rim(s, _C, accent) {
    // Burnt down: an egg of ash, with one seam of ember in it. As it wakes the seam opens, and it is brighter than it went in.
    const egg = burnt(s);
    const { ctx } = s;
    if (egg > 0.02) {
      s.fade(smooth(egg * 1.25), () => {
        s.fill(PHOENIX_EGG, s.grad("phoenix/egg", (c) => {
          const g = c.createRadialGradient(-8, 6, 2, 0, 18, 40);
          g.addColorStop(0, "#C9C6CC");
          g.addColorStop(0.6, ASH);
          g.addColorStop(1, "#56525E");
          return g;
        }));
        s.fade(0.6 + 0.4 * s.d1, () => {
          s.path(PHOENIX_EGG);
          ctx.strokeStyle = "#3E3A46";
          ctx.lineWidth = Math.max(1, 0.4 * s.px);
          ctx.stroke();
        });
        // The seam: it breathes.
        const warm = 0.75 + 0.25 * s.breath;
        const seam = (c: CanvasRenderingContext2D) => {
          c.moveTo(-17, 4);
          c.quadraticCurveTo(-9, 12, -3, 9);
          c.quadraticCurveTo(4, 5, 9, 15);
          c.quadraticCurveTo(13, 24, 20, 23);
        };
        s.fade(0.45 * warm, () => s.strokes("#FF7A1A", 5.4, seam));
        s.fade(warm, () => s.strokes("#FFD45A", 1.7, seam));
      });
    }
    if (accent !== null) {
      // In the session's colour: a ring at its neck, or round its egg.
      s.strokes(accent, Math.max(4, 1.9 * s.px), (c) => {
        c.moveTo(-13 - 13 * egg, 9 + 26 * egg);
        c.quadraticCurveTo(0, 14 + 30 * egg, 13 + 13 * egg, 9 + 26 * egg);
      });
    }
  },
};
