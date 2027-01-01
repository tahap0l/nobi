// Those of the meadow, the cove and the hive (the hedgehog, the monk seal, the honey bee): what each of them does that
// nobody else does, by the names its words are written for, and what only it shows on itself, drawn flat and in the round.

import { test } from "node:test";
import assert from "node:assert/strict";

const { CAST } = await import("../src/baykus/cast.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { QUIRKS } = await import("../src/baykus/quirks.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { OWN } = await import("../src/baykus/tricks.ts");
const { FIGURES } = await import("../src/clay/figures/index.ts");
const meadow = await import("../src/baykus/meadow.ts");

/** A canvas that paints nothing, and counts what is painted in a colour. */
function canvas() {
  const made = { addColorStop() {} };
  const ctx = {
    canvas: {}, lineWidth: 1, globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", fills: [],
    fill() { this.fills.push(this.fillStyle); },
    stroke() { this.fills.push(this.strokeStyle); },
    fillRect() { this.fills.push(this.fillStyle); },
    createLinearGradient: () => made,
    createRadialGradient: () => made,
    measureText: () => ({ width: 0 }),
  };
  for (const name of ["save", "restore", "translate", "scale", "rotate", "transform", "setTransform", "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "ellipse", "arcTo", "rect", "strokeRect", "fillText", "strokeText", "clearRect", "clip", "setLineDash"]) ctx[name] = () => {};
  return ctx;
}

/** A mascot that is left to itself, at a time of its own: 96 wide, as on the desktop. */
function mascot(theme, { seed = 3, at = Date.UTC(2026, 5, 10, 12), hour = 14, alone = true } = {}) {
  const engine = new OwlEngine(seed);
  let clock = at;
  engine.clock = () => clock;
  engine.hour = () => hour;
  engine.reducedMotion = false;
  engine.aware = true;
  engine.temper = new Temper(clock, hour);
  engine.setSkin(theme);
  engine.setRests(30);
  if (alone) {
    engine.aware = engine.ambientIdle = false;
    engine.setRests(Infinity);
  }
  const ctx = canvas();
  engine.draw(ctx, 96, 152);
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock += 1000 / 60;
      each?.();
    }
  };
  const draw = () => {
    ctx.fills.length = 0;
    engine.draw(ctx, 96, 152);
    return ctx.fills;
  };
  return { engine, step, draw };
}

/** What each of them does of its own accord, as the words have it: its three small things, and its number. */
const DOES = {
  hedgehog: [["snuffle", "curl", "leaf"], "ball"],
  seal: [["clap", "whisker", "loll"], "beachball"],
  bee: [["waggle", "pollen", "hum"], "honey"],
};

test("each of them does what its words are written for, by those names, and is there in the round", () => {
  for (const [theme, [small, number]] of Object.entries(DOES)) {
    assert.ok(theme in CAST, `${theme} is nobody`);
    assert.deepEqual(QUIRKS[theme].map((quirk) => quirk.name), small, theme);
    assert.equal(OWN[theme].name, number, theme);
    assert.deepEqual(mascot(theme, { alone: false }).engine.repertoire.own, small);
    const figure = FIGURES[theme];
    assert.ok(figure && figure.parts.length >= 6 && figure.parts.length <= 15, `${theme} has no figure, or one of too many parts`);
    // What the flat one measures holds for the round one: signs and windows go by it.
    assert.ok(Math.abs(figure.eye.x - CAST[theme].eye.x) < 1.5 && Math.abs(figure.eye.y - CAST[theme].eye.y) < 1.5, `${theme}: its eyes are elsewhere in the round`);
  }
});

// ── The hedgehog ────────────────────────────────────────────────────────────

/** How far it is rolled up, as it is drawn just now. */
const curledNow = (m) => {
  m.draw();
  return meadow.curled(m.engine.stage);
};

test("the hedgehog is half a ball in a fright and all of one asleep, and comes out again by itself", () => {
  const m = mascot("hedgehog");
  m.step(1);
  assert.ok(curledNow(m) < 0.02, "it is rolled up for nothing");
  m.engine.touch("lift", 0, 1.5);
  m.step(0.25);
  const fright = curledNow(m);
  assert.ok(fright > 0.3 && fright <= 0.5, `a fright: ${fright}`);
  assert.ok(meadow.bristles(m.engine.stage) > 0.5, "its spines lie flat in a fright");
  m.step(6);
  assert.ok(curledNow(m) < 0.05, "it never comes out again");
  m.engine.setMood("sleeping");
  m.step(4);
  assert.ok(curledNow(m) > 0.97, "asleep it stands there");
  // The ball is what is drawn then: four rings of spines, and nothing of its face.
  const awake = mascot("hedgehog");
  awake.step(1);
  const [ball, up] = [m.draw().length, awake.draw().length];
  assert.ok(ball < up, `as much is drawn of a ball (${ball}) as of all of it (${up})`);
  m.engine.setMood("idle");
  m.step(4);
  assert.ok(curledNow(m) < 0.05, "it sleeps on");
  // An owl does none of it: nobody else is drawn in.
  assert.equal(CAST.owl.rim, undefined);
});

test("thrown, the hedgehog stays a ball until it has got over it, unless it has something to show", () => {
  const m = mascot("hedgehog");
  m.step(1);
  m.engine.touch("throw", 0, 1.5);
  m.step(30);
  assert.ok(curledNow(m) > 0.9, "thrown half a minute ago, and out already");
  // A request comes: nobody is told anything by a ball.
  m.engine.setMood("approval");
  m.step(1.5);
  assert.ok(curledNow(m) < 0.1, `it asks from inside its ball: ${curledNow(m)}`);
  m.engine.setMood("idle");
  m.step(600);
  assert.ok(curledNow(m) < 0.05, "ten minutes on it is still inside");
});

test("at a run the hedgehog rolls, as far round as the ground goes by under it; at a walk it steps", () => {
  const runs = mascot("hedgehog");
  runs.step(1);
  runs.engine.gait = "run";
  runs.engine.walk = 1;
  runs.step(0.5);
  assert.ok(curledNow(runs) > 0.95, "it runs on its feet");
  const from = meadow.rolls(runs.engine.stage).far;
  let ground = 0;
  runs.step(1, () => {
    runs.draw();
    // 91 units a second at a walk, and 1.7 times that at a run (`GOING` and `WAYS` in owl.ts).
    ground += (91 * 1.7) / 60;
  });
  const turned = (meadow.rolls(runs.engine.stage).far - from) * meadow.HOG_ROLL;
  assert.ok(Math.abs(turned - ground) < 0.04 * ground, `it rolled ${turned.toFixed(1)} while the ground went ${ground.toFixed(1)}`);
  // A ball does not bob: it lies on the ground all the way.
  assert.ok(Math.abs(runs.engine.stage.lift) < 0.3, `it bobs: ${runs.engine.stage.lift}`);
  runs.engine.walk = 0;
  runs.step(1.5);
  assert.ok(curledNow(runs) < 0.02, "it stays a ball when it has stopped");
  const walks = mascot("hedgehog");
  walks.step(1);
  walks.engine.walk = 1;
  walks.step(1);
  assert.ok(curledNow(walks) < 0.02, "it rolls at a walk");
});

test("the hedgehog keeps the leaf that came down on it for a good while, and loses it when it rolls up", () => {
  const LEAF = "#8A3A12";
  const m = mascot("hedgehog");
  m.step(1);
  assert.equal(m.draw().includes(LEAF), false, "a leaf from nowhere");
  assert.equal(m.engine.act("leaf"), true);
  m.step(2);
  assert.equal(m.draw().includes(LEAF), true, "no leaf comes");
  m.step(3);
  assert.equal(m.engine.doing, null);
  assert.equal(m.draw().includes(LEAF), true, "it is gone with the trick");
  m.step(40);
  assert.equal(m.draw().includes(LEAF), true, "it kept it for less than a minute");
  m.step(60);
  assert.equal(m.draw().includes(LEAF), false, "it keeps it for ever");
  // Rolled up, it is off.
  const rolls = mascot("hedgehog");
  rolls.step(1);
  rolls.engine.act("leaf");
  rolls.step(5);
  rolls.engine.setMood("sleeping");
  rolls.step(4);
  rolls.engine.setMood("idle");
  rolls.step(4);
  assert.equal(rolls.draw().includes(LEAF), false, "the leaf lay through its sleep");
});

test("in the round the hedgehog draws its head in, and is one part when it is a ball", () => {
  const figure = FIGURES.hedgehog;
  const m = mascot("hedgehog");
  m.step(1);
  m.draw();
  const pose = (g) => ({ g, headDy: 0, pitch: 0, yaw: 0.3, roll: 0.1, faces: 0, arms: [{ raise: 0.4, wave: 0, fore: 0 }, { raise: 0.4, wave: 0, fore: 0 }], eyes: { size: 1, shut: [1, 1], wide: 1, spiral: 0 } });
  const up = figure.bears(pose(m.engine.stage));
  assert.equal(up.headDy, 0);
  m.engine.setMood("sleeping");
  m.step(4);
  m.draw();
  const inn = figure.bears(pose(m.engine.stage));
  assert.ok(inn.headDy > 8 && inn.pitch > 0.9 && inn.eyes.size < 0.01, "asleep its face is where it was");
  const shown = figure.parts.filter((part) => !part.moves || part.moves(inn, 1) !== null);
  assert.equal(shown.length, 1, `${shown.length} parts of a ball`);
});

// ── The monk seal ───────────────────────────────────────────────────────────

test("the seal goes in bounds: off the ground and down again once to a stride, broad as it lands, and higher in hops than on tiptoe", () => {
  /** The highest it comes, how many times it leaves the ground in two seconds, and how flat it gets. */
  const goes = (gait) => {
    const m = mascot("seal");
    m.step(1);
    m.engine.gait = gait;
    m.engine.walk = 1;
    m.step(0.6);
    let [high, bounds, flat, up, drawn] = [0, 0, 0, false, 0];
    m.step(2, () => {
      m.draw();
      const [lift, , gives] = meadow.bound(m.engine.stage);
      high = Math.max(high, lift);
      drawn = Math.max(drawn, m.engine.stage.lift);
      flat = Math.max(flat, gives);
      if (lift > 0.5 && !up) bounds++;
      up = lift > 0.5;
    });
    if (gait !== "hop") assert.ok(Math.abs(drawn - high) < 1, `it is drawn ${drawn} off the ground, and bounds ${high}`);
    high = drawn;
    m.engine.walk = 0;
    m.step(1.5);
    m.draw();
    assert.deepEqual([...meadow.bound(m.engine.stage)], [0, 0, 0, 0], "it bounds where it sits");
    return { high, bounds, flat };
  };
  const [walk, hop, sneak] = [goes("walk"), goes("hop"), goes("sneak")];
  assert.ok(walk.high > 5 && walk.high < 8, `at a walk ${walk.high}`);
  assert.ok(Math.abs(walk.bounds - 2 / CAST.seal.gait.stride) <= 1.5, `${walk.bounds} bounds in two seconds`);
  assert.ok(walk.flat > 0.8, `it comes down like a feather: ${walk.flat}`);
  assert.ok(hop.high > 1.6 * walk.high && sneak.high < 0.5 * walk.high, `hops ${hop.high}, tiptoe ${sneak.high}`);
  // In the round that is all of it: broad and low as its belly comes down.
  const m = mascot("seal");
  m.step(1);
  m.engine.walk = 1;
  let broad = 1;
  m.step(2, () => {
    m.draw();
    const p = FIGURES.seal.bears({ g: m.engine.stage, sx: 1, sy: 1, pitch: 0, arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0, wave: 0, fore: 0 }] });
    broad = Math.max(broad, p.sx / p.sy);
  });
  assert.ok(broad > 1.15, `in the round it lands as it stands: ${broad}`);
  // Nobody else bounds.
  assert.equal(CAST.owl.glides, undefined);
});

