// What the characters are drawn with: closed curves through a few control
// points, the same curves wrapped round a turning head, and the light that
// makes a flat shape look round.
//
// All lengths are "owl units" (see owl.ts). A Stage is one engine's frame: the
// engine fills in where the pose is, and the parts of a character (cast.ts) read
// it. Nothing here allocates per frame except what a new gradient needs, and
// those are kept until the canvas or the character changes.

const TAU = Math.PI * 2;

/** What a head turns about against its body, in owl units below the body's middle: its neck. */
export const NECK_Y = 8;

/** A control point of a closed curve; a third value makes it a sharp corner. */
export type Pt = readonly [x: number, y: number, sharp?: 1];
/** x, y of every control point, a corner's twice (the curve then runs through it). */
export type Shape = Float32Array;

function pack(points: readonly Pt[]): Shape {
  const out: number[] = [];
  for (const [x, y, sharp] of points) {
    out.push(x, y);
    if (sharp) out.push(x, y);
  }
  return new Float32Array(out);
}

/** A closed curve. */
export const shape = (...points: Pt[]): Shape => pack(points);

/** A closed curve that is the same on both sides: its right half, from the top down. */
export const sym = (...half: Pt[]): Shape => {
  const left = half.filter(([x]) => x !== 0).map(([x, y, sharp]): Pt => (sharp ? [-x, y, 1] : [-x, y]));
  return pack([...half, ...left.reverse()]);
};

/** The same curve on the other side. */
export const flip = (s: Shape): Shape => s.map((v, i) => (i % 2 ? v : -v));

const SCRATCH = new Float32Array(2 * 128);

/** Adds the closed curve through the first `n` control points of `p` to the path. */
export function trace(ctx: CanvasRenderingContext2D, p: Float32Array, n: number): void {
  ctx.moveTo((p[2 * n - 2] + p[0]) / 2, (p[2 * n - 1] + p[1]) / 2);
  for (let i = 0; i < n; i++) {
    const j = i + 1 < n ? i + 1 : 0;
    const x = p[2 * i];
    const y = p[2 * i + 1];
    ctx.quadraticCurveTo(x, y, (x + p[2 * j]) / 2, (y + p[2 * j + 1]) / 2);
  }
  ctx.closePath();
}

/** Samples per outline: enough for a puff's spikes, the same at every size so nothing jumps while resizing. */
const RING = 108;
const SPIKES = 18;

/** A silhouette sampled all round, so that it can bristle and be measured. */
export class Outline {
  /** Half its width: the radius a turning head is wrapped round. */
  readonly a: number;
  readonly top: number;
  readonly bottom: number;
  private readonly pts = new Float32Array(2 * RING);
  private readonly spike = new Float32Array(RING);
  private readonly cy: number;
  /** The shape it was made from. */
  private readonly s: Shape;

