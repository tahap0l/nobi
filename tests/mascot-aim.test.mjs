// What the mascot is about (src/baykus/aim.ts), and that it is the same in every window (src/baykus/aim-link.ts): the
// rules choose by how it is and never beyond what its user allows, what each aim does to the body is something every
// mascot can do, and what is kept is a few words and numbers that nobody's window believes blindly.

import { test } from "node:test";
import assert from "node:assert/strict";

const { ACTS, AIMS, MIDDLE, MINUTES, SIGNS, SIGN_OF, bodyOf, choose, firstOf, isSelf, lastOf, mayAct, mayAim } = await import("../src/baykus/aim.ts");
const { BY, isAimNow, linkAims } = await import("../src/baykus/aim-link.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Temper, dayOf } = await import("../src/baykus/temper.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
const T0 = new Date(2026, 11, 28, 11, 0, 0).getTime();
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

/** How things stand for one whose temper felt `felt` (what, seconds ago) at `hour`, and `more` of what `choose` looks at. */
function sees(hour = 11, felt = [], more = {}) {
  const now = new Date(2026, 11, 28, Math.floor(hour), Math.round(60 * (hour % 1)), 0).getTime();
  // It is as it is at that hour, before anything else has happened.
  const temper = new Temper(now - Math.max(60, 10 + Math.max(0, ...felt.map(([, ago]) => ago))) * S, hour);
  for (const [what, ago, much = 1] of felt) temper.feel(what, much, now - ago * S, hour);
  return { now, hour, day: 0, reading: temper.read(now, hour), works: false, roam: "near", last: [], self: MIDDLE, ...more };
}

test("the lists are what both halves agreed on", () => {
  assert.deepEqual([...AIMS], ["company", "watch", "explore", "play", "rest", "own"]);
  assert.deepEqual([...ACTS], ["none", "look", "nod", "yawn", "stretch", "wave", "hop", "wiggle", "shrug", "sigh", "trick"]);
  assert.deepEqual(Object.keys(MINUTES).sort(), [...AIMS].sort());
  for (const [least, most] of Object.values(MINUTES)) assert.ok(least >= 5 && most <= 60 && least < most, `${least} to ${most}`);
  // Each aim has a sign of its own.
  assert.equal(new Set(AIMS.map((aim) => SIGN_OF[aim])).size, AIMS.length);
  for (const aim of AIMS) assert.ok(SIGNS.includes(SIGN_OF[aim]), aim);
  assert.ok(isSelf(MIDDLE) && isSelf({ favourite: "nod", hour: 16.5, play: 2, close: 0 }));
  for (const not of [null, {}, { ...MIDDLE, play: 3 }, { ...MIDDLE, close: -1 }, { ...MIDDLE, hour: 24 }, { ...MIDDLE, favourite: "x".repeat(40) }, { ...MIDDLE, favourite: "" }]) {
    assert.ok(!isSelf(not), JSON.stringify(not));
  }
});

test("what may not be is never chosen, nor offered", () => {
  const calm = sees();
  assert.equal(calm.reading.mood, "calm");
  assert.deepEqual(AIMS.filter((aim) => mayAim(aim, calm)), ["company", "explore", "rest", "own"], "nobody works, and nobody has been kind just now");
  assert.ok(mayAim("watch", { ...calm, works: true }));
  const stroked = sees(11, [["stroke", 30]]);
  assert.ok(mayAim("play", stroked), "a game is played with somebody");
  assert.ok(!mayAim("play", { ...stroked, self: { ...MIDDLE, play: 0 } }), "one that has become staid doesn't");
  // Where it is to keep to its place, nothing sends it about.
  for (const aim of ["explore", "play"]) assert.ok(!mayAim(aim, { ...stroked, roam: "still" }), aim);
  // Thrown a moment ago, it is in no mood for either, however kind the hand is now.
  const thrown = sees(11, [["throw", 200, 1.2], ["stroke", 20]]);
  for (const aim of ["explore", "play"]) assert.ok(!mayAim(aim, thrown), `${aim} after a throw`);
  // Worn out, and at night.
  const late = sees(2);
  assert.equal(late.reading.mood, "sleepy");
  for (const aim of ["explore", "play"]) assert.ok(!mayAim(aim, late), `${aim} at night`);
  // An owl is up at two in the morning.
  assert.ok(mayAim("explore", { ...sees(2), day: dayOf("owl"), reading: { ...calm.reading } }));
  for (const all of [calm, stroked, thrown, late]) for (const aim of ["company", "rest", "own"]) assert.ok(mayAim(aim, all), aim);
});

test("the rules choose by how it is: the same for the same numbers, and never what may not be", () => {
  const cases = [sees(), sees(11, [["stroke", 30]]), sees(2), sees(11, [["throw", 60, 1.2]]), sees(11, [], { works: true }), sees(15, [["tickle", 20]], { roam: "far" })];
  for (const [i, how] of cases.entries()) {
    const [one, other] = [seeded(40 + i), seeded(40 + i)];
    for (let n = 0; n < 200; n++) {
      const chosen = choose(how, one);
      assert.deepEqual(chosen, choose(how, other), "the same for the same seed");
      assert.ok(mayAim(chosen.aim, how), `${chosen.aim} may not be (${how.reading.mood})`);
      const [least, most] = MINUTES[chosen.aim];
      assert.ok(Number.isInteger(chosen.minutes) && chosen.minutes >= Math.min(least, 10) && chosen.minutes <= most, `${chosen.aim} for ${chosen.minutes} min`);
      assert.equal(chosen.act, "none", "the rules leave the first act to the aim");
    }
  }
  const of = (how, n = 400) => {
    const rnd = seeded(9);
    const count = Object.fromEntries(AIMS.map((aim) => [aim, 0]));
    for (let i = 0; i < n; i++) count[choose(how, rnd).aim]++;
    return count;
  };
  const calm = of(sees());
  assert.ok(calm.company > calm.own && calm.own > 0 && calm.explore > 0 && calm.play === 0 && calm.watch === 0, JSON.stringify(calm));
  const night = of(sees(2));
  assert.ok(night.rest > night.company && night.rest + night.company === 400, JSON.stringify(night));
  // While there is work to look at it looks on about half the time, unless it keeps its distance.
  const work = of(sees(11, [], { works: true }));
  assert.ok(work.watch > 140 && work.watch < 260, JSON.stringify(work));
  assert.equal(of(sees(11, [], { works: true, self: { ...MIDDLE, close: 0 } })).watch, 0);
  // Tickled at a fresh hour it feels like playing; one that has become playful more often.
  const tickled = sees(10, [["tickle", 20]]);
  assert.equal(tickled.reading.mood, "playful");
  const [plays, more] = [of(tickled).play, of({ ...tickled, self: { ...MIDDLE, play: 2 } }).play];
  assert.ok(plays > 80 && more > plays, `${plays}, and ${more} for a playful one`);
  // Nobody has been there for half an hour: it rests, and doesn't wait at the door.
  const alone = sees(11);
  alone.reading = { ...alone.reading, mood: "lonely" };
  const lonely = of(alone);
  assert.ok(lonely.rest > lonely.company && lonely.explore === 0 && lonely.play === 0, JSON.stringify(lonely));
  // Its user is busy with the agents, and has had no hand for it since they began: it looks on all the same, half the time.
  const busy = of({ ...alone, works: true });
  assert.ok(busy.watch > 140 && busy.watch < 260 && busy.rest > busy.company && busy.explore === 0 && busy.play === 0, JSON.stringify(busy));
  assert.equal(of({ ...alone, works: true, self: { ...MIDDLE, close: 0 } }).watch, 0);
});

test("out of sorts it keeps to itself for ten minutes, and holds nothing against anybody after that", () => {
  const thrown = sees(11, [["throw", 60, 1.2]]);
  assert.equal(thrown.reading.mood, "sulky");
  const rnd = seeded(3);
  for (let n = 0; n < 100; n++) {
    const chosen = choose(thrown, rnd);
    assert.ok(chosen.aim === "own" || chosen.aim === "rest", chosen.aim);
    assert.equal(chosen.minutes, 10);
  }
  // Ten minutes later it is as it was.
  const after = sees(11, [["throw", 700, 1.2]]);
  assert.notEqual(after.reading.mood, "sulky");
  assert.ok(Array.from({ length: 100 }, () => choose(after, rnd).aim).includes("company"));
});

test("never the same three times running, and a look around or a game not again within forty minutes", () => {
  const rnd = seeded(5);
  const how = sees(11, [["tickle", 20]], { roam: "far" });
  for (const twice of AIMS) {
    const last = [{ aim: twice, from: how.now - 70 * MIN }, { aim: twice, from: how.now - 30 * MIN }];
    // For a look around and a game the forty minutes hold as well.
    for (let n = 0; n < 200; n++) assert.notEqual(choose({ ...how, works: true, last }, rnd).aim, twice, `${twice} a third time`);
  }
  for (const aim of ["play", "explore"]) {
    const last = [{ aim, from: how.now - 39 * MIN }, { aim: "company", from: how.now - 20 * MIN }];
    for (let n = 0; n < 200; n++) assert.notEqual(choose({ ...how, last }, rnd).aim, aim, `${aim} again so soon`);
    const long = [{ aim, from: how.now - 41 * MIN }, { aim: "company", from: how.now - 20 * MIN }];
    assert.ok(Array.from({ length: 300 }, () => choose({ ...how, last: long }, rnd).aim).includes(aim), `${aim} after forty minutes`);
  }
  // Even where only one thing is left to be about, it is about something.
  const worn = sees(2, [], { last: [{ aim: "rest", from: 0 }, { aim: "rest", from: 1 }] });
  assert.equal(choose(worn, rnd).aim, "company");
});

test("eight hours of a day: it is about several things, each for a while, and never thrown into a game", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const rnd = seeded(seed);
    let now = new Date(2026, 11, 28, 9, 0, 0).getTime();
    const end = now + 8 * 3600 * S;
    const hour = () => new Date(now).getHours() + new Date(now).getMinutes() / 60;
    const temper = new Temper(now, hour());
    const past = [];
    let [changes, until, works, thrownAt] = [0, 0, false, -Infinity];
    while (now < end) {
      // A minute of an ordinary day: a hand now and then, a throw seldom, agents at work in spells.
      const dice = rnd();
      if (dice < 0.04) temper.feel("stroke", 1, now, hour());
      else if (dice < 0.05) temper.feel("tickle", 1, now, hour());
      else if (dice < 0.055) (temper.feel("throw", 1.2, now, hour()), (thrownAt = now));
      else if (dice < 0.075) temper.feel("near", 0.5, now, hour());
      if (rnd() < 0.03) works = !works;
      if (now >= until) {
        const how = { now, hour: hour(), day: 0, reading: temper.read(now, hour()), works, roam: "far", last: past.slice(-6), self: MIDDLE };
        const chosen = choose(how, rnd);
        assert.ok(mayAim(chosen.aim, how));
        assert.ok(!(chosen.aim === "play" && now - thrownAt < 4 * MIN), "no game right after a throw");
        const [a, b] = past.slice(-2);
        assert.ok(!(a && b && a.aim === b.aim && b.aim === chosen.aim), `${chosen.aim} three times running`);
        if (past.length && past[past.length - 1].aim !== chosen.aim) changes++;
        past.push({ aim: chosen.aim, from: now });
        until = now + chosen.minutes * MIN;
      }
      now += MIN;
    }
    assert.ok(changes >= 4 && changes <= 20, `seed ${seed}: it changed what it is about ${changes} times`);
    assert.ok(new Set(past.map(({ aim }) => aim)).size >= 3, `seed ${seed}: ${[...new Set(past.map(({ aim }) => aim))]}`);
  }
});

