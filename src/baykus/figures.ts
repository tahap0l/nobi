// The ones that are no animals: robot, ghost, astronaut and cloud (see cast.ts).

import { roundRect } from "../core/round-rect";
import type { Character, Palette } from "./cast";
import { COMMON, onCrown, spiral, tone } from "./parts";
import { Outline, shape, sym, trace, type Pt, type Stage } from "./stage";

const TAU = Math.PI * 2;
const DOWN = Math.PI / 2;

/** What lies on the floor under one that floats: soft, `r` to either side of x. */
function floor(s: Stage, id: string, x: number, r: number, color: string, a: number): void {
  if (a <= 0.01 || r <= 0) return;
  const { ctx } = s;
  s.fade(a, () => {
    ctx.save();
    ctx.translate(x, 49.4);
    ctx.scale(r / 10, (0.13 * r) / 10);
    ctx.fillStyle = s.grad(id, (c) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 10);
      g.addColorStop(0, `${color}ff`);
      g.addColorStop(0.55, `${color}b0`);
      g.addColorStop(1, `${color}00`);
      return g;
    });
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  });
}

/** A rounded box, filled. */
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
const RAG = shape([-8.6, 14.4, 1], [0, 12.6], [8.4, 14.8, 1], [7, 21], [8.8, 27.4, 1], [0, 26], [-8, 28, 1], [-7.2, 21]);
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
        s.fill(RAG, "#F7C95C");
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

// ── The ghost ───────────────────────────────────────────────────────────────
// Old linen with somebody gentle in it: pearl above and thinner towards the hem,
// where what is behind it shows through. It has no feet. It floats over its own
// shadow, higher when it is glad, and sinks almost to the ground to sleep.

/** Its right side from the crown down, and the same for a head on its own, which ends below the face. */
const DRAPE: readonly Pt[] = [[25.4, -34.4], [34.4, -21], [36.2, -3], [34.8, 12], [35.4, 25], [38.6, 36]];
const DRAPE_ALONE: readonly Pt[] = [[25.4, -34.4], [34.4, -21], [36.4, -3], [35.6, 9]];
const LOBES = 4;

/** One closed curve, made anew for every frame: the curl on top leans after its moves, the hem never hangs quite still. */
class Cloth extends Outline {
  /** The frame it is drawn in. */
  now: Stage | null = null;
  private readonly q = new Float32Array(2 * 48);
  private readonly curl = new Float32Array(4 * 6);
  private n = 0;

  private put(x: number, y: number): void {
    this.q[2 * this.n] = x;
    this.q[2 * this.n + 1] = y;
    this.n++;
  }

  /** How far the cloth has blown to the side at `y`: nothing at the face, most at the hem. */
  blown(s: Stage, y: number): number {
    const low = Math.max(0, Math.min(1, (y - 4) / 42));
    return (2.6 * s.live * Math.sin(s.t * 1.15) - 17 * s.pace) * low * Math.sqrt(low);
  }

  /** The hem between fold `i` and the next: where it is gathered up. */
  gather(s: Stage, i: number): readonly [x: number, y: number] {
    const wide = s.alone ? 17.6 : 19.2;
    const y = s.alone ? 15 : 38.6 + 1.1 * s.live * Math.sin(s.t * 2.1 - i * 1.3 + 0.8) - 3 * s.lag;
    return [wide * (LOBES / 2 - 1 - i) + this.blown(s, y), y];
  }

  /** A crease along the inside of the curl, of the frame last drawn. */
  twist(ctx: CanvasRenderingContext2D): void {
    const { curl } = this;
    ctx.moveTo(curl[16], curl[17]);
    ctx.quadraticCurveTo(curl[8] + 0.2 * curl[10], curl[9] + 0.2 * curl[11], curl[0] - 0.5 * curl[2], curl[1] + 3);
  }

