// The mammals: wolf, fox, lion, Kangal, Van cat and panda (see cast.ts).

import type { Character, Palette } from "./cast";
import { arm, COMMON, ear, mouth, nose, onCrown, paws, scaled, tone, whiskers } from "./parts";
import { Outline, shape, sym, type Shape, type Stage } from "./stage";

/** Rounded locks all round an ellipse, for a mane: each one leans the way hair falls. */
function locks(n: number, cx: number, cy: number, rx: number, ry: number, long: number, lean: number): Shape {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
    const step = Math.PI / n;
    // Tips sweep down on both sides, and the lower ones hang longer.
    const sweep = lean * Math.cos(a);
    const far = long * (1 + 0.14 * Math.sin(i * 2.4) + 0.3 * Math.max(0, Math.sin(a)));
    for (const [da, d] of [[-0.42, 0.55], [-0.1, 1.12], [0.34, 1.02], [0.72, 0.4], [1, -0.16]] as const) {
      const t = a + da * step + sweep * Math.max(0, d);
      pts.push([cx + Math.cos(t) * (rx + far * d), cy + Math.sin(t) * (ry + far * d)]);
    }
  }
  return shape(...pts);
}

// ── The wolf ────────────────────────────────────────────────────────────────

const WOLF_HEAD = new Outline(sym([0, -43.4], [12, -42.6], [26, -38], [35, -25.6], [36.5, -10], [29, 3.5], [17, 12.5], [8, 17], [0, 17.5]));
const WOLF_BODY = new Outline(sym([0, -14], [14, -12], [24.6, 2], [30.4, 19], [29.6, 36], [20.6, 49], [9, 51], [0, 51]));
const WOLF_EAR = shape([-10.5, 8], [-9, -8], [-1.6, -25, 1], [4.6, -20], [10.4, -5], [11, 8]);
const WOLF_EAR_IN = shape([-5.6, 6], [-4.6, -6], [-0.6, -18.6, 1], [4, -10], [6, 6]);
const WOLF_RUFF = shape([22, -20], [34, -17], [43.5, -9, 1], [37.4, -5.6], [44, 2.4, 1], [36, 4], [38, 11.6, 1], [24, 12.4], [14, 8]);
const WOLF_MASK = sym([0, -9], [5, -13], [11, -6.4], [24, -6], [33, -12.4], [42, -10], [40, 12], [18, 21], [0, 22]);
const WOLF_BLAZE = sym([0, -46], [19, -46], [15, -34], [7, -27], [3.6, -15], [0, -8]);
const WOLF_BIB = sym([0, 2], [15, 4], [22, 13], [17.4, 19.6, 1], [18, 27], [11.6, 30.4, 1], [10, 37], [5, 38, 1], [0, 46, 1]);
const WOLF_TAIL = shape([-3, 4], [10, 11], [27, 8], [37, -6], [36, -25], [27, -37, 1], [25.6, -24], [16, -13], [2, -9]);
const WOLF_TAIL_TIP = shape([36.4, -12, 1], [36.4, -26], [27, -37, 1], [26, -25], [23.4, -19, 1], [29, -19], [31, -13.4, 1], [34, -15.4]);
const SNOUT = sym([0, -8], [7, -8], [11.4, -2.6], [9.6, 4], [4.4, 7.4], [0, 7.8]);

/** A bushy tail with a tip in another colour. */
function brush(s: Stage, C: Palette, x: number, y: number, tail: Shape, tip: Shape, tipColor: string): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.wag);
  s.fill(tail, s.down2("tail", -36, 10, C.headBottom, C.wing));
  s.solid("tail", 18, -12, 25, C.shadow, 0.7, 0.4);
  s.fade(s.d1, () => s.fill(tip, tipColor));
  ctx.restore();
}

