// Where there is room over a mascot's head: a canvas that paints nothing and remembers how high what was painted
// reached, column by column. A sign is to float free of whatever the head has on it (a hat, antlers, steam), and
// nobody can say where that ends but the drawing itself. The engine draws itself into this once as a sign begins.
//
// Curves are followed, not their handles; what is next to nothing (a glow, a shadow) does not count.

const TAU = Math.PI * 2;
/** A column is so wide, in the units it is drawn in, and so many of them lie on each side of the middle. */
const WIDE = 2;
const EACH = 34;

type M = [number, number, number, number, number, number];

/** How high the figure reaches (the smallest y) in each column, from `-EACH * WIDE` to `EACH * WIDE` about x = 0. */
export class Headroom {
  readonly canvas = {};
  globalAlpha = 1;
  lineWidth = 1;
  fillStyle: unknown = "#000";
  strokeStyle: unknown = "#000";
  lineCap = "";
  lineJoin = "";
  private readonly tops = new Float32Array(2 * EACH + 1).fill(Infinity);
  /** How far to the left and to the right of its middle what was painted reaches; nothing: the other way round. */
  left = Infinity;
  right = -Infinity;
  private m: M = [1, 0, 0, 1, 0, 0];
  private readonly stack: [M, number, number, unknown, unknown][] = [];
  private path: number[] = [];
  private last: [number, number] | null = null;
  private readonly cx: number;
  private readonly cy: number;

  /** What is drawn has its middle at cx, cy, and one unit of it is one of the canvas's. */
  constructor(cx: number, cy: number) {
    this.cx = cx;
    this.cy = cy;
  }

  /** The highest point of the figure between x − half and x + half; Infinity: nothing is there. */
  top(x: number, half: number): number {
    let top = Infinity;
    const [from, to] = [Math.floor((x - half) / WIDE), Math.ceil((x + half) / WIDE)];
    for (let i = Math.max(-EACH, from); i <= Math.min(EACH, to); i++) top = Math.min(top, this.tops[i + EACH]);
    return top;
  }

