// Those who came last (the tea glass, the stag and the rest): what each of them does that nobody else does, by
// the names its words are written for, and what only it shows on itself.

import { test } from "node:test";
import assert from "node:assert/strict";

const { CAST } = await import("../src/baykus/cast.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { QUIRKS } = await import("../src/baykus/quirks.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { OWN } = await import("../src/baykus/tricks.ts");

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

/** A mascot that minds what goes on, at a time of its own: 96 wide, as on the desktop. */
function mascot(theme, { seed = 3, at = Date.UTC(2026, 5, 10, 12), hour = 14, alone = false } = {}) {
  const engine = new OwlEngine(seed);
  let clock = at;
  engine.clock = () => clock;
  engine.hour = () => hour;
  engine.reducedMotion = false;
  engine.aware = true;
  engine.temper = new Temper(clock, hour);
  engine.setSkin(theme);
  engine.setRests(30);
  // Left to itself altogether: it does nothing of its own accord, so that what it shows on itself can be told.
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

/** What each of them does of its own accord, as `did.md` has it for the words: its three small things, and its number. */
const DOES = {
  tea: [["stir", "swirl", "clink"], "pour"],
  stag: [["halt", "prick", "flag"], "toss"],
  paperboat: [["skim", "ripple", "crease"], "refold"],
  stork: [["oneleg", "clatter", "twig"], "balance"],
  goldfish: [["glass", "circle", "bubbles"], "leap"],
  tortoise: [["tuck", "crane", "shimmy"], "top"],
  squirrel: [["stash", "nibble", "flicks"], "acorns"],
  phoenix: [["glow", "plume", "smoulder"], "rebirth"],
  lokum: [["jiggle", "sugar", "pistachio"], "dice"],
  balloon: [["burn", "sand", "wind"], "sunrise"],
  simit: [["sesame", "teeter", "gull"], "spindle"],
};

test("each of them does what its words are written for, by those names", () => {
  for (const [theme, [small, number]] of Object.entries(DOES)) {
    assert.ok(theme in CAST, `${theme} is nobody`);
    assert.deepEqual(QUIRKS[theme].map((quirk) => quirk.name), small, theme);
    assert.equal(OWN[theme].name, number, theme);
    assert.deepEqual(mascot(theme).engine.repertoire.own, small);
  }
});

test("something stirs beside the stag: it stops in the middle of a step, now and then, and not twice in a row", () => {
  let halts = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { engine, step } = mascot("stag", { seed });
    step(0.5);
    engine.notice(1);
    step(0.1);
    if (engine.doing !== "halt") continue;
    halts++;
    assert.equal(engine.playing, false, "its stop is no number");
    step(4);
    // Whatever stirs next finds it looking, no more.
    engine.notice(-1);
    step(0.1);
    assert.notEqual(engine.doing, "halt", "it has only just stopped for something");
  }
  assert.ok(halts >= 3 && halts <= 10, `it stopped ${halts} times out of 12`);
  // Nobody else does anything of the kind, and nobody who is to keep calm.
  const owl = mascot("owl");
  owl.step(0.5);
  owl.engine.notice(1);
  owl.step(0.1);
  assert.equal(owl.engine.doing, null);
  for (let seed = 1; seed <= 12; seed++) {
    const calm = mascot("stag", { seed });
    calm.engine.quiet = true;
    calm.step(0.5);
    calm.engine.notice(1);
    calm.step(0.1);
    assert.equal(calm.engine.doing, null, "in a quiet hour it only looks");
  }
});

test("lights hang in the stag's antlers in the long nights round the new year, and at no other time", () => {
  const lit = (at, hour) => {
    const { step, draw } = mascot("stag", { at, hour });
    step(1.2);
    return draw().some((style) => typeof style === "string" && /^#(FFD98A|FF7A6B|FFF1C4|7EE0B0)$/i.test(style));
  };
  assert.equal(lit(Date.UTC(2026, 11, 27, 12), 22), true, "the 27th of December, at night");
  assert.equal(lit(Date.UTC(2027, 0, 3, 12), 5), true, "the 3rd of January, before dawn");
  assert.equal(lit(Date.UTC(2026, 11, 27, 12), 13), false, "by day");
  assert.equal(lit(Date.UTC(2027, 0, 9, 12), 22), false, "a week into the year");
  assert.equal(lit(Date.UTC(2026, 6, 14, 12), 23), false, "in summer");
});

test("paper keeps its shape: a landing does not squash it, and what has happened to it stays in it as creases for a while", () => {
  const { engine, step, draw } = mascot("paperboat");
  const creased = () => draw().includes("#8C99B3");
  step(1);
  assert.equal(creased(), false, "nothing has happened to it yet");
  // It comes down hard: an owl is squashed by that, paper is not.
  const owl = mascot("owl");
  owl.step(1);
  for (const it of [engine, owl.engine]) it.land(1.5);
  let [flat, flatOwl] = [1, 1];
  step(0.4, () => {
    draw();
    flat = Math.min(flat, engine.stage.tall);
  });
  owl.step(0.4, () => {
    owl.draw();
    flatOwl = Math.min(flatOwl, owl.engine.stage.tall);
  });
  assert.ok(flatOwl < 0.97, `an owl gives: ${flatOwl}`);
  assert.equal(flat, 1, "paper does not");
  // Thrown, it is crumpled; a minute later that still shows, and after a quarter of an hour it does not.
  step(2);
  engine.touch("throw", 0, 1.5);
  step(1.2);
  assert.equal(creased(), true, "thrown a moment ago");
  step(60);
  assert.equal(creased(), true, "a minute later");
  step(900);
  assert.equal(creased(), false, "long after");
});

test("the paper boat's water stays on the floor when a hand lifts the boat out of it", () => {
  const { engine, step, draw } = mascot("paperboat");
  const water = () => draw().includes("#E4F1FF");
  step(1);
  assert.equal(water(), true);
  engine.flight = 1;
  step(0.3);
  assert.equal(water(), false, "carried");
  engine.flight = 0;
  step(0.3);
  assert.equal(water(), true, "put down again");
});

test("the stork is never quite in balance on its one leg, but no more than a breath is seen; and its nest grows with the day", async () => {
  const { nestAt } = await import("../src/baykus/wild.ts");
  const { engine, step, draw } = mascot("stork", { alone: true });
  const leans = [];
  step(40, () => {
    draw();
    leans.push(engine.stage.lean);
  });
  const [least, most] = [Math.min(...leans), Math.max(...leans)];
  assert.ok(most - least > 0.008, `it stands like a post: ${least} to ${most}`);
  assert.ok(Math.max(Math.abs(least), Math.abs(most)) < 0.03, `it nearly falls over: ${least} to ${most}`);
  // Never by the clock: no two of its corrections are the same while apart.
  const jerks = [];
  let off = false;
  leans.forEach((lean, i) => {
    if (Math.abs(lean) > 0.008) off = true;
    else if (off && Math.abs(lean) < 0.002) {
      off = false;
      jerks.push(i / 60);
    }
  });
  assert.ok(jerks.length >= 3, `it corrected itself ${jerks.length} times in 40 s`);
  const gaps = jerks.slice(1).map((at, i) => at - jerks[i]);
  assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.3, `always after ${gaps[0]} s`);
  // Held still it does none of it.
  const still = mascot("stork");
  still.engine.reducedMotion = true;
  still.step(3);
  still.draw();
  assert.equal(still.engine.stage.lean, 0);
  // The nest: nothing in the morning, more by the hour, done by evening and there all night.
  assert.equal(nestAt(7), 0);
  assert.ok(nestAt(10) > 0 && nestAt(10) < nestAt(15) && nestAt(15) < nestAt(19));
  assert.equal(nestAt(22), 1);
  assert.equal(nestAt(3), 1);
});

test("the goldfish's bowl stands while the fish in it swims: to where it looks, behind its frond in a fright, to the bottom asleep, out of the water where the others hop", async () => {
  const { fishAt } = await import("../src/baykus/wares.ts");
  const at = (m) => {
    m.draw();
    return fishAt(m.engine.stage);
  };
  const rests = mascot("goldfish", { alone: true });
  rests.step(1);
  const [x0, y0, near0] = at(rests);
  // Something to its right, and up: it goes there, and nearer.
  const looks = mascot("goldfish", { alone: true });
  looks.engine.lookX = 1;
  looks.engine.lookY = 0.6;
  looks.step(1.5);
  const [x1, y1, near1] = at(looks);
  assert.ok(x1 > x0 + 6 && y1 < y0 - 2 && near1 > near0, `it stays where it was: ${[x1, y1, near1]} against ${[x0, y0, near0]}`);
  // A fright: behind its frond, on its left.
  const hides = mascot("goldfish", { alone: true });
  hides.step(1);
  hides.engine.touch("lift", 0, 1.5);
  hides.step(0.25);
  assert.ok(at(hides)[0] < x0 - 6, "it doesn't hide");
  // Asleep: over the gravel.
  const sleeps = mascot("goldfish", { alone: true });
  sleeps.engine.setMood("sleeping");
  sleeps.step(4);
  assert.ok(at(sleeps)[1] > y0 + 8, "it sleeps where it swam");
  // Glad, an owl hops. A bowl doesn't: the fish leaps out of the water.
  const glad = mascot("goldfish", { alone: true });
  glad.step(1);
  glad.engine.triggerEmote("happy");
  let [highest, hop] = [Infinity, 0];
  glad.step(1.2, () => {
    highest = Math.min(highest, at(glad)[1]);
    hop = Math.max(hop, glad.engine.stage.lift);
  });
  assert.ok(hop > 3, "nothing hops");
  assert.ok(highest < -14, `it stays under water: ${highest}`);
  // And it is never outside its glass, wherever it looks.
  for (const [lx, ly] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0]]) {
    const m = mascot("goldfish", { alone: true });
    m.engine.lookX = lx;
    m.engine.lookY = ly;
    m.step(2, () => {
      const [x, y, near] = at(m);
      assert.ok(Math.hypot(x, y - 9) + 12 * near < 39.5, `out of its bowl at ${x.toFixed(1)}, ${y.toFixed(1)}`);
    });
  }
});

