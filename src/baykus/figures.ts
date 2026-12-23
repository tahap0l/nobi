// The ones that are no animals: robot, ghost, astronaut and cloud (see cast.ts).

import { roundRect } from "../core/round-rect";
import type { Character, Palette } from "./cast";
import { COMMON, onCrown, spiral, tone } from "./parts";
import { Outline, shape, sym, type Stage } from "./stage";

const TAU = Math.PI * 2;

/** A closed curve, once round: a rounded box as a path, for a clip or a fill. */
function box(s: Stage, x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient): void {
  s.ctx.beginPath();
  roundRect(s.ctx, x, y, w, h, r);
  s.ctx.fillStyle = color;
  s.ctx.fill();
}

// ── The robot ───────────────────────────────────────────────────────────────
// An old workshop hand: enamel the colour of steel in the morning, worn through
// to the copper at its corners, a pale face plate, two lenses behind shutters.
// The lamp on its antenna and the three on its chest take the colour of what
// goes on.

const ROBOT_HEAD = new Outline(sym([0, -42], [20, -42.4], [34, -41.4], [39.6, -35], [40, -16], [39.4, 2], [34, 9.4], [20, 11.4], [0, 11.6]));
const ROBOT_BODY = new Outline(sym([0, 14.6], [15, 14.8], [25.4, 18], [29.6, 27], [29.4, 38], [24.4, 45.4], [12, 47.6], [0, 47.8]));
const FACE_PLATE = sym([0, -35], [17, -35.4], [28, -33.6], [31.6, -26], [31.4, -11], [29.6, 0], [23.6, 5.8], [12, 7], [0, 7.2]);
const GLOSS = shape([-34, -30], [-31, -36.6], [-20, -39.6], [2, -40.4], [1.6, -38.8], [-18, -37.8], [-28, -34.8], [-31.4, -29]);
/** Where the enamel has gone: corners that have met a door or two. */
const WORN = [
  shape([40.6, -3], [37.6, -1.6], [37, 2.4], [33.4, 4.4], [32.4, 8], [28, 9.4], [27.4, 13], [44, 13]),
  shape([-41, -39], [-41, -30], [-38, -31], [-36.6, -34.4], [-33.4, -35.8], [-33, -38.4], [-29, -39.6], [-28.6, -44]),
  shape([-41, -4], [-38.4, -3.4], [-37.8, 0.4], [-38.8, 3], [-41, 3]),
];
const CHEST = sym([0, 18.6], [11, 18.8], [16.4, 20.6], [17.4, 27], [16, 34], [9.4, 36.8], [0, 37]);
const BOOT = sym([0, 41.6], [5.4, 41.8], [8.8, 44], [10.6, 47.6], [10.4, 51.2], [4, 51.8], [0, 51.8]);
const CUFF = shape([-4.2, -1.4], [-6.8, 4.6], [-7, 10.6], [-4.4, 12.6], [2.6, 12.6], [5.4, 10.4], [5, 4], [3.4, -1.6]);
const FINGER = shape([-6.2, 11.4], [-8, 15.4], [-6.8, 19.6], [-3, 21.2], [-2.8, 18.2], [-4, 16.4], [-3, 13.4], [-0.6, 11.4]);
const CLOTH = shape([-8.6, 14.4, 1], [0, 12.6], [8.4, 14.8, 1], [7, 21], [8.8, 27.4, 1], [0, 26], [-8, 28, 1], [-7.2, 21]);
const THUMB = shape([4.8, 11.4], [6.8, 15], [5.6, 19], [2, 20.6], [1.8, 17.8], [2.8, 16], [1.8, 13.2], [-0.4, 11.4]);

/** How much of a mood's colour is on it. Two colours never mix: one fades out before the next comes up. */
const strong = (s: Stage): number => (s.glow.color === CALM ? 0 : Math.min(1, s.glow.a * 1.6));
/** The light of an idle mascot, in owl.ts: no colour of anything. */
const CALM = "#DCE6FF";
/** What its lamps burn in: the colour of what goes on, or its own. */
const burning = (s: Stage, C: Palette): string => (s.glow.color === CALM || s.asleep > 0.5 ? C.iris : s.glow.color);