/** A snout that stands out of the face, with its nose on top and the mouth below. */
function snout(s: Stage, C: Palette, form: Shape, noseY: number, noseK: number, mouthY: number): void {
  s.fade(s.d1 * 0.16, () => s.dot(0, 2.6, 11.6, 7.8, C.shadow));
  s.fill(form, C.light);
  s.model("snout", 0, -0.6, 11, C.shadow, 0.5, 0.5);
  mouth(s, C, mouthY);
  nose(s, C, noseY, noseK);
}

export const wolf: Character = {
  colors: {
    ...COMMON,
    headTop: "#77859A", headBottom: "#9AA7B8", bodyTop: "#728096", bodyBottom: "#98A5B6",
    belly: "#F6F2EC", bellyMark: "#C9CFD8", wing: "#66748A", wingTip: "#97A4B6", wingEdge: "#C3CCD8",
    shadow: "#1A1C3A", line: "#1D2129", lid: "#7F8DA2", irisRim: "#141824", iris: "#F5B53A", pupil: "#0E1016",
    beak: "#1D2129", beakDark: "#12141A", nose: "#1A1D26", mouth: "#4A1D28", feet: "#F6F2EC", crease: "#B7BFCB",
    mark: "#4C5A70", light: "#FBF8F3", inner: "#2E3648",
  },
  head: WOLF_HEAD,
  body: WOLF_BODY,
  eye: { x: 14.2, y: -15.6, r: 8.8, tall: 1.02, tilt: 0.14 },
  shoulder: { x: 22, y: 11 },
  bust: [45, -65],
  signs: { z: [43, -42], drop: [42, -26] },
  limbsInFront: true,
  hasTail: true,
  tail: (s, C) => brush(s, C, 17, 40, WOLF_TAIL, WOLF_TAIL_TIP, C.light),
  torso(s, C) {
    s.fill(WOLF_BIB, C.belly);
    s.model("bib", 0, 20, 24, C.shadow, 0.4, 0);
    paws(s, C);
  },
  limb: (s, C) => arm(s, C),
  behind(s, C, head) {
    for (let side = -1; side <= 1; side += 2) {
      const long = 1 + 0.12 * s.up - 0.16 * s.down;
      ear(s, head, side, 0.72, 4, 0.22 - 0.2 * s.up + 0.95 * s.down, scaled(WOLF_EAR, long), s.down2("ear", -26, 8, C.mark, C.headTop), scaled(WOLF_EAR_IN, long), C.inner);
    }
    ruff(s, C.headBottom, WOLF_RUFF);
  },
  face(s, C) {
    s.mark(WOLF_BLAZE, C.mark);
    s.mark(WOLF_MASK, C.light);
    s.fade(s.d1, () => {
      for (const x of [-9.4, 9.4]) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), -29.4 + s.py - 1.6 * s.surprise + 1.4 * s.slant, 3.6 * f, 2.3, C.light, Math.sign(x) * -0.3);
      }
    });
  },
  out: 9,
  muzzle: (s, C) => snout(s, C, SNOUT, -5.6, 1.12, 1.6),
};

/** Points of fur on both sides of the jaw; they spread with a puff and trail a hop. */
function ruff(s: Stage, color: string, form: Shape): void {
  const { ctx } = s;
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.scale(side * (1 + 0.1 * s.puff), 1);
    ctx.translate(0, s.lag * 1.4);
    s.fill(form, color);
    s.solid("ruff", 26, -8, 22, "#1A1230", 0.6, 0.2);
    ctx.restore();
  }
}

// ── The fox ─────────────────────────────────────────────────────────────────