test("the seal's ball goes up onto its nose, over its back and into its flippers, and is only there for its number", () => {
  const [hands, nose, behind, home] = [meadow.ballAt(0), meadow.ballAt(0.3), meadow.ballAt(0.72), meadow.ballAt(1)];
  assert.ok(nose[0] < -25 && nose[1] > 20, `on its nose: ${nose}`);
  assert.ok(behind[1] < -20 && behind[0] > 20, `behind its back: ${behind}`);
  assert.ok(Math.abs(home[0] - hands[0]) < 1 && Math.abs(home[1] - hands[1]) < 1, "it comes home elsewhere");
  // On its way it is never lower than the ground, and never jumps.
  let was = hands;
  for (let u = 0.005; u <= 1; u += 0.005) {
    const at = meadow.ballAt(u);
    assert.ok(at[0] < 51 - meadow.SEAL_BALL + 1, `through the floor at ${u}`);
    assert.ok(Math.hypot(at[0] - was[0], at[1] - was[1]) < 9, `it jumps at ${u.toFixed(3)}`);
    was = at;
  }
  const STRIPE = "#2FA9B8";
  const m = mascot("seal");
  m.step(1);
  assert.equal(m.draw().includes(STRIPE), false, "a ball from nowhere");
  m.engine.play("own");
  let [seen, back] = [0, 0];
  m.step(OWN.seal.dur - 0.5, () => {
    if (m.draw().includes(STRIPE)) seen++;
    const toy = FIGURES.seal.parts.at(-1).moves({ g: m.engine.stage, headDy: 0 }, 1);
    if (toy && toy.at[2] < 0) back++;
  });
  assert.ok(seen > 200, `its ball shows for ${seen} pictures`);
  assert.ok(back > 10, "in the round it never goes behind its back");
  m.step(1.5);
  assert.equal(m.draw().includes(STRIPE), false, "it keeps its ball");
});