test("the tortoise goes inside in a fright and lies on the ground, comes out by itself, and takes longer over it when it was thrown", () => {
  /** How far its shell has come down: all the way when all of it is inside. */
  const down = (m) => {
    m.draw();
    return -m.engine.stage.lift;
  };
  const lifted = mascot("tortoise", { alone: true });
  lifted.step(1);
  assert.ok(down(lifted) < 0.5, "it lies on the ground for nothing");
  lifted.engine.touch("lift", 0, 1.5);
  lifted.step(0.3);
  assert.ok(down(lifted) > 5, `a fright, and it stays out: ${down(lifted)}`);
  lifted.step(6);
  assert.ok(down(lifted) < 1, "it never comes out again");
  // Thrown: half a minute later it is still in there; minutes later it is out.
  const thrown = mascot("tortoise", { alone: true });
  thrown.step(1);
  thrown.engine.touch("throw", 0, 1.5);
  thrown.step(30);
  assert.ok(down(thrown) > 8, "thrown half a minute ago, and out already");
  thrown.step(600);
  assert.ok(down(thrown) < 1, "ten minutes on it is still inside");
  // Asleep it is a stone; and at night it carries a light, by day none.
  const sleeps = mascot("tortoise", { alone: true });
  sleeps.engine.setMood("sleeping");
  sleeps.step(4);
  assert.ok(down(sleeps) > 10);
  const lit = (hour) => {
    const m = mascot("tortoise", { alone: true, hour });
    m.step(1.5);
    return m.draw().includes("#FFFDF0");
  };
  assert.equal(lit(22), true, "no candle at night");
  assert.equal(lit(14), false, "a candle by day");
});

