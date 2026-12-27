// What a mascot does of its own accord between two tricks (src/baykus/fidgets.ts, quirks.ts, and the engine that
// picks among them): each has things nobody else does, they come often and never twice in a row, stay inside the
// room it is drawn in, give way at once to whatever happens, and keep away where it is to be calm.

import { test } from "node:test";
import assert from "node:assert/strict";

const { CAST } = await import("../src/baykus/cast.ts");
const { FIDGETS } = await import("../src/baykus/fidgets.ts");
const { OwlEngine, WAYS } = await import("../src/baykus/owl.ts");
const { QUIRKS, smallThings: kinds } = await import("../src/baykus/quirks.ts");
const { EVERYONE, OWN } = await import("../src/baykus/tricks.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
const DAY = 14;
const NIGHT = 2;
/** The little it does with its eyes, ears and tail alone: these it did before there was anything else. */
const TINY = ["glance", "tilt", "ear", "tail", "settle"];

/**
 * A canvas that paints nothing and remembers how far what was painted reached. Curves are followed, not their
 * handles, and what fades out to nothing (a glow, a shadow, a puff of dust at its end) is not counted: nobody sees
 * where that is cut off.
 */
class Room {
  constructor() {
    this.canvas = {};
    this.lineWidth = 1;
    this.fillStyle = this.strokeStyle = "#000";
    this.depth = 0;
    this.begin();
    this.clear();
  }
  begin() {
    this.m = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.globalAlpha = 1;
    this.path = [];
    this.last = null;
  }
  clear() {
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
  }
  dev(x, y) {
    const m = this.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }
  /** The last point of the path, in the coordinates of now. */
  from() {
    if (!this.last) return null;
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) return null;
    const [x, y] = [this.last[0] - e, this.last[1] - f];
    return [(d * x - c * y) / det, (a * y - b * x) / det];
  }
  at(x, y) {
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
  arcTo(a, b, x, y) {
    this.at(a, b);
    this.at(x, y);
  }
  rect(x, y, w, h) {
    for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) this.at(px, py);
  }
  /** A colour that is there: not one that ends in nothing, and not next to nothing itself. */
  solid(style) {
    if (typeof style !== "string") return !style.fades;
    const hex = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(style);
    if (hex) return parseInt(hex[1], 16) > 40;
    const rgba = /^rgba\(.*,\s*([\d.]+)\s*\)$/.exec(style);
    return rgba ? Number(rgba[1]) > 0.16 : true;
  }
  paint(points, style, wide = 0) {
    if (this.globalAlpha < 0.16 || !this.solid(style)) return;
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

/** A mascot that may move, drawn once so that it knows how big it is: 96 wide, as on the desktop. */
function mascot(theme, seed = 3, { rests = 30, hour = DAY } = {}) {
  const engine = new OwlEngine(seed);
  engine.reducedMotion = false;
  engine.setSkin(theme);
  engine.setRests(rests);
  engine.hour = () => hour;
  engine.draw(new Room(), 96, 152);
  return engine;
}

const step = (engine, seconds, each) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(1 / 60);
    each?.(i / 60);
  }
};

/** What it does when it is left alone for so many seconds: each thing with the second it began and ended in. */
function leftAlone(engine, seconds) {
  const done = [];
  let on = null;
  step(engine, seconds, (t) => {
    const { doing } = engine;
    if (doing === on?.name) return;
    if (on) on.until = t;
    on = doing === null ? null : { name: doing, from: t, until: seconds };
    if (on) done.push(on);
  });
  return done;
}

/** The small things of one of them: what everybody does, and then its own. */
const smallThings = (theme) => [...kinds(theme).everybodys, ...kinds(theme).own];
const smallOf = (theme) => smallThings(theme).map((small) => small.name);