const FOX_HEAD = new Outline(sym([0, -42], [12, -41.4], [26, -37], [36.4, -25.6], [39.5, -10], [31, 2], [18, 11.4], [8, 18], [0, 19.4]));
const FOX_BODY = new Outline(sym([0, -14], [12, -12], [21.4, 2], [27.4, 19], [28, 36], [19.6, 49], [8, 51], [0, 51]));
const FOX_EAR = shape([-11.5, 8], [-11, -8], [-3.4, -29.4, 1], [4.6, -23], [11, -6], [11.6, 8]);
const FOX_EAR_TIP = shape([-7.6, -17.4], [-3.4, -29.4, 1], [3.8, -24], [6.4, -17.6], [0, -14.4]);
const FOX_EAR_IN = shape([-6.4, 6], [-6, -5], [-2, -17.4, 1], [4, -9], [6.4, 6]);
const FOX_RUFF = shape([24, -20], [36, -18], [46, -7, 1], [38.6, -3.4], [43.4, 5, 1], [32, 6.6], [20, 8]);
const FOX_MASK = sym([0, -4], [4.6, -9], [9.4, -5], [18, -4.6], [29, -12], [38, -21], [44, -14], [42, 6], [20, 19], [0, 23]);
const FOX_BIB = sym([0, 0], [13, 2], [18.6, 12], [14, 20, 1], [13.6, 28], [8, 33, 1], [6.4, 39], [0, 46, 1]);
const FOX_TAIL = shape([-3, 4], [12, 13], [32, 13], [45, -3], [45, -26], [33, -42, 1], [30, -28], [17, -14], [2, -9]);
const FOX_TAIL_TIP = shape([45, -13, 1], [45, -28], [33, -42, 1], [30.4, -29], [26, -21.4, 1], [32, -23], [35, -15.6, 1], [40.4, -18.4]);
const FOX_SNOUT = sym([0, -6], [5.6, -6], [9, -1.6], [7.6, 4], [3.6, 7.6], [0, 8.2]);

export const fox: Character = {
  colors: {
    ...COMMON,
    headTop: "#E4682A", headBottom: "#F58A3C", bodyTop: "#DB6126", bodyBottom: "#F08A42",
    belly: "#FFF6EA", bellyMark: "#EBCDB0", wing: "#CF5820", wingTip: "#EC7C35", wingEdge: "#FFAF6E",
    shadow: "#4A1030", line: "#2A130C", lid: "#D9672B", irisRim: "#1F120A", iris: "#B7CE4C", pupil: "#0F0B06",
    beak: "#2A130C", beakDark: "#1C0C07", nose: "#24130F", mouth: "#4A1A1C", feet: "#3A231F", crease: "#5E403A",
    mark: "#33201E", light: "#FFF8EF", inner: "#7A2F22",
  },
  head: FOX_HEAD,
  body: FOX_BODY,
  eye: { x: 14.8, y: -14.2, r: 8.6, tall: 1.02, tilt: 0.2 },
  shoulder: { x: 19.5, y: 11 },
  bust: [47, -69],
  signs: { z: [47, -44], drop: [46, -25] },
  limbsInFront: true,
  hasTail: true,
  tailOut: 0.12,
  tail: (s, C) => brush(s, C, 14, 40, FOX_TAIL, FOX_TAIL_TIP, C.light),
  torso(s, C) {
    s.fill(FOX_BIB, C.belly);
    s.model("bib", 0, 20, 22, C.shadow, 0.35, 0);
    paws(s, C, 10);
  },
  limb: (s, C) => arm(s, C, C.mark),
  behind(s, C, head) {
    for (let side = -1; side <= 1; side += 2) {
      const long = 1 + 0.1 * s.up - 0.16 * s.down;
      const [outer, tip] = [scaled(FOX_EAR, long), scaled(FOX_EAR_TIP, long)];
      ear(s, head, side, 0.74, 5, 0.2 - 0.18 * s.up + 0.95 * s.down, outer, C.headTop, scaled(FOX_EAR_IN, long), C.inner, () => s.fill(tip, C.mark));
    }
    ruff(s, C.light, FOX_RUFF);
  },
  face(s, C) {
    s.mark(FOX_MASK, C.light);
  },
  out: 11,
  muzzle: (s, C) => snout(s, C, FOX_SNOUT, -4, 0.98, 2.4),
  front: (s, C) => whiskers(s, C.line, 22, 1),
};

// ── The lion ────────────────────────────────────────────────────────────────

