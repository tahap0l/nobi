// The birds: owl, hawk, eagle, canary and penguin (see cast.ts).

import { lerp } from "../core/anim";
import { roundRect } from "../core/round-rect";
import type { Character, Palette } from "./cast";
import { beak, COMMON, ear, feathers, onCrown, scaled, talons, tone, wing } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

// ── The owl ─────────────────────────────────────────────────────────────────

const OWL_HEAD = new Outline(sym([0, -42], [15, -43], [30, -39.5], [39.5, -26], [40, -9], [31, 7.5], [15, 14.5], [0, 15.5]));
const OWL_BODY = new Outline(sym([0, -14], [17, -12], [29, 2], [34.5, 20], [33, 38], [22, 50], [9, 51], [0, 51]));
const OWL_TUFT = shape([-7, 6], [-6.4, -6], [-1.6, -19.6, 1], [2, -13], [5.2, -17.4, 1], [8.4, -5], [8, 6]);
const OWL_TUFT_IN = shape([-2, 4], [-0.6, -6], [0.6, -14.4, 1], [3.8, -6], [4.6, 4]);
const OWL_DISC = sym([0, -24], [5, -34], [19, -38.6], [33.5, -31], [35.4, -14], [27, 0], [14, 4], [6, 6.6], [0, 14.4, 1]);
const OWL_RIM = sym([0, -25.6], [5, -36.4], [20, -41], [36, -32.6], [38, -14], [29, 2], [15, 6.4], [7, 9], [0, 17.4, 1]);
const OWL_BIB = sym([0, 4], [13, 8], [21.5, 22], [21, 38], [12, 49], [0, 50]);
const BEAK = sym([0, -11.8], [4.4, -10.4], [4.6, -6.6], [2.6, -1.6], [0, 3, 1]);

export const owl: Character = {
  colors: {
    ...COMMON,
    headTop: "#6A4027", headBottom: "#95603A", bodyTop: "#70452A", bodyBottom: "#A06C40",
    belly: "#E7C493", bellyMark: "#A9733F", wing: "#5A3520", wingTip: "#8A5733", wingEdge: "#B98450",
    shadow: "#2B1220", line: "#34200F", lid: "#C99E6B", irisRim: "#24130A", iris: "#F8B62D", pupil: "#130A05",
    beak: "#E9964A", beakDark: "#9A5222", nose: "#34200F", mouth: "#3A1B0C", feet: "#E39A4E", crease: "#B06E33",
    mark: "#4A2B17", light: "#F7E8CC", inner: "#402413",
  },
  head: OWL_HEAD,
  body: OWL_BODY,
  eye: { x: 14, y: -15, r: 10.8 },
  shoulder: { x: 26, y: 11 },
  bust: [41, -61],
  signs: { z: [43, -44], drop: [45, -30] },
  torso(s, C) {
    s.fade(0.6 + 0.4 * s.d1, () => s.fill(OWL_BIB, s.down2("bib", 4, 50, C.belly, tone(C.belly, -0.12))));
    s.model("bib", 0, 28, 24, C.shadow, 0.35, 0);
    s.fade(s.d1, () => feathers(s, C.bellyMark, [[19, 2, 8], [26, 3, 8], [33, 4, 8]]));
    s.fade(s.d1 * s.d2, () => feathers(s, C.bellyMark, [[40, 3, 8]]));
    talons(s, C);
  },
  limb: (s, C) => wing(s, C),
  behind(s, C, head) {
    for (let side = -1; side <= 1; side += 2) {
      const long = 1 + 0.26 * s.up - 0.2 * s.down;
      ear(s, head, side, 0.7, 4, 0.34 - 0.26 * s.up + 1.05 * s.down, scaled(OWL_TUFT, long), C.headTop, scaled(OWL_TUFT_IN, long), C.inner);
    }
  },
  face(s, C) {
    s.fade(s.d1 * s.d2 * 0.8, () => {
      for (const [x, y] of [[-6.5, -37.6], [6.5, -37.6], [0, -34.4]] as const) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), y + s.py * 0.6, 1.5 * f, 1.1, C.wingEdge);
      }
    });
    s.fade(s.d1, () => s.mark(OWL_RIM, C.mark));
    s.mark(OWL_DISC, C.light);
    s.model("disc", 0, -15, 34, "#9A5A2A", 0.5, 0);
  },
  muzzle: (s, C) => beak(s, C, BEAK),
};