test("each of them has at least three things of its own to do that nobody else does", () => {
  const whose = new Map();
  const taken = new Set([...FIDGETS.map(({ name }) => name), ...EVERYONE.map(({ name }) => name), ...Object.values(OWN).map(({ name }) => name), ...TINY, "dance"]);
  assert.equal(taken.size, FIDGETS.length + EVERYONE.length + THEMES.length + TINY.length + 1, "two things by one name");
  assert.deepEqual(Object.keys(QUIRKS).sort(), [...THEMES].sort(), "every mascot, and nobody else");
  for (const theme of THEMES) {
    const own = QUIRKS[theme];
    assert.ok(own.length >= 3, `${theme} has ${own.length}`);
    for (const quirk of own) {
      assert.ok(quirk.small, `${theme}: ${quirk.name} is a number`);
      assert.ok(!taken.has(quirk.name), `${theme}: everybody does ${quirk.name}`);
      assert.ok(!whose.has(quirk.name), `${quirk.name} is ${whose.get(quirk.name)}'s and ${theme}'s`);
      whose.set(quirk.name, theme);
      // Not one of everybody's under another name: what it does to the body or the face is its own.
      for (const fidget of FIDGETS) assert.notEqual(quirk.move, fidget.move, `${theme}: ${quirk.name} moves like ${fidget.name}`);
    }
    const names = engineNames(theme);
    for (const { name } of own) assert.ok(names.own.includes(name) && smallOf(theme).includes(name), `${theme} doesn't know its ${name}`);
    assert.ok(names.small.length >= 10, `${theme}: only ${names.small.length} of what everybody does`);
  }
  assert.ok(whose.size >= 3 * THEMES.length);
});

function engineNames(theme) {
  return mascot(theme).repertoire;
}

test("every small thing is drawn from its first moment to its last at every size, ends when it says, and leaves the mascot as it was", () => {
  for (const theme of THEMES) {
    for (const small of smallThings(theme)) {
      const engine = mascot(theme, 4, { rests: Infinity });
      const room = new Room();
      step(engine, 1);
      const before = poseOf(engine, room);
      assert.ok(small.dur >= 0.8 && small.dur <= 4, `${theme}: ${small.name} takes ${small.dur} s`);
      assert.equal(engine.act(small.name), true, `${theme}: ${small.name} doesn't begin`);
      assert.equal(engine.doing, small.name);
      assert.equal(engine.playing, false, `${theme}: ${small.name} counts as a trick`);
      let over = null;
      step(engine, small.dur + 0.5, (t) => {
        if (over === null && engine.doing !== small.name) over = t;
        if (Math.round(t * 60) % 4) return;
        for (const size of [24, 48, 96]) {
          room.begin();
          engine.draw(room, size, size * 1.7);
          assert.equal(room.depth, 0, `${theme}: ${small.name} leaves a save without its restore`);
          assert.equal(room.globalAlpha, 1, `${theme}: ${small.name} leaves it faded`);
          for (const edge of room.box) assert.ok(Number.isFinite(edge), `${theme}: ${small.name} draws nowhere`);
        }
      });
      assert.ok(over !== null && Math.abs(over - small.dur) < 0.1, `${theme}: ${small.name} is over after ${over} s, not ${small.dur}`);
      step(engine, 1.5);
      const after = poseOf(engine, room);
      for (const [part, was] of Object.entries(before)) {
        // It breathes, floats and sways its tail: these go by themselves.
        if (["tall", "headDy", "wag", "lift"].includes(part)) continue;
        assert.ok(Math.abs(after[part] - was) < 0.06 * SPAN[part], `${theme}: after ${small.name} its ${part} is ${after[part]}, and was ${was}`);
      }
    }
  }
});

/** Where the parts of it that a trick moves are, as the drawing reads them: lengths in hundredths of its width, turns in rad. */
const SPAN = { aside: 20, lift: 20, roll: 1, yaw: 1, spin: 1, wag: 1, tall: 0.6, mouth: 1, touch: 1, hold: 1, gone: 1, own: 1, apart: 1, headDy: 20, lean: 0.5 };
const turn = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function poseOf(engine, room = new Room()) {
  room.begin();
  engine.draw(room, 96, 152);
  const s = engine.stage;
  return {
    aside: s.aside, lift: s.lift, roll: turn(s.roll), yaw: turn(s.yaw), spin: turn(s.spin), wag: s.wag, tall: s.tall - 1, mouth: s.mouth, touch: s.touch,
    hold: s.holding, gone: s.gone, own: s.own, apart: s.apart, headDy: s.headDy, lean: s.lean,
  };
}