const LION_HEAD = new Outline(sym([0, -40], [12, -39], [25, -35], [33, -22.6], [33.5, -7], [26.5, 6], [14, 14.6], [0, 15.6]));
const MANE_BACK = locks(15, 0, -13, 40.5, 34, 8.6, 0.1);
const MANE_FRONT = locks(14, 0, -14, 35.4, 29.4, 6.8, 0.08);
const LION_BRIDGE = sym([0, -30], [4.4, -27], [5.4, -14], [8, -6], [0, -2]);
const LION_CHEEKS = sym([0, -4], [10, -7], [22, -5], [34, -10], [38, 6], [18, 20], [0, 21]);
const LION_PADS = sym([0, -5.6], [6, -7.6], [12.4, -3.4], [11.6, 2.8], [6, 5], [0, 2.6]);
const LION_CHIN = sym([0, 0], [6, 1], [6.4, 6.4], [2.6, 10], [0, 11.6, 1]);
const LION_BELLY = sym([0, 8], [12, 11], [19, 24], [18, 40], [10, 49], [0, 50]);

export const lion: Character = {
  colors: {
    ...COMMON,
    headTop: "#EBA43E", headBottom: "#F9CB72", bodyTop: "#DD9A3A", bodyBottom: "#F3BE66",
    belly: "#FDEDCB", bellyMark: "#DDB26B", wing: "#D38F31", wingTip: "#F0B453", wingEdge: "#FFE0A0",
    shadow: "#4A1420", line: "#3A1C0C", lid: "#DE9C41", irisRim: "#2A1608", iris: "#F6B12E", pupil: "#130A05",
    beak: "#5A2E14", beakDark: "#3A1B0C", nose: "#6A3018", mouth: "#4A1A14", feet: "#FDEDCB", crease: "#D9AE6E",
    mark: "#A24A1C", light: "#FFF3DA", inner: "#A24A1C",
  },
  head: LION_HEAD,
  body: WOLF_BODY,
  eye: { x: 13.6, y: -15.4, r: 8.7, tall: 1, tilt: 0.08 },
  shoulder: { x: 22, y: 11 },
  bust: [52, -58],
  signs: { bang: [46, -52], z: [39, -48], drop: [50, -30], voice: [38, -35], badge: -65 },
  wears: { cap: { y: -37.6, dye: 1 }, flower: { x: 28, y: -35.4 } },
  limbsInFront: true,
  hasTail: true,
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(19, 42);
    ctx.rotate(s.wag);
    s.strokes(C.bodyTop, 4, (c) => {
      c.moveTo(0, 0);
      c.bezierCurveTo(14, 5, 23, -2, 23, -17);
    });
    s.fill(LION_TUFT, C.mark);
    s.solid("tuft", 24, -24, 9, C.shadow, 0.6, 0.3);
    ctx.restore();
  },
  torso(s, C) {
    s.fill(LION_BELLY, C.belly);
    s.model("bib", 0, 28, 22, C.shadow, 0.35, 0);
    paws(s, C);
  },
  limb: (s, C) => arm(s, C),
  behind(s, C, head) {
    const { ctx } = s;
    const k = 1 + 0.07 * s.puff + 0.03 * s.up;
    const mane = (form: Shape, color: string, drag: number, id: string) => {
      ctx.save();
      ctx.translate(s.a * Math.sin(s.yaw) * 0.06, -12 + s.lag * drag);
      ctx.scale(k, k);
      ctx.translate(0, 12);
      s.fill(form, color);
      s.solid(id, 0, -14, 48, C.shadow, 0.7, 0.3);
      ctx.restore();
    };
    mane(MANE_BACK, C.mark, 1.8, "mane");
    mane(MANE_FRONT, tone(C.mark, 0.16), 1, "mane2");
    for (let side = -1; side <= 1; side += 2) {
      onCrown(s, head, side, 0.86, -1.6 - 2.2 * s.up + 2.6 * s.down + s.lag * 2 + s.twitch(side) * 4, (f) => {
        s.dot(1, 0, 8.6 * f, 8.4, C.headTop);
        s.solid("ear", 1, 0, 9, C.shadow, 0.6, 0.4);
        s.fade(s.d1, () => s.dot(1, 1, 4.6 * f, 4.6, C.inner));
      });
    }
  },
  face(s, C) {
    s.fade(s.d1, () => s.mark(LION_CHEEKS, C.light));
    s.fade(s.d1 * 0.7, () => s.mark(LION_BRIDGE, tone(C.headBottom, 0.35)));
  },
  out: 7,
  muzzle(s, C) {
    s.fill(LION_CHIN, C.light);
    s.fill(LION_PADS, C.light);
    s.model("pads", 0, -1, 13, C.shadow, 0.45, 0.4);
    mouth(s, C, 1.2, 5.6);
    s.fade(s.d1 * s.d2, () => {
      for (const [x, y] of [[-7.4, -1.6], [-5.4, 0.4], [7.4, -1.6], [5.4, 0.4]] as const) s.dot(x, y, 0.6, 0.6, C.crease);
    });
    nose(s, C, -6.4, 1.35);
  },
  front: (s, C) => whiskers(s, C.light, 21, 1, 12),
};
const LION_TUFT = shape([20, -14], [18.4, -22], [24, -33, 1], [29.6, -24], [28, -15], [24, -12]);

