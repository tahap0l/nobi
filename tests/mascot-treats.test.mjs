// The lokum, the balloon and the simit: what each of them is made of shows in how it moves, and what only it does.

import { test } from "node:test";
import assert from "node:assert/strict";

const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const T = await import("../src/baykus/treats.ts");
const { FIGURES } = await import("../src/clay/figures/index.ts");

const TAU = Math.PI * 2;

/** A canvas that paints nothing. */
function canvas() {
  const made = { addColorStop() {} };
  return new Proxy({ canvas: {}, lineWidth: 1, globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000" }, {
    get: (own, name) => (name in own ? own[name] : /^create.*Gradient$/.test(String(name)) ? () => made : name === "measureText" ? () => ({ width: 0 }) : () => {}),
  });
}

/** A mascot left to itself, at an hour of its own: what it shows is what it was made to do. */
function mascot(theme, { hour = 14, seed = 3 } = {}) {
  const engine = new OwlEngine(seed);
  let clock = Date.UTC(2026, 5, 10, 12);
  engine.clock = () => clock;
  engine.hour = () => hour;
  engine.reducedMotion = false;
  engine.temper = new Temper(clock, hour);
  engine.setSkin(theme);
  engine.aware = engine.ambientIdle = false;
  engine.setRests(Infinity);
  const ctx = canvas();
  engine.draw(ctx, 96, 152);
  /** Goes on for so long, drawn every frame; `each` sees the stage as it was drawn. */
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock += 1000 / 60;
      engine.draw(ctx, 96, 152);
      each?.(engine.stage);
    }
  };
  return { engine, step, stage: engine.stage };
}

/** The least and the most of something over so many seconds. */
function span(m, seconds, of) {
  let [low, high] = [Infinity, -Infinity];
  m.step(seconds, (s) => {
    const v = of(s);
    [low, high] = [Math.min(low, v), Math.max(high, v)];
  });
  return [low, high];
}

test("all three are in the round as well, each all of a piece in its own way", () => {
  assert.equal(FIGURES.lokum.whole, "stands");
  assert.equal(FIGURES.simit.whole, "stands");
  assert.equal(FIGURES.balloon.whole, "hangs");
  // A ring that rolls does not turn to where it goes; the other two do.
  assert.equal(FIGURES.simit.turns, 0);
  assert.equal(FIGURES.lokum.turns ?? 1, 1);
  for (const who of ["lokum", "simit"]) assert.equal(typeof FIGURES[who].rolls, "function", who);
});

test("the lokum is jelly: it hops from edge to edge, a wave goes through it, and where it comes down hard it leaves sugar for a while", () => {
  const m = mascot("lokum");
  m.step(1);
  assert.deepEqual([...T.hopOf(m.stage)], [0, 0], "it rocks while it stands");
  assert.equal(T.sugarLeft(m.stage)[0], 0, "sugar before anything happened");
  // On its way it tips onto the edge in front and the one behind, in turn, and is never in the floor for it.
  m.engine.walk = 1;
  let sunk = 0;
  const [back, fore] = span(m, 2.5, (s) => {
    if (Math.abs(T.hopOf(s)[0]) > 0.05) sunk = Math.max(sunk, 2 - s.lift);
    return T.hopOf(s)[0];
  });
  assert.ok(back < -0.05 && fore > 0.05, `it does not tip from edge to edge: ${back} to ${fore}`);
  assert.ok(sunk <= 0, `tipped, it stands ${sunk} deep in the floor`);
  m.engine.walk = 0;
  m.step(3);
  // A landing.
  m.engine.land(1.6);
  const [, left] = span(m, 0.6, (s) => T.sugarLeft(s)[0]);
  assert.ok(left > 0.3, `a hard landing leaves no sugar: ${left}`);
  m.step(20);
  assert.equal(T.sugarLeft(m.stage)[0], 0, "the sugar lies there for good");
  // Its wave.
  assert.equal(m.engine.act("jiggle"), true);
  const [to, fro] = span(m, 3.2, (s) => T.wobbleOf(s)[0]);
  assert.ok(to < -0.06 && fro > 0.06, `no wave goes through it: ${to} to ${fro}`);
  m.step(2);
  assert.ok(Math.abs(T.wobbleOf(m.stage)[0]) < 0.01, "it never comes to rest");
  // An owl has nothing in it that swings on.
  const owl = mascot("owl");
  owl.engine.land(1.6);
  assert.equal(span(owl, 0.6, (s) => s.slosh)[1], 0);
});