/**
 * The room it has, in hundredths of its width from its middle: the window of the mascot on the desktop (124 by 156
 * for a mascot of 96, its feet 32 above the lower edge: src/buddy/main.ts), and the island's canvas (a fifth of its
 * width beside it, seven tenths above: `drawOwl` in src/island/island.ts).
 */
const DESK = { left: -62 / 0.96, right: 62 / 0.96, top: -(124 - 0.48 * 96) / 0.96, bottom: (32 + 0.48 * 96) / 0.96 };
const ISLAND = { left: -70, right: 70, top: -85, bottom: 85 };
/** A tail that stands far out reaches this far on the island when its owner is pleased, and always did: no small thing takes it further. */
const PLEASED = 71;

/** How far it reaches while it does `name`, drawn 100 wide in a box of 100 by 170. */
function reach(theme, name, { narrow, seed = 4 }) {
  const engine = mascot(theme, seed, { rests: Infinity });
  engine.narrow = narrow;
  engine.shadow = narrow ? 1 : 0;
  const room = new Room();
  step(engine, 1);
  assert.equal(engine.act(name), true, `${theme}: ${name} doesn't begin`);
  step(engine, 4.4, (t) => {
    if (Math.round(t * 60) % 3 || (engine.doing !== name && t > 0.3)) return;
    room.begin();
    engine.draw(room, 100, 170);
  });
  const [left, top, right, bottom] = room.box;
  return { left: left - 50, top: top - 85, right: right - 50, bottom: bottom - 85 };
}

test("nothing it does between two tricks leaves the room it has, on the desktop or on the island", () => {
  for (const theme of THEMES) {
    for (const name of smallOf(theme)) {
      const places = [["on the desktop", DESK, true], ...(CAST[theme].tailOut === undefined ? [] : [["on the island", { ...ISLAND, right: PLEASED }, false]])];
      for (const [where, room, narrow] of places) {
        const far = reach(theme, name, { narrow });
        for (const side of ["left", "top"]) assert.ok(far[side] >= room[side], `${theme}: ${name} is cut off at the ${side} ${where}: ${far[side].toFixed(1)} of ${room[side].toFixed(1)}`);
        for (const side of ["right", "bottom"]) assert.ok(far[side] <= room[side], `${theme}: ${name} is cut off at the ${side} ${where}: ${far[side].toFixed(1)} of ${room[side].toFixed(1)}`);
      }
    }
  }
});

test("a tail that stands far out stays in where there is no room beside it, and swings as it always did where there is", () => {
  const tails = THEMES.filter((theme) => CAST[theme].tailOut !== undefined);
  assert.deepEqual(tails.sort(), ["dragon", "fox", "squirrel", "vancat"]);
  for (const theme of tails) {
    const swings = (narrow) => {
      const engine = mascot(theme, 2, { rests: Infinity });
      engine.narrow = narrow;
      const room = new Room();
      step(engine, 1);
      // Pleased, it wags; then a walk to its right, a run and a stop, which lean it that way.
      engine.triggerEmote("happy");
      let [out, back] = [0, 0];
      const look = () => {
        room.begin();
        engine.draw(room, 100, 170);
        out = Math.max(out, engine.stage.wag);
        back = Math.min(back, engine.stage.wag);
      };
      step(engine, 2.5, look);
      engine.gait = "run";
      engine.walk = 1;
      step(engine, 1.2, look);
      engine.walk = 0;
      step(engine, 1.5, look);
      return { out, back, right: room.box[2] - 50 };
    };
    const [tight, free] = [swings(true), swings(false)];
    assert.ok(tight.out <= CAST[theme].tailOut + 1e-9, `${theme}: out by ${tight.out}`);
    assert.ok(tight.right <= DESK.right, `${theme}: its tail is cut off at ${tight.right.toFixed(1)}`);
    assert.ok(tight.back < -0.15 && Math.abs(tight.back - free.back) < 1e-9, `${theme}: it wags less to the other side`);
    assert.ok(free.out > 0.18, `${theme}: with room beside it, it swings out by ${free.out}`);
  }
  // And whoever has room on both sides is drawn the same in either.
  for (const theme of ["owl", "wolf", "penguin"]) {
    const at = (narrow) => {
      const engine = mascot(theme, 2);
      engine.narrow = narrow;
      engine.act("wiggle");
      step(engine, 0.9);
      return JSON.stringify(poseOf(engine));
    };
    assert.equal(at(true), at(false), theme);
  }
});