// ── The honey bee ───────────────────────────────────────────────────────────

test("the bee hovers, never quite still; asleep it sits with its wings folded, and awake it is up again", () => {
  const m = mascot("bee");
  const lifts = [];
  m.step(6, () => {
    m.draw();
    lifts.push(m.engine.stage.lift);
  });
  const [least, most] = [Math.min(...lifts), Math.max(...lifts)];
  assert.ok(least > 5 && most < 12 && most - least > 1.5, `it hangs between ${least} and ${most}`);
  assert.equal(meadow.buzzes(m.engine.stage) >= 1, true);
  // Its wings are a blur in the round: the folded one hardly shows, the wedge of light does.
  const [wing, fan] = FIGURES.bee.parts.slice(-2);
  assert.ok(wing.stuff.clear > 0 && fan.shows({ g: m.engine.stage }, 1) > 0.15 && wing.shows({ g: m.engine.stage }, 1) < 0.6);
  m.engine.setMood("sleeping");
  m.step(5);
  m.draw();
  assert.ok(Math.abs(m.engine.stage.lift) < 0.3, `asleep it hangs in the air: ${m.engine.stage.lift}`);
  assert.equal(fan.moves({ g: m.engine.stage }, 1), null, "its wings go while it sleeps");
  assert.ok(wing.shows({ g: m.engine.stage }, 1) > 0.99);
  m.engine.setMood("idle");
  m.step(4);
  m.draw();
  assert.ok(m.engine.stage.lift > 5, "it stays down");
  // Held still, nothing of it flickers.
  const still = mascot("bee");
  still.engine.reducedMotion = true;
  still.step(2);
  still.draw();
  assert.equal(meadow.flutter(still.engine.stage, 1), meadow.flutter(still.engine.stage, 2));
});