test("what an aim does to the body is something every one of the thirty can do, and nothing is ever less than nothing", () => {
  const owl = new OwlEngine(7);
  for (const theme of THEMES) {
    owl.setSkin(theme);
    const { number, numbers, own, small, tiny } = owl.repertoire;
    const known = new Set([number, ...numbers, ...own, ...small, ...tiny, "own", "trick"]);
    // A tail is flicked by those who have one: the rest of the tiny things everybody has.
    assert.ok(own.length > 0, `${theme} has nothing of its own`);
    for (const act of ACTS.filter((act) => act !== "none" && act !== "look")) assert.ok(known.has(act), `${theme} can't ${act}`);
    for (const aim of AIMS) {
      for (const self of [MIDDLE, { favourite: small[0], hour: 16, play: 2, close: 2 }, { favourite: own[0], hour: null, play: 0, close: 0 }]) {
        const { tilt, lean, sleeps, first, last } = bodyOf(aim, self);
        for (const beat of [...first, ...last]) if ("act" in beat) assert.ok(known.has(beat.act), `${theme}, ${aim}: ${beat.act}`);
        for (const [name, times] of Object.entries(lean.small)) {
          assert.ok(known.has(name), `${theme}, ${aim}: ${name}`);
          assert.ok(times >= 0 && Number.isFinite(times), `${aim}: ${name} × ${times}`);
        }
        for (const times of Object.values(tilt.outings)) assert.ok(times >= 0 && Number.isFinite(times), `${aim}: an outing × ${times}`);
        for (const times of [tilt.wait, lean.rests, sleeps.doze]) assert.ok(times > 0, `${aim}: × ${times}`);
        for (const times of [lean.sleepy, lean.lively, sleeps.nap, sleeps.up]) assert.ok(times > 0 && Number.isFinite(times), `${aim}: × ${times}`);
        assert.ok(lean.shy >= 0 && lean.shy <= 1 && Math.abs(lean.keen) <= 0.5);
        // After two calm minutes it sleeps, whatever it is about: an aim only has it nod off sooner.
        assert.ok(sleeps.doze <= 1, `${aim}: it stays up ${sleeps.doze} times as long`);
        // How it carries itself stays within what a face can do, and its eyes rest on something there is.
        assert.ok(lean.lids > 0.6 && lean.lids <= 1 && Math.abs(lean.head) <= 2.5 && Math.abs(lean.ears) <= 0.5, `${aim}: ${lean.lids}, ${lean.head}, ${lean.ears}`);
        assert.ok([null, "you", "work", "away"].includes(lean.looks), `${aim} looks at ${lean.looks}`);
        if (self.favourite) assert.equal(lean.small[self.favourite], 3 * (bodyOf(aim).lean.small[self.favourite] ?? 1), "its favourite comes three times as often");
      }
    }
  }
  // One that keeps its distance stays where it lives, one that is close goes all the way.
  assert.deepEqual([0, 1, 2].map((close) => bodyOf("company", { ...MIDDLE, close }).tilt.to), [null, "halfway", "you"]);
  assert.ok(bodyOf("play", { ...MIDDLE, play: 2 }).lean.lively > bodyOf("play").lean.lively);
  // What it rests in, and where it looks on, it doesn't set out again and does no number.
  for (const aim of ["rest", "watch"]) assert.deepEqual([bodyOf(aim).tilt.wait, bodyOf(aim).lean.rests], [Infinity, Infinity], aim);
  // Each of them can be told from the others by where it is, where its eyes rest or how it carries itself.
  const seen = AIMS.map((aim) => {
    const { tilt, lean, sleeps } = bodyOf(aim);
    return JSON.stringify([tilt.to, lean.looks, lean.lids < 1, Math.sign(lean.head), sleeps.doze < 1]);
  });
  assert.equal(new Set(seen).size, AIMS.length, seen.join(" "));
  // Resting it is low and heavy-lidded and nods off sooner; looking on and at play its head is up and its ears are pricked.
  const [rest, watch, play, own] = ["rest", "watch", "play", "own"].map((aim) => bodyOf(aim));
  assert.ok(rest.lean.lids < 0.85 && rest.lean.head > 1 && rest.lean.ears < 0 && rest.sleeps.doze < 0.5 && rest.sleeps.nap > 1.5);
  for (const up of [watch, play]) assert.ok(up.lean.head < -0.5 && up.lean.ears > 0.2 && up.lean.lids === 1);
  assert.deepEqual([watch.lean.looks, play.lean.looks, own.lean.looks, rest.lean.looks, bodyOf("explore").lean.looks, bodyOf("company").lean.looks], ["work", "you", "away", null, null, "you"]);
  // In a game it comes over and is off again; beside its user it only comes.
  assert.deepEqual([play.tilt.to, bodyOf("company", { ...MIDDLE, close: 2 }).tilt.to], ["about", "you"]);
});

