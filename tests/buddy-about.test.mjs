// What the mascot on the desktop is about, as its body has it (src/buddy/about.ts): when the rules choose, the act
// an aim begins with and the one it ends with, what a thought or its user's word begins, and where its eyes rest.
// Nothing is begun while it isn't free for it: a request, a hand, its bubble and somebody's typing come first, and
// what had to wait too long is let go of. Where it is to keep to its place it only looks.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { AIMS, MIDDLE, NO_BODY, SIGN_OF, bodyOf } = await import("../src/baykus/aim.ts");
const { linkAims } = await import("../src/baykus/aim-link.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { About, Beats, CALLED_MIN, CLEAR_MS, HOUR_MIN, LISTENS_MS, NAP_MIN, PATIENCE_MS, SIGN_WAITS_MS, Signs, dozes, regardOf } = await import("../src/buddy/about.ts");

const S = 1000;
const MIN = 60 * S;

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

/**
 * A page that does nothing and writes down what it is asked: a clock of its own, a record like the one the windows
 * share, and a mascot that is awake, free and may go about, at eleven in the morning, until `is` says otherwise.
 * `felt`: what has happened to it, [what, seconds ago]; `kept`: what an earlier run left.
 */
function page({ hour = 11, felt = [], roam = "far", seed = 1, kept = null, self = null } = {}) {
  const clock = { now: 5000, wall: new Date(2026, 11, 28, Math.floor(hour), Math.round(60 * (hour % 1)), 0).getTime() };
  const store = new Map();
  const keeps = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value) };
  if (kept) store.set("nobi.aim", JSON.stringify({ v: 1, act: "none", from: clock.wall, until: clock.wall + kept.minutes * MIN, by: "rules", n: 1, ...kept }));
  if (self) store.set("nobi.self", JSON.stringify(self));
  const link = linkAims(keeps, undefined, () => clock.wall);
  const temper = new Temper(clock.wall - 10 * MIN, hour);
  for (const [what, ago, much = 1] of felt) temper.feel(what, much, clock.wall - ago * S, hour);
  const is = { free: true, awake: true, busy: false, rules: true, goes: true, acts: true, works: false, roam };
  const did = [];
  const world = {
    now: () => clock.now,
    free: () => is.free && is.awake,
    awake: () => is.awake,
    busy: () => is.busy,
    rules: () => is.rules,
    sees: () => {
      const at = new Date(clock.wall);
      const h = at.getHours() + at.getMinutes() / 60;
      return { now: clock.wall, hour: h, day: 0, reading: temper.read(clock.wall, h), works: is.works, roam: is.roam, last: link.past(), self: link.self() };
    },
    wears: (body, aim) => {
      assert.equal(world.wore !== undefined || body === NO_BODY || aim !== null, true);
      world.wore = { body, aim };
      did.push(`wears ${aim}`);
    },
    look: (where) => {
      assert.ok(world.free(), "a look while it isn't free");
      did.push(`look ${where}`);
    },
    act: (name) => {
      assert.ok(world.free(), "an act while it isn't free");
      if (is.acts) did.push(`act ${name}`);
      return is.acts;
    },
    cheer: () => {
      assert.ok(world.free(), "a joy while it isn't free");
      did.push("cheer");
    },
    go: (to, then) => {
      assert.ok(world.free(), "it sets out while it isn't free");
      did.push(`go ${to}`);
      then(is.goes);
    },
    sign: (sign) => did.push(`sign ${sign}`),
  };
  const about = new About(link, world, seeded(seed));
  /** So many seconds go by, a tenth at a time. */
  const pass = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
      clock.now += 100;
      clock.wall += 100;
      about.step();
    }
  };
  /** What it did since the last time this was asked. */
  const since = () => did.splice(0, did.length);
  return { about, link, world, is, did, since, pass, clock, store, temper };
}

/** What it does, in order, without what it wears. */
const deeds = (did) => did.filter((one) => !one.startsWith("wears"));

// ── The beats of an act ──────────────────────────────────────────────────────

test("the beats of an act come one after another, each when the one before is over", () => {
  const { world, clock, did } = page();
  const beats = new Beats();
  beats.begin([{ look: "you" }, { act: "nod" }, { emote: "happy" }, { go: "home" }], clock.now, 250);
  const at = [];
  for (let i = 0; i < 80; i++) {
    clock.now += 100;
    const before = did.length;
    beats.step(world);
    if (did.length > before) at.push(clock.now);
  }
  assert.deepEqual(did, ["look you", "act nod", "cheer", "go home"]);
  assert.equal(beats.on, false);
  // Not all at once: a look is looked, a joy is had.
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 300, `${at[i] - at[i - 1]} ms between two beats`);
  assert.ok(at[1] - at[0] >= 800 && at[3] - at[2] >= 1300, at.join(" "));
});

