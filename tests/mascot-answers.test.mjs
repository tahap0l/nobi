// The same request, another answer (src/baykus/answers.ts): what a hand or a word asks of the mascot more than once
// is not answered twice running by the same move, what it answers with suits how it is and what it is about, and
// the engine takes a poke, a lift and a setdown that way (src/baykus/owl.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { ANSWERS, ASKED, Answers, waysOf } = await import("../src/baykus/answers.ts");
const { AIMS } = await import("../src/baykus/aim.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { MOODS, Temper } = await import("../src/baykus/temper.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const T0 = Date.UTC(2026, 11, 26, 11, 0, 0);

/** Numbers from 0 to 1, the same for the same seed. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every way things may stand: what it is about or nothing, and how it is or nobody knows. */
const STANDS = [null, ...AIMS].flatMap((aim) => [null, ...MOODS].map((mood) => ({ aim, mood })));

test("whatever is asked of it and however things stand, it has two ways of answering at least, all of them known", () => {
  assert.deepEqual([...ASKED].sort(), ["catch", "come", "dance", "hello", "lift", "poke", "setdown", "trick"]);
  for (const asked of ASKED) {
    assert.ok(new Set(ANSWERS[asked]).size === ANSWERS[asked].length && ANSWERS[asked].length >= 3, asked);
    for (const stands of STANDS) {
      const ways = waysOf(asked, stands);
      assert.ok(ways.length >= 2 && new Set(ways).size === ways.length, `${asked}, ${JSON.stringify(stands)}: ${ways}`);
      for (const way of ways) assert.ok(ANSWERS[asked].includes(way), `${asked}: ${way} is no answer anybody knows`);
    }
    // Every way it has comes up somewhere.
    const used = new Set(STANDS.flatMap((stands) => waysOf(asked, stands)));
    assert.deepEqual([...used].sort(), [...ANSWERS[asked]].sort(), asked);
  }
});

test("twice the same touch is not answered twice by the same move, whatever else happens between", () => {
  for (const asked of ASKED) {
    for (const [i, stands] of STANDS.entries()) {
      const answers = new Answers(seeded(100 + i));
      let last = null;
      const seen = new Set();
      for (let n = 0; n < 60; n++) {
        // Something else is asked of it between the two: that is no reason to say the same again.
        if (n % 3 === 0) answers.to(ASKED[(ASKED.indexOf(asked) + 1) % ASKED.length], stands);
        const way = answers.to(asked, stands);
        assert.notEqual(way, last, `${asked}, ${JSON.stringify(stands)}: ${way} twice running`);
        assert.equal(answers.was(asked), way);
        seen.add(way);
        last = way;
      }
      assert.equal(seen.size, waysOf(asked, stands).length, `${asked}: it has ${waysOf(asked, stands)} and only ever does ${[...seen]}`);
    }
  }
  assert.equal(new Answers(seeded(1)).was("poke"), null);
});

test("the first time it answers as it always did, and the same seed is the same day", () => {
  const first = (asked, stands) => new Answers(seeded(7)).to(asked, stands);
  assert.deepEqual(["poke", "lift", "setdown", "catch", "hello", "trick", "dance", "come"].map((asked) => first(asked, {})), ["frown", "start", "glad", "cheer", "wave", "now", "now", "cheer"]);
  const day = (seed) => {
    const answers = new Answers(seeded(seed));
    return Array.from({ length: 40 }, (_, i) => answers.to(ASKED[i % 3], { mood: "calm" })).join(" ");
  };
  assert.equal(day(5), day(5));
  assert.notEqual(day(5), day(6));
});

test("asked for its trick while it rests it yawns first, while it looks on it looks back first, and at play it is glad of it", () => {
  for (const number of ["trick", "dance"]) {
    const first = (aim, mood = "calm") => waysOf(number, { aim, mood })[0];
    assert.deepEqual(["rest", "watch", "play", "company", "explore", null].map((aim) => first(aim)), ["yawn", "look", "glad", "now", "now", "now"]);
    // Worn out it yawns first whatever it is about, and one that keeps to itself shrugs before it obliges.
    for (const aim of ["company", "play", "watch", null]) assert.equal(first(aim, "sleepy"), "yawn", `${aim}`);
    assert.equal(first("own"), "shrug");
    // Asked again it sets about it another way, and then the first way again.
    const answers = new Answers(seeded(2));
    const row = Array.from({ length: 4 }, () => answers.to(number, { aim: "rest", mood: "calm" }));
    assert.deepEqual(row, ["yawn", "shrug", "yawn", "shrug"]);
  }
});

test("how it is has a say: nobody giggles who sulks, and one that is fond of the hand takes a poke as a game", () => {
  for (const mood of ["sulky", "shaken", "sleepy", "tired"]) {
    assert.ok(!waysOf("poke", { mood }).includes("giggle"), mood);
    assert.ok(!waysOf("lift", { mood }).includes("ride"), mood);
    assert.ok(!waysOf("hello", { mood }).includes("hop"), mood);
  }
  for (const mood of ["playful", "fond"]) assert.equal(waysOf("poke", { mood })[0], "giggle", mood);
  assert.equal(waysOf("poke", { aim: "play", mood: "calm" })[0], "giggle");
  assert.equal(waysOf("poke", { mood: "calm" })[0], "frown");
  assert.equal(waysOf("catch", { mood: "shaken" })[0], "phew");
});

// ── The engine ───────────────────────────────────────────────────────────────

/** A canvas that draws nothing. */
const paper = () => new Proxy({ globalAlpha: 1, canvas: {} }, {
  get: (target, name) => (name in target ? target[name] : () => ({ addColorStop() {} })),
  set: (target, name, value) => ((target[name] = value), true),
});

/** A mascot of 96 on the desktop with a temper of its own. */
function alive(theme = "owl", seed = 3, temper = {}) {
  const engine = new OwlEngine(seed);
  const clock = { now: T0 };
  engine.reducedMotion = false;
  engine.setSkin(theme);
  engine.setRests(1e9);
  engine.hour = () => 11;
  engine.clock = () => clock.now;
  engine.aware = true;
  engine.temper = new Temper(T0, 11);
  engine.temper.adopt({ ...engine.temper.state, ...temper });
  const ctx = paper();
  engine.draw(ctx, 96, 152);
  const step = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock.now += 1000 / 60;
    }
  };
  return { engine, step, draw: () => engine.draw(ctx, 96, 152) };
}