// ── Birds of prey ───────────────────────────────────────────────────────────

const HOOK = sym([0, -13], [5.4, -12.4], [7.6, -8], [6.4, -2.4], [3.4, 1.4], [2.4, 6.4], [0, 9, 1]);
const HOOK_CERE = sym([0, -13], [5.4, -12.4], [7.4, -8.6], [4, -7.4], [0, -8.4]);

/** A raptor's beak: a wax-yellow root, a heavy curve, a tip that hooks over the lower half. */
function hook(s: Stage, C: Palette, k: number): void {
  const { ctx } = s;
  const o = s.mouth;
  if (o > 0.02) {
    s.dot(0, 0.4 + 3.4 * o, 5.2 * k, 1.4 + 5 * o, C.mouth);
    s.dot(0, 1.6 + 6.8 * o, 3.4 * k, 1.6 * o + 0.4, C.beakDark);
  }
  ctx.save();
  ctx.translate(0, -2 * o);
  ctx.scale(k, k);
  s.fill(HOOK, s.down2("hook", -13, 9, C.beak, C.beakDark));
  s.model("hook", 0, -5, 10, C.shadow, 0.55, 1);
  s.fade(s.d1, () => {
    s.fill(HOOK_CERE, C.nose);
    for (const side of [-1, 1]) s.dot(side * 2.9, -9.2, 0.8, 0.6, C.line, side * 0.5);
  });
  ctx.restore();
}

/**
 * A raptor's brow: a ridge over the eye that follows the face. Keen at rest, a
 * frown when stern, raised with joy or surprise, worried when sad, flat asleep.
 */
