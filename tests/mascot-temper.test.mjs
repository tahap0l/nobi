// How the mascot is over minutes (src/baykus/temper.ts), and that it is the same in every window
// (src/baykus/temper-link.ts): what happens to it moves three numbers and one word, everything goes back by
// itself, and nothing but numbers and times is kept.

import { test } from "node:test";
import assert from "node:assert/strict";

const { Temper, FEELINGS, MOODS, DAY_OF, dayEnergy, dayOf, energyAt, isTemper } = await import("../src/baykus/temper.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { link } = await import("../src/baykus/temper-link.ts");
const { SAYINGS } = await import("../src/baykus/saying.ts");

const T0 = Date.UTC(2026, 11, 26, 11, 0, 0);
const S = 1000;
const MIN = 60 * S;
/** A temper at eleven in the morning, and the same hour whatever time passes: the hour is tried by itself. */
const at = (hour = 11) => {
  const temper = new Temper(T0, hour);
  return { temper, read: (ms = 0) => temper.read(T0 + ms, hour), feel: (what, ms = 0, much = 1) => temper.feel(what, much, T0 + ms, hour) };
};

test("on its first morning it is calm, and all of it is between nothing and everything", () => {
  const { read } = at();
  const r = read();
  assert.equal(r.mood, "calm");
  assert.equal(r.wants, null);
  assert.deepEqual(r.lately, []);
  assert.equal(r.did, null);
  for (const part of ["energy", "curiosity", "closeness"]) assert.ok(r[part] > 0.3 && r[part] < 0.9, `${part}: ${r[part]}`);
});

test("the day has its hours: up in the morning, a dip after noon, down at night", () => {
  assert.ok(dayEnergy(10) > dayEnergy(14) && dayEnergy(14) < dayEnergy(16) && dayEnergy(16) > dayEnergy(22) && dayEnergy(22) > dayEnergy(3));
  for (let h = 0; h <= 24; h += 0.5) assert.ok(dayEnergy(h) > 0.2 && dayEnergy(h) < 0.9, `${h}: ${dayEnergy(h)}`);
  assert.equal(at(2).read().mood, "sleepy");
  assert.equal(at(2).read().wants, "sleep");
});

test("each has its own hours: the owl is fresh at night, the canary before anybody, and nobody loses the day for it", () => {
  for (const theme of Object.keys(DAY_OF)) assert.ok(theme in MASCOT_THEMES, `${theme} is nobody`);
  assert.equal(dayOf("penguin"), 0);
  // At two in the night, and at half past six in the morning.
  assert.ok(energyAt(2, dayOf("owl")) > 0.6 && energyAt(2, dayOf("ghost")) > 0.6 && energyAt(2, dayOf("lantern")) > 0.6, "of the night, and tired at night");
  assert.ok(energyAt(2, dayOf("canary")) < 0.35 && energyAt(2) < 0.35);
  assert.ok(energyAt(6.5, dayOf("canary")) > energyAt(6.5) + 0.2, "the canary is no earlier than the rest");
  assert.ok(energyAt(21.5, dayOf("canary")) < energyAt(21.5), "and no earlier to bed");
  // Whoever is of the night is up by day as well.
  for (const theme of Object.keys(MASCOT_THEMES)) {
    for (let hour = 9; hour <= 18; hour += 0.5) assert.ok(energyAt(hour, dayOf(theme)) >= 0.5, `${theme} at ${hour}: ${energyAt(hour, dayOf(theme))}`);
    for (let hour = 0; hour < 24; hour += 0.5) assert.ok(energyAt(hour, dayOf(theme)) >= energyAt(hour) * 0.8 - 1e-9);
  }
  /** Up all the while, looked at every five minutes: where it is after so many minutes, at that hour. */
  const upFor = (temper, minutes, hour) => {
    let r = temper.read(T0, hour);
    for (let m = 5; m <= minutes; m += 5) r = temper.read(T0 + m * MIN, hour);
    return r;
  };
  const owl = new Temper(T0, 2);
  owl.lives(dayOf("owl"));
  const night = upFor(owl, 90, 2);
  assert.ok(!["sleepy", "tired"].includes(night.mood), `an owl at two in the night is ${night.mood}`);
  // Another window, which doesn't know who it is, reads the same.
  const talk = new Temper(T0, 2);
  talk.adopt(JSON.parse(JSON.stringify(owl.state)));
  assert.deepEqual(talk.read(T0 + 95 * MIN, 2), owl.read(T0 + 95 * MIN, 2));
  assert.equal(upFor(new Temper(T0, 2), 90, 2).mood, "sleepy", "whoever keeps people's hours is asleep by then");
  const noon = new Temper(T0, 13);
  noon.lives(dayOf("owl"));
  assert.ok(!["sleepy", "tired"].includes(upFor(noon, 90, 13).mood), "and at noon the owl is up as well");
});

test("being away costs nothing: time alone never takes it further off than the middle", () => {
  const close = at();
  for (let i = 0; i < 12; i++) close.feel("kind", i * 3 * S);
  assert.ok(close.read(40 * S).closeness > 0.8);
  for (const hours of [1, 8, 24, 24 * 30]) {
    const then = close.read(hours * 60 * MIN);
    assert.ok(then.closeness >= 0.5, `${hours} h away: ${then.closeness}`);
    assert.notEqual(then.mood, "sulky");
  }
  // And what was rough is forgotten with the time, from the other side.
  const far = at();
  far.feel("harsh");
  far.feel("throw", 2 * S, 2);
  far.feel("harsh", 4 * S);
  const low = far.read(10 * S).closeness;
  assert.ok(low < 0.3);
  assert.ok(far.read(3 * 60 * MIN).closeness > low + 0.15);
  assert.ok(far.read(24 * 60 * MIN).closeness <= 0.5 + 1e-9);
  // Back after a night, it is lonely for nobody's sake: the new day begins with it.
  assert.notEqual(close.read(31 * 24 * 60 * MIN).mood, "lonely");
});

test("a stroke and a kind word bring it closer, and it is fond for a while", () => {
  for (const what of ["stroke", "kind", "praise"]) {
    const { read, feel } = at();
    const before = read().closeness;
    for (let i = 0; i < 3; i++) feel(what, i * 2 * S);
    const after = read(7 * S);
    assert.ok(after.closeness > before + 0.1, `${what}: ${before} to ${after.closeness}`);
    assert.equal(after.mood, "fond", what);
    assert.equal(after.lately[0].what, what);
    assert.notEqual(read(15 * MIN).mood, "fond", `${what}: it is fond for ever`);
  }
});

test("put on a window by its user it is closer for it, somebody was there, and what hurt is made up for", () => {
  assert.ok(FEELINGS.includes("seat"));
  const { read, feel } = at();
  const before = read().closeness;
  feel("seat", 20 * MIN);
  const r = read(20 * MIN + 2 * S);
  assert.ok(r.closeness > before + 0.03 && r.curiosity > 0.5, `closeness ${r.closeness}, curiosity ${r.curiosity}`);
  assert.equal(r.lately[0].what, "seat");
  assert.ok(r.alone < 5, "its user's hand put it there: somebody was there");
  // It is remembered for some minutes, and no longer.
  assert.ok(read(22 * MIN).lately.some(({ what }) => what === "seat"));
  assert.ok(!read(45 * MIN).lately.some(({ what }) => what === "seat"));
  // Thrown, and then put on a window: it sulks no more.
  const thrown = at();
  thrown.feel("throw", 0, 1.2);
  assert.equal(thrown.read(60 * S).mood, "sulky");
  thrown.feel("seat", 61 * S);
  thrown.feel("stroke", 62 * S);
  assert.notEqual(thrown.read(63 * S).mood, "sulky");
  // And it wakes one that sleeps, like any hand.
  const asleep = at();
  asleep.feel("sleep", 5 * MIN);
  asleep.feel("seat", 9 * MIN);
  assert.equal(asleep.read(9 * MIN + S).asleep, false);
});

test("thrown, it is shaken, then it sulks, and then that is over: by itself in minutes, at once with a stroke or a kind word", () => {
  const { read, feel } = at();
  feel("throw", 0, 1.5);
  assert.equal(read(5 * S).mood, "shaken");
  assert.equal(read(5 * S).wants, "quiet");
  assert.equal(read(90 * S).mood, "sulky");
  // It never punishes for long.
  assert.ok(!["shaken", "sulky"].includes(read(8 * MIN).mood), read(8 * MIN).mood);
  assert.ok(read(8 * MIN).closeness > 0.3);
  for (const makesUp of ["stroke", "kind", "thanks"]) {
    const again = at();
    again.feel("throw", 0, 1.5);
    again.feel(makesUp, 70 * S);
    again.feel(makesUp, 73 * S);
    assert.notEqual(again.read(76 * S).mood, "sulky", makesUp);
  }
});

test("a harsh word hurts more the closer it was, and a poke hardly at all", () => {
  const close = at();
  for (let i = 0; i < 6; i++) close.feel("stroke", i * 2 * S);
  close.feel("harsh", 20 * S);
  assert.equal(close.read(22 * S).mood, "sulky");
  const poked = at();
  poked.feel("poke");
  assert.notEqual(poked.read(2 * S).mood, "sulky");
  for (let i = 1; i < 4; i++) poked.feel("poke", i * 2 * S);
  assert.equal(poked.read(9 * S).mood, "sulky", "but four of them do");
});

test("told to be quiet it keeps to itself, and takes no offence", () => {
  const { temper, read, feel } = at();
  const before = read();
  feel("shush");
  const after = read(S);
  assert.ok(after.curiosity < before.curiosity - 0.1);
  assert.equal(after.closeness, before.closeness);
  assert.ok(!["sulky", "shaken"].includes(after.mood), after.mood);
  assert.ok(temper.recalls("shush", T0 + MIN) > 0.5, "a minute later it still knows");
  assert.ok(temper.recalls("shush", T0 + 12 * MIN) < 0.1, "and not for ever");
});

test("awake for long it tires, asleep it comes back, and a hand wakes it", () => {
  const { temper, read, feel } = at(15);
  const fresh = read().energy;
  for (let m = 1; m <= 240; m++) feel("work", m * MIN);
  const worn = read(240 * MIN);
  assert.ok(worn.energy < fresh - 0.15, `${fresh} to ${worn.energy}`);
  assert.equal(worn.asleep, false);
  feel("sleep", 240 * MIN);
  assert.equal(read(241 * MIN).asleep, true);
  assert.equal(read(241 * MIN).mood, "sleepy");
  const rested = read(270 * MIN);
  assert.ok(rested.energy > worn.energy + 0.25, `${worn.energy} to ${rested.energy}`);
  feel("stroke", 270 * MIN);
  assert.equal(read(270 * MIN + S).asleep, false);
  assert.ok(read(270 * MIN + S).since < 2);
  assert.ok(temper.recalls("stroke", T0 + 270 * MIN + S) > 0.9);
});

test("it gets tired with somebody who sits there without a pause, and is fresh when they come back from one", () => {
  const { temper, read } = at(11);
  const sits = (minutes, ms) => temper.sits(minutes, T0 + ms, 11);
  const fresh = read().energy;
  for (let m = 5; m <= 50; m += 5) sits(m, m * MIN);
  const hour = read(50 * MIN).energy;
  assert.ok(Math.abs(hour - fresh) < 0.08, `within the hour it shows nothing: ${fresh} to ${hour}`);
  for (let m = 55; m <= 200; m += 5) sits(m, m * MIN);
  const worn = read(200 * MIN);
  assert.ok(worn.energy < 0.42, `after three hours and more: ${worn.energy}`);
  assert.ok(["tired", "calm", "lonely"].includes(worn.mood), worn.mood);
  // They got up for five minutes.
  sits(0, 206 * MIN);
  const back = read(206 * MIN + S);
  assert.ok(back.energy > worn.energy + 0.25, `${worn.energy} to ${back.energy}`);
  sits(0, 206 * MIN + 2 * S);
  assert.ok(Math.abs(read(206 * MIN + 3 * S).energy - back.energy) < 0.01, "said by a second window it is no fresher");
  // A pause after a quarter of an hour is nothing to it.
  const other = at(11);
  other.temper.sits(15, T0 + 15 * MIN, 11);
  const before = other.read(22 * MIN).energy;
  other.temper.sits(0, T0 + 22 * MIN, 11);
  assert.equal(other.read(22 * MIN).energy, before);
  // How long somebody sat is not among what is kept.
  assert.ok(!("sore" in temper.state) && !("sits" in temper.state));
});

test("nothing happens: it gets bored, and looks for something; nobody comes: it is lonely", () => {
  const { read, feel } = at();
  feel("done");
  const early = read(2 * MIN);
  assert.equal(early.mood, "calm");
  const bored = read(9 * MIN);
  assert.equal(bored.mood, "bored");
  assert.equal(bored.wants, "play");
  assert.ok(bored.curiosity > early.curiosity, `${early.curiosity} to ${bored.curiosity}`);
  // The day goes on beside it, and nobody comes near.
  for (let m = 10; m <= 40; m += 3) feel("done", m * MIN);
  const lonely = read(41 * MIN);
  assert.equal(lonely.mood, "lonely");
  assert.equal(lonely.wants, "company");
  assert.ok(lonely.alone > 40 * 60);
  feel("near", 42 * MIN);
  assert.notEqual(read(42 * MIN + S).mood, "lonely");
});

test("exactly one word holds at a time, whatever happens in whatever order", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const seen = new Set();
  for (let day = 0; day < 40; day++) {
    const hour = Math.floor(rnd() * 24);
    const temper = new Temper(T0, hour);
    let ms = 0;
    for (let i = 0; i < 60; i++) {
      ms += rnd() * 4 * MIN;
      temper.feel(FEELINGS[Math.floor(rnd() * FEELINGS.length)], 2 * rnd(), T0 + ms, hour);
      const r = temper.read(T0 + ms + S, hour);
      assert.ok(MOODS.includes(r.mood));
      seen.add(r.mood);
      for (const part of ["energy", "curiosity", "closeness"]) assert.ok(r[part] >= 0 && r[part] <= 1, `${part}: ${r[part]}`);
      assert.ok(r.lately.length <= 8);
      for (let k = 1; k < r.lately.length; k++) assert.ok(r.lately[k].ago >= r.lately[k - 1].ago, "newest first");
    }
  }
  // Lonely takes half an hour of nobody: that is the test before this one.
  assert.deepEqual([...seen].sort(), MOODS.filter((mood) => mood !== "lonely").sort(), "every mood can be met");
});