test("a beat waits for a moment in which it is free, and is let go of when none comes: never over a request", () => {
  const { world, is, clock, did } = page();
  const beats = new Beats();
  is.free = false;
  beats.begin([{ act: "hop" }, { emote: "happy" }], clock.now);
  for (let i = 0; i < 60; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did, [], "six seconds, and a request waits");
  is.free = true;
  clock.now += 100;
  beats.step(world);
  assert.deepEqual(did, ["act hop"], "it was still within its patience");

  // The next one finds no moment at all.
  is.free = false;
  for (let i = 0; i < (PATIENCE_MS + 2000) / 100; i++) {
    clock.now += 100;
    beats.step(world);
  }
  is.free = true;
  for (let i = 0; i < 50; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did, ["act hop"], "the joy comes long after what it was for");
  assert.equal(beats.on, false);
});

test("what it began is given its time, a way that came to nothing is passed over, and nothing waits for ever", () => {
  const { world, is, clock, did } = page();
  const beats = new Beats();
  // A small thing that is still on: the next beat waits for it.
  is.busy = true;
  beats.begin([{ act: "stretch" }, { act: "nod" }], clock.now);
  for (let i = 0; i < 40; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did, ["act stretch"]);
  is.busy = false;
  for (let i = 0; i < 10; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did.splice(0), ["act stretch", "act nod"]);
  // One that never ends doesn't hold the rest up for longer than nine seconds.
  is.busy = true;
  beats.begin([{ act: "around" }, { look: "you" }], clock.now);
  for (let i = 0; i < 100; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did.splice(0), ["act around", "look you"]);
  is.busy = false;
  // Nowhere to go for that: on with the next, at once.
  is.goes = false;
  beats.begin([{ go: "work" }, { act: "sigh" }], clock.now);
  for (let i = 0; i < 8; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.deepEqual(did.splice(0), ["go work", "act sigh"]);
  // A small thing that can't begin just now is tried again, and given up in the end.
  is.acts = false;
  beats.begin([{ act: "hop" }], clock.now);
  for (let i = 0; i < 120; i++) {
    clock.now += 100;
    beats.step(world);
  }
  assert.equal(beats.on, false);
});

test("dropped, nothing of it comes any more; and an answer to what the last act asked is nobody's", () => {
  const { world, clock, did } = page();
  const beats = new Beats();
  let answer = null;
  const slow = { ...world, go: (to, then) => void (answer = then) };
  beats.begin([{ go: "work" }, { act: "stretch" }], clock.now);
  clock.now += 100;
  beats.step(slow);
  assert.equal(typeof answer, "function");
  beats.drop();
  beats.begin([{ act: "nod" }], clock.now);
  answer(true);
  for (let i = 0; i < 30; i++) {
    clock.now += 100;
    beats.step(slow);
  }
  assert.deepEqual(did, ["act nod"]);
  assert.equal(beats.on, false);
});

// ── When it makes up its mind ────────────────────────────────────────────────

test("at its start it is about nothing, and stays so until something happens", () => {
  const { about, link, did, pass } = page();
  assert.equal(about.aim, null);
  assert.equal(about.body, NO_BODY);
  pass(20 * 60);
  assert.equal(about.aim, null);
  assert.equal(link.now(), null);
  assert.deepEqual(did, []);
  assert.equal(about.acts, false);
});

test("come up on the desktop it looks round for half a minute, and then makes up its mind", () => {
  const { about, link, pass } = page({ seed: 7 });
  about.cameUp();
  pass(20);
  assert.equal(about.aim, null);
  pass(20);
  assert.equal(link.now()?.by, "rules");
  // Told to keep to its place it is given nothing to be about; and what an earlier run left holds.
  const still = page();
  still.is.rules = false;
  still.about.cameUp();
  still.pass(60);
  assert.equal(still.link.now(), null);
  const left = page({ kept: { aim: "own", minutes: 20 } });
  left.about.cameUp();
  left.pass(60);
  assert.equal(left.about.aim, "own");
});

test("what an earlier run left, or another window began before this one came, it goes on with: without an act", () => {
  const { about, did, pass, world } = page({ kept: { aim: "own", minutes: 20 } });
  assert.equal(about.aim, "own");
  assert.deepEqual(did, ["wears own"]);
  assert.equal(world.wore.body.lean.looks, "away");
  pass(30);
  assert.deepEqual(deeds(did), []);
});

test("up from a nap it makes up its mind, once: by the rules, with the act that begins it", () => {
  const { about, link, is, pass, since } = page({ seed: 4 });
  is.awake = false;
  pass(60);
  is.awake = true;
  about.gotUp();
  pass(3);
  assert.equal(about.aim, null, "it yawns and stretches first");
  pass(4);
  const now = link.now();
  assert.ok(now !== null && now.by === "rules", JSON.stringify(now));
  assert.equal(about.aim, now.aim);
  assert.equal(about.body.lean.looks, bodyOf(now.aim).lean.looks);
  const did = since();
  assert.equal(did[0], `wears ${now.aim}`);
  const first = bodyOf(now.aim).first.map((beat) => ("look" in beat ? `look ${beat.look}` : "act" in beat ? `act ${beat.act}` : "go" in beat ? `go ${beat.go}` : "cheer"));
  assert.deepEqual(deeds(did), first.slice(0, deeds(did).length));
  assert.ok(deeds(did).length >= 1);
  // And then it is about that: nothing chooses again while it holds.
  pass(60);
  assert.equal(link.now().n, now.n);
  assert.equal(since().filter((one) => one.startsWith("wears")).length, 0);
});

test("it is the rules that choose there: what may not be is not chosen, by day or by night", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const day = page({ seed });
    day.about.gotUp();
    day.pass(8);
    assert.ok(["company", "own", "explore"].includes(day.about.aim), `seed ${seed}: ${day.about.aim} on a calm morning`);
    const night = page({ seed, hour: 2 });
    night.about.gotUp();
    night.pass(8);
    assert.ok(["rest", "company"].includes(night.about.aim), `seed ${seed}: ${night.about.aim} at two in the morning`);
  }
});