test("left alone it does something small every few seconds, between its tricks, and never the same thing twice in a row", () => {
  for (const theme of THEMES) {
    const small = smallOf(theme);
    for (const [how, rests, least, most] of [["normal", 30, 5, 13], ["lively", 12, 6, 22]]) {
      const engine = mascot(theme, 11, { rests });
      const done = leftAlone(engine, 240);
      const between = done.filter(({ name }) => small.includes(name) || TINY.includes(name));
      const tricks = done.filter(({ name }) => !small.includes(name) && !TINY.includes(name));
      const aMinute = between.length / 4;
      assert.ok(aMinute >= least && aMinute <= most, `${theme}, ${how}: ${aMinute} small things a minute`);
      assert.ok(tricks.length >= 240 / (2.6 * rests) && tricks.length <= 240 / (0.9 * rests) + 1, `${theme}, ${how}: ${tricks.length} tricks in four minutes`);
      for (let i = 1; i < done.length; i++) assert.notEqual(done[i].name, done[i - 1].name, `${theme}, ${how}: ${done[i].name} twice in a row`);
      // Not what it did in the two turns before, where it has so much to choose from.
      for (let i = 2; i < between.length; i++) {
        assert.ok(!between.slice(i - 2, i).some(({ name }) => name === between[i].name), `${theme}, ${how}: ${between.slice(i - 2, i + 1).map(({ name }) => name)}`);
      }
      // It stands for a moment between two things, and never long.
      const rest = done.slice(1).map((next, i) => next.from - done[i].until);
      assert.ok(Math.min(...rest) >= 1.15, `${theme}, ${how}: on again after ${Math.min(...rest).toFixed(2)} s`);
      assert.ok(Math.max(...rest) <= (how === "normal" ? 13 : 7), `${theme}, ${how}: it stands for ${Math.max(...rest).toFixed(1)} s`);
      assert.ok(new Set(rest.map((s) => Math.round(s * 4))).size >= 6, `${theme}, ${how}: it rests like a clock`);
      // More of them than of the looks and twitches it always had.
      const bodies = between.filter(({ name }) => small.includes(name)).length;
      assert.ok(bodies > 0.6 * between.length, `${theme}, ${how}: ${bodies} of ${between.length} are more than a look`);
      assert.ok(new Set(between.map(({ name }) => name)).size >= 9, `${theme}, ${how}: it does the same few things`);
    }
  }
});

test("all three of its own come within the first three minutes, whatever the day is like", () => {
  for (const theme of THEMES) {
    for (const seed of [1, 2, 3]) {
      const engine = mascot(theme, seed, { rests: 30 });
      const done = leftAlone(engine, 180).map(({ name }) => name);
      for (const { name } of QUIRKS[theme]) assert.ok(done.includes(name), `${theme}, day ${seed}: no ${name} in three minutes (${done.join(" ")})`);
      // And the first of them within the first half minute: this is who it is.
      const first = leftAlone(mascot(theme, seed, { rests: 30 }), 30).map(({ name }) => name);
      assert.ok(QUIRKS[theme].some(({ name }) => first.includes(name)), `${theme}, day ${seed}: nothing of its own in half a minute (${first.join(" ")})`);
    }
  }
});

test("two days are not alike, and the same day is", () => {
  for (const theme of ["owl", "vancat", "robot"]) {
    const day = (seed) => leftAlone(mascot(theme, seed), 90).map(({ name, from }) => `${name}@${from.toFixed(1)}`).join(" ");
    assert.equal(day(5), day(5));
    assert.notEqual(day(5), day(6));
    assert.notEqual(day(5).replace(/@[\d.]+/g, ""), day(6).replace(/@[\d.]+/g, ""), "the same things at other times");
  }
  // One that nobody gave a number begins each start another way.
  const unseeded = () => {
    const engine = new OwlEngine();
    engine.reducedMotion = false;
    engine.draw(new Room(), 96, 152);
    return leftAlone(engine, 60).map(({ name, from }) => `${name}@${from.toFixed(1)}`).join(" ");
  };
  const clock = Date.now;
  try {
    Date.now = () => 1_766_000_000_000;
    const one = unseeded();
    Date.now = () => 1_766_000_123_457;
    assert.notEqual(unseeded(), one);
  } finally {
    Date.now = clock;
  }
});