  constructor(s: Shape) {
    this.s = s;
    const n = s.length / 2;
    const curve: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const h = (i + n - 1) % n;
      const j = (i + 1) % n;
      const [x, y] = [s[2 * i], s[2 * i + 1]];
      const [ax, ay] = [(s[2 * h] + x) / 2, (s[2 * h + 1] + y) / 2];
      const [bx, by] = [(x + s[2 * j]) / 2, (y + s[2 * j + 1]) / 2];
      for (let k = 0; k < 16; k++) {
        const t = k / 16;
        const u = 1 - t;
        curve.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
      }
    }
    const xs = curve.map((c) => c[0]);
    const ys = curve.map((c) => c[1]);
    this.a = Math.max(...xs);
    this.top = Math.min(...ys);
    this.bottom = Math.max(...ys);
    this.cy = (this.top + this.bottom) / 2;
    // Where a ray from the middle leaves the curve, for RING directions.
    for (let i = 0; i < RING; i++) {
      const ang = (i / RING) * TAU;
      const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
      let best = 0;
      for (let k = 0; k < curve.length; k++) {
        const [px, py] = curve[k];
        const [qx, qy] = curve[(k + 1) % curve.length];
        const [ex, ey] = [qx - px, qy - py];
        const det = ex * dy - ey * dx;
        if (Math.abs(det) < 1e-9) continue;
        const oy = this.cy - py;
        const along = (-px * dy - oy * dx) / det;
        const far = -(ex * oy + ey * px) / det;
        if (along >= 0 && along < 1 && far > best) best = far;
      }
      this.pts[2 * i] = dx * best;
      this.pts[2 * i + 1] = this.cy + dy * best;
      this.spike[i] = 1 - Math.abs(Math.sin((ang * SPIKES) / 2));
    }
  }

  /** The highest point of the silhouette at `x`. */
  topAt(x: number): number {
    const p = this.pts;
    let y = this.cy;
    for (let i = RING / 2; i < RING; i++) {
      const j = (i + 1) % RING;
      const [x0, x1] = [p[2 * i], p[2 * j]];
      if (x >= x0 && x <= x1 && x1 > x0) y = p[2 * i + 1] + ((x - x0) / (x1 - x0)) * (p[2 * j + 1] - p[2 * i + 1]);
    }
    return y;
  }

  /** Starts a path along the silhouette, bristling by `amp`; `crown` stretches what is above the middle. */
  path(ctx: CanvasRenderingContext2D, amp = 0, crown = 1, feet = false): void {
    const q = SCRATCH;
    if (amp < 0.004) {
      // Smooth: the few curves it was drawn with, a fifth of the work.
      const { s } = this;
      for (let i = 0; i < s.length; i += 2) {
        const y = s[i + 1] - this.cy;
        q[i] = s[i];
        q[i + 1] = this.cy + (y < 0 ? y * crown : y);
      }
      ctx.beginPath();
      trace(ctx, q, s.length / 2);
      return;
    }
    for (let i = 0; i < RING; i++) {
      const y = this.pts[2 * i + 1] - this.cy;
      // A body bristles less towards the feet it stands on.
      const low = feet ? Math.max(0, y / (this.bottom - this.cy)) : 0;
      const f = 1 + amp * (1 - low * low * low) * this.spike[i];
      q[2 * i] = this.pts[2 * i] * f;
      q[2 * i + 1] = this.cy + y * (y < 0 ? f * crown : feet ? 1 : f);
    }
    ctx.beginPath();
    trace(ctx, q, RING);
  }
}

/** What a foot turns about: its sole. */
const SOLE = 50;
/** A foot against where it stands: to the side, down (+) or up, and turned (rad). */
interface Foot {
  x: number;
  y: number;
  turn: number;
}

/** Light a shape catches from the island: its colour, and how strongly. */
export interface Glow {
  color: string;
  a: number;
}