test("the lokum's number takes it over its four faces and back, and a pistachio comes up when it is looked for", () => {
  const m = mascot("lokum");
  m.step(1);
  assert.equal(m.engine.act("trick"), true);
  assert.equal(m.engine.doing, "dice");
  let rise = 0;
  const [, round] = span(m, 5.6, (s) => {
    const turned = T.diceOf(s);
    // On an edge its middle is higher than on a face, and it is lifted by as much.
    if (Math.abs((turned % (Math.PI / 2)) - Math.PI / 4) < 0.05) rise = Math.max(rise, s.lift);
    return turned;
  });
  assert.ok(Math.abs(round - TAU) < 0.02, `it goes ${round} round, not once`);
  assert.ok(rise > 12, `on its edge it is only ${rise} higher`);
  m.step(1.5);
  assert.equal(T.diceOf(m.stage), 0, "it does not stand the right way up again");
  assert.equal(m.engine.act("pistachio"), true);
  assert.ok(span(m, 3.6, (s) => s.other)[1] > 0.95, "no pistachio comes up");
});

test("the balloon hangs in the air with a flame in it, is a lamp by night, and stands on its basket asleep", () => {
  const day = mascot("balloon");
  day.step(3);
  assert.ok(day.stage.lift > 4, `it stands on the floor: ${day.stage.lift}`);
  const burns = T.burnOf(day.stage);
  assert.ok(burns > 0.05 && burns < 0.4, `by day its flame is small: ${burns}`);
  const night = mascot("balloon", { hour: 23 });
  night.step(3);
  assert.ok(T.burnOf(night.stage) > burns + 0.25, `by night it is no brighter: ${T.burnOf(night.stage)} and ${burns}`);
  day.engine.setMood("sleeping");
  day.step(6);
  assert.ok(Math.abs(day.stage.lift) < 0.6, `asleep it hangs in the air: ${day.stage.lift}`);
  assert.ok(T.burnOf(day.stage) < 0.05, "its burner burns while it sleeps");
});

test("the balloon's basket swings after it, and is at rest again", () => {
  const m = mascot("balloon");
  m.step(2);
  assert.ok(Math.abs(T.swingOf(m.stage)) < 0.02, "it swings with nothing to swing it");
  m.engine.walk = 1;
  m.step(1.2);
  m.engine.walk = 0;
  const [to, fro] = span(m, 2.5, T.swingOf);
  assert.ok(fro - to > 0.05, `its basket hangs stiff: ${to} to ${fro}`);
  m.step(8);
  assert.ok(Math.abs(T.swingOf(m.stage)) < 0.02, "it never hangs still again");
});

test("the balloon's burner lifts it, sand let go lifts it, and in its number the sun comes up in it and it bows with its basket", () => {
  const m = mascot("balloon");
  m.step(2);
  const hangs = m.stage.lift;
  assert.equal(m.engine.act("burn"), true);
  let [high, bright] = [0, 0];
  m.step(3.2, (s) => ([high, bright] = [Math.max(high, s.lift), Math.max(bright, T.burnOf(s))]));
  assert.ok(bright > 0.9, `its burner does not roar: ${bright}`);
  assert.ok(high > hangs + 5, `the fire does not lift it: ${high} from ${hangs}`);
  m.step(2);
  assert.equal(m.engine.act("sand"), true);
  high = 0;
  m.step(3.6, (s) => (high = Math.max(high, s.lift)));
  assert.ok(high > hangs + 4, `lighter, it is no higher: ${high} from ${hangs}`);
  m.step(2);
  assert.equal(m.engine.act("trick"), true);
  assert.equal(m.engine.doing, "sunrise");
  let [dawn, bow, early] = [0, 0, 1];
  high = 0;
  m.step(6.8, (s) => {
    // Red first, and gold only once it is up.
    if (T.dawnOf(s) > 0.02 && T.dawnOf(s) < 0.4) early = Math.min(early, T.bowOf(s));
    [dawn, bow, high] = [Math.max(dawn, T.dawnOf(s)), Math.max(bow, T.bowOf(s)), Math.max(high, s.lift)];
  });
  assert.ok(dawn > 0.97, `the sun does not come up in it: ${dawn}`);
  assert.ok(high > hangs + 10, `it does not go up: ${high}`);
  assert.ok(bow > 0.9, `it does not bow: ${bow}`);
  m.step(2);
  assert.equal(T.dawnOf(m.stage), 0);
  assert.equal(T.bowOf(m.stage), 0);
});