test("at night it does less, yawns rather than hops, and is not forbidden anything", () => {
  const sleepy = new Set(smallThings("owl").filter(({ suits }) => suits === "sleepy").map(({ name }) => name));
  const lively = new Set(smallThings("owl").filter(({ suits }) => suits === "lively").map(({ name }) => name));
  assert.ok(sleepy.size >= 2 && lively.size >= 2, "nothing suits an hour");
  const count = { [DAY]: { all: 0, sleepy: 0, lively: 0 }, [NIGHT]: { all: 0, sleepy: 0, lively: 0 } };
  for (const hour of [DAY, NIGHT]) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const { name } of leftAlone(mascot("owl", seed, { hour }), 300)) {
        count[hour].all++;
        if (sleepy.has(name)) count[hour].sleepy++;
        if (lively.has(name)) count[hour].lively++;
      }
    }
  }
  assert.ok(count[NIGHT].all < 0.8 * count[DAY].all, `${count[NIGHT].all} things at night, ${count[DAY].all} by day`);
  assert.ok(count[NIGHT].sleepy / count[NIGHT].all > 2 * (count[DAY].sleepy / count[DAY].all), `sleepy: ${count[NIGHT].sleepy} of ${count[NIGHT].all} at night, ${count[DAY].sleepy} of ${count[DAY].all} by day`);
  assert.ok(count[NIGHT].lively / count[NIGHT].all < 0.6 * (count[DAY].lively / count[DAY].all), `lively: ${count[NIGHT].lively} of ${count[NIGHT].all} at night, ${count[DAY].lively} of ${count[DAY].all} by day`);
  assert.ok(count[NIGHT].lively > 0);
});

/** What may happen in the middle of it. */
const CUTS = {
  "a request": (engine) => engine.setMood("approval"),
  "a walk": (engine) => void (engine.walk = 1),
  "a poke": (engine) => engine.poke(),
  "its trick": (engine) => void engine.perform("own"),
  "good news": (engine) => engine.triggerEmote("happy"),
  "a flight": (engine) => void (engine.flight = 1),
};
/** No part of it goes further in one sixtieth of a second, whatever happens: a third more than the quickest of these things left alone. More would be a jump. */
const AT_ONCE = { aside: 4, lift: 5, roll: 0.15, yaw: 0.42, spin: 0.25, wag: 0.38, tall: 0.075, mouth: 0.4, touch: 0.22, hold: 0.9, gone: 0.2, own: 0.47, apart: 0.17, headDy: 0.7, lean: 0.22 };

test("whatever happens in the middle of a small thing, it lets go of it at once and nothing jumps", () => {
  for (const theme of THEMES) {
    for (const small of smallThings(theme)) {
      for (const [what, happens] of Object.entries(CUTS)) {
        for (const at of [0.15, 0.45 * small.dur, 0.8 * small.dur]) {
          const engine = mascot(theme, 6, { rests: Infinity });
          const room = new Room();
          step(engine, 1);
          engine.act(small.name);
          let was = poseOf(engine, room);
          let cut = false;
          step(engine, at + 0.7, (t) => {
            if (!cut && t >= at) {
              happens(engine);
              cut = true;
            }
            const now = poseOf(engine, room);
            for (const part of Object.keys(AT_ONCE)) {
              const went = Math.abs(part === "roll" || part === "yaw" || part === "spin" ? turn(now[part] - was[part]) : now[part] - was[part]);
              assert.ok(went <= AT_ONCE[part], `${theme}: ${what} ${at.toFixed(2)} s into ${small.name}, and its ${part} jumps by ${went.toFixed(3)} (${(t - at).toFixed(2)} s after)`);
            }
            was = now;
            if (cut && t >= at + 0.3) assert.notEqual(engine.doing, small.name, `${theme}: ${what} ${at.toFixed(2)} s into ${small.name}, and it goes on with it`);
          });
          if (what === "a request") assert.equal(engine.mood, "approval");
          if (what === "its trick") assert.equal(engine.doing, OWN[theme].name, `${theme}: its trick doesn't come after ${small.name}`);
        }
      }
    }
  }
});