/** How brightly each of its three lights burns. */
function lights(s: Stage, i: number): number {
  const beat = (rate: number, off = 0) => (s.still ? 0.75 : 0.5 + 0.5 * Math.sin(s.t * rate - off));
  const idle = i === 0 ? 0.3 + 0.35 * beat(1.3) : 0.08;
  // At work they run, one after the other.
  const run = s.still ? 0.35 + 0.3 * i : Math.max(0, 1 - 1.5 * (((s.t * 1.9 - i / 3) % 1) + 1) % 1);
  const calm = Math.max(0, 1 - s.working - s.thinking - s.danger - s.approval - s.question - s.finished - s.error - s.asleep - s.listening);
  return Math.min(
    1,
    calm * idle + s.working * (0.12 + run) + s.thinking * (0.2 + 0.8 * beat(3, i * 1.1)) + s.danger * (0.62 + 0.38 * beat(12)) +
      (s.approval + s.question + s.listening) * (0.6 + 0.4 * beat(4.8)) + s.finished + s.error * (i === 1 && !s.still ? (Math.sin(s.t * 23) * Math.sin(s.t * 7.1) > 0.2 ? 0.7 : 0.1) : 0.06) +
      s.asleep * (i === 2 ? 0.35 : 0),
  );
}

/** A small lamp of glass, `color` when it burns; `halo` is how far its light reaches, against its size. */
function lamp(s: Stage, id: string, x: number, y: number, r: number, color: string, on: number, halo: number, shine = on): void {
  const { ctx } = s;
  if (shine > 0.02) {
    s.fade(shine * s.d1, () => {
      ctx.fillStyle = s.grad(`${id}/halo/${color}`, (c) => {
        const g = c.createRadialGradient(x, y, r * 0.6, x, y, r * halo);
        g.addColorStop(0, `${color}b0`);
        g.addColorStop(0.4, `${color}40`);
        g.addColorStop(1, `${color}00`);
        return g;
      });
      ctx.fillRect(x - r * halo, y - r * halo, 2 * r * halo, 2 * r * halo);
    });
  }
  s.dot(x, y, r, r, "#17222A");
  s.fade(on, () => s.dot(x, y, r * 0.9, r * 0.9, color));
  s.fade(on * on * 0.6, () => s.dot(x, y + r * 0.2, r * 0.5, r * 0.44, "#FFFFFF"));
  s.fade(0.75 * s.d1, () => s.dot(x - r * 0.32, y - r * 0.42, r * 0.3, r * 0.2, "#FFFFFF", -0.5));
}