test("it begins with an act and ends with one; where it is to be calm it only looks", () => {
  const chosen = (aim, act = "none") => ({ aim, minutes: 20, act });
  for (const aim of AIMS) {
    assert.ok(firstOf(chosen(aim), MIDDLE, "near").length > 0, `${aim} begins with nothing`);
    for (const beat of [...firstOf(chosen(aim), MIDDLE, "still"), ...lastOf(aim, MIDDLE, "still")]) assert.ok("look" in beat, `${aim}: ${JSON.stringify(beat)} where it keeps to its place`);
  }
  assert.deepEqual(firstOf(chosen("company"), MIDDLE, "near"), [{ look: "you" }, { act: "nod" }]);
  assert.deepEqual(firstOf(chosen("watch"), MIDDLE, "far"), [{ look: "work" }, { go: "work" }]);
  assert.deepEqual(lastOf("watch", MIDDLE, "far"), [{ act: "stretch" }, { go: "home" }]);
  // The small thing somebody chose stands in place of the aim's own.
  assert.deepEqual(firstOf(chosen("company", "wave"), MIDDLE, "near"), [{ look: "you" }, { act: "wave" }]);
  assert.deepEqual(firstOf(chosen("play", "trick"), MIDDLE, "near"), [{ act: "trick" }]);
  assert.deepEqual(firstOf(chosen("own", "look"), MIDDLE, "near"), [{ look: "away" }, { look: "you" }]);
  assert.deepEqual(firstOf(chosen("watch", "sigh"), MIDDLE, "far"), [{ look: "work" }, { go: "work" }, { act: "sigh" }]);
  // Nothing hops about before a nap, or where it is to be calm.
  assert.deepEqual(firstOf(chosen("rest", "hop"), MIDDLE, "near"), [{ go: "home" }, { act: "yawn" }]);
  for (const act of ["hop", "wiggle", "trick"]) {
    assert.ok(mayAct(act, "play", "near") && !mayAct(act, "play", "still") && !mayAct(act, "rest", "far") && !mayAct(act, "own", "far"), act);
  }
});

