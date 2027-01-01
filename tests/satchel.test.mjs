// The day on the mascot's back, its hourglass and its door: how full and how far they are (src/core/satchel.ts,
// src/core/glass.ts), when it does what about them (src/buddy/day.ts), and that every mascot can carry them
// (src/baykus/carries.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { DOOR_MS, FREE, LATE_MS, RESTLESS_MS, fullness, stirsAgainIn, papers, turnsAt, waiting } = await import("../src/core/satchel.ts");
const { Glass } = await import("../src/core/glass.ts");
const { DayOnIt } = await import("../src/buddy/day.ts");
const { Carries, DOOR, glassAt, handsAt, sandHigh } = await import("../src/baykus/carries.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 4, 9, 0, 0);

test("the satchel is lighter with everything that is over, and gone when nothing is left", () => {
  assert.equal(fullness(0), 0);
  for (let n = 1; n < 12; n++) assert.ok(fullness(n) > fullness(n - 1) || fullness(n) === 1, `${n}`);
  assert.ok(fullness(1) > 0.25 && fullness(40) === 1);
  assert.deepEqual([0, 1, 3, 5, 20].map(papers), [0, 1, 3, 5, 5]);
});

test("ten minutes before an appointment it is restless, in the last one the door is open, and it shuts after two", () => {
  const day = { left: 1, next: T0, quiet: false };
  const at = (ms) => waiting(day, T0 + ms);
  assert.deepEqual([-11 * MIN, -10 * MIN, -61_000, -60_000, 0, LATE_MS - 1, LATE_MS].map(at), ["no", "restless", "restless", "door", "door", "door", "no"]);
  assert.equal(waiting({ ...day, quiet: true }, T0), "no", "nobody wants to hear of it");
  assert.equal(waiting(FREE, T0), "no");
  // Each time it says when to look again.
  assert.equal(turnsAt(day, T0 - 30 * MIN), T0 - RESTLESS_MS);
  assert.equal(turnsAt(day, T0 - 5 * MIN), T0 - DOOR_MS);
  assert.equal(turnsAt(day, T0), T0 + LATE_MS);
  assert.equal(turnsAt(day, T0 + LATE_MS), null);
  assert.ok(stirsAgainIn(9 * MIN, 0.5) > 1.8 * stirsAgainIn(1.5 * MIN, 0.5), "the nearer it is the less it can stand still");
  assert.ok(stirsAgainIn(MIN, 0) > 12_000, "and never all the time");
});

const timer = (id, at, length = 4 * MIN) => ({ id, text: "", at, length });

test("the sand is as far as the timer that rings next, and turned over only for one that begins", () => {
  const glass = new Glass();
  assert.equal(glass.at(T0), null);
  assert.equal(glass.hears([timer("tea", T0 + 2 * MIN)]), false, "it ran before the mascot was there");
  assert.deepEqual(glass.at(T0), { left: 0.5, up: false });
  assert.equal(glass.hears([timer("tea", T0 + 2 * MIN), timer("bread", T0 + 40 * MIN, 40 * MIN)]), false, "another one that rings later");
  assert.equal(glass.at(T0).left, 0.5);
  assert.equal(glass.hears([timer("tea", T0 + 2 * MIN), timer("egg", T0 + MIN, MIN)]), true);
  assert.equal(glass.at(T0).left, 1);
  assert.equal(glass.hears([timer("tea", T0 + 2 * MIN)]), false, "the egg was stopped: the tea goes on where it is");
  assert.equal(glass.at(T0 + MIN).left, 0.25);
  assert.equal(glass.at(T0 - 9 * MIN).left, 1, "a clock that was put back");
});

test("it is held up while it rings, until somebody answers or it has rung for the last time", () => {
  const glass = new Glass();
  glass.hears([timer("tea", T0)]);
  glass.hears([timer("bread", T0 + 5 * MIN, 10 * MIN)]);
  for (const ms of [0, 10_000, 20_000]) {
    glass.rings(T0 + ms);
    assert.deepEqual(glass.at(T0 + ms + 9_000), { left: 0, up: true });
  }
  assert.deepEqual(glass.at(T0 + 33_000).up, false);
  assert.ok(Math.abs(glass.at(T0 + 33_000).left - 267 / 600) < 1e-9, "and then the next one");
  glass.rings(T0);
  glass.heard();
  assert.equal(glass.at(T0 + 1).up, false);
  // Whatever its length, it is drawn anew some fifty times on its way, and at most once a second.
  const again = (length) => { const one = new Glass(); one.hears([timer("a", T0 + length, length)]); return one.again(T0); };
  assert.deepEqual([MIN, 30 * MIN, 600 * MIN].map(again), [1_200, 36_000, 60_000].map((ms) => Math.max(1_000, ms)));
  assert.equal(new Glass().again(T0), null, "without a timer nothing wakes the page");
});

/** A mascot's page with a clock of its own. */
function page(free = true) {
  const on = new Carries();
  const it = { now: T0, free, acts: [], woken: 0, drawn: 0, timer: null };
  const day = new DayOnIt(on, {
    now: () => it.now, free: () => it.free, act: (name) => (it.acts.push([name, it.now - T0]), true), draw: () => void it.drawn++, wakes: () => void it.woken++,
    later: (then, ms) => { const timer = (it.timer = { then, at: it.now + ms }); return () => { if (it.timer === timer) it.timer = null; }; },
    chance: () => 0.5,
  });
  /** Lets so much time pass. How often the page was woken for it. */
  const pass = (ms) => {
    const end = it.now + ms;
    let times = 0;
    while (it.timer && it.timer.at <= end) {
      const { then, at } = it.timer;
      [it.now, it.timer] = [at, null];
      then();
      times++;
    }
    it.now = end;
    return times;
  };
  return { on, it, day, pass };
}

test("before an appointment it is more and more restless, looks at its watch, then opens the door, and shuts it", () => {
  const { on, it, day, pass } = page();
  day.hears({ left: 3, next: T0 + 15 * MIN, quiet: false });
  assert.ok(on.full > 0 && on.papers === 3 && !on.door);
  pass(4.9 * MIN);
  assert.deepEqual(it.acts, [], "it has time");
  pass(9 * MIN);
  const stirs = it.acts.map(([, at]) => at);
  assert.deepEqual(it.acts.slice(0, 4).map(([name]) => name), ["watch", "march", "watch", "march"]);
  assert.ok(stirs.length >= 10 && stirs.length <= 24, `${stirs}`);
  assert.ok(stirs[1] - stirs[0] > stirs.at(-1) - stirs.at(-2));
  assert.equal(on.door, false);
  assert.equal(it.woken, 0, "for a look at its watch nobody is woken");
  pass(0.2 * MIN);
  assert.ok(on.door && it.woken === 1);
  pass(3.5 * MIN);
  assert.equal(on.door, false, "whoever hasn't come by now isn't coming");
  assert.equal(it.timer, null, "nothing is left to wait for");
});

test("through the door it shuts, and stays shut for that appointment alone", () => {
  const { on, day, pass } = page();
  day.hears({ left: 2, next: T0 + 30_000, quiet: false });
  assert.ok(on.door);
  day.through();
  assert.equal(on.door, false);
  day.hears({ left: 2, next: T0 + 30_000, quiet: false });
  assert.equal(on.door, false);
  day.hears({ left: 1, next: T0 + 10 * MIN, quiet: false });
  pass(9.5 * MIN);
  assert.equal(on.door, true);
});

test("who wants quiet has the satchel and nothing else, and who wants none of it has nothing", () => {
  const { on, it, day, pass } = page();
  day.hears({ left: 2, next: T0 + 5 * MIN, quiet: true });
  pass(8 * MIN);
  assert.ok(on.full > 0 && !on.door && it.acts.length === 0 && it.woken === 0);
  day.hears(null);
  assert.equal(on.full, 0);
});

test("one that is busy looks at its watch once it is free", () => {
  const { it, day, pass } = page(false);
  day.hears({ left: 1, next: T0 + 9 * MIN, quiet: false });
  pass(MIN);
  assert.equal(it.acts.length, 0);
  it.free = true;
  pass(10_000);
  assert.equal(it.acts.length, 1);
});

test("an hour's timer wakes a sleeping page no more than once a minute", () => {
  const { on, day, pass } = page();
  day.timers([timer("bread", T0 + 60 * MIN, 60 * MIN)]);
  assert.ok(pass(30 * MIN) <= 31);
  assert.ok(Math.abs(on.sand - 0.5) < 0.02);
});

test("the sand stands as it does in a bulb: soon some way up, and all of it is somewhere", () => {
  assert.deepEqual([0, 1].map(sandHigh), [0, 1]);
  assert.ok(sandHigh(0.25) === 0.5);
  const noon = handsAt(new Date(2027, 0, 4, 15, 30));
  assert.ok(Math.abs(noon.hour - (3.5 / 12) * 2 * Math.PI) < 1e-9 && Math.abs(noon.minute - Math.PI) < 1e-9);
});

/** Where a canvas is drawn on, as far as its paths say. */
function paper() {
  const all = { left: Infinity, right: -Infinity, top: Infinity, low: -Infinity, n: 0 };
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const see = (x, y) => {
    const [px, py] = [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    assert.ok(Number.isFinite(px) && Number.isFinite(py), "a place that is none");
    all.n++;
    [all.left, all.right, all.top, all.low] = [Math.min(all.left, px), Math.max(all.right, px), Math.min(all.top, py), Math.max(all.low, py)];
  };
  const does = {
    save: () => stack.push(m), restore: () => (m = stack.pop()), translate: (x, y) => (m = mul(m, [1, 0, 0, 1, x, y])), scale: (x, y) => (m = mul(m, [x, 0, 0, y, 0, 0])),
    rotate: (a) => (m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])), moveTo: see, lineTo: see, quadraticCurveTo: (_a, _b, x, y) => see(x, y),
  };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({ globalAlpha: 1, canvas: {} }, {
    get: (own, name) => (name in own ? own[name] : does[name] ?? ((...args) => (/Gradient$/.test(String(name)) ? gradient : name === "getTransform" ? { a: 1, b: 0 } : void args))),
    set: (own, name, value) => ((own[name] = value), true),
  });
  return { ctx, all };
}