test("where the rules are not to choose, nothing is chosen: where it keeps to its place, keeps still, or was told to nap", () => {
  const { about, link, is, did, pass } = page();
  is.rules = false;
  about.gotUp();
  about.works();
  pass(120);
  assert.equal(link.now(), null);
  assert.deepEqual(did, []);
});

test("it makes up its mind only in a moment in which it is free: a request, a hand and its bubble come first", () => {
  const { about, link, is, did, pass } = page();
  about.gotUp();
  is.free = false;
  pass(90);
  assert.equal(link.now(), null, "it took up something new while a request waited");
  assert.deepEqual(did, []);
  is.free = true;
  pass(1);
  assert.notEqual(link.now(), null, "and then it has not forgotten");
});

test("the agents set to work: with nothing to be about it looks up, and as often as not goes to look on", () => {
  let watches = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { about, link, is, pass } = page({ seed });
    is.works = true;
    about.works();
    pass(1);
    assert.equal(link.now(), null, "not before it has heard");
    pass(2);
    assert.notEqual(link.now(), null, `seed ${seed}`);
    if (about.aim === "watch") watches++;
  }
  assert.ok(watches >= 18 && watches <= 42, `${watches} of sixty look on`);
  // Asleep it hears nothing of it, and one that is about something goes on with that.
  const asleep = page();
  asleep.is.awake = false;
  asleep.is.works = true;
  asleep.about.works();
  asleep.pass(30);
  assert.equal(asleep.link.now(), null);
  const busy = page({ kept: { aim: "own", minutes: 20, by: "thought" } });
  busy.is.works = true;
  busy.about.works();
  busy.pass(30);
  assert.equal(busy.about.aim, "own");
});

test("looking on it goes there first, and tries again later if there was no way; once there it stays", () => {
  const { about, link, is, pass, since } = page({ seed: 2 });
  is.works = true;
  is.goes = false;
  link.begin({ aim: "watch", minutes: 30, act: "none" }, "rules");
  pass(3);
  assert.deepEqual(deeds(since()), ["look work", "go work"]);
  // No way just then. Twenty seconds after it began again, then at forty, then at eighty: not every moment.
  pass(15);
  assert.deepEqual(deeds(since()), []);
  pass(10);
  assert.deepEqual(deeds(since()), ["go work"]);
  pass(10);
  assert.deepEqual(deeds(since()), []);
  pass(10);
  assert.deepEqual(deeds(since()), ["go work"]);
  pass(30);
  assert.deepEqual(deeds(since()), []);
  is.goes = true;
  pass(10);
  assert.deepEqual(deeds(since()), ["go work"]);
  pass(600);
  assert.deepEqual(deeds(since()), [], "it is there");
  assert.equal(about.aim, "watch");
  // While it isn't free for it, it doesn't try: a request is no moment to set out.
  const held = page({ seed: 2 });
  held.is.works = true;
  held.is.goes = false;
  held.link.begin({ aim: "watch", minutes: 30, act: "none" }, "rules");
  held.pass(3);
  held.since();
  held.is.free = false;
  held.pass(120);
  assert.deepEqual(deeds(held.since()), []);
});

test("the work is over: it stretches, goes home, and is about something else", () => {
  const { about, link, is, pass, since } = page({ seed: 3 });
  is.works = true;
  link.begin({ aim: "watch", minutes: 30, act: "none" }, "rules");
  pass(10);
  since();
  is.works = false;
  pass(6);
  const next = link.now();
  assert.ok(next !== null && next.aim !== "watch" && next.by === "rules", JSON.stringify(next));
  pass(12);
  const did = deeds(since());
  assert.deepEqual(did.slice(0, 2), ["act stretch", "go home"], did.join(", "));
  assert.equal(about.aim, next.aim);
});