// ── The same in every window ─────────────────────────────────────────────────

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
    return linkAims(store, (changed) => hear.push((mine = changed)), () => now);
  };
  return { open, kept, pass: (ms) => (now += ms) };
}

test("two windows have one aim: what a thought begins in the one, the other begins", () => {
  const { open, kept, pass } = windows();
  const [desk, island] = [open(), open()];
  assert.equal(desk.now(), null);
  const heard = [];
  const off = desk.watch((now) => heard.push(now ? `${now.aim} by ${now.by}` : "nothing"));
  island.begin({ aim: "watch", minutes: 25, act: "look" }, "thought");
  assert.deepEqual(heard, ["watch by thought"]);
  const now = desk.now();
  assert.deepEqual([now.aim, now.minutes, now.act, now.by, now.until - now.from], ["watch", 25, "look", "thought", 25 * MIN]);
  assert.ok(isAimNow(now) && now.n > 0);
  // The desktop's rules choose the next one, and the island hears of it.
  pass(10 * MIN);
  desk.begin({ aim: "company", minutes: 30, act: "none" }, "rules");
  assert.deepEqual([island.now().aim, island.now().by], ["company", "rules"]);
  assert.ok(island.now().n > now.n, "each has a number of its own");
  assert.deepEqual(heard, ["watch by thought", "company by rules"]);
  assert.deepEqual(island.past(), [{ aim: "watch", from: T0 }, { aim: "company", from: T0 + 10 * MIN }]);
  // It runs out: there is nothing it is about, and whoever watches hears so, once.
  pass(31 * MIN);
  assert.equal(island.now(), null);
  desk.refresh();
  desk.refresh();
  assert.deepEqual(heard, ["watch by thought", "company by rules", "nothing"]);
  off();
  island.begin({ aim: "rest", minutes: 20, act: "none" }, "rules");
  assert.equal(heard.length, 3, "nobody watches any more");
  // A window that opens later finds it as it is.
  assert.equal(open().now().aim, "rest");
  assert.deepEqual([...kept.keys()].sort(), ["nobi.aim", "nobi.aims"], "two small records, and no word of anybody's");
  assert.ok(!/[A-Z]{2}|\s/.test(kept.get("nobi.aim")), kept.get("nobi.aim"));
});