test("every mascot carries all of it, in every state of it, and comes to rest with it", () => {
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const engine = new OwlEngine(7);
    engine.setSkin(theme);
    engine.ambient = false;
    const run = (seconds) => {
      for (let i = 0; i < seconds * 60; i++) {
        engine.update(1 / 60);
        if (i % 7 === 0) engine.draw(paper().ctx, 96, 150);
      }
    };
    run(0.5);
    Object.assign(engine.carries, { full: 0.7, papers: 4, sand: 1 });
    engine.carries.turn();
    run(1.5);
    Object.assign(engine.carries, { sand: 0.4, door: true });
    run(1);
    Object.assign(engine.carries, { sand: null, up: true, full: 0 });
    run(1);
    Object.assign(engine.carries, { up: false, door: false });
    run(3);
    assert.ok(engine.carries.calm, theme);
  }
});

test("with the door open and the hourglass beside it everything is inside its window", () => {
  const { ctx, all } = paper();
  const engine = new OwlEngine(7);
  engine.ambient = false;
  Object.assign(engine.carries, { full: 1, papers: 5, sand: 0.5, door: true });
  for (let i = 0; i < 120; i++) engine.update(1 / 60);
  engine.draw(ctx, 100, 160);
  // The window of the mascot on the desktop is 124 wide to a body of 96, and ends 32 below its feet.
  const half = (100 * 62) / 96;
  assert.ok(all.left - 50 > -half && all.right - 50 < half, `${all.left - 50} … ${all.right - 50}`);
  assert.ok(DOOR.right + 3 < half && glassAt({ held: 0 }).x - 9 > -half);
});

test("where nothing may move it stands beside the door at once, and the hourglass is not seen to turn", () => {
  const on = new Carries();
  Object.assign(on, { sand: 1, door: true });
  on.turn();
  on.step(1 / 60, true);
  assert.equal(on.load().turned, 0);
  for (let i = 0; i < 120; i++) on.step(1 / 60, true);
  assert.ok(on.calm && on.aside < -5);
});

test("it looks at its watch when it is asked to, and never by chance", () => {
  const engine = new OwlEngine(7);
  engine.draw(paper().ctx, 96, 150);
  for (let i = 0; i < 30; i++) engine.update(1 / 60);
  assert.ok(engine.act("watch"));
  assert.equal(engine.doing, "watch");
  for (let i = 0; i < 180; i++) { engine.update(1 / 60); engine.draw(paper().ctx, 96, 150); }
  assert.notEqual(engine.doing, "watch");
  const all = Object.values(engine.repertoire).flat();
  assert.ok(!all.includes("watch"));
});