export const robot: Character = {
  colors: {
    ...COMMON,
    headTop: "#36839A", headBottom: "#82C9D6", bodyTop: "#31788F", bodyBottom: "#78C0CE",
    belly: "#FBF1DC", bellyMark: "#BFA988", wing: "#3A8096", wingTip: "#84CAD6", wingEdge: "#D6F2F5",
    shadow: "#0A2236", line: "#1A2C34", lid: "#5FA9BA", irisRim: "#0E1A21", iris: "#5CE4F4", pupil: "#07151B",
    beak: "#DB8C52", beakDark: "#8E4A22", nose: "#1A2C34", mouth: "#142A32", feet: "#A9B7C0", crease: "#4E5E6A",
    blush: "#F0A078", mark: "#DB8C52", light: "#FBF1DC", inner: "#8E4A22",
  },
  head: ROBOT_HEAD,
  body: ROBOT_BODY,
  eye: { x: 14.4, y: -16.4, r: 9, socket: 1.34 },
  shoulder: { x: 28.4, y: 22 },
  bust: [45, -54],
  limbsInFront: true,
  fluff: 0,
  neck: 0.3,
  torso(s, C) {
    const { ctx } = s;
    // The neck: rings of a bellows between the body and the head, wherever that is.
    const lean = Math.sin(s.roll);
    for (let i = 0; i < 3; i++) {
      const u = i / 2;
      const x = lean * -2.4 * u;
      const y = 15.4 - (5.6 - s.headDy) * u;
      s.dot(x, y, 12.6 - 1.4 * (i % 2), 3.4, i % 2 ? C.crease : C.feet);
      s.model(`neck${i}`, 0, 13, 13, C.shadow, 0.7, 0.4);
    }
    // The chest plate, its three lights and a grille.
    s.fill(CHEST, s.down2("chest", 18, 37, C.belly, tone(C.belly, -0.14)));
    s.model("chest", 0, 26, 20, "#7A5226", 0.4, 0.3);
    s.fade(s.d1 * 0.8, () => {
      s.path(CHEST);
      ctx.strokeStyle = C.inner;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    });
    for (let i = 0; i < 3; i++) lamp(s, `chest${i}`, (i - 1) * 8.8, 23.6, 3 + 0.5 * s.small, burning(s, C), lights(s, i), 2.6);
    s.fade(s.d1, () =>
      s.strokes(C.bellyMark, 1.3, (c) => {
        for (const y of [29.4, 32, 34.6]) {
          const w = 9.4 - (y - 29.4) * 0.5;
          c.moveTo(-w, y);
          c.lineTo(w, y);
        }
      }),
    );
    // The seam it was put together at.
    s.fade(s.d1 * s.d2 * 0.55, () =>
      s.strokes(C.shadow, 0.9, (c) => {
        c.moveTo(-26.4, 40.4);
        c.quadraticCurveTo(0, 44, 26.4, 40.4);
      }),
    );
    for (const side of [-1, 1]) {
      const boot = () => {
        box(s, -4.4, 43, 8.8, 5, 1.6, C.crease);
        s.fill(BOOT, C.feet);
        s.solid("boot", 0, 46, 11, C.shadow, 0.7, 0.5);
        s.fade(s.d1, () => box(s, -10.6, 49.2, 21.2, 2.8, 1, C.crease));
      };
      s.foot(side * 11.8, boot, 0.6);
    }
  },
  limb(s, C, raise, side) {
    const { ctx } = s;
    ctx.scale(0.93, 0.93);
    // A shoulder, a hose, an elbow, a cuff of enamel and two fingers. The hose
    // gives where the hand has to reach further.
    const more = side > 0 ? s.touch * (12 + (s.still ? 0 : 2.4 * Math.cos(s.t * 11))) : 0;
    s.strokes(C.crease, 6.4, (c) => {
      c.moveTo(0, 0);
      c.lineTo(-2.4, 10 + more);
    });
    s.fade(s.d1 * 0.8, () =>
      s.strokes(C.feet, 1.1, (c) => {
        for (let y = 3.6; y < 9 + more; y += 2.4) {
          c.moveTo(-3.6 - y * 0.2, y);
          c.lineTo(2.2 - y * 0.2, y + 0.5);
        }
      }),
    );
    s.dot(0, -0.4, 5.8, 5.8, C.mark);
    s.solid("shoulder", 0, -0.4, 6.4, C.inner, 0.8, 0.8);
    ctx.save();
    ctx.translate(-2.4, 10.8 + more);
    ctx.rotate(-0.16 + 0.26 * Math.min(1, raise));
    const grip = 0.1 * Math.min(1, raise);
    if (side > 0 && s.touch > 0.05) {
      // The cloth it polishes its lenses with.
      s.fade(Math.min(1, s.touch * 3), () => {
        s.fill(CLOTH, "#F7C95C");
        s.solid("cloth", 0, 20, 12, "#8A4A12", 0.6, 0.6);
        s.fade(s.d1, () =>
          s.strokes("#D98E2B", 1, (c) => {
            c.moveTo(-5.4, 16.4);
            c.quadraticCurveTo(-1, 21, 5, 25.4);
            c.moveTo(5.6, 17);
            c.quadraticCurveTo(1, 20, -3.4, 25);
          }),
        );
      });
    }
    for (const [finger, k] of [[FINGER, 1], [THUMB, -1]] as const) {
      ctx.save();
      ctx.rotate(k * grip);
      s.fill(finger, C.feet);
      s.solid(k > 0 ? "finger" : "thumb", -1, 16, 9, C.shadow, 0.7, 0.5);
      ctx.restore();
    }
    s.fill(CUFF, s.down2("cuff", -2, 13, C.wing, C.wingTip));
    s.solid("cuff", -1, 5, 10, C.shadow, 0.7, 0.5);
    s.fade(s.d1, () =>
      s.strokes(C.mark, 1.5, (c) => {
        c.moveTo(-6, 10.4);
        c.quadraticCurveTo(-1, 12, 4.4, 10.2);
      }),
    );
    ctx.restore();
  },
  behind(s, C, head) {
    const { ctx } = s;
    // Dials for ears: they turn when it pricks them up.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * (s.a * Math.max(0.2, Math.abs(s.c0)) + 0.6), -13 + s.lag * 0.8);
      ctx.scale(side * (1 + 0.18 * s.up), 1);
      box(s, -4, -8.6, 8.8, 17.2, 3.4, C.mark);
      s.solid("dial", 0, 0, 10, C.inner, 0.8, 0.7);
      s.fade(s.d1 * 0.7, () =>
        s.strokes(C.inner, 0.9, (c) => {
          for (const y of [-4.6, -1.6, 1.4, 4.4]) {
            const turned = y + 1.4 * Math.sin(3 * s.up + s.twitch(side) * 4);
            c.moveTo(1.4, turned);
            c.lineTo(4.6, turned);
          }
        }),
      );
      ctx.restore();
    }
    // The antenna: a spring at its foot, a rod that bends after every move, a lamp.
    onCrown(s, head, -1, 0.5, 2.6, () => {
      const bend = 0.12 - s.lag * 0.9 - s.quiver * 1.6 - s.flick * 0.9 + 0.95 * s.down - 0.1 * s.up;
      const long = 9 * (1 + 0.4 * s.up - 0.12 * s.down);
      s.dot(0, -0.6, 5, 3.2, C.mark);
      s.solid("socket", 0, -1, 6, C.inner, 0.8, 0.5);
      ctx.rotate(bend * 0.4);
      s.strokes(C.crease, 2.4, (c) => {
        c.moveTo(0, -2);
        c.lineTo(0, -7.6);
      });
      s.fade(s.d1, () =>
        s.strokes(C.feet, 1.5, (c) => {
          for (let i = 0; i < 3; i++) {
            c.moveTo(-2.5, -2.9 - i * 1.9);
            c.lineTo(2.5, -3.8 - i * 1.9);
          }
        }),
      );
      const [tx, ty] = [Math.sin(bend) * long, -7.6 - Math.cos(bend) * long];
      s.strokes(C.feet, 2.2 + 0.8 * s.small, (c) => {
        c.moveTo(0, -7.6);
        c.quadraticCurveTo(0, -7.6 - long * 0.6, tx, ty);
      });
      // Its lamp always burns, low while it sleeps; what beats is the light it throws.
      const beat = s.still ? 0.8 : 0.62 + 0.38 * Math.sin(s.t * (2 + 3 * s.approval + 9 * s.danger));
      lamp(s, "lamp", tx, ty - 2.8, 4.8 + 0.8 * s.small, burning(s, C), (0.86 + 0.14 * strong(s)) * (1 - 0.6 * s.asleep), 3, (0.3 + 0.7 * strong(s)) * beat * (1 - s.asleep));
    });
  },
  face(s, C) {
    const { ctx } = s;
    // Enamel shines, and wears.
    s.fade(s.d1 * 0.32, () => s.mark(GLOSS, "#FFFFFF", s.py * 0.3));
    s.fade(s.d1 * s.d2, () => {
      for (const p of WORN) {
        s.mark(p, C.mark, 0);
        ctx.strokeStyle = C.inner;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    });
    if (!s.wrap(FACE_PLATE)) return;
    ctx.fillStyle = s.down2("plate", -35, 7, C.light, tone(C.light, -0.1));
    ctx.fill();
    s.model("plate", 0, -14, 34, "#7A5226", 0.42, 0.3);
    s.fade(s.d1 * 0.9, () => {
      s.wrap(FACE_PLATE);
      ctx.strokeStyle = C.inner;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    });
    s.fade(s.d1 * s.d2, () => {
      for (const [x, y] of [[-26.6, -30], [26.6, -30], [-24.6, 1], [24.6, 1]] as const) {
        const f = s.facing(x);
        if (f > 0.1) s.dot(s.at(x), y + s.py, 1.2 * f, 1.2, C.bellyMark);
      }
    });
  },
  eyeball(s, C, side, r, open) {
    lens(s, C, side, r, open);
  },
  corner: 24,
  front(s, C) {
    // Turned, it shows the dial on the side of its head.
    for (const side of [-1, 1]) {
      const round = Math.cos((side * Math.PI) / 2 + s.yaw);
      if (round < 0.12) continue;
      const x = s.a * Math.sin((side * Math.PI) / 2 + s.yaw) + side * 1.4;
      s.dot(x, -13, 8.4 * round, 8.6, C.mark);
      s.solid("turned", x, -13, 9, C.inner, 0.8, 0.6);
      s.fade(s.d1 * 0.8, () => s.dot(x, -13, 4 * round, 4.2, C.inner));
    }
  },
  out: 1,
  muzzle(s, C) {
    const y = 0.4;
    const o = s.mouth;
    if (o > 0.02) {
      // A slot that opens on three bars of light: that is where its voice comes from.
      const [w, h] = [7.6 + 0.8 * o, 1.5 + 2.9 * o];
      box(s, -w, y - h, 2 * w, 2 * h, Math.min(3, h), C.mouth);
      s.strokes(C.iris, 1.6, (c) => {
        for (let k = -2; k <= 2; k++) {
          const tall = Math.max(0.2, h - 1.5) * (s.still ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(s.t * 19 + k * 1.9)));
          c.moveTo(k * 2.9, y - tall);
          c.lineTo(k * 2.9, y + tall);
        }
      });
      return;
    }
    const curl = 3 + 2 * s.happy - 5.4 * Math.min(1, Math.max(0, -s.slant)) - 3.4 * Math.max(0, s.slant);
    s.strokes(C.line, 1.8, (c) => {
      c.moveTo(-5.6, y);
      c.quadraticCurveTo(0, y + curl, 5.6, y);
    });
    for (const k of [-1, 1]) s.dot(k * 5.9, y, 1.5, 1.5, C.line);
  },
  nape(s, C, x, k) {
    s.strokes(C.shadow, 2, (c) => {
      for (const y of [-24, -18, -12]) {
        c.moveTo(x - 9 * k, y);
        c.lineTo(x + 9 * k, y);
      }
    });
  },
  neckwear(s, C, accent, _y) {
    // A ring round its neck: of copper, or in the session's colour.
    const { ctx } = s;
    const y = 12.6;
    ctx.beginPath();
    ctx.ellipse(0, y, 16.6, 5, 0, 0.04 * Math.PI, 0.96 * Math.PI);
    ctx.strokeStyle = accent ?? C.mark;
    ctx.lineWidth = Math.max(accent ? 5 : 3.4, (accent ? 2 : 1) * s.px);
    ctx.stroke();
    s.fade(0.45 * s.d1, () => {
      ctx.beginPath();
      ctx.ellipse(0, y - 1.3, 16.6, 5, 0, 0.1 * Math.PI, 0.7 * Math.PI);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    });
  },
};

