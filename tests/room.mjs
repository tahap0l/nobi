// A canvas that paints nothing and remembers how far what was painted reached, for tests that ask whether a
// drawing stays where it has room. Curves are followed, not their handles. What is next to nothing (a glow at its
// end, a sign that has all but faded) is not counted: nobody sees where that is cut off. It knows the calls a
// canvas has in Safari 14, the oldest web view the app runs in, and no others.
//
// `only`: count nothing but what is painted in one of these colours (a sign, among all that a mascot is made of).

import assert from "node:assert/strict";

const KNOWN = new Set(
  ("save restore scale rotate translate transform setTransform beginPath closePath moveTo lineTo quadraticCurveTo bezierCurveTo arc arcTo ellipse rect " +
    "fill stroke clip fillRect strokeRect clearRect fillText strokeText measureText createLinearGradient createRadialGradient setLineDash").split(" "),
);

export class Room {
  constructor(only = null) {
    this.canvas = {};
    this.only = only;
    this.lineWidth = 1;
    this.fillStyle = this.strokeStyle = "#000";
    this.globalAlpha = 1;
    this.depth = 0;
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.path = [];
    this.last = null;
    /** How often something was painted that counts, and how faint the faintest and the strongest of it was. */
    this.painted = 0;
    this.clear();
    return new Proxy(this, {
      get(room, name) {
        if (name in room || typeof name === "symbol") return room[name];
        assert.fail(`ctx.${String(name)} is not in every web view`);
      },
      set(room, name, value) {
        if (typeof value === "number") assert.ok(Number.isFinite(value), `${String(name)} = ${value}`);
        if (name === "globalAlpha") assert.ok(value >= 0 && value <= 1, `globalAlpha = ${value}`);
        room[name] = value;
        return true;
      },
    });
  }
  clear() {
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
    this.painted = 0;
  }
  /** The box of what was painted, in the units of a mascot `w` wide drawn into `w` by `h`: hundredths of its width from its middle. Null: nothing was. */
  reach(w, h) {
    if (!this.painted) return null;
    const [left, top, right, bottom] = this.box;
    const u = w / 100;
    return { left: (left - w / 2) / u, top: (top - h / 2) / u, right: (right - w / 2) / u, bottom: (bottom - h / 2) / u };
  }
  dev(x, y) {
    const m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }
  from() {
    if (!this.last) return null;
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return null;
    const [x, y] = [this.last[0] - e, this.last[1] - f];
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  at(x, y) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `a place that is none: ${x}, ${y}`);
    this.last = this.dev(x, y);
    this.path.push(this.last[0], this.last[1]);
  }
  by(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.m;
    this.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  save() {
    this.depth++;
    this.stack.push([this.m, this.globalAlpha, this.lineWidth, this.fillStyle, this.strokeStyle]);
  }
  restore() {
    this.depth--;
    [this.m, this.globalAlpha, this.lineWidth, this.fillStyle, this.strokeStyle] = this.stack.pop();
  }
  translate(x, y) { this.by(1, 0, 0, 1, x, y); }
  scale(x, y) { this.by(x, 0, 0, y, 0, 0); }
  rotate(a) { this.by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }
  transform(a, b, c, d, e, f) { this.by(a, b, c, d, e, f); }
  setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
  beginPath() {
    this.path = [];
    this.last = null;
  }
  closePath() {}
  moveTo(x, y) { this.at(x, y); }
  lineTo(x, y) { this.at(x, y); }
  quadraticCurveTo(a, b, x, y) {
    const p = this.from() ?? [a, b];
    for (let i = 1; i <= 8; i++) {
      const [t, u] = [i / 8, 1 - i / 8];
      this.at(u * u * p[0] + 2 * u * t * a + t * t * x, u * u * p[1] + 2 * u * t * b + t * t * y);
    }
  }
  bezierCurveTo(a, b, c, d, x, y) {
    const p = this.from() ?? [a, b];
    for (let i = 1; i <= 10; i++) {
      const [t, u] = [i / 10, 1 - i / 10];
      this.at(u * u * u * p[0] + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x, u * u * u * p[1] + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y);
    }
  }
  round(x, y, a, b, turn, from, to, back) {
    assert.ok(a >= 0 && b >= 0, `a radius below zero: ${a}, ${b}`);
    let sweep = to - from;
    if (back) sweep = sweep > 0 ? sweep - 2 * Math.PI * Math.ceil(sweep / (2 * Math.PI)) : Math.max(sweep, -2 * Math.PI);
    else sweep = sweep < 0 ? sweep + 2 * Math.PI * Math.ceil(-sweep / (2 * Math.PI)) : Math.min(sweep, 2 * Math.PI);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (let i = 0; i <= 16; i++) {
      const t = from + (sweep * i) / 16;
      const [px, py] = [a * Math.cos(t), b * Math.sin(t)];
      this.at(x + px * c - py * s, y + px * s + py * c);
    }
  }
  arc(x, y, r, from = 0, to = 2 * Math.PI, back = false) { this.round(x, y, r, r, 0, from, to, back); }
  ellipse(x, y, a, b, turn = 0, from = 0, to = 2 * Math.PI, back = false) { this.round(x, y, a, b, turn, from, to, back); }
  arcTo(a, b, x, y, r) {
    assert.ok(r >= 0, `a radius below zero: ${r}`);
    this.at(a, b);
    this.at(x, y);
  }
  rect(x, y, w, h) {
    for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) this.at(px, py);
  }
  solid(style) {
    if (typeof style !== "string") return !style.fades;
    const hex = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(style);
    if (hex) return parseInt(hex[1], 16) > 40;
    const rgba = /^rgba\(.*,\s*([\d.]+)\s*\)$/.exec(style);
    return rgba ? Number(rgba[1]) > 0.16 : true;
  }
  paint(points, style, wide = 0) {
    if (this.globalAlpha < 0.16 || !this.solid(style)) return;
    if (this.only !== null && !this.only.has(style)) return;
    this.painted++;
    const half = (wide / 2) * Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2]));
    const { box } = this;
    for (let i = 0; i < points.length; i += 2) {
      box[0] = Math.min(box[0], points[i] - half);
      box[1] = Math.min(box[1], points[i + 1] - half);
      box[2] = Math.max(box[2], points[i] + half);
      box[3] = Math.max(box[3], points[i + 1] + half);
    }
  }
  corners(x, y, w, h) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].flatMap(([px, py]) => this.dev(px, py));
  }
  fill() { this.paint(this.path, this.fillStyle); }
  stroke() { this.paint(this.path, this.strokeStyle, this.lineWidth); }
  fillRect(x, y, w, h) { this.paint(this.corners(x, y, w, h), this.fillStyle); }
  strokeRect(x, y, w, h) { this.paint(this.corners(x, y, w, h), this.strokeStyle, this.lineWidth); }
  fillText() {}
  strokeText() {}
  measureText() { return { width: 0 }; }
  clearRect() {}
  clip() {}
  setLineDash() {}
  gradient() {
    const made = { fades: false, addColorStop: (_, color) => void (made.fades ||= !this.solid(color)) };
    return made;
  }
  createLinearGradient() { return this.gradient(); }
  createRadialGradient() { return this.gradient(); }
}

for (const name of Object.getOwnPropertyNames(Room.prototype)) {
  const own = ["constructor", "clear", "reach", "dev", "from", "at", "by", "round", "solid", "paint", "corners", "gradient"];
  assert.ok(own.includes(name) || KNOWN.has(name), `Room.${name} is no call of a canvas`);
}

/**
 * The window of the mascot on the desktop, in hundredths of its width from its middle: 124 by 156 for a body of 96,
 * which stands 32 above its lower edge (src/buddy/main.ts, `size_for` in buddy.rs). The same at every size.
 */
export const DESK = { left: -(124 / 2 / 96) * 100, right: (124 / 2 / 96) * 100, top: (-(156 - 32) / 96 + 0.48) * 100, bottom: (32 / 96 + 0.48) * 100 };

/** A mascot `w` wide is drawn into so high a canvas there. */
export const tall = (w) => w * (1 + 56 / 96);