test("a trick that is asked for waits for nothing but the letting go, and counts as a trick from the first moment", () => {
  for (const theme of ["owl", "octopus", "lantern"]) {
    const engine = mascot(theme, 2, { rests: Infinity });
    step(engine, 1);
    const plain = engine.perform("own");
    assert.ok(Math.abs(plain - OWN[theme].dur) < 1e-9, "nothing is on: it begins at once");
    step(engine, plain + 1);
    assert.equal(engine.doing, null);
    engine.act("around");
    step(engine, 0.5);
    const waits = engine.perform("own");
    assert.ok(waits > OWN[theme].dur && waits <= OWN[theme].dur + 0.25, `${theme}: it takes ${waits} s`);
    assert.equal(engine.playing, true, "a stroll could set out in the gap");
    step(engine, 0.3);
    assert.equal(engine.doing, OWN[theme].name);
    step(engine, waits);
    assert.equal(engine.doing, null);
    assert.equal(engine.playing, false);
  }
});

test("where it is to be calm it does none of it: with less movement, set to calm, in the pill, beside somebody who types, in a quiet hour", () => {
  for (const theme of THEMES) {
    const small = new Set(smallOf(theme));
    const quiet = (change, seconds = 180) => {
      const engine = mascot(theme, 9, { rests: 30 });
      change(engine);
      return { engine, done: leftAlone(engine, seconds).map(({ name }) => name) };
    };
    // The system asks for less movement: nothing at all, and nothing on request.
    const still = quiet((engine) => void (engine.reducedMotion = true));
    assert.deepEqual(still.done, [], `${theme}: with less movement`);
    assert.equal(still.engine.act(smallOf(theme)[0]), false);
    assert.equal(still.engine.doing, null);
    // Calm, or only there when needed: what it always did with its eyes and ears, and no more often than it did.
    const calm = quiet((engine) => engine.setRests(Infinity));
    assert.ok(calm.done.length > 0 && calm.done.every((name) => TINY.includes(name)), `${theme}, calm: ${calm.done}`);
    assert.ok(calm.done.length <= 180 / 6, `${theme}, calm: ${calm.done.length} in three minutes`);
    // The pill: too small to see any of it.
    const pill = quiet((engine) => engine.draw(new Room(), 24, 24));
    assert.ok(pill.done.every((name) => TINY.includes(name)), `${theme}, in the pill: ${pill.done}`);
    // Somebody types: no trick either.
    const hushed = quiet((engine) => void (engine.hushed = true));
    assert.ok(hushed.done.every((name) => TINY.includes(name)), `${theme}, beside somebody who types: ${hushed.done}`);
    // A quiet hour, a call: its tricks as they come, and between them only what it always did.
    const hour = quiet((engine) => void (engine.quiet = true));
    assert.ok(!hour.done.some((name) => small.has(name)), `${theme}, in a quiet hour: ${hour.done}`);
    assert.ok(hour.done.includes(OWN[theme].name), `${theme}: in a quiet hour its trick stays away`);
    assert.ok(hour.done.filter((name) => TINY.includes(name)).length <= 180 / 6);
  }
});

test("it does none of it while something is going on, and comes back to it when that is over", () => {
  for (const mood of ["working", "thinking", "approval", "danger", "question", "error", "finished", "sleeping"]) {
    const engine = mascot("fox", 3);
    engine.setMood(mood);
    assert.deepEqual(leftAlone(engine, 120), [], mood);
    assert.equal(engine.act("around"), false, mood);
    engine.setMood("idle");
    assert.ok(leftAlone(engine, 30).length > 0, `after ${mood}`);
  }
  // Nor over its knitting or under its umbrella: its hands are full.
  for (const pastime of ["umbrella", { from: 0, until: 1e12, yarn: 1 }]) {
    const engine = mascot("fox", 3);
    engine.setPastime(pastime);
    step(engine, 1);
    assert.ok(leftAlone(engine, 120).every(({ name }) => TINY.includes(name)), JSON.stringify(pastime));
  }
});