test("what somebody begins is an aim for a while, or nothing at all", () => {
  const { open } = windows();
  const one = open();
  for (const not of [{ aim: "sulk", minutes: 20, act: "none" }, { aim: "play", minutes: NaN, act: "none" }, { aim: "play", act: "none" }, null, { minutes: 5 }]) {
    one.begin(not, "thought");
    assert.equal(one.now(), null, JSON.stringify(not));
  }
  one.begin({ aim: "play", minutes: 8, act: "none" }, "nobody");
  assert.equal(one.now(), null, "and somebody has to have chosen it");
  for (const by of BY) {
    one.begin({ aim: "own", minutes: 15, act: "none" }, by);
    assert.equal(one.now().by, by);
  }
  // No longer than an hour and a half, no shorter than a minute, and an act nobody knows is none.
  one.begin({ aim: "explore", minutes: 100_000, act: "somersault" }, "thought");
  assert.deepEqual([one.now().minutes, one.now().act], [90, "none"]);
  one.begin({ aim: "explore", minutes: -3, act: "wave" }, "thought");
  assert.deepEqual([one.now().minutes, one.now().act], [1, "wave"]);
});

test("what it was about is kept for a day, and no more of it than anybody asks for", () => {
  const { open, pass } = windows();
  const one = open();
  for (let n = 0; n < 60; n++) {
    one.begin({ aim: AIMS[n % AIMS.length], minutes: 10, act: "none" }, "rules");
    pass(10 * MIN);
  }
  const past = one.past();
  assert.equal(past.length, 48);
  assert.equal(past[past.length - 1].aim, AIMS[59 % AIMS.length], "the one that began last at the end");
  assert.ok(past.every((was, i) => i === 0 || was.from > past[i - 1].from), "the oldest first");
  pass(20 * 3600 * S);
  assert.ok(open().past().length < 30, "what is older than a day is gone");
  pass(5 * 3600 * S);
  assert.deepEqual(one.past(), []);
});