test("poked again it does not make the face it made the last time; three quick pokes still make it dizzy", () => {
  for (const theme of ["owl", "fox", "nazar", "tea"]) {
    const { engine, step } = alive(theme);
    step(1);
    const faces = [];
    for (let n = 0; n < 8; n++) {
      engine.poke();
      assert.ok(engine.emote !== null, `${theme}: poke ${n} shows nothing`);
      faces.push(engine.emote);
      // Far enough apart that it is not turned about.
      step(2.5);
    }
    assert.equal(faces[0], "annoyed", `${theme}: the first time it frowns, as it always did`);
    for (let i = 1; i < faces.length; i++) assert.notEqual(faces[i], faces[i - 1], `${theme}: ${faces} — the same face twice`);
    assert.ok(new Set(faces).size >= 3, `${theme}: ${faces}`);
    for (const face of faces) assert.ok(["annoyed", "surprised", "happy", "hoot"].includes(face), face);
    // Three within a second: dizzy, whatever face would have been next.
    engine.poke();
    step(0.2);
    engine.poke();
    step(0.2);
    engine.poke();
    assert.ok(engine.dizzyT >= 0 && engine.emote === null, `${theme}: three quick pokes and it is not dizzy`);
  }
});

test("one that sulks only frowns and starts at a poke; one that is fond of the hand hops for it", () => {
  const sulks = alive("owl", 3, { hurt: 0.9 });
  sulks.step(1.2);
  const faces = [];
  for (let n = 0; n < 6; n++) {
    sulks.engine.poke();
    faces.push(sulks.engine.emote);
    sulks.step(2.5);
  }
  for (const face of faces) assert.ok(face === "annoyed" || face === "surprised", `sulking: ${faces}`);
  const fond = alive("owl", 3, { closeness: 0.9 });
  fond.engine.temper.feel("stroke", 1, T0, 11);
  fond.step(1.2);
  assert.equal(fond.engine.temper.read(T0 + 1200, 11).mood, "fond");
  fond.engine.poke();
  assert.equal(fond.engine.emote, "happy");
});

test("lifted again it does not start again, put down again it is not glad in the same way, and all of it comes to rest", () => {
  const { engine, step, draw } = alive("fox");
  step(1);
  const frights = [];
  const joys = [];
  for (let n = 0; n < 6; n++) {
    engine.touch("lift");
    step(0.25);
    draw();
    frights.push(engine.scare.value);
    step(1.5);
    engine.touch("setdown");
    step(0.3);
    draw();
    joys.push(engine.stage.happy);
    step(4);
  }
  // The first time as ever: it starts, and it is glad to stand again.
  assert.ok(frights[0] > 0.35 && joys[0] > 0.3, `${frights[0]}, ${joys[0]}`);
  // The second time it knows the hand: hardly a fright.
  assert.ok(frights[1] < 0.6 * frights[0], `lifted twice it starts twice: ${frights.map((v) => v.toFixed(2))}`);
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(frights[i] - frights[i - 1]) > 0.08, `lift ${i} is taken as the one before: ${frights.map((v) => v.toFixed(2))}`);
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(joys[i] - joys[i - 1]) > 0.05, `setdown ${i} is taken as the one before: ${joys.map((v) => v.toFixed(2))}`);
  step(6);
  draw();
  assert.ok(engine.scare.settled && engine.joy.settled && engine.stage.happy < 0.1, "it does not come to rest");
  // What it took it for is felt the same every time: the hand lifted it, and put it down.
  const felt = engine.temper.read(engine.clock(), 11).lately.map(({ what }) => what);
  assert.ok(felt.includes("lift") && felt.includes("setdown"), felt.join(" "));
});

test("with less movement a hand moves nothing, and whoever has no temper is poked as ever the first time", () => {
  const still = new OwlEngine(4);
  still.reducedMotion = true;
  still.draw(paper(), 96, 152);
  for (let i = 0; i < 30; i++) still.update(1 / 60);
  still.touch("lift");
  still.touch("setdown");
  assert.ok(still.scare.velocity === 0 && still.joy.velocity === 0);
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const plain = new OwlEngine(7);
    plain.setSkin(theme);
    plain.draw(paper(), 96, 152);
    for (let i = 0; i < 60; i++) plain.update(1 / 60);
    plain.poke();
    assert.equal(plain.emote, "annoyed", theme);
  }
});