function ridge(s: Stage, color: string, side: number, r: number, thick: number): void {
  const tilt = (0.24 + 0.46 * s.slant) * (1 - 0.8 * s.happy) * (0.35 + 0.65 * s.open) - 0.24 * s.happy - 0.1 * s.down;
  const lift = r * (0.32 * s.surprise + 0.2 * s.happy + 0.08 * s.up - 0.1 * (1 - s.open));
  const out = side * (r + 4.6);
  const inn = -side * r * 0.9;
  const base = -r - 1.4 - lift;
  const yo = base - tilt * r * 0.42;
  const yi = base + tilt * r * 0.95;
  const { ctx } = s;
  ctx.beginPath();
  ctx.moveTo(out, yo - 0.4);
  ctx.quadraticCurveTo(side * r * 0.1, yo - thick * 0.9, inn, yi - thick * 0.2);
  ctx.quadraticCurveTo(inn - side * 0.6, yi + thick * 0.6, inn + side * 1.6, yi + thick * 0.9);
  ctx.quadraticCurveTo(side * r * 0.1, yo + thick * 0.9, out, yo + 1.6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const HACKLE = shape([-3.4, 4], [-3, -4], [0.6, -13, 1], [3.4, -4], [3.4, 4]);

/** Crown feathers that rise when it is alert and lie flat otherwise: a raptor has no ears to move. */
function hackles(s: Stage, head: Outline, color: string, rest: number): void {
  const show = rest + (1 - rest) * Math.min(1, s.up * 1.2 + Math.abs(s.flick) * 0.8);
  if (show < 0.02) return;
  const { ctx } = s;
  for (let k = -2; k <= 2; k++) {
    onCrown(s, head, Math.sign(k) || 1, Math.abs(k) * 0.24, 5 - 1.5 * show, () => {
      ctx.rotate(Math.abs(k) * 0.26 + s.quiver + s.lag * 0.4 + 0.3 * s.down);
      ctx.scale(1, show * (k === 0 ? 1.15 : 1 - Math.abs(k) * 0.12));
      s.fill(HACKLE, color);
    });
  }
}

/** Drop-shaped streaks down a breast, in rows that widen. */
function streaks(s: Stage, color: string, rows: readonly (readonly [y: number, n: number, gap: number, size: number])[]): void {
  for (const [y, n, gap, size] of rows) {
    for (let k = 0; k < n; k++) s.dot((k - (n - 1) / 2) * gap, y, size * 0.62, size * 1.25, color);
  }
}

/** Two lobes of feathers over the legs. */
function trousers(s: Stage, color: string, x: number): void {
  for (const side of [-1, 1]) {
    s.dot(side * x, 41.4, 8.6, 7.4, color, side * -0.2);
    s.model("trousers", side * x, 41, 9, "#1a0f1c", 0.5, 0.2);
  }
}

/** A tail of long feathers below the body, with `bars` across it. */
function fan(s: Stage, color: string, bar: string, w: number, long: number, bars: number): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(0, 38);
  ctx.rotate(s.wag * 0.45);
  for (let k = -2; k <= 2; k++) {
    ctx.save();
    ctx.rotate(-k * 0.16);
    ctx.beginPath();
    roundRect(ctx, -w / 2, 0, w, long - Math.abs(k) * 1.4, w * 0.45, 0);
    ctx.fillStyle = color;
    ctx.fill();
    s.model("fan", 0, long * 0.5, long * 0.7, "#1a0f1c", 0.4, 0);
    s.fade(s.d1, () => {
      ctx.fillStyle = bar;
      for (let b = 0; b < bars; b++) ctx.fillRect(-w / 2, long * 0.52 + b * 3.6 - Math.abs(k) * 0.8, w, 1.7);
    });
    ctx.restore();
  }
  ctx.restore();
}

const HAWK_HEAD = new Outline(sym([0, -42.4], [11, -41.6], [23.6, -37.4], [32.4, -26], [33.4, -11], [27.6, 2], [15, 10.8], [6, 14.6], [0, 15]));
const HAWK_BODY = new Outline(sym([0, -14], [16, -12], [27.5, 0], [32, 17], [29, 35], [20, 47], [9, 49.6], [0, 49.6]));
const HAWK_CHEEKS = sym([0, -8], [6, -12], [16, -10], [27, -12], [37, -20], [44, -12], [40, 10], [18, 19], [0, 21]);
const HAWK_STRIPE = shape([10, -7], [15.4, -6.6], [20, -1], [20, 6.4, 1], [16, 4.6], [11.6, 0.6]);
const HAWK_STRIPE_L = shape([-10, -7], [-11.6, 0.6], [-16, 4.6], [-20, 6.4, 1], [-20, -1], [-15.4, -6.6]);
const HAWK_BREAST = sym([0, -4], [14, 0], [22.5, 14], [21, 32], [12, 44], [0, 47]);

export const hawk: Character = {
  colors: {
    ...COMMON,
    headTop: "#5E3018", headBottom: "#A65E33", bodyTop: "#7B4122", bodyBottom: "#A9623A",
    belly: "#FBEBD0", bellyMark: "#A4552B", wing: "#5B2E18", wingTip: "#94532C", wingEdge: "#D08C57",
    shadow: "#2E0F1E", line: "#24130A", lash: "#FFE9C4", lid: "#B46C40", irisRim: "#1C0E07", iris: "#FFC02E", pupil: "#0E0704",
    beak: "#5B6472", beakDark: "#1F242E", nose: "#FFC93F", mouth: "#5A1E18", feet: "#FFC23A", crease: "#C98A1C",
    mark: "#4A2412", light: "#FFF3DC", inner: "#4A2412",
  },
  head: HAWK_HEAD,
  body: HAWK_BODY,
  eye: { x: 13.4, y: -15.8, r: 8.8, tilt: 0.12 },
  shoulder: { x: 25.5, y: 9 },
  bust: [37, -46],
  wears: { bow: { neck: true, size: 0.8 } },
  hasTail: true,
  tail: (s, C) => fan(s, C.wingTip, C.mark, 7, 20, 2),
  torso(s, C) {
    trousers(s, C.wingEdge, 10.5);
    s.fill(HAWK_BREAST, C.belly);
    s.model("breast", 0, 20, 26, C.shadow, 0.4, 0.2);
    s.fade(s.d1, () => streaks(s, C.bellyMark, [[20, 2, 9, 1.7], [27, 3, 8.6, 1.8], [34, 2, 9, 1.7]]));
    s.fade(s.d1 * s.d2, () => streaks(s, C.bellyMark, [[40, 3, 7.4, 1.5]]));
    talons(s, C, 10.5);
  },
  limb(s, C) {
    const { ctx } = s;
    ctx.scale(1, 1.2); // long wings: folded, they reach the tail
    wing(s, C);
  },
  behind: (s, C, head) => hackles(s, head, C.headTop, 0),
  face(s, C) {
    s.mark(HAWK_CHEEKS, C.light);
    s.fade(s.d1, () => {
      s.mark(HAWK_STRIPE, C.mark);
      s.mark(HAWK_STRIPE_L, C.mark);
    });
  },
  out: 5,
  muzzle: (s, C) => hook(s, C, 0.92),
  brow: (s, C, side, r) => ridge(s, C.mark, side, r, 3.4),
};

const EAGLE_HEAD = new Outline(sym([0, -45], [13, -44], [27, -39.6], [35.6, -27], [36.4, -10], [30, 2.4], [17, 10], [7, 13], [0, 13.4]));
const EAGLE_BODY = new Outline(sym([0, -14], [19, -12], [32, 0], [37, 17], [34, 36], [22, 48.6], [9, 50.4], [0, 50.4]));
const EAGLE_RUFF = sym(
  [0, -8], [28, -8], [35.6, 0], [33.6, 11.4, 1], [28.4, 7.4], [26.6, 18.4, 1], [20.4, 11.6], [17.4, 23.4, 1], [11.4, 14.6], [7.6, 25.6, 1], [3.4, 16.6], [0, 27.4, 1],
);

export const eagle: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFFFFF", headBottom: "#E9ECF6", bodyTop: "#26324E", bodyBottom: "#46587F",
    belly: "#3A4A6E", bellyMark: "#7E92BE", wing: "#1E2842", wingTip: "#3C4C72", wingEdge: "#7E94C4",
    shadow: "#141A3C", line: "#161B27", lid: "#CDD4E4", irisRim: "#141824", iris: "#FFD03A", pupil: "#0E0C08",
    beak: "#FFC22E", beakDark: "#EE8F14", nose: "#FFDF7A", mouth: "#6A2418", feet: "#FFC22E", crease: "#D08A14",
    mark: "#26324E", light: "#FFFFFF", inner: "#C2CADD",
  },
  head: EAGLE_HEAD,
  body: EAGLE_BODY,
  eye: { x: 14.4, y: -16, r: 9, tilt: 0.12 },
  shoulder: { x: 29.5, y: 8 },
  bust: [38, -50, 23],
  wears: { beanie: { size: 0.95 }, party: { size: 0.95 }, flower: { dye: 1 }, bow: { neck: true, size: 0.8 } },
  neck: 0.2,
  hasTail: true,
  tail: (s, C) => fan(s, C.headBottom, C.headBottom, 7.6, 19, 0),
  torso(s, C) {
    trousers(s, C.bodyBottom, 11.4);
    s.fade(s.d1, () => feathers(s, C.bellyMark, [[30, 3, 8.4], [37, 4, 8.4]]));
    s.fade(s.d1 * s.d2, () => feathers(s, C.bellyMark, [[43.4, 3, 8.4]]));
    talons(s, C, 11.4);
  },
  limb(s, C) {
    s.ctx.scale(1.12, 1.16);
    wing(s, C);
  },
  behind(s, C, head) {
    hackles(s, head, C.headBottom, 0.35);
    s.fill(EAGLE_RUFF, s.down2("ruff", -8, 26, C.headBottom, C.headTop));
    s.solid("ruff", 0, 4, 32, C.shadow, 0.6, 0.2);
  },
  out: 6,
  muzzle: (s, C) => hook(s, C, 1.24),
  brow: (s, C, side, r) => ridge(s, C.mark, side, r, 3.9),
};