  override path(ctx: CanvasRenderingContext2D, amp = 0): void {
    const s = this.now;
    if (!s) return super.path(ctx, amp);
    this.n = 0;
    const side = s.alone ? DRAPE_ALONE : DRAPE;
    // Startled, it billows; asleep it lies down a little wider.
    const wide = (y: number) => 1 + (0.09 * s.puff + 0.05 * s.asleep) * Math.max(0, Math.min(1, (y + 6) / 40));
    for (const [x, y] of side) this.put(x * wide(y) + this.blown(s, y), y);
    const [gap, half, hang] = s.alone ? [17.6, 5.4, 20.6] : [19.2, 6.2, 45];
    for (let i = 0; i < LOBES; i++) {
      const wave = s.alone ? 0 : 2.6 * s.live * Math.sin(s.t * 2.1 - i * 1.3) + (i % 2 ? -1.8 : 0.8);
      const y = hang + wave - 5 * s.lag;
      const x = gap * (LOBES / 2 - 0.5 - i) * wide(y) + this.blown(s, y);
      this.put(x + half, y);
      this.put(x - half, y);
      if (i < LOBES - 1) this.put(...this.gather(s, i));
    }
    for (let i = side.length - 1; i >= 0; i--) this.put(-side[i][0] * wide(side[i][1]) + this.blown(s, side[i][1]), side[i][1]);
    // The curl: it leans with the head's turn, trails every move, stands up when it listens and wilts when it is low.
    const long = 18 + 6 * s.up - 5 * s.down + 3 * s.small;
    const bend =
      (1.5 + 0.17 * s.live * Math.sin(s.t * 1.9) + 1.3 * s.lag + 0.8 * s.down - 0.8 * s.up + s.flick) * s.c0 + 2 * s.quiver - 2.2 * s.pace;
    const { curl } = this;
    let [cx, cy] = [1.2 * s.c0, -37.4];
    for (let i = 0; i <= 5; i++) {
      const u = i / 5;
      const a = bend * u * u * 1.15;
      const w = 15.4 * Math.pow(1 - u, 2.1) + 1.5;
      curl[4 * i] = cx;
      curl[4 * i + 1] = cy;
      curl[4 * i + 2] = Math.cos(a) * w;
      curl[4 * i + 3] = Math.sin(a) * w;
      cx += (Math.sin(a) * long) / 5;
      cy -= (Math.cos(a) * long) / 5;
    }
    for (let i = 0; i <= 5; i++) this.put(curl[4 * i] - curl[4 * i + 2], curl[4 * i + 1] - curl[4 * i + 3]);
    this.put(cx, cy);
    for (let i = 5; i >= 0; i--) this.put(curl[4 * i] + curl[4 * i + 2], curl[4 * i + 1] + curl[4 * i + 3]);
    ctx.beginPath();
    trace(ctx, this.q, this.n);
  }
}

const CLOTH = new Cloth(sym([0, -52], ...DRAPE, [18, 45], [0, 45]));
const PATCH = shape([-24.4, 17.4, 1], [-15, 15.4, 1], [-13.4, 25, 1], [-22.8, 27.2, 1]);