test("an ear turns to what stirs beside it, unless it is busy or may not move", () => {
  const flicked = (change) => {
    const engine = mascot("wolf", 2, { rests: Infinity });
    step(engine, 1);
    change?.(engine);
    step(engine, 0.1);
    engine.notice(-1);
    let most = 0;
    step(engine, 0.3, () => {
      poseOf(engine);
      most = Math.max(most, Math.abs(engine.stage.flick));
    });
    return [most, engine.stage.flickSide];
  };
  const [flick, side] = flicked();
  assert.ok(flick > 0.1 && side === -1, `${flick} to ${side}`);
  assert.equal(flicked((engine) => void (engine.reducedMotion = true))[0], 0);
  assert.equal(flicked((engine) => engine.setMood("working"))[0], 0);
  assert.equal(flicked((engine) => engine.act("around"))[0], 0, "in the middle of a look round");
});

test("at a run, in hops and on tiptoe the foot on the ground stays where it is, as fast as each of them goes", () => {
  // The ground goes by at 91 hundredths of its width a second at a walk (`GOING` in owl.ts; mascots.test.mjs holds
  // that to how fast Rust moves the window), and each gait so many times as fast.
  const GOING = 91;
  for (const theme of ["owl", "vancat", "penguin", "astronaut", "robot", ...THEMES.filter((name) => CAST[name].gait)]) {
    if (CAST[theme].glides) continue;
    for (const gait of Object.keys(WAYS)) {
      for (const side of [1, -1]) {
        const engine = mascot(theme, 3, { rests: Infinity });
        engine.ambient = false;
        const room = new Room();
        step(engine, 1);
        engine.gait = gait;
        engine.walk = side;
        step(engine, 1);
        const s = engine.stage;
        let [ground, steps] = [0, 0];
        const feet = [-11, 11].map((x) => ({ x, after: x < 0 && !WAYS[gait].hops ? 0.5 : 0, down: null, high: 0 }));
        for (let i = 0; i < 720; i++) {
          engine.update(1 / 240);
          ground += (side * GOING * WAYS[gait].speed) / 240;
          room.begin();
          engine.draw(room, 96, 163);
          const up = feet.map((foot) => {
            const f = s.footfall(foot.x, foot.after);
            const high = s.bob - s.sway * (foot.x + f.x) - f.y;
            if (high > 0.02) {
              if (foot.down !== null) steps++;
              foot.down = null;
              foot.high = Math.max(foot.high, high);
            } else {
              foot.down ??= ground + f.x;
              assert.ok(Math.abs(ground + f.x - foot.down) < 1, `${theme}, ${gait}: its foot slides by ${(ground + f.x - foot.down).toFixed(2)}`);
            }
            return high;
          });
          if (WAYS[gait].hops) assert.ok(Math.abs(up[0] - up[1]) < 1e-6, `${theme}: in hops both feet go together`);
        }
        for (const foot of feet) assert.ok(foot.high > 2.5, `${theme}, ${gait}: a step lifts the foot by ${foot.high.toFixed(1)}`);
        assert.ok(steps >= 4, `${theme}, ${gait}: ${steps} steps in three seconds`);
        engine.walk = 0;
        step(engine, 2);
        room.begin();
        engine.draw(room, 96, 163);
        assert.deepEqual({ ...s.footfall(11, 0) }, { x: 0, y: 0, turn: 0 }, `${theme}, ${gait}: and it stands again`);
      }
    }
  }
});

test("a gait is the same walk made faster, higher or lower: a run leans into its way, tiptoe keeps low, a hop leaves the ground", () => {
  const going = (gait) => {
    const engine = mascot("kangal", 3, { rests: Infinity });
    engine.ambient = false;
    step(engine, 1);
    engine.gait = gait;
    engine.walk = 1;
    let [lean, tall, bob] = [0, 0, 0];
    step(engine, 2.5, (t) => {
      const pose = poseOf(engine);
      if (t < 1) return;
      lean += pose.lean / 90;
      tall += pose.tall / 90;
      bob = Math.max(bob, engine.stage.bob);
    });
    return { lean, tall, bob };
  };
  const [walk, run, hop, sneak] = ["walk", "run", "hop", "sneak"].map(going);
  assert.ok(run.lean > 1.8 * walk.lean && walk.lean > 0, `it leans ${run.lean} at a run, ${walk.lean} at a walk`);
  assert.ok(sneak.tall < walk.tall - 0.03, `on tiptoe it is ${sneak.tall} tall, at a walk ${walk.tall}`);
  assert.ok(hop.bob > 3 * walk.bob && hop.bob > 6, `a hop takes it ${hop.bob} up, a step ${walk.bob}`);
  assert.ok(WAYS.run.speed > WAYS.hop.speed && WAYS.hop.speed > WAYS.walk.speed && WAYS.walk.speed > WAYS.sneak.speed);
  // It goes on as it set out: told another gait on its way, it keeps to the one it has until it stands.
  const engine = mascot("kangal", 3, { rests: Infinity });
  engine.gait = "sneak";
  engine.walk = 1;
  step(engine, 1);
  engine.gait = "run";
  step(engine, 0.5);
  assert.ok(poseOf(engine).tall < -0.03, "it changes its gait in the middle of a step");
});