test("what it is about runs out: its last act, a moment, and then the rules choose again", () => {
  const { about, link, pass, since, clock } = page({ seed: 5 });
  link.begin({ aim: "explore", minutes: 10, act: "none" }, "rules");
  pass(8);
  assert.deepEqual(deeds(since()), ["act around"]);
  pass(9 * 60 - 8);
  assert.equal(about.aim, "explore");
  assert.deepEqual(deeds(since()), [], "in between it does what it does: nothing here");
  pass(62);
  assert.equal(about.aim, null);
  // It ends as a look around ends: home, and a sigh.
  assert.deepEqual(since(), ["wears null", "go home", "act sigh"]);
  assert.equal(link.now(), null, "not in the same breath");
  pass(8);
  const next = link.now();
  assert.ok(next !== null && next.by === "rules", "nothing is chosen afterwards");
  assert.ok(next.from >= clock.wall - 9 * S);
  // Not a look around again: that was a moment ago.
  assert.notEqual(next.aim, "explore");
});

test("eight hours left to itself: it is about several things, one after another, and never without an end", () => {
  const { about, link, is, pass } = page({ seed: 9, hour: 9 });
  about.gotUp();
  const seen = [];
  let last = 0;
  let none = 0;
  for (let minute = 0; minute < 8 * 60; minute++) {
    // Now and then the agents work for a while.
    is.works = minute % 90 > 60;
    pass(60);
    const now = link.now();
    if (now === null) none++;
    else if (now.n !== last) {
      last = now.n;
      seen.push(now.aim);
    }
  }
  assert.ok(seen.length >= 8 && seen.length <= 40, `${seen.length} aims in eight hours: ${seen.join(" ")}`);
  assert.ok(new Set(seen).size >= 3, seen.join(" "));
  assert.ok(none <= seen.length + 2, `${none} minutes about nothing`);
  for (let i = 2; i < seen.length; i++) assert.ok(!(seen[i] === seen[i - 1] && seen[i] === seen[i - 2]), `three times ${seen[i]}`);
  assert.ok(seen.includes("watch"), "the agents worked, and it never looked on");
});

// ── A thought, and its user's word ───────────────────────────────────────────

test("a thought begins something: its sign stands over its head, and it begins with its act", () => {
  for (const aim of AIMS) {
    const { about, link, is, pass, since } = page();
    is.works = true;
    link.begin({ aim, minutes: 15, act: "none" }, "thought");
    assert.equal(about.aim, aim);
    const at = since();
    assert.deepEqual(at, [`wears ${aim}`, `sign ${SIGN_OF[aim]}`]);
    pass(12);
    const did = deeds(since());
    assert.ok(did.length >= 1, `${aim} begins with nothing`);
    assert.equal(did.some((one) => one.startsWith("sign")), false, "once is enough");
  }
});

test("the small thing a thought chose comes in place of the aim's own", () => {
  const { link, pass, since } = page();
  link.begin({ aim: "company", minutes: 15, act: "wave" }, "thought");
  pass(8);
  assert.deepEqual(deeds(since()), ["sign heart", "look you", "act wave"]);
});

test("the rules' own choice has no sign: only what a thought picked, or what came true", () => {
  const { about, pass, did } = page({ seed: 6 });
  about.gotUp();
  pass(15);
  assert.notEqual(about.aim, null);
  assert.equal(did.some((one) => one.startsWith("sign")), false);
});

test("asleep it is not woken for it: it is about that when it gets up, without an act and without a sign", () => {
  const { about, link, is, pass, did } = page();
  is.awake = false;
  link.begin({ aim: "own", minutes: 10, act: "shrug" }, "thought");
  pass(30);
  assert.equal(about.aim, "own");
  assert.deepEqual(did, ["wears own"]);
  is.awake = true;
  about.gotUp();
  pass(30);
  assert.deepEqual(deeds(did), [], "the act of something that began while it slept");
  assert.equal(link.now().by, "thought", "it chose again, with something to be about");
});

test("cut short by a thought, what took it from home takes it home first; what it leaves by itself it ends in full", () => {
  // Looking on, and a thought has it keep to itself: home first, then the look away.
  const cut = page();
  cut.is.works = true;
  cut.link.begin({ aim: "watch", minutes: 30, act: "none" }, "rules");
  cut.pass(8);
  cut.since();
  cut.link.begin({ aim: "own", minutes: 15, act: "none" }, "thought");
  cut.pass(10);
  assert.deepEqual(deeds(cut.since()), ["sign note", "go home", "look away", "act own"]);
  // To rest it goes home anyway: not twice.
  const rests = page();
  rests.is.works = true;
  rests.link.begin({ aim: "watch", minutes: 30, act: "none" }, "rules");
  rests.pass(8);
  rests.since();
  rests.link.begin({ aim: "rest", minutes: 30, act: "none" }, "thought");
  rests.pass(10);
  assert.deepEqual(deeds(rests.since()), ["sign moon", "go home", "act yawn"]);
  // From beside its user there is nothing to go home from.
  const near = page({ kept: { aim: "company", minutes: 30 } });
  near.since();
  near.link.begin({ aim: "own", minutes: 15, act: "none" }, "thought");
  near.pass(10);
  assert.deepEqual(deeds(near.since()), ["sign note", "look away", "act own"]);
});