// ── The Kangal ──────────────────────────────────────────────────────────────
// The shepherd dog of Sivas: fawn coat, black mask, a tail curled over the back
// and the spiked collar it wears against wolves.

const KANGAL_HEAD = new Outline(sym([0, -43.6], [14, -42.8], [27, -38], [33.4, -26], [32, -9.6], [26.4, 5], [19.4, 16], [10, 22.6], [0, 23.6]));
const KANGAL_BODY = new Outline(sym([0, -14], [18, -12], [29.6, 2], [34, 20], [33, 39], [23, 50], [10, 51], [0, 51]));
const KANGAL_EAR = shape([-8, 5], [-4, -3.6], [4, -5], [10.4, 0], [14, 11], [13.6, 23], [8.4, 29.6], [3, 25], [0, 15]);
const KANGAL_MASK = sym([0, -13], [6, -12], [10.8, -6], [15.4, 2], [17.4, 10.6], [14.6, 19], [7.4, 25], [0, 26]);
const KANGAL_SNOUT = sym([0, -14], [5.4, -13.4], [8.6, -6.4], [12.6, 2], [13.8, 9.4], [9.6, 15.2], [3.4, 14.4], [0, 13]);
const KANGAL_BIB = sym([0, 6], [15, 10], [21, 23], [18, 38], [9, 47], [0, 48]);
const TONGUE = sym([0, 8], [3.8, 9], [4.2, 17], [2, 20.6], [0, 21]);

