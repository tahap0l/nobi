// A mascot somebody lives with (`OwlEngine.aware`, src/baykus/gaze.ts, saying.ts, temper.ts): its eyes choose what
// they look at and go before its head, it gets used to the pointer, stops short when something happens, does one
// thing because of another, takes a hand another way each time and remembers it, and speaks with its head and its
// hands. Where it is to be calm, and for whoever doesn't ask for it, nothing of this is there.

import { test } from "node:test";
import assert from "node:assert/strict";

const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Gaze } = await import("../src/baykus/gaze.ts");
const { GESTURES, SAYINGS, syllables } = await import("../src/baykus/saying.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
const T0 = Date.UTC(2026, 11, 26, 11, 0, 0);

/** A canvas that draws nothing and counts what it is asked. */
function paper() {
  const state = { depth: 0, drawn: 0 };
  const own = { globalAlpha: 1, canvas: {} };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(own, {
    get(target, name) {
      if (name in target) return target[name];
      return (...args) => {
        for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join(", ")})`);
        if (name === "save") state.depth++;
        else if (name === "restore") state.depth--;
        else if (name === "fill" || name === "stroke") state.drawn++;
        else if (/^create.*Gradient$/.test(String(name))) return gradient;
        return undefined;
      };
    },
    set(target, name, value) {
      if (typeof value === "number") assert.ok(Number.isFinite(value), `${String(name)} = ${value}`);
      target[name] = value;
      return true;
    },
  });
  return { ctx, state };
}

/** A mascot of 96 on the desktop that minds what goes on, with a temper and a clock of its own. */
function alive(theme = "owl", seed = 3, { rests = 30, hour = 11, aware = true, temper = {} } = {}) {
  const engine = new OwlEngine(seed);
  const clock = { now: T0 };
  engine.reducedMotion = false;
  engine.setSkin(theme);
  engine.setRests(rests);
  engine.hour = () => hour;
  engine.clock = () => clock.now;
  engine.aware = aware;
  if (aware) {
    engine.temper = new Temper(T0, hour);
    engine.temper.adopt({ ...engine.temper.state, ...temper });
  }
  const { ctx } = paper();
  engine.draw(ctx, 96, 152);
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock.now += 1000 / 60;
      each?.(i / 60);
    }
  };
  const draw = () => engine.draw(ctx, 96, 152);
  return { engine, step, draw, clock, ctx };
}

/** What it does when it is left alone for so many seconds: each thing with the second it began and ended in. */
function leftAlone({ engine, step }, seconds) {
  const done = [];
  let on = null;
  step(seconds, (t) => {
    const { doing } = engine;
    if (doing === on?.name) return;
    if (on) on.until = t;
    on = doing === null ? null : { name: doing, from: t, until: seconds };
    if (on) done.push(on);
  });
  return done;
}

test("nobody who didn't ask for it gets any of it", () => {
  const engine = new OwlEngine(3);
  assert.equal(engine.aware, false);
  assert.equal(engine.temper, null);
  assert.equal(engine.minds, false);
});

test("where it is to be calm it does exactly what it did before it minded anything", () => {
  const day = (aware, change) => {
    const it = alive("fox", 9, { aware });
    change(it.engine);
    const done = leftAlone(it, 120).map(({ name, from }) => `${name}@${from.toFixed(2)}`);
    it.draw();
    const s = it.engine.stage;
    return JSON.stringify([done, s.yaw, s.gazeX, s.gazeY, s.lean, s.aside]);
  };
  for (const [where, change] of [
    ["set to calm", (engine) => engine.setRests(Infinity)],
    ["beside somebody who types", (engine) => void (engine.hushed = true)],
    ["in a quiet hour", (engine) => void (engine.quiet = true)],
    ["in the pill", (engine) => engine.draw(paper().ctx, 24, 24)],
    ["with less movement", (engine) => void (engine.reducedMotion = true)],
  ]) {
    assert.equal(day(true, change), day(false, change), where);
  }
  assert.notEqual(day(true, () => {}), day(false, () => {}), "and where it may, it is another day");
});

test("its eyes go first and its head after, and then the eyes come back to the middle of the face", () => {
  const { engine, step, draw } = alive("owl", 5);
  step(1);
  // The pointer comes in from far to the right, and moves about there.
  let [eyesAt, headAt] = [null, null];
  step(2.5, (t) => {
    engine.lookX = 0.8 + 0.1 * Math.sin(t * 9);
    engine.lookY = 0.1;
    draw();
    const s = engine.stage;
    if (eyesAt === null && s.gazeX > 0.6) eyesAt = t;
    if (headAt === null && s.yaw > 0.2) headAt = t;
  });
  assert.ok(eyesAt !== null && eyesAt < 0.6, `its eyes are there after ${eyesAt} s`);
  assert.ok(headAt !== null && headAt > eyesAt + 0.08, `its head comes ${(headAt - eyesAt).toFixed(2)} s after its eyes`);
  draw();
  assert.ok(engine.stage.yaw > 0.25, "the head has come round");
  assert.ok(engine.stage.gazeX < 0.95, "and the eyes are no longer as far over as they go");
});

test("it gets used to a pointer that keeps moving, looks away, and looks again later", () => {
  const { engine, step } = alive("owl", 4, { temper: { curiosity: 0.5 } });
  step(1);
  const watched = [];
  step(40, (t) => {
    engine.lookX = 0.7 * Math.sin(t * 2.1);
    engine.lookY = 0.3 * Math.cos(t * 1.3);
    watched.push(engine.gaze.focus === "pointer");
  });
  const first = watched.indexOf(true);
  assert.ok(first >= 0 && first < 60, "it looks at it within a second");
  const away = watched.indexOf(false, first);
  assert.ok(away > first + 120 && away < first + 12 * 60, `it has had enough after ${((away - first) / 60).toFixed(1)} s`);
  assert.ok(watched.indexOf(true, away) > away, "and looks again");
  const share = watched.filter(Boolean).length / watched.length;
  assert.ok(share > 0.25 && share < 0.8, `it looks at it ${(100 * share).toFixed(0)} % of the time`);
});

test("a pointer that lies still is not looked at, and one it was told to leave alone neither", () => {
  const still = alive("owl", 4);
  still.engine.lookX = 0.7;
  still.step(12);
  const lookedFor = [];
  still.step(20, () => lookedFor.push(still.engine.gaze.focus === "pointer"));
  assert.ok(lookedFor.filter(Boolean).length < 60, "it stares at a pointer that does nothing");
  const told = alive("owl", 4);
  told.engine.temper.feel("shush", 1, T0, 11);
  told.step(1);
  let looked = 0;
  told.step(20, (t) => {
    told.engine.lookX = 0.7 * Math.sin(t * 2.1);
    if (told.engine.gaze.focus === "pointer") looked++;
  });
  assert.ok(looked < 30, `told to be quiet it still looks at the pointer for ${(looked / 60).toFixed(1)} s`);
});

test("left alone its eyes rest and jump, now here, now there, never by the clock", () => {
  let seed = 11;
  const gaze = new Gaze(() => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const jumps = [];
  const places = new Set();
  let was = "front";
  for (let i = 0; i < 180 * 60; i++) {
    gaze.step(1 / 60, { px: 0, py: 0, curiosity: 0.5, energy: 0.7, shy: 0, wanders: true, taken: false });
    if (gaze.focus === "away" && was !== "away") {
      jumps.push(i / 60);
      places.add(`${Math.round(gaze.x * 4)},${Math.round(gaze.y * 4)}`);
    }
    was = gaze.focus;
    assert.ok(Math.abs(gaze.x) <= 1 && Math.abs(gaze.y) <= 1 && Math.abs(gaze.hx) <= 1 && Math.abs(gaze.hy) <= 1);
  }
  assert.ok(jumps.length >= 15 && jumps.length <= 60, `${jumps.length} looks about in three minutes`);
  const gaps = jumps.slice(1).map((at, i) => at - jumps[i]);
  assert.ok(new Set(gaps.map((s) => Math.round(s * 2))).size >= 8, "it looks about like a clock");
  assert.ok(places.size >= 10, `it looks at ${places.size} places`);
  // More often with the eyes alone than with the head.
  let [heads, looks, went] = [0, 0, false];
  for (let i = 0; i < 180 * 60; i++) {
    gaze.step(1 / 60, { px: 0, py: 0, curiosity: 0.5, energy: 0.7, shy: 0, wanders: true, taken: false });
    if (gaze.focus === "away") went ||= Math.hypot(gaze.hx, gaze.hy) > 0.3;
    else if (was === "away") {
      looks++;
      if (went) heads++;
      went = false;
    }
    was = gaze.focus;
  }
  assert.ok(looks > 10 && heads > 0 && heads < 0.5 * looks, `${heads} of ${looks} looks take the head along`);
  // One that wants to know looks about more often than one that doesn't, and a tired one least.
  const often = (curiosity, energy) => {
    const g = new Gaze(() => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    let n = 0;
    let before = "front";
    for (let i = 0; i < 300 * 60; i++) {
      g.step(1 / 60, { px: 0, py: 0, curiosity, energy, shy: 0, wanders: true, taken: false });
      if (g.focus === "away" && before === "front") n++;
      before = g.focus;
    }
    return n;
  };
  assert.ok(often(0.9, 0.8) > 1.4 * often(0.2, 0.8));
  assert.ok(often(0.5, 0.9) > 1.3 * often(0.5, 0.1));
});

test("something happens beside it: it looks there, and stops short in what it was at", () => {
  for (const theme of ["owl", "fox", "robot", "lantern"]) {
    const { engine, step, draw } = alive(theme, 6);
    step(1);
    assert.equal(engine.act("scratch") || engine.act("around"), true);
    const name = engine.doing;
    step(0.5);
    const at = engine.trickT;
    draw();
    let was = { ...engine.stage };
    engine.attend(0.9, 0.2, 1, 1.2);
    let looked = false;
    step(0.6, () => {
      draw();
      const s = engine.stage;
      looked ||= s.gazeX > 0.5;
      // Nothing jumps for it.
      for (const [part, most] of [["aside", 4], ["lean", 0.22], ["yaw", 0.42], ["roll", 0.15], ["tall", 0.075], ["headDy", 0.7]]) {
        assert.ok(Math.abs(s[part] - was[part]) <= most, `${theme}: its ${part} jumps by ${Math.abs(s[part] - was[part]).toFixed(3)}`);
      }
      was = { ...s };
    });
    assert.ok(looked, `${theme}: it doesn't look`);
    assert.ok(engine.trickT - at < 0.25, `${theme}: it goes on with its ${name} as if nothing were`);
    assert.equal(engine.doing, name, "it holds what it was at");
    // And then it goes on with it, or lets it be: either way it is over in time.
    step(name === "scratch" ? 4 : 4.5);
    assert.equal(engine.doing === name, false, `${theme}: ${name} never ends`);
  }
  // What matters little stops nothing.
  const { engine, step } = alive("owl", 6);
  step(1);
  engine.act("scratch");
  step(0.5);
  const at = engine.trickT;
  engine.attend(0.9, 0.2, 0.5, 1);
  step(0.5);
  assert.ok(engine.trickT - at > 0.45);
});

test("one thing leads to another: it yawned, so it stretches, more often than by chance, and never at once", () => {
  let [yawns, stretches] = [0, 0];
  for (let seed = 1; seed <= 24; seed++) {
    const it = alive("owl", seed);
    it.step(1);
    assert.equal(it.engine.act("yawn"), true);
    const done = leftAlone(it, 6.5);
    yawns++;
    const next = done[1];
    if (next?.name === "stretch") {
      stretches++;
      assert.ok(next.from - done[0].until >= 1.15, `a stretch ${(next.from - done[0].until).toFixed(2)} s after the yawn`);
    }
  }
  assert.ok(stretches >= 6 && stretches <= 20, `${stretches} of ${yawns} yawns lead to a stretch`);
});

test("minding what goes on, it still does something small every few seconds, never the same thing twice, and all of its own", () => {
  for (const theme of ["owl", "vancat", "robot", "cloud", "cactus"]) {
    const it = alive(theme, 11);
    const done = leftAlone(it, 240);
    const aMinute = done.length / 4;
    assert.ok(aMinute >= 4 && aMinute <= 14, `${theme}: ${aMinute} things a minute`);
    for (let i = 1; i < done.length; i++) assert.notEqual(done[i].name, done[i - 1].name, `${theme}: ${done[i].name} twice in a row`);
    const rest = done.slice(1).map((next, i) => next.from - done[i].until);
    assert.ok(Math.min(...rest) >= 1.15, `${theme}: on again after ${Math.min(...rest).toFixed(2)} s`);
    assert.ok(Math.max(...rest) <= 16, `${theme}: it stands for ${Math.max(...rest).toFixed(1)} s`);
    for (const own of it.engine.repertoire.own) assert.ok(done.some(({ name }) => name === own), `${theme}: no ${own} in four minutes`);
    // Now and then it stops short as it begins something, and now and then it lets it be: both are seldom.
    const short = done.filter(({ name, from, until }) => {
      const small = [...it.engine.small].find((thing) => thing.name === name);
      return small && until - from < small.dur - 0.25;
    });
    assert.ok(short.length <= 0.25 * done.length, `${theme}: ${short.length} of ${done.length} things are given up`);
  }
});

test("the same day is the same day, and another seed another", () => {
  const day = (seed) => JSON.stringify(leftAlone(alive("fox", seed), 90).map(({ name, from }) => `${name}@${from.toFixed(1)}`));
  assert.equal(day(5), day(5));
  assert.notEqual(day(5), day(6));
});

test("it stands on one leg rather than on two, and changes legs now and then", () => {
  const { engine, step, draw } = alive("owl", 3);
  const sides = [];
  step(120, (t) => {
    if (Math.round(t * 60) % 30) return;
    draw();
    sides.push(Math.round(engine.stage.stance));
    assert.ok(Math.abs(engine.stage.stance) <= 1.1);
  });
  const changes = sides.filter((side, i) => i > 0 && side !== sides[i - 1]).length;
  assert.ok(changes >= 3 && changes <= 30, `${changes} changes in two minutes`);
  assert.ok(sides.includes(-1) && sides.includes(1));
});

test("after a run it breathes faster, and gets its breath back", () => {
  const { engine, step } = alive("owl", 3, { rests: 1e9 });
  const rate = () => {
    const was = engine.breathPh;
    let turned = 0;
    let last = was;
    step(2, () => {
      turned += (engine.breathPh - last + 2 * Math.PI) % (2 * Math.PI);
      last = engine.breathPh;
    });
    return turned / 2;
  };
  step(2);
  const calm = rate();
  engine.gait = "run";
  engine.walk = 1;
  step(3);
  engine.walk = 0;
  step(0.5);
  const after = rate();
  assert.ok(after > 1.3 * calm, `${calm.toFixed(2)} rad a second, after a run ${after.toFixed(2)}`);
  step(25);
  assert.ok(rate() < 1.08 * calm, "it never gets its breath back");
});

test("worn out it stands lower with heavier lids, and would rather yawn than hop", () => {
  const pose = (energy) => {
    const it = alive("owl", 3, { temper: { energy } });
    it.step(1.5);
    it.draw();
    return { open: it.engine.stage.open, headDy: it.engine.nod };
  };
  const [fresh, worn] = [pose(0.85), pose(0.12)];
  assert.ok(worn.open < fresh.open - 0.12, `lids: ${fresh.open.toFixed(2)} fresh, ${worn.open.toFixed(2)} worn out`);
  assert.ok(worn.headDy > fresh.headDy + 1, "its head hangs");
  const count = (energy) => {
    let [sleepy, lively, all] = [0, 0, 0];
    for (const seed of [1, 2, 3, 4]) {
      const it = alive("owl", seed, { temper: { energy } });
      const suits = new Map(it.engine.small.map((thing) => [thing.name, thing.suits]));
      // It stays as it is: nothing lets it sleep, and nothing wakes it up.
      for (const { name } of leftAlone({ ...it, step: (s, each) => it.step(s, (t) => { it.engine.temper.adopt({ ...it.engine.temper.state, energy, at: it.clock.now }); each(t); }) }, 240)) {
        all++;
        if (suits.get(name) === "sleepy") sleepy++;
        if (suits.get(name) === "lively") lively++;
      }
    }
    return { sleepy: sleepy / all, lively: lively / all, all };
  };
  const [up, down] = [count(0.85), count(0.12)];
  assert.ok(down.all < 0.85 * up.all, `${down.all} things worn out, ${up.all} fresh`);
  assert.ok(down.sleepy > 1.5 * up.sleepy && down.lively < 0.7 * up.lively, JSON.stringify({ up, down }));
});

test("a stroke shuts its eyes and warms its cheeks, another way each time, and it is closer for it", () => {
  for (const theme of ["owl", "vancat", "octopus", "nazar"]) {
    const { engine, step, draw } = alive(theme, 3, { rests: 1e9 });
    step(1);
    const close = engine.temper.read(T0, 11).closeness;
    const ways = [];
    for (let bout = 0; bout < 4; bout++) {
      engine.touch("stroke", -0.5);
      for (let i = 0; i < 4; i++) {
        step(1);
        engine.touch("stroke", -0.5 + 0.2 * i, 0);
      }
      draw();
      const s = engine.stage;
      assert.ok(s.blush > 0.3, `${theme}: no warm cheeks`);
      assert.ok(s.happy > 0.15 || s.open < 0.6, `${theme}: it doesn't show that it likes it`);
      ways.push(engine.pet);
      step(4.5);
      draw();
      assert.ok(engine.stage.blush < 0.12 + (engine.who.blush ?? 0) && engine.petW.value < 0.05, `${theme}: it stays as the hand left it`);
    }
    for (let i = 1; i < ways.length; i++) assert.notEqual(ways[i], ways[i - 1], `${theme}: ${ways} — the same way twice`);
    assert.ok(new Set(ways).size >= 3);
    assert.ok(engine.temper.read(engine.clock(), 11).closeness > close + 0.1);
  }
});

test("tickled it laughs, and giddy it is if that goes on and on", () => {
  const { engine, step, draw } = alive("panda", 3, { rests: 1e9 });
  step(1);
  engine.touch("tickle", 0.2);
  let [laughs, most] = [0, 0];
  step(3, (t) => {
    if (Math.round(t * 60) % 12 === 0) engine.touch("tickle", 0.2, 0);
    draw();
    if (engine.stage.happy > 0.7 && engine.stage.mouth > 0.2) laughs++;
    most = Math.max(most, Math.abs(engine.stage.lean));
  });
  assert.ok(laughs > 60, "it doesn't laugh");
  assert.ok(most > 0.02 && most < 0.12, `it squirms by ${most.toFixed(3)}`);
  step(2.5, (t) => {
    if (Math.round(t * 60) % 12 === 0) engine.touch("tickle", 0.2, 0);
  });
  assert.ok(engine.dizzyT >= 0, "tickled for five seconds it isn't giddy");
  assert.ok(engine.temper.recalls("shake", engine.clock()) > 0);
});

test("lifted it starts, held still it hangs and looks, put down gently it is glad, and it knows the difference", () => {
  const { engine, step, draw } = alive("fox", 3, { rests: 1e9 });
  step(1);
  draw();
  const eye = engine.stage.surprise;
  engine.touch("lift");
  step(0.25);
  draw();
  assert.ok(engine.stage.surprise > eye + 0.2 || engine.stage.puff > 0.1, "it doesn't start");
  engine.held = true;
  engine.touch("hold");
  const swing = [];
  step(5, () => {
    draw();
    swing.push(engine.stage.lean);
  });
  assert.ok(Math.max(...swing) - Math.min(...swing) > 0.03, "it hangs like a picture");
  engine.held = false;
  engine.land(0.5);
  engine.touch("setdown");
  step(0.3);
  draw();
  assert.ok(engine.stage.happy > 0.3, "it isn't glad to stand again");
  step(3);
  draw();
  assert.ok(engine.stage.happy < 0.1);
  const felt = engine.temper.read(engine.clock(), 11).lately.map(({ what }) => what);
  assert.deepEqual(felt.slice(0, 3), ["setdown", "hold", "lift"]);
});

test("thrown, it has not forgotten a minute later: it shrinks from the hand that comes fast, once, and keeps its eyes to itself", () => {
  const { engine, step, draw, clock } = alive("owl", 3, { rests: 1e9 });
  step(1);
  engine.touch("throw", 0, 1.5);
  step(60);
  assert.equal(engine.temper.read(clock.now, 11).mood, "sulky");
  draw();
  const before = { ...engine.stage };
  engine.touch("near", 0.8, 1);
  let shrank = 0;
  step(0.5, () => {
    draw();
    shrank = Math.max(shrank, Math.abs(engine.stage.lean - before.lean), engine.stage.tall < before.tall - 0.02 ? 1 : 0);
  });
  assert.ok(shrank > 0.03, "it doesn't shrink from it");
  // Not again at once, and not at all once it is over.
  step(1);
  draw();
  const settled = engine.stage.lean;
  engine.touch("near", 0.8, 1);
  step(0.3);
  draw();
  assert.ok(Math.abs(engine.stage.lean - settled) < 0.02, "it shrinks every time");
  // Its eyes stay off the pointer meanwhile.
  let looked = 0;
  step(10, (t) => {
    engine.lookX = 0.7 * Math.sin(t * 2.1);
    if (engine.gaze.focus === "pointer") looked++;
  });
  assert.ok(looked < 120, `it looks at the hand that threw it for ${(looked / 60).toFixed(1)} s of ten`);
  step(600);
  assert.ok(!["sulky", "shaken"].includes(engine.temper.read(clock.now, 11).mood));
  draw();
  const calm = engine.stage.lean;
  engine.touch("near", 0.8, 1);
  step(0.3);
  draw();
  assert.ok(Math.abs(engine.stage.lean - calm) < 0.03, "ten minutes later it still shrinks");
});

test("every mascot says every kind of line: drawn all the way, over when the line is, and as it was afterwards", () => {
  assert.deepEqual(Object.keys(GESTURES).sort(), [...SAYINGS].sort());
  for (const theme of THEMES) {
    for (const kind of SAYINGS) {
      const { engine, step } = alive(theme, 3, { rests: 1e9 });
      const { ctx, state } = paper();
      step(1);
      engine.draw(ctx, 96, 152);
      const before = { ...engine.stage };
      assert.equal(engine.say(kind, 2), true, `${theme}: ${kind} doesn't begin`);
      assert.equal(engine.saying, true);
      let spoke = 0;
      step(2, (t) => {
        if (Math.round(t * 60) % 3) return;
        for (const size of [24, 48, 96]) engine.draw(ctx, size, size * 1.6);
        assert.equal(state.depth, 0, `${theme}, ${kind}: a save without its restore`);
        if (engine.stage.mouth > 0.15) spoke++;
      });
      assert.ok(spoke >= 6, `${theme}, ${kind}: its mouth hardly moves (${spoke})`);
      step(0.35);
      assert.equal(engine.saying, false, `${theme}: ${kind} goes on after its line`);
      step(2.2);
      engine.draw(ctx, 96, 152);
      const s = engine.stage;
      for (const [part, span] of [["aside", 1.5], ["lean", 0.03], ["yaw", 0.08], ["roll", 0.06], ["touch", 0.05], ["mouth", 0.05]]) {
        assert.ok(Math.abs(s[part] - before[part]) <= span, `${theme}: after ${kind} its ${part} is ${s[part]}, and was ${before[part]}`);
      }
    }
  }
});

test("a line can be as long as it likes, a new one takes over, and a hush ends it at once", () => {
  const { engine, step, draw } = alive("fox", 3, { rests: 1e9 });
  step(1);
  engine.say("tell", 12);
  step(11.5);
  assert.equal(engine.saying, true);
  engine.say("question", 2);
  step(1.5, draw);
  assert.equal(engine.saying, true);
  engine.hush();
  step(0.25);
  assert.equal(engine.saying, false);
  draw();
  assert.ok(engine.stage.mouth < 0.2, "its mouth stands open");
});

test("no two lines move the mouth alike, and it shuts between words and at the end", () => {
  const line = (seed) => Array.from({ length: 120 }, (_, i) => syllables(i / 60, 2, seed));
  assert.notDeepEqual(line(1), line(2));
  for (const seed of [1, 2, 3, 4, 5]) {
    const mouth = line(seed);
    assert.equal(mouth[0], 0);
    assert.equal(mouth[119], 0);
    assert.ok(mouth.every((open) => open >= 0 && open <= 1));
    const opens = mouth.filter((open, i) => i > 0 && open > 0.2 && mouth[i - 1] <= 0.2).length;
    assert.ok(opens >= 5 && opens <= 13, `${opens} syllables in two seconds`);
  }
});

test("it says nothing over a request, drops what it was at for a line, and with a real voice only its head and hands are its own", () => {
  const { engine, step, draw } = alive("owl", 3);
  step(1);
  for (const mood of ["approval", "danger", "question"]) {
    engine.setMood(mood);
    assert.equal(engine.say("joke"), false, mood);
  }
  engine.setMood("idle");
  step(1);
  engine.act("scratch");
  step(0.4);
  assert.equal(engine.say("greeting", 1.5), true);
  step(0.3);
  assert.equal(engine.doing, null, "it goes on scratching while it speaks");
  // A request comes in the middle of a line: the line is over.
  engine.setMood("approval");
  step(0.3);
  assert.equal(engine.saying, false);
  engine.setMood("listening");
  // With a voice the loudness moves the mouth, not the line.
  engine.voice = 0;
  engine.say("tell", 2);
  let open = 0;
  step(1, () => {
    draw();
    open = Math.max(open, engine.stage.mouth);
  });
  assert.ok(open < 0.05, `a silent voice, and its mouth opens by ${open}`);
  engine.voice = 0.8;
  step(0.2);
  draw();
  assert.ok(engine.stage.mouth > 0.4);
});

test("with less movement a line shows on its face and nothing travels", () => {
  const { engine, step, draw } = alive("fox", 3);
  engine.reducedMotion = true;
  step(5);
  draw();
  const before = { ...engine.stage };
  engine.say("sorry", 2);
  step(1);
  draw();
  const s = engine.stage;
  for (const part of ["aside", "lean", "yaw", "roll", "lift", "headDy", "tall"]) assert.ok(Math.abs(s[part] - before[part]) < 1e-6, `its ${part} moves`);
  assert.ok(s.slant < before.slant - 0.2, "its face doesn't show it");
  assert.ok(s.mouth > 0.2, "a mouth that speaks stands open");
  step(2);
  assert.equal(engine.saying, false);
});

test("asleep it comes to rest, whatever it minds and however it is", () => {
  const { engine, step } = alive("owl", 3);
  step(3);
  engine.touch("stroke", 0.3);
  engine.say("tell", 1);
  step(2);
  engine.setMood("sleeping");
  step(12);
  assert.equal(engine.busy, false);
  assert.equal(engine.calm, true);
});

test("what it does, and what is done to it, is written where its words can read it", () => {
  const { engine, step, clock } = alive("owl", 3);
  step(1);
  engine.act("yawn");
  step(0.2);
  assert.equal(engine.temper.read(clock.now, 11).did.what, "yawn");
  engine.poke();
  engine.swallow();
  const felt = engine.temper.read(clock.now, 11).lately.map(({ what }) => what);
  assert.ok(felt.includes("poke") && felt.includes("fed"), felt.join(" "));
  step(3);
  engine.perform("own");
  step(0.3);
  const r = engine.temper.read(clock.now, 11);
  assert.equal(r.did.what, engine.repertoire.number);
  assert.equal(r.lately[0].what, "play");
});