/** What its eyes burn in. A lamp does not turn from blue to red: one goes out, the other comes on. */
function lit(s: Stage, C: Palette): readonly [color: string, level: number] {
  if (s.red > 0.25) return [C.irisRed, Math.min(1, (s.red - 0.25) * 4)];
  if (s.amber > 0.5) return [C.irisAmber, (s.amber - 0.5) * 2];
  return [C.iris, 1 - Math.max(s.amber * 2, s.red * 4)];
}

/** An eye of the robot's: glass in a ring of copper, a light round its pupil, and two shutters. */
function lens(s: Stage, C: Palette, side: number, r: number, open: number): void {
  const { ctx } = s;
  const R = r * 1.3;
  s.dot(0, 0, R, R, C.mark);
  s.model("ring", 0, 0, R, C.inner, 0.85, 0.8);
  s.dot(0, 0, r * 1.05, r * 1.05, C.irisRim);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  const [color, level] = lit(s, C);
  const joy = s.happy;
  if (joy < 0.98 && s.dizzy < 0.98) {
    s.fade((1 - joy) * (1 - s.dizzy), () => {
      // The glow round the pupil, and the blades that set it.
      s.fade(0.3 + 0.7 * level, () => s.dot(0, 0, r * 0.92, r * 0.92, color));
      s.fade(s.d1, () => {
        s.dot(0, 0, r * 0.92, r * 0.92, s.grad("lens/deep", (c) => {
          const g = c.createRadialGradient(0, r * 0.3, r * 0.2, 0, 0, r);
          g.addColorStop(0, "#ffffff66");
          g.addColorStop(0.55, "#ffffff00");
          g.addColorStop(1, "#04182288");
          return g;
        }));
      });
      const pr = r * 0.52 * (1 - s.love) * s.pupil;
      const [px, py] = [s.gazeX * r * 0.36, -s.gazeY * r * 0.36];
      s.dot(px, py, pr, pr, C.pupil);
      s.heartEye(r);
      s.fade(Math.max(s.d1, 0.7), () => {
        s.dot(px * 0.4 - r * 0.3, py * 0.4 - r * 0.36, r * 0.26, r * 0.26, "#FFFFFF");
        s.fade(0.8 * s.d2, () => s.dot(px * 0.4 + r * 0.26, py * 0.4 + r * 0.3, r * 0.11, r * 0.11, "#FFFFFF"));
      });
    });
  }
  if (s.dizzy > 0.02) s.fade(s.dizzy, () => spiral(s, r, side, color));
  if (joy > 0.02) {
    // Glad, the glass goes dark and smiles in light.
    s.fade(joy, () => {
      s.dot(0, 0, r, r, C.irisRim);
      s.strokes(color, Math.max(3, 1.1 * s.px), (c) => {
        c.moveTo(-r * 0.6, r * 0.3);
        c.quadraticCurveTo(0, -r * 0.86, r * 0.6, r * 0.3);
      });
    });
  }
  // The shutters: two thirds from above, one from below, slanting with its mood.
  const shut = (1 - open) * (1 - joy);
  if (shut > 0.01 || Math.abs(s.slant) > 0.02) {
    const tilt = s.slant * r * 0.5 * (1 - joy) * side;
    const upper = -r + shut * 1.4 * r;
    const lower = r - shut * 0.62 * r;
    ctx.beginPath();
    ctx.moveTo(-r - 1, -r - 6);
    ctx.lineTo(r + 1, -r - 6);
    ctx.lineTo(r + 1, upper - tilt);
    ctx.lineTo(-r - 1, upper + tilt);
    ctx.closePath();
    ctx.fillStyle = C.lid;
    ctx.fill();
    s.fade(s.d1 * 0.55, () =>
      s.strokes(C.shadow, 0.8, (c) => {
        for (let k = 1; k <= 3; k++) {
          c.moveTo(-r, upper + tilt - k * r * 0.36);
          c.lineTo(r, upper - tilt - k * r * 0.36);
        }
      }),
    );
    ctx.beginPath();
    ctx.moveTo(-r - 1, r + 2);
    ctx.lineTo(r + 1, r + 2);
    ctx.lineTo(r + 1, lower);
    ctx.lineTo(-r - 1, lower);
    ctx.closePath();
    ctx.fillStyle = C.lid;
    ctx.fill();
    s.strokes(C.line, Math.max(1.5, 0.7 * s.px), (c) => {
      c.moveTo(-r, upper + tilt);
      c.lineTo(r, upper - tilt);
      if (shut > 0.05) {
        c.moveTo(-r, lower);
        c.lineTo(r, lower);
      }
    });
  }
  ctx.restore();
}