test("it sets off and stops like something that has a weight: back first, on past the end, and then to rest", () => {
  // (The lean is what the drawing gets: the steps of the walk are in it too.)
  for (const theme of ["owl", "wolf", "penguin", "robot", "dragon"]) {
    for (const side of [1, -1]) {
      const engine = mascot(theme, 3, { rests: Infinity });
      engine.ambient = false;
      const room = new Room();
      /** How far it leans into its way (rad). */
      const lean = () => side * poseOf(engine, room).lean;
      step(engine, 1);
      assert.ok(Math.abs(lean()) < 1e-6, `${theme}: it leans while it stands`);
      engine.walk = side;
      let back = 0;
      step(engine, 0.15, () => (back = Math.min(back, lean())));
      assert.ok(back < -0.02, `${theme}: it sets off without leaning back first (${back.toFixed(3)})`);
      step(engine, 1.5);
      engine.walk = 0;
      let forth = 0;
      step(engine, 0.15, () => (forth = Math.max(forth, lean())));
      assert.ok(forth > 0.03, `${theme}: it stops dead (${forth.toFixed(3)})`);
      step(engine, 2);
      assert.ok(Math.abs(lean()) < 0.003, `${theme}: it doesn't come to rest (${lean()})`);
    }
  }
});

test("its shadow lies under it where somebody asked for one, and thins as it leaves the ground", () => {
  /** How much shadow is painted: the strength of everything that is painted with the shadow's colours. */
  const shadow = (change) => {
    const engine = mascot("owl", 3, { rests: Infinity });
    change(engine);
    step(engine, 0.6);
    let most = 0;
    const room = new Room();
    const fillRect = room.fillRect.bind(room);
    room.fillRect = (x, y, w, h) => {
      // The engine's shadow is a square of twenty filled with a round shade.
      if (x === -10 && y === -10 && w === 20 && h === 20 && typeof room.fillStyle !== "string") most = Math.max(most, room.globalAlpha);
      fillRect(x, y, w, h);
    };
    room.begin();
    engine.draw(room, 96, 152);
    return most;
  };
  assert.equal(shadow(() => {}), 0, "nobody asked for one");
  const standing = shadow((engine) => void (engine.shadow = 1));
  assert.ok(standing > 0.2 && standing <= 0.3, `standing: ${standing}`);
  const hopping = shadow((engine) => {
    engine.shadow = 1;
    engine.triggerEmote("happy");
  });
  assert.ok(hopping > 0 && hopping < standing, `in a hop: ${hopping}`);
  assert.equal(shadow((engine) => ((engine.shadow = 1), (engine.flight = 1))), 0, "in the air");
  assert.equal(shadow((engine) => ((engine.shadow = 1), (engine.tumble = 2))), 0, "thrown");
  // Those that float bring their own, and get no second one.
  for (const theme of THEMES.filter((name) => CAST[name].under)) {
    const shades = (asked) => {
      const engine = mascot(theme, 3);
      engine.shadow = asked;
      const room = new Room();
      let count = 0;
      const fillRect = room.fillRect.bind(room);
      room.fillRect = (x, y, w, h) => {
        if (x === -10 && y === -10 && w === 20 && h === 20 && typeof room.fillStyle !== "string") count++;
        fillRect(x, y, w, h);
      };
      engine.draw(room, 96, 152);
      return count;
    };
    assert.equal(shades(1), shades(0), `${theme} has two shadows`);
  }
});