export const kangal: Character = {
  colors: {
    ...COMMON,
    headTop: "#D6AC74", headBottom: "#F3DDB2", bodyTop: "#CFA46B", bodyBottom: "#EDD1A0",
    belly: "#FCF1DB", bellyMark: "#D5B07A", wing: "#C99C62", wingTip: "#E9CC9A", wingEdge: "#F8E4C0",
    shadow: "#3A1826", line: "#1D120D", lid: "#C2935A", irisRim: "#170D08", iris: "#C98534", pupil: "#0D0704",
    beak: "#2A1D18", beakDark: "#1A110E", nose: "#120C0B", mouth: "#5A1E20", feet: "#F3DDB6", crease: "#C39A62",
    claw: "#3A2A22", mark: "#33241E", light: "#4A362D", inner: "#241814",
  },
  head: KANGAL_HEAD,
  body: KANGAL_BODY,
  eye: { x: 14.8, y: -17.6, r: 7.3, tilt: 0.06 },
  shoulder: { x: 24.5, y: 12 },
  bust: [41, -46],
  signs: { bang: [47, -46], drop: [42, -32], voice: [39, -33] },
  limbsInFront: true,
  hasTail: true,
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(24, 34);
    ctx.rotate(s.wag * 0.6);
    s.taper(0, 0, 74, -0.35, 13, 8, (u) => -1.7 - 6.2 * u);
    ctx.fillStyle = s.down2("tail", -34, 6, C.headBottom, C.wing);
    ctx.fill();
    s.solid("tail", 14, -16, 22, C.shadow, 0.7, 0.4);
    ctx.restore();
  },
  torso(s, C) {
    s.fill(KANGAL_BIB, C.belly);
    s.model("bib", 0, 26, 24, C.shadow, 0.4, 0);
    paws(s, C, 12, 1.14);
  },
  limb(s, C) {
    s.ctx.scale(1.12, 1);
    arm(s, C);
  },
  face(s, C) {
    // The black mask of the breed, soft where it meets the tan.
    s.mark(KANGAL_MASK, s.down2("mask", -13, 2, `${C.mark}00`, C.mark));
  },
  out: 9,
  muzzle(s, C) {
    if (s.happy > 0.05 && s.mouth <= 0.02) {
      // Pleased, it lolls its tongue.
      s.fade(s.happy, () => s.fill(TONGUE, C.tongue));
    }
    s.fill(KANGAL_SNOUT, s.down2("snout", -14, 2, C.wing, C.light));
    s.model("snout", 0, 1, 16, "#0c0608", 0.6, 0.6);
    mouth(s, C, 7, 6.2, "#120B09");
    nose(s, C, -3.4, 1.62);
  },
  front(s, C, head) {
    // Ears that hang down the sides: they lift when it listens and swing on a hop.
    for (let side = -1; side <= 1; side += 2) {
      onCrown(s, head, side, 1.02, 5, (f) => {
        s.ctx.rotate(-0.62 * s.up + 0.14 * s.down - s.lag * 0.7 - s.quiver - s.twitch(side) * 0.9);
        s.ctx.scale(f * (1 + 0.14 * s.small), 1 + 0.14 * s.small);
        s.fill(KANGAL_EAR, s.down2("ear", -6, 28, C.light, C.inner));
        s.solid("ear", 5, 11, 19, "#0c0608", 0.6, 0.5);
      });
    }
  },
  neckwear(s, _C, accent, y) {
    const { ctx } = s;
    const band = accent ?? "#8A3B2A";
    const arc = (half: number, from: number, to: number) => ctx.ellipse(0, y - 9, half, 9.4, 0, from * Math.PI, to * Math.PI);
    ctx.beginPath();
    arc(25, 0.1, 0.9);
    ctx.strokeStyle = band;
    ctx.lineWidth = Math.max(6, 2 * s.px);
    ctx.stroke();
    s.fade(s.d1, () => {
      for (let k = -3; k <= 3; k++) {
        const a = Math.PI * (0.5 + k * 0.105);
        ctx.save();
        ctx.translate(Math.cos(a) * 25, y - 9 + Math.sin(a) * 9.4);
        ctx.rotate(a - Math.PI / 2);
        s.fill(SPIKE, s.down2("spike", -2, 7, "#F4F6FB", "#8F98AC"));
        ctx.restore();
      }
    });
  },
};
const SPIKE = sym([0, -2], [2.2, -1.4], [1.7, 1.6], [0, 7.4, 1]);

// ── The Van cat ─────────────────────────────────────────────────────────────
// White, with auburn between the ears and on the tail, and one eye of each colour.

const VAN_HEAD = new Outline(sym([0, -40], [13, -39.4], [27, -35.8], [37, -23.6], [39.4, -7], [32, 7], [18, 14.4], [0, 16]));
const VAN_EAR = shape([-10.6, 8], [-10, -6], [-4.4, -23, 1], [4.4, -16], [10.4, -3], [11, 8]);
const VAN_EAR_IN = shape([-6, 6], [-5.6, -4], [-2.6, -15.4, 1], [3.6, -7], [6, 6]);
const VAN_PATCH = shape([3, -44], [16, -46], [27, -38], [25.4, -29], [15.6, -26.4], [6.4, -31]);
const VAN_PATCH_L = shape([-3, -44], [-6.4, -31], [-15.6, -26.4], [-25.4, -29], [-27, -38], [-16, -46]);
const VAN_SNOUT = sym([0, -3], [5, -4.4], [9.6, -1], [8.8, 4], [4, 6.4], [0, 4.6]);
const VAN_BIB = sym([0, 2], [13, 5], [19, 14], [15, 21, 1], [14, 29], [8, 34, 1], [6, 40], [0, 46, 1]);
const VAN_TAIL = shape([-3, 4], [11, 11], [28, 9], [37.6, -5], [35, -21], [38.6, -36], [33, -46], [24.6, -44], [22, -31], [21, -18], [13, -11], [2, -8]);