// ── The canary ──────────────────────────────────────────────────────────────

const CANARY_HEAD = new Outline(sym([0, -40.6], [13, -39.6], [26.4, -34.4], [34.6, -21], [35.6, -4], [29, 9], [16, 17], [0, 18.6]));
const CANARY_BODY = new Outline(sym([0, -6], [17, -5], [29.6, 7], [34, 23], [30, 39], [18, 49], [0, 50.6]));
const CANARY_BIB = sym([0, 10], [12, 12], [21, 24], [19, 39], [9, 47.6], [0, 48.4]);
const CANARY_BEAK = sym([0, -8.4], [4.4, -7.8], [6.2, -4.8], [3, -1.6], [0, 0.6, 1]);
const CANARY_WING = shape([0, -4], [-8.4, 0], [-10.6, 10], [-7.6, 20], [-3.6, 26, 1], [0, 21], [4.6, 13], [4.4, 1]);
const CANARY_BAR = shape([-9.8, 13.4, 1], [-4, 12], [3.4, 13.6, 1], [2, 16.6], [-4, 15.6], [-9, 17.2, 1]);
const CANARY_TAIL = shape([-3.6, -2], [-4.8, 10], [-3.4, 21], [1.4, 25, 1], [4.4, 18], [4.4, 8], [3.6, -2]);
const PLUME = shape([-2.8, 3], [-4.2, -6], [0.6, -14.6, 1], [4.4, -7], [3, 3]);