export const ghost: Character = {
  colors: {
    ...COMMON,
    headTop: "#FAFFFD", headBottom: "#A6E8D2", bodyTop: "#DDF7EC", bodyBottom: "#A6E8D2",
    belly: "#FFFFFF", bellyMark: "#8FD9C2", wing: "#D8F6EB", wingTip: "#B4ECD9", wingEdge: "#FFFFFF",
    shadow: "#0F5A5C", line: "#1D4A4C", lid: "#C9F0E1", irisRim: "#1A2A44", iris: "#8E7CEB", pupil: "#150F2E",
    beak: "#1D4A4C", beakDark: "#1D4A4C", nose: "#1D4A4C", mouth: "#2B2A55", tongue: "#F08FB4", feet: "#A6E8D2", crease: "#7CCDB5",
    blush: "#FF9FB0", mark: "#7FD6BC", light: "#FFFFFF", inner: "#4FAE97",
  },
  head: CLOTH,
  eye: { x: 13.8, y: -13.4, r: 9, tall: 1.14 },
  shoulder: { x: 27.4, y: 9 },
  bust: [38, -55, 23],
  signs: { badge: -62 },
  limbsInFront: true,
  fluff: 0,
  blush: 0.6,
  glides: true,
  floats: (s) => 7.4 + 1.7 * s.live * Math.sin(s.t * 1.7) + 5 * s.happy + 2 * s.surprise - 5.4 * s.asleep - 2.6 * s.error,
  under(s) {
    // Its shadow, smaller and fainter the higher it is; in the dark a little light of its own.
    const near = Math.max(0.3, 1 - s.lift / 34);
    floor(s, "ghost/floor", s.aside + 4 * s.pace, 33 * near, "#2F8C7C", 0.62 * near * (1 - 0.8 * s.gone));
  },
  torso() {},
  behind(s) {
    CLOTH.now = s;
  },
  skin(s, C) {
    const { ctx } = s;
    s.fade(1 - 0.96 * s.gone, () => {
      ctx.fillStyle = s.grad(s.alone ? "ghost/face" : "ghost/cloth", (c) => {
        const g = c.createLinearGradient(0, -50, 0, s.alone ? 24 : 47);
        g.addColorStop(0, C.headTop);
        g.addColorStop(0.45, "#E6FAF2f6");
        g.addColorStop(0.68, "#C6F1E2d8");
        g.addColorStop(1, "#8FDDC690");
        return g;
      });
      ctx.fill();
      s.model("ghost", 0, -6, 42, C.shadow, 0.55, 0.9);
      // A small light in it, in the colour of what goes on.
      if (!s.alone) {
        const { color, a } = s.glow;
        s.fade(s.d1 * (0.3 + 0.5 * a) * (s.still ? 1 : 0.88 + 0.12 * Math.sin(s.t * 2.3)), () => {
          ctx.fillStyle = s.grad(`ghost/light/${color}`, (c) => {
            const g = c.createRadialGradient(0, 24, 0, 0, 24, 30);
            g.addColorStop(0, `${color}ff`);
            g.addColorStop(0.5, `${color}66`);
            g.addColorStop(1, `${color}00`);
            return g;
          });
          ctx.fill();
        });
      }
    });
    // Its edge: what is left when it fades away.
    s.fade(0.42 + 0.2 * s.small + 0.6 * s.gone, () => {
      ctx.strokeStyle = s.gone > 0.4 ? C.mark : C.inner;
      ctx.lineWidth = Math.max(1.1 + 0.9 * s.gone, 0.75 * s.px);
      ctx.stroke();
    });
    if (s.glow.a > 0.4 && s.d1 > 0.01) {
      s.fade(s.d1 * s.glow.a * 0.85, () => {
        ctx.strokeStyle = s.grad(`ghost/edge/${s.glow.color}`, (c) => {
          const g = c.createLinearGradient(-30, -30, 34, 30);
          g.addColorStop(0, `${s.glow.color}20`);
          g.addColorStop(0.5, `${s.glow.color}30`);
          g.addColorStop(1, `${s.glow.color}ff`);
          return g;
        });
        ctx.lineWidth = Math.max(2, 1.2 * s.px);
        ctx.stroke();
      });
    }
  },
  face(s, C) {
    if (s.alone) return;
    const { ctx } = s;
    s.fade(1 - 0.9 * s.gone, () => {
      // The folds it hangs in, up from where the hem is gathered, and the twist of the curl.
      s.fade(s.d1 * s.d2 * 0.4, () => s.strokes(C.crease, 1.3, (c) => CLOTH.twist(c)));
      s.fade(s.d1 * 0.5, () =>
        s.strokes(C.crease, 1.7, (c) => {
          for (let i = 0; i < LOBES - 1; i++) {
            const [x, y] = CLOTH.gather(s, i);
            c.moveTo(x, y - 1.5);
            c.quadraticCurveTo(x * 0.96 + 1.4, y - 9, x * 0.86, y - (i === 1 ? 13 : 17));
          }
        }),
      );
      // It has been mended.
      if (s.c0 < 0.2) return;
      s.fade(s.d1, () => {
        ctx.save();
        ctx.translate(s.at(-19) + 19 + CLOTH.blown(s, 21), 0);
        s.fill(PATCH, C.mark);
        s.strokes(C.inner, 1, (c) => {
          for (const [x0, y0, x1, y1] of [
            [-23.4, 14.8, -22.6, 18.8], [-19.4, 14, -18.6, 18], [-15.2, 17.6, -12.2, 17], [-14.6, 22, -11.6, 21.4], [-17.6, 24.2, -16.8, 28.2], [-21.8, 25, -21, 29], [-25.4, 23.6, -21.8, 23], [-26, 19.8, -22.4, 19.2],
          ] as const) {
            c.moveTo(x0, y0);
            c.lineTo(x1, y1);
          }
        });
        ctx.restore();
      });
    });
  },
  limb(s, C, raise, side) {
    // Two corners of the cloth, without a bone in them.
    const { ctx } = s;
    const sway = s.live * Math.sin(s.t * 1.9 + side * 1.2) * 0.4;
    s.taper(0, -2, 26, DOWN + 0.2, 14.6, 7.6, (u) => 0.3 + sway * u + 0.8 * Math.min(1, raise) * u - 1.5 * s.lag * u);
    s.fade(1 - 0.96 * s.gone, () => {
      ctx.fillStyle = s.grad("sleeve", (c) => {
        // It comes out of the cloth without a seam.
        const g = c.createLinearGradient(3, -4, -2, 25);
        g.addColorStop(0, `${C.wing}00`);
        g.addColorStop(0.44, C.wing);
        g.addColorStop(1, C.wingTip);
        return g;
      });
      ctx.fill();
      s.fade(s.d1 * 0.55, () => {
        ctx.fillStyle = s.grad("sleeve/shade", (c) => {
          const g = c.createLinearGradient(-9, 6, 8, 13);
          g.addColorStop(0, `${C.shadow}00`);
          g.addColorStop(0.45, `${C.shadow}00`);
          g.addColorStop(1, `${C.shadow}88`);
          return g;
        });
        ctx.fill();
      });
    });
    s.fade(0.5 + 0.5 * s.gone, () => {
      ctx.strokeStyle = s.grad(s.gone > 0.4 ? "sleeve/line" : "sleeve/seam", (c) => {
        const g = c.createLinearGradient(0, 0, 0, 14);
        const color = s.gone > 0.4 ? C.mark : C.inner;
        g.addColorStop(0, `${color}00`);
        g.addColorStop(1, color);
        return g;
      });
      ctx.lineWidth = Math.max(1.1 + 0.9 * s.gone, 0.6 * s.px);
      ctx.stroke();
    });
  },
  out: 1,
  muzzle(s, C) {
    const o = s.mouth;
    if (o > 0.02) {
      s.dot(0, 3.4 + 1.6 * o, 2.6 + 1.8 * o, 1.4 + 4.4 * o, C.mouth);
      s.fade(o, () => s.dot(0, 5.4 + 3.4 * o, 1.6 + 1.2 * o, 1.6 * o, C.tongue));
      return;
    }
    const curl = 3 + 2 * s.happy - 5.6 * Math.min(1, Math.max(0, -s.slant)) - 3.6 * Math.max(0, s.slant);
    s.strokes(s.gone > 0.5 ? C.mark : C.line, 1.8, (c) => {
      c.moveTo(-3.8, 2.6);
      c.quadraticCurveTo(0, 2.6 + curl, 3.8, 2.6);
    });
  },
  nape() {},
  neckwear(s, _C, accent) {
    if (accent === null) return;
    // A ribbon round it below the face, tied in a bow, that goes where the cloth goes.
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, 8 + s.headDy);
    ctx.rotate(s.roll);
    ctx.translate(0, -8);
    const x = CLOTH.blown(s, 16);
    ctx.beginPath();
    ctx.ellipse(x, 9.4, 34.4, 8.6, 0, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(4.8, 2 * s.px);
    ctx.stroke();
    s.fade(s.d1, () => {
      for (const k of [-1, 1]) {
        ctx.save();
        ctx.translate(x + 14, 17);
        ctx.scale(k, 1);
        ctx.rotate(-0.1 - 0.5 * s.lag);
        s.fill(BOW, accent);
        s.model("bow", 5, 0, 8, "#101426", 0.7, 0.8);
        ctx.restore();
      }
      s.dot(x + 14, 17, 2.7, 2.9, accent);
      s.model("knot", x + 14, 17, 3.4, "#101426", 0.6, 1);
      s.fade(0.45, () => {
        ctx.beginPath();
        ctx.ellipse(x, 8, 34.4, 8.6, 0, 0.32 * Math.PI, 0.86 * Math.PI);
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      });
    });
    ctx.restore();
  },
};
const BOW = shape([0, 0], [4, -5.6], [10.6, -5.4], [11.6, 0.6], [9, 5.4], [3.6, 3.4]);