test("called, it keeps its user company; told to nap, it rests: for a while, and by their word", () => {
  const called = page();
  called.about.called();
  let now = called.link.now();
  assert.deepEqual([now.aim, now.minutes, now.by], ["company", CALLED_MIN, "hand"]);
  called.pass(6);
  assert.deepEqual(deeds(called.did), ["look you", "act nod"], "no sign for what its user chose");
  const napped = page();
  napped.about.napped();
  now = napped.link.now();
  assert.deepEqual([now.aim, now.minutes, now.by], ["rest", NAP_MIN, "hand"]);
  assert.ok(dozes(napped.about.body) < 0.5);
  // What its user chose the rules leave alone, whatever may or may not be.
  called.is.works = true;
  called.pass(200);
  assert.equal(called.about.aim, "company");
});

test("a hand wakes one that rests: it has rested, and whoever chooses says what comes next", () => {
  const { about, link, pass, since } = page({ seed: 8, kept: { aim: "rest", minutes: 50 } });
  since();
  about.woken();
  pass(3);
  assert.equal(about.aim, "rest", "it yawns and stretches first");
  pass(3);
  const next = link.now();
  assert.ok(next.aim !== "rest" || next.n > 1, JSON.stringify(next));
  assert.equal(next.by, "rules");
  pass(8);
  assert.equal(deeds(since())[0], "act stretch", "a rest ends with a stretch");

  // Where the rules don't choose, whoever woke it has its company.
  const still = page({ kept: { aim: "rest", minutes: 50 } });
  still.is.rules = false;
  still.about.woken();
  still.pass(6);
  assert.deepEqual([still.link.now().aim, still.link.now().by, still.link.now().minutes], ["company", "hand", CALLED_MIN]);
  // Up by itself, it goes on resting.
  const own = page({ kept: { aim: "rest", minutes: 50 } });
  own.about.gotUp();
  own.pass(60);
  assert.equal(own.about.aim, "rest");
});

test("where it is to keep to its place it only looks: nothing hops, and nothing sets out", () => {
  for (const aim of AIMS) {
    const { link, pass, since, is } = page({ roam: "still" });
    is.works = true;
    link.begin({ aim, minutes: 15, act: "hop" }, "thought");
    pass(15);
    link.begin({ aim: aim === "own" ? "company" : "own", minutes: 15, act: "none" }, "thought");
    pass(15);
    for (const one of deeds(since())) assert.ok(one.startsWith("look") || one.startsWith("sign"), `${aim}: ${one}`);
  }
});

test("a request comes: whatever it was in the middle of is let go of, and nothing of it comes back", () => {
  const { about, link, is, pass, since } = page({ felt: [["stroke", 30]] });
  link.begin({ aim: "play", minutes: 10, act: "none" }, "thought");
  pass(0.5);
  assert.deepEqual(deeds(since()), ["sign spark", "act hop"]);
  is.free = false;
  about.interrupted();
  assert.equal(about.acts, false);
  pass(30);
  is.free = true;
  pass(30);
  assert.deepEqual(deeds(since()), [], "the joy of a hop that a request cut short");
  assert.equal(about.aim, "play", "it is still about it");
});

test("thrown in the middle of a game, the game is over", () => {
  const { about, link, pass, temper, clock } = page({ felt: [["stroke", 30]], seed: 3 });
  link.begin({ aim: "play", minutes: 10, act: "none" }, "rules");
  pass(10);
  assert.equal(about.aim, "play");
  temper.feel("throw", 1.3, clock.wall, 11);
  pass(7);
  assert.notEqual(about.aim, "play");
  assert.equal(link.now().by, "rules");
});

test("at its hour it comes over, once a day; what a thought or its user began is left alone", () => {
  const self = { ...MIDDLE, hour: 11.1 };
  const { about, link, pass } = page({ self, hour: 11, kept: { aim: "own", minutes: 30 } });
  pass(5 * 60);
  assert.equal(about.aim, "own", "before its hour");
  pass(4 * 60);
  const now = link.now();
  assert.deepEqual([now.aim, now.by, now.minutes], ["company", "hour", HOUR_MIN]);
  // Once: after that the day goes on as it would.
  pass(40 * 60);
  const later = link.now();
  assert.ok(later === null || later.by !== "hour", JSON.stringify(later));

  const thought = page({ self, hour: 11, kept: { aim: "own", minutes: 30, by: "thought" } });
  thought.pass(12 * 60);
  assert.equal(thought.about.aim, "own");
  // About nothing, it comes over too; and never where the rules don't choose.
  const idle = page({ self, hour: 11 });
  idle.pass(12 * 60);
  assert.equal(idle.link.now()?.by, "hour");
  const kept = page({ self, hour: 11 });
  kept.is.rules = false;
  kept.pass(12 * 60);
  assert.equal(kept.link.now(), null);
});