export class Stage {
  ctx!: CanvasRenderingContext2D;
  /** One CSS pixel. */
  px = 1;
  /** Detail that shows from 24–30 px, and from 64–68 px (0..1). */
  d1 = 1;
  d2 = 1;
  /** 1 at the compact island's size, 0 from about 30 px. */
  small = 0;
  t = 0;
  /** 1 while it moves on its own (0 with reduced motion). */
  live = 1;
  still = false;
  /** The head's turn: angle, how much of the face it shows, half the head's width. */
  yaw = 0;
  c0 = 1;
  a = 36;
  /** How far the face moves for a look up or down. */
  py = 0;
  /** Ears and what stands in for them: raised, drooped; a twitch per side; the danger quiver. */
  up = 0;
  down = 0;
  quiver = 0;
  flick = 0;
  flickSide = 1;
  /** What trails the body on a hop. */
  lag = 0;
  puff = 0;
  /** Face: joy, how open the eyes are, + stern / − sad, an open beak or mouth. */
  happy = 0;
  open = 1;
  slant = 0;
  surprise = 0;
  mouth = 0;
  /** How much of that is a voice: words come out of it then, and neither a tongue nor all of a fire. */
  speaks = 0;
  blush = 0;
  /** Tail: its angle this frame. */
  wag = 0;
  /**
   * On foot: how much of a walk shows and which way (−1..1), where in the stride
   * it is (0..1), for how much of it a foot holds the ground, how far that goes by
   * meanwhile, how high the foot lifts in the rest, and what the walk lifts and
   * leans the body by, which a foot on the ground does not go along with.
   */
  pace = 0;
  stride = 0;
  hold = 0.42;
  reach = 0;
  footUp = 6;
  bob = 0;
  sway = 0;
  /** How far its right foot is up to tap on what it stands on, 0–1. */
  tap = 0;
  /** From one foot to the other it is in the air, and its feet with it; in hops both feet leave the ground at once. */
  leaps = false;
  together = false;
  /** How many times as fast as at a walk the ground goes by on its way: more at a run, less on tiptoe. */
  haste = 1;
  /** Where it looks, −1..1 (right and up are +), and the colour of each eye this frame. */
  gazeX = 0;
  gazeY = 0;
  /** How wide its pupils are, 1 at rest, and how far its eyes have turned amber and red. */
  pupil = 1;
  amber = 0;
  red = 0;
  /** The right hand brought up to its face, 0–1, and how much of it has faded away (tricks). */
  touch = 0;
  gone = 0;
  /** Each eye looks its own way, so far from where both look, −1..1: for whoever has eyes that can. */
  apart = 0;
  iris = (_side: number): string => "#000000";
  /** How strongly each of these moods shows. */
  danger = 0;
  /** The shiver of danger, 0–1: it comes and goes (0 with reduced motion); and which of them this is. */
  shock = 0;
  shocks = 0;
  approval = 0;
  asleep = 0;
  working = 0;
  thinking = 0;
  question = 0;
  error = 0;
  finished = 0;
  listening = 0;
  /** Only the head is drawn (`drawBust`): one that is all of a piece ends below its face. */
  alone = false;
  /** The head against the body: lower (+), and rolled (rad). */
  headDy = 0;
  roll = 0;
  /** How far the body is off the ground, and moved to the side: what lies on the floor stays there; how far it is stretched, turned head over heels and leant about its feet (rad). */
  lift = 0;
  aside = 0;
  tall = 1;
  spin = 0;
  lean = 0;
  /** Hearts for eyes, and eyes that swim. */
  love = 0;
  dizzy = 0;
  /** The light on the edges. */
  glow: Glow = { color: "#DCE6FF", a: 0.3 };
  /** How far a character that changes colour has taken on the glow's (`wash`). */
  tint = 0;
  /** Both hands are on what it holds in front, 0..1. */
  holding = 0;
  /** The limb that is drawn just now is held out to something it shows, 0..1: straight and narrow, however high that is. */
  pointing = 0;
  /** What a trick does with the part only this character has, −1..1: a flame that is turned down, a cap that slips. */
  own = 0;
  /** And a second thing only this character can do, −1..1 (`Moves.other`). */
  other = 0;
  /** How far a hat is pulled over the top of its head, 0..1: a crest lies down under it. */
  hat = 0;
  /**
   * How it is over minutes (temper.ts), for a character that shows that on itself: how fresh it is and how close
   * to its user (0..1), and how much of having been thrown or dropped is still in it (0..1).
   */
  vigor = 0.7;
  fond = 0.5;
  ruffled = 0;
  /** Its breath, −1 out to 1 in, and the foot its weight is on (−1 its left, 1 its right). */
  breath = 0;
  stance = 0;
  /** What is liquid in it leans this far against its way (rad), and swings to rest: for whoever has some (`Character.sloshes`). */
  slosh = 0;
  /** It keeps to itself because its user wants quiet, or types, 0..1; and a fright that is just over it, 0..1. */
  hush = 0;
  scare = 0;
  /** A hand strokes it: how much of that shows, 0..1, and where the hand is across it, −1..1. A joy that has just come over it, 0..1. */
  pet = 0;
  petAt = 0;
  joy = 0;
  /** How dark it is outside by the hour, 0 by day to 1 at night; and whether these are the long nights round the new year, when lights are hung up. */
  night = 0;
  lights = false;
  /** The hour of the day, 0 to 23. */
  hour = 12;
  /**
   * For one that does not give like the others (`Character.stiff`): how far it is squashed (+) or stretched (−) by a
   * landing or a start, and how much taller (+) or lower it makes itself, as the others show by their shape.
   */
  squash = 0;
  stretch = 0;
  /** It is in the air and not by a hop of its own, 0..1: carried, held up, thrown, or on its way in. What lies on the floor under it stays there. */
  aloft = 0;
  /** The session's colour, where it has one. */
  accent: string | null = null;
  /** The middle line of the last `taper`, from its root to its tip. */
  readonly spine = new Float32Array(2 * 17);