// ── The astronaut ───────────────────────────────────────────────────────────
// A great round helmet with a face in the dark of its glass: eyes with stars in
// them, freckles like a constellation. A white suit with one warm stripe, a pack
// on its back, and next to no weight.

const HELMET = new Outline(sym([0, -50.4], [17.6, -49.8], [33.4, -41.8], [42.2, -26], [42.4, -8], [35.4, 8], [20.6, 17], [0, 18.4]));
const SUIT = new Outline(sym([0, 6], [14, 7], [24.4, 12.6], [28.6, 24], [28.4, 37], [21, 45.4], [10, 47.4], [0, 47.6]));
const GLASS_RIM = sym([0, -41.6], [15.6, -41], [29, -34.2], [35.8, -21.4], [35.6, -4.8], [28.4, 7.2], [14.4, 12.8], [0, 13.4]);
const GLASS = sym([0, -38.8], [14.6, -38.2], [26.6, -32], [33, -20.4], [32.8, -5.4], [26.2, 5], [13.4, 10.2], [0, 10.8]);
/** The stripe over its crown. */
const STRIPE = shape([-5.4, -50], [5.4, -50], [6, -40], [6.2, -33], [-6.2, -33], [-6, -40]);
const PACK = sym([0, -2], [27, -1.4], [37, 3.6], [38.8, 15], [38, 30], [31, 37.4], [0, 38]);
const SLEEVE = shape([1, -5.4], [-6.4, -4], [-10, 4], [-9.8, 13], [-6.6, 19], [2.6, 18.6], [5.6, 11], [5.6, 0]);
const GLOVE = shape([-7.8, 17], [-1.6, 15.8], [3.8, 17], [5, 22], [1.4, 27.4], [-4.4, 27.6], [-8.6, 23.4]);
const THUMB_OF_GLOVE = shape([2.4, 17.4], [6.6, 18.2], [8, 21.8], [5.4, 23.8], [2, 22.4]);
const MOON_BOOT = sym([0, 38.6], [6, 38.8], [9.4, 41.4], [11.4, 46.4], [11, 51], [4, 51.8], [0, 51.8]);
/** Freckles: where they are, and which of them a line joins. */
const FRECKLES = [[19.6, -1.4, 0.9], [23.4, -4.4, 1.2], [27, -2, 0.8], [24.8, 1.2, 0.9]] as const;