test("ended, it hears of nothing any more", () => {
  const { about, link, did, pass } = page();
  about.end();
  link.begin({ aim: "play", minutes: 10, act: "none" }, "thought");
  pass(1);
  assert.deepEqual(did, []);
});

// ── Where its eyes rest, and how soon it nods off ────────────────────────────

test("its eyes rest on the side its user is on, or away from them, and on the work where that is", () => {
  assert.equal(regardOf(null, [0.8, 0.2], 1, null), null, "about nothing they rest ahead");
  // On its user: to their side, and up or down as they are.
  assert.deepEqual(regardOf("you", [0.8, 0.6], null, null), [0.55, 0.32]);
  assert.deepEqual(regardOf("you", [-0.8, -0.6], null, null), [-0.55, -0.32]);
  assert.deepEqual(regardOf("you", [0.8, 0.1], null, null), [0.55, 0]);
  // Away: the other side, and a little down, at its own things.
  assert.deepEqual(regardOf("away", [0.8, 0.6], null, null), [-0.55, -0.18]);
  assert.deepEqual(regardOf("away", [-0.8, 0], null, null), [0.55, -0.18]);
  // Straight ahead of it its user is on neither side.
  assert.deepEqual(regardOf("you", [0.1, 0], null, null), [0, 0]);
  // The work: on its side; down, where it sits on it; and ahead where nobody knows.
  assert.deepEqual(regardOf("work", [0.8, 0.6], -1, null), [-0.55, 0.12]);
  assert.deepEqual(regardOf("work", null, 1, null), [0.55, 0.12]);
  assert.deepEqual(regardOf("work", [0.8, 0.6], 0, null), [0, -0.5]);
  assert.equal(regardOf("work", [0.8, 0.6], null, [0.55, 0.12]), null);
  // Every place it gives is one eyes can go to.
  for (const looks of ["you", "away", "work"]) {
    for (const x of [-1, -0.3, 0, 0.3, 1]) {
      for (const y of [-1, 0, 1]) {
        const to = regardOf(looks, [x, y], Math.sign(x), null);
        assert.ok(to === null || (Math.abs(to[0]) <= 0.6 && Math.abs(to[1]) <= 0.5), `${looks} ${x} ${y}`);
      }
    }
  }
});

test("it turns to a side, not after the pointer: one that crosses a little moves nothing", () => {
  let rests = regardOf("you", [0.8, 0], null, null);
  const first = rests;
  // The pointer wanders about on that side, and a little over the middle.
  for (const x of [0.6, 0.3, 0.1, -0.1, -0.3, 0.2, 0.9]) {
    rests = regardOf("you", [x, 0], null, rests);
    assert.equal(rests, first, `the pointer at ${x}`);
  }
  // Well over on the other side: now they turn.
  rests = regardOf("you", [-0.6, 0], null, rests);
  assert.deepEqual(rests, [-0.55, 0]);
  // Where the pointer isn't known (it lies on the mascot), they stay where they were.
  assert.equal(regardOf("you", null, null, rests), rests);
  assert.equal(regardOf("away", null, null, null), null);
});

test("two calm minutes are the most before it nods off, whatever it is about; at rest it is a third of them", () => {
  for (const aim of AIMS) {
    for (const self of [MIDDLE, { favourite: "nod", hour: 9, play: 2, close: 2 }, { favourite: null, hour: null, play: 0, close: 0 }]) {
      const share = dozes(bodyOf(aim, self));
      assert.ok(share > 0 && share <= 1, `${aim}: ${share}`);
      assert.equal(share, aim === "rest" ? 1 / 3 : 1, aim);
    }
  }
  assert.equal(dozes(NO_BODY), 1);
  // Whatever a body may say one day: never later than everybody, and never at once.
  assert.equal(dozes({ ...NO_BODY, sleeps: { doze: 4, nap: 1, up: 1 } }), 1);
  assert.equal(dozes({ ...NO_BODY, sleeps: { doze: Infinity, nap: 1, up: 1 } }), 1);
  assert.equal(dozes({ ...NO_BODY, sleeps: { doze: 0, nap: 1, up: 1 } }), 0.1);
});

// ── A sign waits for room over its head ──────────────────────────────────────

/**
 * A sign is asked for at 0, and looked for every tenth of a second for `seconds`: when it rises (ms), each time it
 * does. `speaks`: from when until when (ms) a word or its bubble stands where it would; `then`: what else happens,
 * at its moment.
 */