export const canary: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFD52E", headBottom: "#FFE76A", bodyTop: "#FFDB3E", bodyBottom: "#FFE978",
    belly: "#FFF6BE", bellyMark: "#F0CE4A", wing: "#E9A81E", wingTip: "#FFCB38", wingEdge: "#FFF2A8",
    shadow: "#A2521A", line: "#3A2508", lid: "#F2BE2C", irisRim: "#241505", iris: "#6A4220", pupil: "#120A04",
    beak: "#FF9A3C", beakDark: "#E0701E", nose: "#E0701E", mouth: "#7A2A14", feet: "#FF9A3C", crease: "#D06A1E",
    mark: "#E9A81E", light: "#FFFBE2", inner: "#E9A81E",
  },
  head: CANARY_HEAD,
  body: CANARY_BODY,
  eye: { x: 14.6, y: -9.4, r: 8.6 },
  shoulder: { x: 27.5, y: 13 },
  bust: [37, -56],
  signs: { badge: -62 },
  // Its crest stands beside a paper cone, and comes up through a crown.
  wears: { party: { x: -14, tilt: -0.3 }, crown: { x: 1, tilt: 0.06 } },
  neck: 0.16,
  blush: 0.85,
  hasTail: true,
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(14, 40);
    ctx.rotate(s.wag - 0.95);
    for (const k of [0.3, -0.1]) {
      ctx.save();
      ctx.rotate(k);
      s.fill(CANARY_TAIL, k > 0 ? C.wing : C.wingTip);
      s.solid("tail", 0, 10, 14, C.shadow, 0.5, 0.3);
      ctx.restore();
    }
    ctx.restore();
  },
  torso(s, C) {
    s.fade(0.85, () => s.fill(CANARY_BIB, C.belly));
    talons(s, C, 9, false);
  },
  limb(s, C) {
    s.fill(CANARY_WING, s.down2("wing", -4, 26, C.wingTip, C.wing));
    s.solid("wing", -3, 9, 16, C.shadow, 0.6, 0.4);
    s.fade(s.d1 * 0.9, () => s.fill(CANARY_BAR, C.light));
  },
  behind(s, C, head) {
    // Three plumes on the crown: they stand up when it is alert and flatten when it is low, or under a hat.
    const { ctx } = s;
    const [up, down] = [s.up * (1 - s.hat), lerp(s.down, 1, s.hat)];
    for (let k = -1; k <= 1; k++) {
      onCrown(s, head, 1, 0.04, 4, () => {
        ctx.translate(k * 2.2, 0);
        ctx.rotate(k * (0.5 - 0.2 * up + 0.34 * down) + 0.24 + 0.6 * down + s.quiver + s.lag * 0.5 + s.flick * (k === 0 ? 1 : 0.6));
        const long = (1 + 0.36 * up - 0.26 * down) * (k === 0 ? 1.2 : 1) * (1 + 0.22 * s.small);
        s.fill(scaled(PLUME, long), k === 0 ? C.headTop : C.wingTip);
      });
    }
  },
  muzzle(s, C) {
    s.ctx.translate(0, 6);
    beak(s, C, CANARY_BEAK);
  },
};

// ── The penguin ─────────────────────────────────────────────────────────────