test("what it has become is the same in every window, and what is no self is not believed", () => {
  const { open, kept } = windows();
  const [desk, island] = [open(), open()];
  assert.deepEqual(desk.self(), MIDDLE);
  island.become({ favourite: "nod", hour: 16.25, play: 2, close: 0 });
  assert.deepEqual(desk.self(), { favourite: "nod", hour: 16.25, play: 2, close: 0 });
  island.become({ favourite: "nod", hour: 30, play: 2, close: 0 });
  island.become({ play: 9 });
  assert.equal(desk.self().hour, 16.25);
  kept.set("nobi.self", '{"favourite":"nod","hour":3,"play":7,"close":1}');
  assert.deepEqual(desk.self(), MIDDLE, "a file somebody wrote in says no more than a window could");
  kept.set("nobi.aim", '{"v":1,"aim":"play","minutes":99999,"act":"none","from":0,"until":9e15,"by":"thought","n":9}');
  assert.equal(open().now(), null, "nothing holds for ever");
  kept.set("nobi.aim", "{not json");
  kept.set("nobi.aims", '[{"aim":"sulk","from":1},{"aim":"rest"},7]');
  const late = open();
  assert.deepEqual([late.now(), late.past()], [null, []]);
});

test("something came true: every mascot that is drawn is glad, once, and not about what is long over", () => {
  const kept = new Map();
  let now = T0;
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
  // Neither hears the other: no event passes between them.
  const [island, desk] = [linkAims(store, undefined, () => now), linkAims(store, undefined, () => now)];
  const seen = [];
  desk.onJoy = (sign) => seen.push(sign);
  island.rejoice("window");
  now += 1100;
  desk.refresh();
  desk.refresh();
  assert.deepEqual(seen, ["window"]);
  island.rejoice("a letter");
  island.rejoice(7);
  now += 1100;
  desk.refresh();
  assert.deepEqual(seen, ["window"], "what is no sign is nothing");
  island.rejoice("heart");
  now += 6 * S;
  desk.refresh();
  assert.deepEqual(seen, ["window"], "one that is long over is not begun");
  // A window that opens afterwards is not glad about what was.
  const late = linkAims(store, undefined, () => now);
  late.onJoy = (sign) => seen.push(`late ${sign}`);
  now += 1100;
  late.refresh();
  assert.deepEqual(seen, ["window"]);
  for (const sign of SIGNS) desk.rejoice(sign);
  assert.deepEqual(seen.slice(1), [...SIGNS], "and the window that says so is glad itself");
});

test("without a storage, or with one that refuses, it is this window's alone and nothing breaks", () => {
  for (const store of [null, { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } }]) {
    const alone = linkAims(store, undefined, () => T0);
    alone.begin({ aim: "own", minutes: 15, act: "none" }, "rules");
    alone.begin({ aim: "rest", minutes: 30, act: "none" }, "hand");
    assert.deepEqual([alone.now().aim, alone.now().by], ["rest", "hand"]);
    assert.deepEqual(alone.past().map(({ aim }) => aim), ["own", "rest"]);
    alone.become({ ...MIDDLE, close: 2 });
    assert.equal(alone.self().close, 2);
    alone.rejoice("moon");
  }
});