function rises(signs, seconds, speaks = [], then = () => {}) {
  const rose = [];
  for (let now = 0; now <= seconds * 1000; now += 100) {
    then(now);
    const taken = speaks.some(([from, until]) => now >= from && now < until);
    const sign = signs.step(now, taken);
    if (sign !== null) rose.push([sign, now]);
  }
  return rose;
}

test("nobody speaks: a sign waits a moment to hear whether somebody will, and rises then, once", () => {
  const signs = new Signs();
  assert.equal(signs.on, false);
  assert.deepEqual(rises(signs, 5), [], "a sign nobody asked for");
  signs.ask("heart", 0);
  assert.equal(signs.on, true);
  const rose = rises(signs, 20);
  assert.equal(rose.length, 1);
  assert.equal(rose[0][0], "heart");
  assert.ok(rose[0][1] >= LISTENS_MS && rose[0][1] <= LISTENS_MS + 100, `after ${rose[0][1]} ms`);
  assert.equal(signs.on, false);
  // Long enough for a word that comes right after a touch, and no longer than a moment.
  assert.ok(LISTENS_MS >= 600 && LISTENS_MS <= 1000);
});

test("a word comes up 300 ms after the joy: the sign waits until it has gone, and rises then", () => {
  // Put on a window: the wish comes true at once, and the two or three words for being put down come a moment later.
  const signs = new Signs();
  signs.ask("window", 0);
  const rose = rises(signs, 20, [[300, 4300]]);
  assert.deepEqual(rose.map(([sign]) => sign), ["window"]);
  const [, at] = rose[0];
  assert.ok(at >= 4300 + CLEAR_MS && at <= 4300 + CLEAR_MS + 100, `the word went at 4300 ms, and the sign rose at ${at}`);
  // Not while the word stood there, in any of its moments.
  for (let now = 300; now < 4300; now += 100) {
    const one = new Signs();
    one.ask("window", 0);
    assert.deepEqual(rises(one, now / 1000, [[300, 4300]]), [], `over the word, ${now} ms in`);
  }
  // A word that was up already, and one that comes just as the sign would have risen: the same.
  for (const from of [-500, 0, LISTENS_MS - 100]) {
    const one = new Signs();
    one.ask("heart", 0);
    const [[, then]] = rises(one, 20, [[from, 3000]]);
    assert.ok(then >= 3000 + CLEAR_MS && then <= 3100 + CLEAR_MS, `a word from ${from} ms: the sign at ${then}`);
  }
  // Two words, one after the other: after the last of them.
  const two = new Signs();
  two.ask("spark", 0);
  assert.deepEqual(rises(two, 20, [[300, 2000], [2100, 5000]]), [["spark", 5000 + CLEAR_MS]]);
});

test("the latest one wins: what waited before it is forgotten", () => {
  const signs = new Signs();
  signs.ask("heart", 0);
  const rose = rises(signs, 20, [[300, 3000]], (now) => {
    if (now === 1500) signs.ask("window", now);
  });
  assert.deepEqual(rose, [["window", 3000 + CLEAR_MS]]);
  // With nobody speaking the new one listens for its own moment.
  const quick = new Signs();
  quick.ask("heart", 0);
  assert.deepEqual(rises(quick, 20, [], (now) => {
    if (now === 400) quick.ask("note", now);
  }), [["note", 400 + LISTENS_MS]]);
});

test("a sign that finds no room for fifteen seconds is let go of: what it was for is over", () => {
  // Its bubble is open, and stays open.
  const signs = new Signs();
  signs.ask("heart", 0);
  assert.deepEqual(rises(signs, 60, [[200, 40_000]]), []);
  assert.equal(signs.on, false);
  assert.deepEqual(rises(signs, 5), [], "it comes after all, long after");
  // A word of a few seconds is waited for; one that ends just before the fifteen seconds are over, too.
  const late = new Signs();
  late.ask("moon", 0);
  assert.equal(rises(late, 30, [[200, SIGN_WAITS_MS - 1000]]).length, 1);
  const over = new Signs();
  over.ask("moon", 0);
  assert.equal(rises(over, 30, [[200, SIGN_WAITS_MS + 100]]).length, 0);
  assert.ok(SIGN_WAITS_MS >= 10_000 && SIGN_WAITS_MS <= 20_000);
});

test("a request, danger or sleep lets go of it at once: nothing rises afterwards", () => {
  for (const at of [0, 300, 2000]) {
    const signs = new Signs();
    signs.ask("eye", 0);
    assert.deepEqual(rises(signs, 30, [[300, 2500]], (now) => {
      if (now === at) signs.drop();
    }), [], `dropped at ${at} ms`);
    assert.equal(signs.on, false);
  }
});