const PENGUIN_HEAD = new Outline(sym([0, -44], [13.6, -43], [27.6, -37.8], [35.4, -24.6], [36, -8], [30, 6], [17, 15], [0, 17]));
const PENGUIN_BODY = new Outline(sym([0, -12], [17, -10], [29, 3], [35, 21], [34, 39], [23, 49.6], [0, 51]));
const PENGUIN_FACE = sym([0, -25, 1], [6, -33], [18, -33.4], [28.6, -25], [29.6, -10], [21, 4], [9, 11], [0, 13]);
const PENGUIN_BELLY = sym([0, -2], [17, 2], [26, 18], [26.4, 37], [17, 48], [0, 50]);
const PENGUIN_CHEEK = shape([24, -20], [30.4, -20.6], [33, -10], [29, 2], [18, 11], [17, 4], [26, -6]);
const PENGUIN_CHEEK_L = shape([-24, -20], [-26, -6], [-17, 4], [-18, 11], [-29, 2], [-33, -10], [-30.4, -20.6]);
const PENGUIN_BEAK = sym([0, -9.4], [5.4, -8.4], [8, -4.4], [4, -1], [0, 0.8]);
const FLIPPER = shape([0, -5], [-8, -1], [-11, 12], [-9, 25], [-4, 33, 1], [0.6, 26], [4, 14], [4.4, 1]);
const FLIPPER_EDGE = shape([-2, -3], [-8, 2], [-10, 13], [-8.2, 24], [-5, 30, 1], [-6.6, 20], [-6.6, 8]);
const WEB = sym([0, 43.4], [5, 43.8], [10.4, 48.6], [8.6, 51.6], [4.4, 50.4], [0, 52.2]);

export const penguin: Character = {
  colors: {
    ...COMMON,
    headTop: "#1D2D4C", headBottom: "#2F4670", bodyTop: "#22345A", bodyBottom: "#34507F",
    belly: "#FFFFFF", bellyMark: "#D6DEEE", wing: "#1B2A48", wingTip: "#2F4670", wingEdge: "#6C8EC8",
    shadow: "#0E1236", line: "#141C2E", lid: "#D9E1F0", irisRim: "#10182A", iris: "#4E86D8", pupil: "#0A0E18",
    beak: "#FFA63C", beakDark: "#E8741C", nose: "#E8741C", mouth: "#7A2A1C", feet: "#FFA63C", crease: "#D9761E",
    mark: "#FFB948", light: "#FFFFFF", inner: "#1D2D4C",
  },
  head: PENGUIN_HEAD,
  body: PENGUIN_BODY,
  eye: { x: 13.8, y: -14, r: 8.8 },
  shoulder: { x: 28, y: 10 },
  bust: [37, -45],
  wears: { bow: { neck: true, size: 0.8 } },
  neck: 0.34,
  blush: 0.5,
  fluff: 0.3,
  torso(s, C) {
    s.fill(PENGUIN_BELLY, C.belly);
    s.model("belly", 0, 24, 30, "#4A5E9A", 0.45, 0);
    for (const side of [-1, 1]) {
      s.foot(side * 11.4, () => {
        s.ctx.rotate(side * -0.02);
        s.fill(WEB, C.feet);
        s.solid("web", 0, 47, 9, C.beakDark, 0.6, 0.3);
      });
    }
  },
  limb(s, C) {
    s.fill(FLIPPER, s.down2("flipper", -5, 33, C.wing, C.wingTip));
    s.solid("flipper", -3, 12, 19, C.shadow, 0.6, 0.4);
    s.fade(s.d1 * 0.5, () => s.fill(FLIPPER_EDGE, C.wingEdge));
  },
  face(s, C) {
    s.fade(s.d1, () => {
      const blaze = s.down2("blaze", -20, 11, C.mark, "#FFE9B0");
      s.mark(PENGUIN_CHEEK, blaze);
      s.mark(PENGUIN_CHEEK_L, blaze);
    });
    s.mark(PENGUIN_FACE, C.light);
    s.model("face", 0, -12, 32, "#4A5E9A", 0.4, 0);
  },
  muzzle(s, C) {
    s.ctx.translate(0, 3);
    beak(s, C, PENGUIN_BEAK);
  },
};