export const vancat: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFFFFF", headBottom: "#F0EEF8", bodyTop: "#F4F2FA", bodyBottom: "#FFFFFF",
    belly: "#FFFFFF", bellyMark: "#DAD6EA", wing: "#E4E1F0", wingTip: "#FFFFFF", wingEdge: "#FFFFFF",
    shadow: "#4A4680", line: "#2B2436", lid: "#DDD8EA", irisRim: "#1D1830", iris: "#FFB02E", pupil: "#0F0C18",
    beak: "#F28C9A", beakDark: "#D86A7C", nose: "#F0808F", mouth: "#7A2A3A", feet: "#FFFFFF", crease: "#CFC9E0",
    mark: "#D9854A", light: "#FFFFFF", inner: "#F6B3BC",
  },
  head: VAN_HEAD,
  body: new Outline(sym([0, -14], [12, -12], [21.5, 2], [28.5, 20], [30, 39], [21, 50], [8, 51], [0, 51])),
  eye: { x: 14.8, y: -12.6, r: 9.8, tall: 1.04, tilt: 0.12, right: "#3FA6FF", slit: 0.55 },
  shoulder: { x: 20.5, y: 11 },
  bust: [41, -61],
  signs: { z: [42, -43], drop: [43, -28] },
  wears: { flower: { dye: 1 }, bow: { neck: true, size: 0.8, dye: 1 } },
  limbsInFront: true,
  hasTail: true,
  neck: 0.34,
  blush: 0.35,
  tailOut: 0.06,
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(15, 40);
    ctx.rotate(s.wag);
    s.fill(VAN_TAIL, s.down2("tail", -46, 10, C.mark, tone(C.mark, 0.24)));
    s.solid("tail", 22, -16, 30, "#4A1A20", 0.7, 0.4);
    ctx.clip();
    s.fade(s.d1 * 0.55, () =>
      s.strokes(tone(C.mark, -0.3), 3, (c) => {
        for (const [x0, y0, x1, y1] of [[20, -37, 42, -41], [19, -27, 40, -28], [18, -16, 40, -14], [10, -9, 28, 8]] as const) {
          c.moveTo(x0, y0);
          c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 2.6, x1, y1);
        }
      }),
    );
    ctx.restore();
  },
  torso(s, C) {
    s.fade(s.d1, () => {
      s.fill(VAN_BIB, C.belly);
      s.model("bib", 0, 20, 24, C.shadow, 0.35, 0);
    });
    paws(s, C, 10.6);
  },
  limb: (s, C) => arm(s, C),
  behind(s, C, head) {
    for (let side = -1; side <= 1; side += 2) {
      const long = 1 + 0.12 * s.up - 0.14 * s.down;
      ear(s, head, side, 0.7, 5, 0.16 - 0.16 * s.up + 0.98 * s.down, scaled(VAN_EAR, long), C.headBottom, scaled(VAN_EAR_IN, long), C.inner);
    }
  },
  face(s, C) {
    s.mark(VAN_PATCH, C.mark);
    s.mark(VAN_PATCH_L, C.mark);
  },
  out: 6,
  muzzle(s, C) {
    s.fade(s.d1 * 0.12, () => s.dot(0, 2.4, 10, 5.4, C.shadow));
    s.fill(VAN_SNOUT, C.light);
    mouth(s, C, 1.8, 4.8);
    nose(s, C, -3.2, 0.9);
  },
  front: (s, C) => whiskers(s, tone(C.shadow, 0.35), 20, 0.6, 15),
};