test("the same thing said twice within a second counts once", () => {
  const once = at();
  once.feel("kind");
  const twice = at();
  twice.feel("kind");
  twice.feel("kind", 300);
  assert.equal(twice.read(S).closeness, once.read(S).closeness);
  assert.equal(twice.read(S).lately.length, 1);
  twice.feel("kind", 3 * S);
  assert.ok(twice.read(4 * S).closeness > once.read(4 * S).closeness);
});

test("what is kept is numbers and times, comes back as it was, and nothing else is taken for it", () => {
  const { temper, feel } = at();
  feel("stroke");
  feel("throw", 5 * S, 2);
  temper.did("tailchase", T0 + 6 * S, 11);
  const kept = JSON.parse(JSON.stringify(temper.state));
  for (const value of Object.values(kept)) assert.ok(typeof value !== "string", "a word in what is kept");
  for (const felt of kept.felt) assert.deepEqual(Object.keys(felt).sort(), ["at", "much", "what"]);
  const other = new Temper(T0, 11);
  assert.equal(other.adopt(kept), true);
  assert.deepEqual(other.read(T0 + 10 * S, 11), temper.read(T0 + 10 * S, 11));
  assert.deepEqual(other.read(T0 + 10 * S, 11).did, { what: "tailchase", ago: 4 });
  for (const junk of [null, 3, "x", [], {}, { ...kept, v: 2 }, { ...kept, energy: "1" }, { ...kept, felt: [{ what: "nonsense", at: 0, much: 1 }] }, { ...kept, did: ["x".repeat(40), 0] }, { ...kept, felt: Array(9).fill(kept.felt[0]) }]) {
    assert.equal(isTemper(junk), false, JSON.stringify(junk)?.slice(0, 60));
    assert.equal(other.adopt(junk), false);
  }
  assert.equal(other.adopt({ ...kept, energy: 7, closeness: -3 }), true);
  assert.ok(other.read(T0 + 10 * S, 11).energy <= 1 && other.read(T0 + 10 * S, 11).closeness >= 0, "what is out of bounds is brought in");
});