test("the squirrel is still for long and then does two or three small things one upon the other, where the others take their time between any two", () => {
  /** The seconds between the end of one small thing and the start of the next, over five minutes. */
  const rests = (theme) => {
    const { engine, step } = mascot(theme, { seed: 5 });
    const gaps = [];
    let [was, ended] = [null, null];
    let t = 0;
    step(300, () => {
      t += 1 / 60;
      const { doing } = engine;
      if (doing === was) return;
      if (doing === null) ended = t;
      else if (ended !== null) gaps.push(t - ended);
      was = doing;
    });
    return gaps;
  };
  const [quick, calm] = [rests("squirrel"), rests("owl")];
  const share = (gaps, below) => gaps.filter((gap) => gap < below).length / gaps.length;
  assert.ok(share(quick, 1.2) > 0.4, `it takes its time: ${share(quick, 1.2)}`);
  assert.ok(Math.max(...quick) > 8, `it is never still for long: ${Math.max(...quick)}`);
  assert.ok(share(calm, 1.2) < 0.2, `an owl in a hurry: ${share(calm, 1.2)}`);
});

test("the phoenix is as bright as it is fresh, hangs on its own warmth, and sleeps as an egg of ash with a seam of ember in it", () => {
  const DULL = "#2A0810";
  const SEAM = "#FF7A1A";
  /** How much of it is dulled, and how fresh it is, at an hour of the day. */
  const at = (hour) => {
    const m = mascot("phoenix", { alone: true, hour });
    m.step(3);
    return { dull: m.draw().filter((fill) => fill === DULL).length, vigor: m.engine.stage.vigor, lift: m.engine.stage.lift };
  };
  const [fresh, worn] = [at(10), at(2)];
  assert.ok(fresh.vigor > worn.vigor + 0.2, `as fresh in the small hours as in the morning: ${worn.vigor} and ${fresh.vigor}`);
  assert.ok(worn.dull > fresh.dull, `it is no duller when it is worn out: ${worn.dull} and ${fresh.dull}`);
  assert.ok(fresh.lift > 3 && worn.lift > 1 && fresh.lift > worn.lift, `fresh it hangs no higher: ${fresh.lift} and ${worn.lift}`);
  // Asleep there is the egg, on the ground, and no bird; awake there is no seam.
  const m = mascot("phoenix", { alone: true });
  m.step(1);
  assert.equal(m.draw().includes(SEAM), false, "a seam on a bird that is awake");
  m.engine.setMood("sleeping");
  m.step(5);
  assert.equal(m.draw().includes(SEAM), true, "no seam in its egg");
  assert.ok(Math.abs(m.engine.stage.lift) < 0.6, `its egg hangs in the air: ${m.engine.stage.lift}`);
  m.engine.setMood("idle");
  m.step(4);
  assert.equal(m.draw().includes(SEAM), false, "it stays in its egg");
  assert.ok(m.engine.stage.lift > 1);
});