test("the bee's dance is a run up the middle with its tail going, and a turn right round to each side in turn", () => {
  const m = mascot("bee");
  m.step(1);
  assert.equal(m.engine.act("waggle"), true);
  let [right, left, wags, high, turnsR, turnsL] = [0, 0, 0, 0, 0, 0];
  let was = 0;
  m.step(3.6, () => {
    m.draw();
    const s = m.engine.stage;
    right = Math.max(right, s.aside);
    left = Math.min(left, s.aside);
    high = Math.max(high, s.lift);
    turnsR = Math.max(turnsR, s.spin);
    turnsL = Math.min(turnsL, s.spin);
    if (Math.sign(s.wag) !== Math.sign(was) && Math.abs(s.wag) > 0.02) wags++;
    was = s.wag;
  });
  assert.ok(right > 3 && left < -3, `round to ${left} and ${right}`);
  assert.ok(turnsR > 5.5 && turnsL < -5.5, `it turns by ${turnsL} and ${turnsR}`);
  assert.ok(wags >= 12, `its tail goes ${wags} times`);
  assert.ok(high > 14, `it runs up to ${high}`);
  m.step(1.5);
  m.draw();
  assert.ok(Math.abs(m.engine.stage.spin) < 0.05 && Math.abs(m.engine.stage.aside) < 0.5, "it ends askew");
});

test("the bee has its honey dipper only for its number, and the thread runs from where the dipper is", () => {
  const HONEY = "#F2A01E";
  const m = mascot("bee");
  m.step(1);
  assert.equal(m.draw().includes(HONEY), false, "honey from nowhere");
  m.engine.play("own");
  let [held, thread] = [0, 0];
  m.step(OWN.bee.dur - 0.4, () => {
    const fills = m.draw();
    if (fills.includes(HONEY)) held++;
    if (fills.includes("#FFC44A")) thread++;
  });
  assert.ok(held > 200 && thread > 60, `the dipper shows for ${held} pictures, the thread for ${thread}`);
  const part = FIGURES.bee.parts.find((one) => one.on === "limb" && !one.both);
  assert.ok(part, "in the round it has nothing in its hand");
  m.step(1.5);
  assert.equal(m.draw().includes(HONEY), false, "it keeps the dipper");
  assert.equal(part.moves({ g: m.engine.stage }, 1), null);
});