test("whoever watches hears of a new mood, once", () => {
  const { temper, feel } = at();
  const heard = [];
  const off = temper.watch((r) => heard.push(r.mood));
  feel("near");
  feel("throw", S, 1.5);
  feel("done", 2 * S);
  assert.deepEqual(heard, ["calm", "shaken"]);
  temper.look(T0 + 100 * S, 11);
  assert.deepEqual(heard, ["calm", "shaken", "sulky"], "the time alone changes it too");
  off();
  feel("kind", 101 * S);
  assert.equal(heard.length, 3);
});

/** A storage two windows share, and the event each hears when the other writes. */
function windows() {
  const kept = new Map();
  const hear = [];
  let now = T0;
  const open = () => {
    let mine;
    const store = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => {
        kept.set(key, value);
        for (const other of hear) if (other !== mine) other(key);
      },
    };
    return link(store, (changed) => hear.push((mine = changed)), () => now);
  };
  return { open, kept, pass: (ms) => (now += ms) };
}

test("two windows have one temper: what one feels the other reads", () => {
  const { open, kept, pass } = windows();
  const [buddy, talk] = [open(), open()];
  talk.feel("kind");
  talk.feel("kind", 2);
  pass(2 * S);
  assert.equal(buddy.read().mood, talk.read().mood);
  assert.equal(buddy.read().closeness, talk.read().closeness);
  buddy.did("stretch");
  pass(3 * S);
  assert.deepEqual(talk.read().did, { what: "stretch", ago: 3 });
  // A window that opens later finds it as it is, and lets the time since act on it.
  pass(40 * MIN);
  const late = open();
  assert.equal(late.read().did.what, "stretch");
  assert.ok(late.read().closeness < talk.temper.state.closeness + 1e-9);
  // What is kept: two small records, and no word of anybody's.
  assert.deepEqual([...kept.keys()].sort(), ["nobi.temper"]);
  assert.ok(kept.get("nobi.temper").length < 900, `${kept.get("nobi.temper").length} characters`);
});