export const astronaut: Character = {
  colors: {
    ...COMMON,
    headTop: "#FFFFFF", headBottom: "#D3DBEE", bodyTop: "#D6DEF1", bodyBottom: "#F6F8FF",
    belly: "#C9D2E8", bellyMark: "#7E8BB4", wing: "#EEF2FC", wingTip: "#FFFFFF", wingEdge: "#FFFFFF",
    shadow: "#2B3272", line: "#10163A", lash: "#DCE6FF", lid: "#232C62", irisRim: "#F3F6FF", iris: "#7FA4FF", pupil: "#0A0E2C",
    beak: "#DCE6FF", beakDark: "#9AA7D2", nose: "#DCE6FF", mouth: "#0A0E2C", tongue: "#FF8E86", feet: "#7886B6", crease: "#55618C",
    blush: "#FF8D93", mark: "#FF7D63", light: "#FFFFFF", inner: "#C2503C",
  },
  head: HELMET,
  body: SUIT,
  eye: { x: 14.2, y: -16, r: 9, star: true },
  shoulder: { x: 26, y: 15.4 },
  bust: [43, -51],
  limbsInFront: true,
  fluff: 0,
  neck: 0.42,
  frames: "#FFB98A",
  light: 1.75,
  gait: { stride: 1, hold: 0.19, up: 5, bob: 11, leaps: true },
  // Never quite with its weight on the ground.
  floats: (s) => 0.9 * s.live * (1 + Math.sin(s.t * 1.15)) * (1 - s.asleep) * (1 - Math.abs(s.pace)),
  under(s) {
    if (s.lift < 0.3) return;
    const near = Math.max(0.35, 1 - s.lift / 44);
    floor(s, "astronaut/floor", s.aside, 31 * near, "#3A4474", 0.5 * near * Math.min(1, s.lift / 4));
  },
  tail(s, C) {
    const { ctx } = s;
    ctx.save();
    ctx.translate(0, s.lag * 1.6);
    s.fill(PACK, s.down2("pack", 0, 40, C.feet, C.belly));
    s.solid("pack", 0, 16, 34, C.shadow, 0.75, 0.5);
    s.fade(s.d1, () => {
      for (const side of [-1, 1]) {
        box(s, side * 36.4 - 1.5, 15, 3, 12, 1.4, C.crease);
        s.dot(side * 34.8, 9.6, 1.9, 1.9, C.mark);
      }
    });
    ctx.restore();
  },
  torso(s, C) {
    const { ctx } = s;
    // The folds of a suit that is blown up from inside.
    s.fade(s.d1 * 0.8, () =>
      s.strokes(C.belly, 1.4, (c) => {
        c.moveTo(-26.6, 36.4);
        c.quadraticCurveTo(0, 42.4, 26.6, 36.4);
        c.moveTo(-6, 41);
        c.quadraticCurveTo(0, 43.6, 6, 41);
      }),
    );
    // What it breathes by: a small box with two knobs, and a hose to the pack.
    s.fade(s.d1, () => {
      s.strokes(C.crease, 3.4, (c) => {
        c.moveTo(-9, 27);
        c.bezierCurveTo(-17, 32, -23, 30, -26, 21);
      });
      s.fade(s.d2, () =>
        s.strokes(C.belly, 0.9, (c) => {
          for (const [x, y, dx, dy] of [[-12.6, 28.8, 0.9, 1.9], [-16.4, 29.6, 0.2, 2.1], [-20, 28.4, -0.9, 1.9], [-23.2, 25.6, -1.7, 1.2]] as const) {
            c.moveTo(x - dx * 0.8, y - dy * 0.8);
            c.lineTo(x + dx * 0.8, y + dy * 0.8);
          }
        }),
      );
    });
    box(s, -11, 22.4, 22, 11.4, 3.4, C.belly);
    s.solid("box", 0, 27, 12, C.shadow, 0.5, 0.6);
    s.fade(Math.max(0.6, s.d1), () => {
      s.dot(-5.6, 28, 2.5, 2.5, C.mark);
      s.dot(0.9, 28, 2.5, 2.5, "#4E8DF5");
    });
    s.fade(s.d1, () => {
      // A heart beats in there.
      const beat = s.still ? 0.4 : Math.pow(Math.max(0, Math.sin(s.t * (3.4 + 2.6 * s.danger))), 6);
      box(s, 4.6, 24.8, 4.8, 6.4, 1.1, "#1B2352");
      s.strokes("#8FF0C4", 0.9, (c) => {
        c.moveTo(5.5, 28.6);
        c.lineTo(6.4, 28.6 - 2.6 * beat);
        c.lineTo(7.4, 28.6 + 1.2 * beat);
        c.lineTo(8.5, 28.6);
      });
      for (const x of [-5.6, 0.9]) s.dot(x - 0.7, 27.2, 0.8, 0.7, "#FFFFFFb0");
    });
    for (const side of [-1, 1]) {
      s.foot(side * 11.4, () => {
        s.fill(MOON_BOOT, C.light);
        s.solid("boot", 0, 45, 12, C.shadow, 0.65, 0.4);
        ctx.save();
        s.path(MOON_BOOT);
        ctx.clip();
        ctx.fillStyle = C.mark;
        ctx.fillRect(-12, 41.4, 24, 2.6);
        ctx.fillStyle = C.crease;
        ctx.fillRect(-12, 48.8, 24, 4);
        ctx.restore();
      });
    }
  },
  limb(s, C) {
    const { ctx } = s;
    ctx.scale(1.02, 1.1);
    for (const part of [THUMB_OF_GLOVE, GLOVE]) {
      s.fill(part, C.feet);
      s.solid(part === GLOVE ? "glove" : "gloveThumb", -1, 21, 9, C.shadow, 0.7, 0.5);
    }
    s.fill(SLEEVE, s.down2("sleeve", -5, 19, C.wing, C.wingTip));
    s.solid("sleeve", -2, 6, 14, C.shadow, 0.7, 0.5);
    // The stripe goes round the arm as well.
    ctx.save();
    s.path(SLEEVE);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(-2, 5, 13, 3, 0.06, 0, Math.PI);
    ctx.strokeStyle = C.mark;
    ctx.lineWidth = Math.max(3.2, 1.2 * s.px);
    ctx.stroke();
    s.fade(s.d1 * s.d2, () => {
      ctx.beginPath();
      ctx.ellipse(-2, 12.4, 12, 2.4, 0, 0, Math.PI);
      ctx.strokeStyle = C.belly;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    ctx.restore();
  },
  face(s, C) {
    const { ctx } = s;
    // White on a white island by day: it needs an edge of its own.
    s.fade(0.5 + 0.4 * s.small, () => {
      HELMET.path(ctx);
      ctx.strokeStyle = "#9FACCF";
      ctx.lineWidth = Math.max(2, 1.6 * s.px);
      ctx.stroke();
    });
    s.mark(STRIPE, C.mark, s.py * 0.2);
    if (!s.wrap(GLASS_RIM)) return;
    ctx.fillStyle = s.down2("rim", -40, 13, "#C5CEE6", "#8A96BE");
    ctx.fill();
    if (!s.wrap(GLASS)) return;
    ctx.fillStyle = s.down2("glass", -36, 10, "#0E1434", "#33458C");
    ctx.fill();
    s.model("glass", 0, -14, 34, "#050818", 0.7, 0);
    // The lights inside the helmet, round the edge of the glass.
    if (s.glow.a > 0.35 && s.d1 > 0.01) {
      s.fade(s.d1 * s.glow.a * 0.8, () => {
        ctx.save();
        s.wrap(GLASS);
        ctx.clip();
        ctx.strokeStyle = s.glow.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        s.fade(0.3, () => {
          ctx.lineWidth = 9;
          ctx.stroke();
        });
        ctx.restore();
      });
    }
    // Freckles.
    s.fade(s.d1 * s.d2, () => {
      for (const side of [-1, 1]) {
        const f = s.facing(side * 23);
        if (f < 0.2) continue;
        s.fade(0.45 + 0.4 * s.happy, () =>
          s.strokes("#AFC2FF", 0.6, (c) => {
            FRECKLES.forEach(([x, y], i) => (i ? c.lineTo(s.at(side * x), y + s.py) : c.moveTo(s.at(side * x), y + s.py)));
          }),
        );
        for (const [x, y, r] of FRECKLES) s.dot(s.at(side * x), y + s.py, r * f, r, "#E3EBFF");
      }
    });
  },
  out: -3,
  muzzle(s, C) {
    const o = s.mouth;
    const y = -0.6;
    if (o > 0.02) {
      s.dot(0, y + 1 + 1.4 * o, 3.2 + 1.6 * o, 1.2 + 3.8 * o, C.nose);
      s.dot(0, y + 1.2 + 1.6 * o, 2.2 + 1.5 * o, 0.5 + 3.2 * o, C.mouth);
      s.dot(0, y + 2.4 + 3 * o, 1.6 + 1 * o, 1.5 * o, C.tongue);
      return;
    }
    const curl = 3.2 + 1.8 * s.happy - 6 * Math.min(1, Math.max(0, -s.slant)) - 3.8 * Math.max(0, s.slant);
    s.strokes(C.nose, 1.8, (c) => {
      c.moveTo(-4.4, y);
      c.quadraticCurveTo(0, y + curl, 4.4, y);
    });
  },
  front(s) {
    // On the outside of the glass: a breath of mist when it is low, and the light
    // of wherever it is, which stays where it is while the head turns under it.
    const { ctx } = s;
    if (s.d1 <= 0.01 || !s.wrap(GLASS)) return;
    ctx.save();
    ctx.clip();
    // The sun shade: a rim of gold under the crown, drawn down over the brow when it is low, and over the eyes for a nap.
    const shade = -39 + 3 * (1 - s.up) + 11 * s.down * (1 - s.asleep) + 25 * s.asleep;
    if (shade > -38.6) {
      ctx.beginPath();
      ctx.moveTo(-44, -46);
      ctx.lineTo(44, -46);
      ctx.lineTo(44, shade - 5 + s.py);
      ctx.quadraticCurveTo(0, shade + 5 + s.py, -44, shade - 5 + s.py);
      ctx.closePath();
      ctx.fillStyle = s.down2("shade", -40, -8, "#FFB25Ce6", "#FF8A5A8c");
      ctx.fill();
      s.strokes("#FFE2B4", 1.2, (c) => {
        c.moveTo(44, shade - 5 + s.py);
        c.quadraticCurveTo(0, shade + 5 + s.py, -44, shade - 5 + s.py);
      });
    }
    const mist = Math.max(0.75 * s.error, 0.5 * s.asleep, 0.6 * s.mouth * s.asleep);
    s.fade(mist * s.d1, () => {
      ctx.fillStyle = s.grad("mist", (c) => {
        const g = c.createRadialGradient(0, 10, 2, 0, 10, 25);
        g.addColorStop(0, "#DDE7FFb8");
        g.addColorStop(0.5, "#DDE7FF60");
        g.addColorStop(1, "#DDE7FF00");
        return g;
      });
      ctx.fillRect(-34, -16, 68, 30);
    });
    const slide = -26 * s.yaw + 3.4 * s.live * Math.sin(s.t * 0.45);
    ctx.translate(slide, s.py * 0.4);
    s.fade(0.2 * s.d1, () => {
      ctx.beginPath();
      ctx.moveTo(-27, -42);
      ctx.lineTo(-13, -42);
      ctx.lineTo(-29, 14);
      ctx.lineTo(-43, 14);
      ctx.closePath();
      ctx.moveTo(-9, -42);
      ctx.lineTo(-4.4, -42);
      ctx.lineTo(-20.4, 14);
      ctx.lineTo(-25, 14);
      ctx.closePath();
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    });
    ctx.restore();
  },
  nape(s, C, x, k) {
    const { ctx } = s;
    ctx.beginPath();
    roundRect(ctx, x - 5.6 * k, -52, 11.2 * k, 62, 2);
    ctx.fillStyle = C.mark;
    ctx.fill();
    s.strokes(C.belly, 1.4, (c) => c.ellipse(x, -8, 25 * k, 14, 0, 0.1 * Math.PI, 0.9 * Math.PI));
  },
  neckwear(s, C, accent) {
    // The ring the helmet is locked on by: in the session's colour when there is one.
    const { ctx } = s;
    const y = 9.2 + 0.5 * s.headDy;
    ctx.beginPath();
    ctx.ellipse(0, y, 23.6, 10.6, 0, 0.09 * Math.PI, 0.91 * Math.PI);
    ctx.strokeStyle = accent ?? C.feet;
    ctx.lineWidth = Math.max(accent ? 5 : 3.6, (accent ? 2 : 1) * s.px);
    ctx.stroke();
    s.fade(0.5 * s.d1, () => {
      ctx.beginPath();
      ctx.ellipse(0, y - 1.3, 23.6, 10.6, 0, 0.3 * Math.PI, 0.86 * Math.PI);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    });
  },
};