// ── The panda ───────────────────────────────────────────────────────────────

const PANDA_HEAD = new Outline(sym([0, -42.4], [15, -41.4], [29.6, -36.8], [38.8, -23.6], [40, -6], [33, 8.4], [19, 16.6], [0, 18.4]));
const PANDA_BODY = new Outline(sym([0, -14], [17, -12], [29, 2], [35, 21], [34, 39], [23, 50], [10, 51], [0, 51]));
const PANDA_PATCH = shape([7, -20], [12, -28.6], [20.6, -27.4], [26.6, -18], [26, -6.6], [18.6, -1], [10.6, -4], [6.6, -11]);
const PANDA_PATCH_L = shape([-7, -20], [-6.6, -11], [-10.6, -4], [-18.6, -1], [-26, -6.6], [-26.6, -18], [-20.6, -27.4], [-12, -28.6]);
const PANDA_YOKE = sym([0, -16], [30, -14], [44, 6], [40, 25], [22, 24], [0, 29]);
const PANDA_SNOUT = sym([0, -5], [6, -5.6], [10.4, -1], [9, 5], [4, 7.4], [0, 7.6]);

export const panda: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFFFFF", headBottom: "#EEEFF5", bodyTop: "#F2F3F8", bodyBottom: "#FFFFFF",
    belly: "#FFFFFF", bellyMark: "#D9DCE8", wing: "#23262F", wingTip: "#353A47", wingEdge: "#5A6276",
    shadow: "#2C3160", line: "#16181F", lash: "#EEF1FA", lid: "#3A3F4D", irisRim: "#050608", iris: "#A8713C", pupil: "#080706",
    beak: "#16181F", beakDark: "#0C0D11", nose: "#16181F", mouth: "#5A2230", feet: "#2A2E39", crease: "#565E72",
    mark: "#262A34", light: "#FFFFFF", inner: "#4A5164",
  },
  head: PANDA_HEAD,
  body: PANDA_BODY,
  eye: { x: 15.4, y: -13.4, r: 7.8 },
  shoulder: { x: 25, y: 10 },
  bust: [43, -51],
  signs: { bang: [50, -44], z: [32, -46], dots: [37, -50], drop: [46, -30], voice: [39, -11] },
  wears: { flower: { dye: 1 } },
  limbsInFront: true,
  neck: 0.36,
  blush: 0.45,
  torso(s, C) {
    s.ctx.save();
    PANDA_BODY.path(s.ctx, 0.09 * s.puff, 1, true);
    s.ctx.clip();
    s.fill(PANDA_YOKE, C.mark);
    s.ctx.restore();
    paws(s, C, 12, 1.12);
  },
  limb(s, C) {
    s.ctx.scale(1.12, 1);
    arm(s, C);
  },
  behind(s, C, head) {
    for (let side = -1; side <= 1; side += 2) {
      onCrown(s, head, side, 0.88, -1.4 - 2.4 * s.up + 3 * s.down + s.lag * 2 + s.twitch(side) * 4, (f) => {
        const k = 1 + 0.12 * s.small;
        s.dot(1.6, 0, 10.4 * f * k, 10 * k, C.mark);
        s.solid("ear", 1.6, 0, 11, "#000000", 0.4, 0.5);
        s.fade(s.d1, () => s.dot(1.6, 1.4, 5.4 * f, 5.2, C.inner));
      });
    }
  },
  face(s, C) {
    s.mark(PANDA_PATCH, C.mark);
    s.mark(PANDA_PATCH_L, C.mark);
  },
  out: 6,
  muzzle(s, C) {
    s.fade(s.d1 * 0.14, () => s.dot(0, 2.6, 11.4, 7, C.shadow));
    s.fill(PANDA_SNOUT, C.light);
    mouth(s, C, 2.4, 4.4);
    nose(s, C, -2.8, 1.14);
  },
};