  private readonly grads = new Map<string, CanvasGradient>();

  /**
   * Draws on `paper` for a moment instead of on its canvas, to see how far something reaches (headroom.ts). The
   * gradients made meanwhile are that paper's, and are forgotten with it.
   */
  onPaper(paper: CanvasRenderingContext2D, draw: () => void): void {
    const [ctx, kept] = [this.ctx, new Map(this.grads)];
    this.ctx = paper;
    this.grads.clear();
    try {
      draw();
    } finally {
      this.ctx = ctx;
      this.grads.clear();
      for (const [id, grad] of kept) this.grads.set(id, grad);
    }
  }

  /** Forgets the gradients: another canvas, or another character. */
  reset(): void {
    this.grads.clear();
  }

  /** An idle twitch, on the side that has it. */
  twitch(side: number): number {
    return side === this.flickSide ? this.flick : 0;
  }

  /** A gradient made once per canvas and character. */
  grad(id: string, make: (ctx: CanvasRenderingContext2D) => CanvasGradient): CanvasGradient {
    let g = this.grads.get(id);
    if (!g) this.grads.set(id, (g = make(this.ctx)));
    return g;
  }

  /** A fill that runs from one colour at the top to another at the bottom. */
  down2(id: string, y0: number, y1: number, top: string, bottom: string): CanvasGradient {
    return this.grad(id, (ctx) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      return g;
    });
  }

  path(s: Shape): void {
    this.ctx.beginPath();
    trace(this.ctx, s, s.length / 2);
  }

  fill(s: Shape, color: string | CanvasGradient): void {
    this.path(s);
    this.ctx.fillStyle = color;
    this.ctx.fill();
  }

  /**
   * Where a foot that stands at `x` is this frame. On a stroll it holds the ground
   * while the body goes over it, then lifts, swings ahead and comes down again;
   * `after` is how much of a stride later than the right one it does so. All zero
   * while the mascot stands.
   */
  footfall(x: number, after: number): Readonly<Foot> {
    const f = this.fall;
    f.x = f.y = f.turn = 0;
    const much = Math.abs(this.pace);
    if (this.tap > 0 && x > 0 && much < 0.004) {
      // Its toes come up first: the heel keeps the ground.
      f.y = -4.6 * this.tap;
      f.turn = -0.3 * this.tap;
    }
    if (much < 0.004) return f;
    const { hold } = this;
    const way = Math.sign(this.pace);
    // The body stands over the right foot a quarter into the stride.
    const u = (((this.stride - after - 0.25 + hold / 2) % 1) + 1) % 1;
    let ahead = 0.5 - u / hold;
    let up = 0;
    if (u > hold) {
      // It leaves the ground, and meets it again, at the ground's own pace.
      const v = (u - hold) / (1 - hold);
      const pull = -(1 - hold) / hold;
      ahead = v * v * (3 - 2 * v) + Math.max(-2, pull) * (2 * v * v * v - 3 * v * v + v) - 0.5;
      up = much * this.footUp * Math.sin(Math.PI * v);
      if (this.leaps) up = Math.max(up, 0.85 * this.bob);
      // Up with its heel first, down with the toes in the air.
      f.turn = 0.34 * way * much * Math.sin(2 * Math.PI * v);
    }
    f.x = way * much * this.reach * ahead;
    f.y = this.bob - this.sway * (x + f.x) - up;
    f.turn -= this.sway;
    return f;
  }
  private readonly fall: Foot = { x: 0, y: 0, turn: 0 };

  /** Draws a foot that stands at `x`, wherever its step has it; `draw` has it at 0. A `stiff` one is put down flat (0..1). */
  foot(x: number, draw: () => void, stiff = 0): void {
    const { ctx } = this;
    const { x: dx, y: dy, turn } = this.footfall(x, x < 0 && !this.together ? 0.5 : 0);
    ctx.save();
    ctx.translate(x + dx, dy);
    if (turn !== 0) {
      ctx.translate(0, SOLE);
      ctx.rotate(turn + stiff * (-this.sway - turn));
      ctx.translate(0, -SOLE);
    }
    draw();
    ctx.restore();
  }

  /** Runs `draw` with everything in it faded by `a`. */
  fade(a: number, draw: () => void): void {
    if (a <= 0.01) return;
    const was = this.ctx.globalAlpha;
    this.ctx.globalAlpha = was * Math.min(1, a);
    draw();
    this.ctx.globalAlpha = was;
  }

  /** Where a point of the face at `x` is once the head has turned; `out` is how far it stands out of it. */
  at(x: number, out = 0): number {
    return (this.a + out) * Math.sin(Math.asin(Math.max(-1, Math.min(1, x / this.a))) + this.yaw);
  }

  /** How much of its width something at `x` shows, 1 when the head looks straight ahead; 0 from behind. */
  facing(x: number): number {
    const phi = Math.asin(Math.max(-1, Math.min(1, x / this.a)));
    return Math.max(0, Math.min(1, Math.cos(phi + this.yaw) / Math.max(0.2, Math.cos(phi))));
  }

  /**
   * A path on the head's surface: every control point goes round with the head,
   * and what is behind it gathers at the edge. False when all of it is behind.
   */
  wrap(s: Shape, dy = this.py): boolean {
    const n = s.length / 2;
    let mid = 0;
    for (let i = 0; i < n; i++) mid += s[2 * i];
    mid = Math.asin(Math.max(-1, Math.min(1, mid / n / this.a))) + this.yaw;
    if (Math.cos(mid) < -0.3) return false;
    const edge = Math.sin(mid) < 0 ? -this.a : this.a;
    const q = SCRATCH;
    for (let i = 0; i < n; i++) {
      const phi = Math.asin(Math.max(-1, Math.min(1, s[2 * i] / this.a))) + this.yaw;
      q[2 * i] = Math.cos(phi) > 0 ? this.a * Math.sin(phi) : edge;
      q[2 * i + 1] = s[2 * i + 1] + dy;
    }
    this.ctx.beginPath();
    trace(this.ctx, q, n);
    return true;
  }

  /** Fills a marking on the head. */
  mark(s: Shape, color: string | CanvasGradient, dy = this.py): void {
    if (!this.wrap(s, dy)) return;
    this.ctx.fillStyle = color;
    this.ctx.fill();
  }

  /**
   * Makes the shape just filled look round: a soft light from the upper left and
   * shade towards the lower right in the character's own dark tone. `x, y, r` is
   * the ball the shape is modelled on. For a marking or a part inside the
   * silhouette; what stands against the background is `solid`.
   */
  model(id: string, x: number, y: number, r: number, shade: string, strength = 1, light = 1): void {
    this.sculpt(id, x, y, r, shade, strength, light, false);
  }

  /** The same for a part of the silhouette: its edge also catches the island's light, in the colour of the mood. */
  solid(id: string, x: number, y: number, r: number, shade: string, strength = 1, light = 1): void {
    this.sculpt(id, x, y, r, shade, strength, light, true);
  }

  private sculpt(
    id: string, x: number, y: number, r: number, shade: string, strength: number, light: number, edge: boolean,
  ): void {
    if (this.d1 <= 0.01) return;
    // The path just filled is filled again, once for each: a clip and two
    // rectangles look the same and cost twice as much without a graphics card.
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * this.d1 * strength;
    ctx.fillStyle = this.grad(`${id}/shade`, (c) => {
      const g = c.createRadialGradient(x - r * 0.34, y - r * 0.5, r * 0.3, x - r * 0.14, y - r * 0.2, r * 1.34);
      g.addColorStop(0, `${shade}00`);
      g.addColorStop(0.42, `${shade}0c`);
      g.addColorStop(0.72, `${shade}4d`);
      g.addColorStop(1, `${shade}b0`);
      return g;
    });
    ctx.fill();
    if (light > 0) {
      ctx.globalAlpha = was * this.d1 * light;
      ctx.fillStyle = this.grad(`${id}/light`, (c) => {
        const g = c.createRadialGradient(x - r * 0.36, y - r * 0.6, 0, x - r * 0.36, y - r * 0.6, r * 0.74);
        g.addColorStop(0, "#ffffff52");
        g.addColorStop(0.5, "#ffffff1f");
        g.addColorStop(1, "#ffffff00");
        return g;
      });
      ctx.fill();
    }
    if (edge && this.glow.a > 0.01) {
      const { color } = this.glow;
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = was * this.d1 * this.glow.a;
      ctx.strokeStyle = this.grad(`${id}/edge/${color}`, (c) => {
        const g = c.createLinearGradient(x - r * 0.7, y - r * 0.7, x + r * 0.8, y + r * 0.6);
        g.addColorStop(0, `${color}30`);
        g.addColorStop(0.45, `${color}10`);
        g.addColorStop(1, `${color}ff`);
        return g;
      });
      ctx.lineWidth = Math.max(2.6, 1.6 * this.px);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = was;
  }

  /** Takes the shape just filled some way towards the mood's colour. */
  wash(): void {
    if (this.tint <= 0.01) return;
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * this.tint;
    ctx.fillStyle = this.glow.color;
    ctx.fill();
    ctx.globalAlpha = was;
  }

  /**
   * Starts the path of something without bones, a tentacle or a tail: it leaves
   * x, y heading `angle` (0 = right, a quarter turn = down), bends by `bend(u)`
   * a unit along its length and narrows from `wide` to `tip`.
   */
  taper(x: number, y: number, length: number, angle: number, wide: number, tip: number, bend: (u: number) => number): void {
    const n = 16;
    const q = SCRATCH;
    const { spine } = this;
    let a = angle;
    let [cx, cy] = [x, y];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const half = (wide + (tip - wide) * Math.pow(u, 0.8)) / 2;
      const [nx, ny] = [-Math.sin(a) * half, Math.cos(a) * half];
      q[2 * i] = cx + nx;
      q[2 * i + 1] = cy + ny;
      const back = 2 * n + 3 - i;
      q[2 * back] = cx - nx;
      q[2 * back + 1] = cy - ny;
      spine[2 * i] = cx;
      spine[2 * i + 1] = cy;
      if (i === n) {
        // A round tip.
        q[2 * n + 2] = cx + nx + Math.cos(a) * half * 1.3;
        q[2 * n + 3] = cy + ny + Math.sin(a) * half * 1.3;
        q[2 * n + 4] = cx - nx + Math.cos(a) * half * 1.3;
        q[2 * n + 5] = cy - ny + Math.sin(a) * half * 1.3;
      }
      a += bend(u) / n;
      cx += (Math.cos(a) * length) / n;
      cy += (Math.sin(a) * length) / n;
    }
    this.ctx.beginPath();
    trace(this.ctx, q, 2 * n + 4);
  }

  /** A soft shadow that something above casts on the shape just filled, in `tone`. */
  shadow(id: string, x: number, y: number, rx: number, ry: number, a = 0.4, tone = "#0a0610"): void {
    if (this.d1 <= 0.01) return;
    const { ctx } = this;
    const was = ctx.globalAlpha;
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = was * this.d1 * a;
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = this.grad(`${id}/cast`, (c) => {
      const g = c.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx);
      g.addColorStop(0, `${tone}ff`);
      g.addColorStop(1, `${tone}00`);
      return g;
    });
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  /** Short strokes in one colour: feather tips, whiskers, creases. */
  strokes(color: string, width: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    const { ctx } = this;
    ctx.beginPath();
    draw(ctx);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(width, 0.55 * this.px);
    ctx.stroke();
  }

  dot(x: number, y: number, rx: number, ry: number, color: string | CanvasGradient, turn = 0): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  /** The path of a heart. */
  heart(x: number, y: number, size: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.42);
    ctx.bezierCurveTo(x - size * 0.66, y - size * 0.04, x - size * 0.36, y - size * 0.56, x, y - size * 0.2);
    ctx.bezierCurveTo(x + size * 0.36, y - size * 0.56, x + size * 0.66, y - size * 0.04, x, y + size * 0.42);
  }

  /** The pupil of a mascot in love, on an iris of radius `r`; it beats. */
  heartEye(r: number): void {
    if (this.love < 0.02) return;
    const beat = this.still ? 0 : 0.09 * Math.sin(this.t * 11);
    this.heart(0, r * 0.06, r * 1.62 * this.love * (1 + beat));
    this.ctx.fillStyle = "#FF4F7E";
    this.ctx.fill();
  }
}