test("the page keeps a sign from what it says: it waits for its bubble, a word, and one it has asked for", () => {
  const main = readFileSync(new URL("../src/buddy/main.ts", import.meta.url), "utf8");
  // Room over its head: not while its bubble or a word is up, nor while a word it asked for may still come.
  const room = /const signRoom = \(\) => ([^;]+);/.exec(main)?.[1] ?? "";
  for (const needs of ["!talks", "!wordComes()", "!shows", "!scene", "!thrown", "!carried"]) assert.ok(room.includes(needs), `room without ${needs}`);
  // It has asked for a word (a hand was on it): until it hears that it keeps that to itself, one may come.
  assert.match(main, /spokeAt = wordAt = performance\.now\(\);/);
  assert.match(main, /if \(said === false\) spokeAt = wordAt = -Infinity;/);
  // Every sign goes through the one that waits: a thought's, and what came true.
  assert.equal(main.split("owl.sign(").length - 1, 1, "a sign that asks nobody");
  assert.match(main, /signWaits\.ask\(sign, performance\.now\(\)\);/);
  assert.match(main, /sign: signs,/);
  // A request, what went wrong and sleep let go of it at once; so does all else that keeps a sign from being shown.
  const calls = main.slice(main.indexOf("if (calls(mood)) {"), main.indexOf("if (calls(mood)) {") + 120);
  assert.ok(calls.includes("signWaits.drop();"), calls);
  const sleeps = main.slice(main.indexOf('owl.setMood("sleeping");'), main.indexOf("dreamsSoon();", main.indexOf('owl.setMood("sleeping");')));
  assert.ok(sleeps.includes("signWaits.drop();"), "asleep, a sign still waits");
  assert.match(main, /if \(!maySign\(\)\) signWaits\.drop\(\);/);
  // Its bubble opens over a sign that stands there: the sign goes, and comes back when there is room again.
  assert.match(main, /const cut = now && !asleep \? owl\.showing : null;\s+if \(now\) owl\.unsign\(\);/);
  assert.match(main, /if \(cut !== null\) signs\(cut\);/);
  // Nobody looks while nothing waits.
  assert.match(main, /signLooks \?\?= window\.setInterval\(signRises, SIGN_LOOKS_MS\);/);
  assert.match(main, /window\.clearInterval\(signLooks\);\s+signLooks = null;/);
});

// ── The page ─────────────────────────────────────────────────────────────────

test("the page lets nothing of this past what always came first", () => {
  const main = readFileSync(new URL("../src/buddy/main.ts", import.meta.url), "utf8");
  // It is free only where a stroll may set out too, and never beside a request, a hand, its bubble or somebody's typing.
  const free = /free: \(\) =>\s*([^,]+(?:,|\n)[^\n]*)/.exec(main)?.[0] ?? "";
  for (const needs of ["!asleep", "!gone", "!napping", "!talks", "!carried", "!down", "!dragging", "!thrown", "!scene", "!typing", "!owl.quiet", "!owl.saying", "!shows"]) {
    assert.ok(free.includes(needs), `free without ${needs}`);
  }
  assert.ok(/moodNow\(\) === "idle"/.test(free), "free while something else is its business");
  // The rules choose only where it may move about, and what waits for its user ends whatever it was in the middle of.
  assert.match(main, /rules: \(\) => roam !== "still" && !still\(\) && !napping,/);
  assert.match(main, /if \(calls\(mood\)\) \{\s+about\?\.interrupted\(\);/);
  // Two calm minutes stay the most: the page asks `dozes`, which never gives more than all of them.
  assert.match(main, /const dozeMs = \(\) => DOZE_MS \* dozes\(aimBody\(\)\);/);
  assert.match(main, /const DOZE_MS = 120_000;/);
  // A sign of its own never stands over a request, over one that sleeps, or in a quiet hour; and never over its bubble.
  const sign = /const maySign = \(\) => ([^;]+);/.exec(main)?.[1] ?? "";
  for (const needs of ["!asleep", "!gone", "!calls(islandMood)", "!owl.quiet"]) assert.ok(sign.includes(needs), `a sign without ${needs}`);
  assert.match(main, /if \(now\) owl\.unsign\(\);/);
  // It sets out for what it is about like for any stroll: through the one question to Rust, and by the one rule for when.
  assert.equal(main.split("Bridge.buddyStroll(").length - 1, 4, "a stroll, whether to wake, a way to where it is about to be, and a look where that lies");
  assert.match(main, /if \(stroll \|\| !maySetOut\(performance\.now\(\), work\)\) return then\(false\);/);
  // Where it lives is its user's to say: nothing here travels there, or keeps a place.
  const mine = main.slice(main.indexOf("// ── What it is about"), main.indexOf("// ── Pointer: look, poke, drag, open"));
  for (const never of ["buddyTravel", "buddyGoHome", "buddyHide", "talkToggle", "buddyOpenIsland", "Sound.", "innerHTML"]) assert.ok(!mine.includes(never), never);
});