  private dev(x: number, y: number): [number, number] {
    const m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }
  private at(x: number, y: number): void {
    this.last = this.dev(x, y);
    this.path.push(this.last[0], this.last[1]);
  }
  private from(): [number, number] | null {
    if (!this.last) return null;
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return null;
    const [x, y] = [this.last[0] - e, this.last[1] - f];
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  private by(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const [A, B, C, D, E, F] = this.m;
    this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  private solid(style: unknown): boolean {
    if (typeof style !== "string") return !(style as { fades?: boolean }).fades;
    const hex = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(style);
    if (hex) return parseInt(hex[1], 16) > 40;
    const rgba = /^rgba\(.*,\s*([\d.]+)\s*\)$/.exec(style);
    return rgba ? Number(rgba[1]) > 0.16 : true;
  }
  private paint(points: readonly number[], style: unknown, wide = 0): void {
    if (this.globalAlpha < 0.16 || !this.solid(style)) return;
    const half = (wide / 2) * Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2]));
    const note = (x: number, y: number): void => {
      if (x - this.cx - half < this.left) this.left = x - this.cx - half;
      if (x - this.cx + half > this.right) this.right = x - this.cx + half;
      const i = Math.round((x - this.cx) / WIDE);
      if (i >= -EACH && i <= EACH && y - this.cy - half < this.tops[i + EACH]) this.tops[i + EACH] = y - this.cy - half;
    };
    // Between two points of an outline lie the columns it crosses.
    for (let i = 0; i < points.length; i += 2) {
      const [x, y] = [points[i], points[i + 1]];
      note(x, y);
      if (i === 0) continue;
      const [px, py] = [points[i - 2], points[i - 1]];
      const steps = Math.min(40, Math.ceil(Math.abs(x - px) / WIDE));
      for (let k = 1; k < steps; k++) note(px + ((x - px) * k) / steps, py + ((y - py) * k) / steps);
    }
  }
  private round(x: number, y: number, a: number, b: number, turn: number, from: number, to: number, back: boolean): void {
    let sweep = to - from;
    if (back) sweep = sweep > 0 ? sweep - TAU * Math.ceil(sweep / TAU) : Math.max(sweep, -TAU);
    else sweep = sweep < 0 ? sweep + TAU * Math.ceil(-sweep / TAU) : Math.min(sweep, TAU);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (let i = 0; i <= 16; i++) {
      const t = from + (sweep * i) / 16;
      const [px, py] = [a * Math.cos(t), b * Math.sin(t)];
      this.at(x + px * c - py * s, y + px * s + py * c);
    }
  }
  private corners(x: number, y: number, w: number, h: number): number[] {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]].flatMap(([px, py]) => this.dev(px, py));
  }
  private gradient(): { fades: boolean; addColorStop: (at: number, color: string) => void } {
    const made = { fades: false, addColorStop: (_: number, color: string) => void (made.fades ||= !this.solid(color)) };
    return made;
  }

  save(): void {
    this.stack.push([this.m, this.globalAlpha, this.lineWidth, this.fillStyle, this.strokeStyle]);
  }
  restore(): void {
    const was = this.stack.pop();
    if (was) [this.m, this.globalAlpha, this.lineWidth, this.fillStyle, this.strokeStyle] = was;
  }
  translate(x: number, y: number): void { this.by(1, 0, 0, 1, x, y); }
  scale(x: number, y: number): void { this.by(x, 0, 0, y, 0, 0); }
  rotate(a: number): void { this.by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.by(a, b, c, d, e, f); }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.m = [a, b, c, d, e, f]; }
  beginPath(): void {
    this.path = [];
    this.last = null;
  }
  closePath(): void {
    if (this.path.length >= 2) this.path.push(this.path[0], this.path[1]);
  }
  moveTo(x: number, y: number): void { this.at(x, y); }
  lineTo(x: number, y: number): void { this.at(x, y); }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    const p = this.from() ?? [a, b];
    for (let i = 1; i <= 8; i++) {
      const [t, u] = [i / 8, 1 - i / 8];
      this.at(u * u * p[0] + 2 * u * t * a + t * t * x, u * u * p[1] + 2 * u * t * b + t * t * y);
    }
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    const p = this.from() ?? [a, b];
    for (let i = 1; i <= 10; i++) {
      const [t, u] = [i / 10, 1 - i / 10];
      this.at(u * u * u * p[0] + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x, u * u * u * p[1] + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y);
    }
  }
  arc(x: number, y: number, r: number, from = 0, to = TAU, back = false): void { this.round(x, y, r, r, 0, from, to, back); }
  ellipse(x: number, y: number, a: number, b: number, turn = 0, from = 0, to = TAU, back = false): void { this.round(x, y, a, b, turn, from, to, back); }
  arcTo(a: number, b: number, x: number, y: number): void {
    this.at(a, b);
    this.at(x, y);
  }
  rect(x: number, y: number, w: number, h: number): void {
    for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]) this.at(px, py);
  }
  fill(): void { this.paint(this.path, this.fillStyle); }
  stroke(): void { this.paint(this.path, this.strokeStyle, this.lineWidth); }
  fillRect(x: number, y: number, w: number, h: number): void { this.paint(this.corners(x, y, w, h), this.fillStyle); }
  strokeRect(x: number, y: number, w: number, h: number): void { this.paint(this.corners(x, y, w, h), this.strokeStyle, this.lineWidth); }
  fillText(): void {}
  strokeText(): void {}
  measureText(): { width: number } { return { width: 0 }; }
  clearRect(): void {}
  clip(): void {}
  setLineDash(): void {}
  createLinearGradient(): unknown { return this.gradient(); }
  createRadialGradient(): unknown { return this.gradient(); }
}