test("one that is alive blinks in twos now and then, and slower and oftener in twos when it is worn out", () => {
  /** Over ten minutes: how many blinks, how many of them came right upon another, the longest run of such, and how long one takes. */
  const blinks = (hour) => {
    const { engine, step } = mascot("owl", { seed: 9, hour });
    let [n, close, run, longest, len, was, last, t, lastLen] = [0, 0, 0, 0, 0, false, -10, 0, 0];
    step(600, () => {
      t += 1 / 60;
      const shut = engine.blinkT >= 0;
      if (shut && !was) {
        n++;
        len += engine.blinkLen;
        run = t - last < lastLen + 0.2 ? run + 1 : 0;
        lastLen = engine.blinkLen;
        if (run > 0) close++;
        longest = Math.max(longest, run);
        last = t;
      }
      was = shut;
    });
    return { n, close, longest, len: len / n };
  };
  const [fresh, worn] = [blinks(10), blinks(2)];
  assert.ok(fresh.n > 60 && worn.n > 60, `it hardly blinks: ${fresh.n} and ${worn.n}`);
  assert.ok(fresh.close >= 3 && fresh.close < 0.34 * fresh.n, `fresh, ${fresh.close} of ${fresh.n} in twos; worn out ${worn.close} of ${worn.n}`);
  assert.ok(worn.close / worn.n > 1.3 * (fresh.close / fresh.n), `worn out no more of its blinks are in twos: ${worn.close} of ${worn.n}, and ${fresh.close} of ${fresh.n}`);
  assert.ok(worn.n * worn.len < 1.25 * fresh.n * fresh.len, `its lids are shut for longer in all: ${worn.n * worn.len} and ${fresh.n * fresh.len} s`);
  assert.ok(Math.max(fresh.longest, worn.longest) <= 2, "it flutters its lids");
  assert.ok(worn.len > 1.25 * fresh.len, `worn out it blinks no slower: ${worn.len} and ${fresh.len}`);
});

test("what holds nothing liquid costs nothing for it: after a landing and a poke an owl is drawn as seldom as before them", () => {
  /** How long it may wait for its next drawing once it has come to rest, in ms. */
  const rests = (theme, stir) => {
    const engine = new OwlEngine(4);
    engine.ambient = false;
    engine.setSkin(theme);
    engine.draw(canvas(), 96, 152);
    for (let i = 0; i < 120; i++) engine.update(1 / 60);
    if (stir) {
      engine.land(1);
      engine.poke();
    }
    for (let i = 0; i < 60 * 20; i++) engine.update(1 / 60);
    return engine.pause(96);
  };
  for (const theme of ["owl", "fox", "squirrel", "goldfish", "tea"]) {
    const [calm, stirred] = [rests(theme, false), rests(theme, true)];
    assert.ok(stirred >= calm - 0.5, `${theme}: every ${stirred.toFixed(0)} ms after a landing, every ${calm.toFixed(0)} ms before`);
  }
});