test("what the bubble says, the windows that draw gesture; what was said before a window came is over", () => {
  const { open, pass } = windows();
  const [buddy, talk] = [open(), open()];
  const done = [];
  buddy.onSay = (kind, seconds) => done.push([kind, seconds]);
  buddy.onHush = () => done.push("hush");
  talk.say("question", 2.4);
  talk.say("joke");
  talk.hush();
  assert.deepEqual(done, [["question", 2.4], ["joke", undefined], "hush"]);
  talk.say("nonsense");
  assert.equal(done.length, 3, "only the kinds there are");
  pass(10 * S);
  const late = open();
  late.onSay = () => assert.fail("a line from before it was there");
  late.refresh();
  // The same window that says it gestures too, if it draws.
  const said = [];
  talk.onSay = (kind) => said.push(kind);
  for (const kind of SAYINGS) talk.say(kind, 1);
  assert.deepEqual(said, [...SAYINGS]);
});

test("a window that was not told still finds what changed, a moment late", () => {
  const kept = new Map();
  let now = T0;
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
  // Neither hears the other: no event passes between them.
  const [one, other] = [link(store, undefined, () => now), link(store, undefined, () => now)];
  const heard = [];
  other.onSay = (kind) => heard.push(kind);
  one.feel("stroke");
  one.feel("stroke", 2);
  one.say("greeting", 1.5);
  now += 1100;
  assert.equal(other.read().lately[0].what, "stroke");
  assert.deepEqual(heard, ["greeting"]);
  now += 5 * S;
  one.say("yes");
  now += 4 * S;
  other.refresh();
  assert.deepEqual(heard, ["greeting"], "one that is long over is not begun");
});

test("without a storage, or with one that refuses, it is this window's alone and nothing breaks", () => {
  const alone = link(null);
  alone.feel("kind");
  assert.equal(alone.read().lately[0].what, "kind");
  const refuses = link({
    getItem: () => { throw new Error("no"); },
    setItem: () => { throw new Error("full"); },
  });
  refuses.feel("stroke");
  refuses.say("tell");
  assert.equal(refuses.read().lately[0].what, "stroke");
  const garbage = link({ getItem: () => "{not json", setItem: () => {} });
  assert.equal(garbage.read().mood, garbage.read().mood);
});