test("the simit rolls: at a walk only the twist of its dough turns, at a run all of it, and afterwards it stands upright again", () => {
  const m = mascot("simit");
  m.step(1);
  const from = T.doughOf(m.stage);
  m.engine.walk = 1;
  const [, tilted] = span(m, 2, (s) => Math.abs(T.faceOf(s)));
  const walked = T.doughOf(m.stage) - from;
  assert.ok(walked > 1.5, `its dough has turned ${walked} in two seconds of walking`);
  assert.ok(tilted < 0.02, `at a walk its face goes round: ${tilted}`);
  m.engine.walk = 0;
  m.step(2);
  const stood = T.doughOf(m.stage);
  m.step(1);
  assert.equal(T.doughOf(m.stage), stood, "it rolls on where it stands");
  // To the left it rolls the other way.
  m.engine.walk = -1;
  m.step(1);
  assert.ok(T.doughOf(m.stage) < stood - 0.5, "it rolls the same way whichever way it goes");
  m.engine.walk = 0;
  m.step(2);
  // At a run.
  m.engine.gait = "run";
  m.engine.walk = 1;
  m.step(2);
  assert.ok(T.faceOf(m.stage) > 2, `at a run its face stays where it was: ${T.faceOf(m.stage)}`);
  m.engine.walk = 0;
  m.step(4);
  assert.ok(Math.abs(Math.sin(T.faceOf(m.stage) / 2)) < 0.02, `it stays on its head: ${T.faceOf(m.stage)}`);
});

test("the simit teeters on its rim without slipping, and its number spins it down like a coin until it lies flat, and up again", () => {
  const m = mascot("simit");
  m.step(1);
  assert.equal(m.engine.act("teeter"), true);
  let slip = 0;
  const [left, right] = span(m, 3.4, (s) => {
    slip = Math.max(slip, Math.abs(T.doughOf(s) - s.aside / T.RING.out));
    return T.faceOf(s);
  });
  assert.ok(left < -0.15 && right > 0.15, `it does not roll to and fro: ${left} to ${right}`);
  assert.ok(slip < 1e-9, `it slips on the floor by ${slip}`);
  m.step(2);
  assert.equal(m.engine.act("trick"), true);
  assert.equal(m.engine.doing, "spindle");
  let [low, round, fastLow, fastHigh] = [0, 0, 0, 0];
  let before = null;
  m.step(6.2, (s) => {
    const [l, r] = T.spinOf(s);
    if (before !== null && l > before[0]) {
      // The lower, the faster.
      const speed = (r - before[1]) * 60;
      if (l < 0.3) fastHigh = Math.max(fastHigh, speed);
      else if (l > 1.1 && l < 1.5) fastLow = Math.max(fastLow, speed);
    }
    before = [l, r];
    [low, round] = [Math.max(low, l), Math.max(round, r)];
  });
  assert.ok(Math.abs(low - Math.PI / 2) < 0.01, `it does not lie flat: ${low}`);
  assert.ok(round > 4 * TAU, `it goes round ${round / TAU} times`);
  assert.ok(fastLow > 1.5 * fastHigh, `it is no faster when it is low: ${fastHigh} and ${fastLow}`);
  m.step(1.5);
  assert.deepEqual([...T.spinOf(m.stage)], [0, 0], "it does not stand as it stood");
});

test("the simit steams in the morning, fresh from the oven, and at no other time", () => {
  const at = (hour) => {
    const m = mascot("simit", { hour });
    m.step(1);
    return m;
  };
  assert.ok(T.steamOf(at(7).stage) > 0.9);
  for (const hour of [2, 14, 22]) assert.equal(T.steamOf(at(hour).stage), 0, `at ${hour}`);
  const m = at(7);
  m.engine.setMood("sleeping");
  m.step(6);
  assert.ok(T.steamOf(m.stage) < 0.05, "it steams in its sleep");
});
