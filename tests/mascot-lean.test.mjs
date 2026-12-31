// How the mascot stands there for what it is about (`OwlEngine.leans`, `OwlEngine.regard`, `Lean` in aim.ts): heavy
// lids and a hanging head before a nap, its head up and its ears pricked where it looks on, its eyes resting on
// whoever it keeps company. Somebody who knows nothing of it is to see which of the six it is. Where it is to be
// calm, and while something else is its business, nothing of that shows; and one that has let go of what it was
// about stands as it did.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Room, tall } from "./room.mjs";

const { AIMS, bodyOf, RESTS_LEAST } = await import("../src/baykus/aim.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { smallThings } = await import("../src/baykus/quirks.ts");
const { EVERYONE, OWN } = await import("../src/baykus/tricks.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
const T0 = Date.UTC(2026, 11, 26, 11, 0, 0);
const MOODS = ["working", "thinking", "approval", "danger", "question", "error", "finished", "listening", "sleeping"];

/** A mascot of 96 that stands there and does nothing of its own, so that how it stands can be read. */
function stands(theme = "owl", { still = false, mood = "idle" } = {}) {
  const engine = new OwlEngine(5);
  engine.reducedMotion = still;
  engine.ambient = false;
  engine.setSkin(theme);
  engine.setMood(mood);
  engine.draw(new Room(), 96, tall(96));
  const step = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) engine.update(1 / 60);
  };
  /** How far open its eyes are, how far its head hangs, and how far up its ears are. */
  const posture = () => {
    engine.draw(new Room(), 96, tall(96));
    const { open, headDy, up, down } = engine.stage;
    return { lids: open, head: headDy, ears: up - down };
  };
  return { engine, step, posture };
}

/** How it stands once `aim` has had its say for a while; null: about nothing. */
function settled(aim, theme, how) {
  const { engine, step, posture } = stands(theme, how);
  if (aim !== null) engine.leans(bodyOf(aim).lean);
  step(4);
  return posture();
}

/** A mascot of 96 on the desktop that lives, minds what goes on, and has a clock of its own. */
function alive(seed, { theme = "owl", aware = true, rests = 30 } = {}) {
  const engine = new OwlEngine(seed);
  const clock = { now: T0 };
  engine.reducedMotion = false;
  engine.setSkin(theme);
  engine.setRests(rests);
  engine.hour = () => 11;
  engine.clock = () => clock.now;
  engine.aware = aware;
  if (aware) engine.temper = new Temper(T0, 11);
  engine.draw(new Room(), 96, tall(96));
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock.now += 1000 / 60;
      each?.(i / 60);
    }
  };
  /** Where its eyes are just now, from the middle of its face. */
  const eyes = () => {
    engine.draw(new Room(), 96, tall(96));
    return [engine.stage.gazeX, engine.stage.gazeY];
  };
  return { engine, step, eyes, clock };
}

const near = (a, b, what) => {
  for (const part of ["lids", "head", "ears"]) assert.ok(Math.abs(a[part] - b[part]) < 1e-3, `${what}: ${part} ${a[part].toFixed(3)}, and ${b[part].toFixed(3)} without`);
};

test("each of the six stands another way, and one that is about nothing as it always did", () => {
  const plain = settled(null);
  assert.deepEqual([plain.lids, plain.head, plain.ears].map((v) => Math.round(v * 1000)), [1000, 0, 0]);
  const how = Object.fromEntries(AIMS.map((aim) => [aim, settled(aim)]));

  // Before a nap its lids are heavy, its head hangs and its ears are down: more than anybody else's.
  assert.ok(how.rest.lids < 0.8 && how.rest.head > 1.5 && how.rest.ears < -0.2, JSON.stringify(how.rest));
  for (const aim of AIMS) if (aim !== "rest") assert.ok(how[aim].lids > how.rest.lids + 0.15 && how[aim].head < how.rest.head - 1, `${aim} looks as sleepy as one that rests`);
  // Where it looks on, and in a game, it holds its head up and pricks its ears; and its eyes are wide open.
  for (const aim of ["watch", "play", "explore"]) assert.ok(how[aim].head < -0.5 && how[aim].ears > 0.15 && how[aim].lids === 1, `${aim}: ${JSON.stringify(how[aim])}`);
  assert.ok(how.play.ears > how.watch.ears && how.watch.ears > how.explore.ears, "the ears of a game, of looking on, and of a look around");
  // Keeping to itself it looks down a little; beside its user it stands as ever, with an ear for them.
  assert.ok(how.own.lids < 1 && how.own.lids > 0.85 && how.own.head > 0.4 && how.own.ears < 0, JSON.stringify(how.own));
  assert.ok(how.company.lids === 1 && how.company.head === 0 && how.company.ears > 0.05, JSON.stringify(how.company));

  // No two of them could be taken for each other: by their lids, their head or their ears, or by where their eyes rest.
  for (const a of AIMS) {
    for (const b of AIMS) {
      if (a >= b) continue;
      const apart = Math.abs(how[a].lids - how[b].lids) >= 0.05 || Math.abs(how[a].head - how[b].head) >= 0.35 || Math.abs(how[a].ears - how[b].ears) >= 0.09;
      assert.ok(apart || bodyOf(a).lean.looks !== bodyOf(b).lean.looks, `${a} and ${b} stand alike`);
      assert.ok(apart, `${a} and ${b} differ only in where they look`);
    }
  }
});

test("every one of the thirty stands so", () => {
  for (const theme of THEMES) {
    const [plain, rest, watch] = [null, "rest", "watch"].map((aim) => settled(aim, theme));
    assert.ok(rest.lids < plain.lids - 0.2 && rest.head > plain.head + 1.5, `${theme} at rest: ${JSON.stringify(rest)}`);
    assert.ok(watch.head < plain.head - 0.8 && watch.ears > plain.ears + 0.25, `${theme} looking on: ${JSON.stringify(watch)}`);
  }
});

test("how it stands stays within what a mascot can do", () => {
  for (const aim of AIMS) {
    const { lids, head, ears, keen, shy } = bodyOf(aim).lean;
    // Eyes that are less than two thirds open are a sleeper's; a head moves by no more than a blink's worth.
    assert.ok(lids > 0.66 && lids <= 1 && Math.abs(head) <= 2.5 && Math.abs(ears) <= 0.5, aim);
    assert.ok(keen >= 0 && keen <= 0.5 && shy >= 0 && shy <= 1, aim);
  }
});

test("where it is to be calm nothing of that shows", () => {
  for (const aim of AIMS) near(settled(aim, "owl", { still: true }), settled(null, "owl", { still: true }), `${aim} with less movement`);
  // With less movement nothing moves at all, whatever it is about: what is drawn is what was drawn, to the last hair.
  const { engine, step } = stands("panda", { still: true });
  const drawn = () => {
    const room = new Room();
    engine.draw(room, 96, tall(96));
    return JSON.stringify(room.box);
  };
  step(6);
  const before = drawn();
  engine.leans(bodyOf("play").lean);
  engine.regard = [0.6, 0.3];
  step(5);
  assert.equal(drawn(), before);
  assert.equal(engine.pause(96) >= 50, true, "and it is drawn no more often for it");
});

test("while something else is its business, it stands as that asks", () => {
  for (const mood of MOODS) {
    for (const aim of ["rest", "play", "own"]) near(settled(aim, "owl", { mood }), settled(null, "owl", { mood }), `${aim} while ${mood}`);
  }
});

test("let go of, it stands as it did; and taken up again, as before", () => {
  const { engine, step, posture } = stands("fox");
  step(2);
  const plain = posture();
  const lean = bodyOf("rest").lean;
  engine.leans(lean);
  step(4);
  const rests = posture();
  assert.ok(rests.lids < plain.lids - 0.2);
  engine.leans(null);
  step(4);
  near(posture(), plain, "afterwards");
  engine.leans(lean);
  step(4);
  near(posture(), rests, "again");
});

test("it does not snap into it: its lids come down over a moment", () => {
  const { engine, step, posture } = stands("owl");
  step(2);
  engine.leans(bodyOf("rest").lean);
  step(1 / 60);
  assert.ok(posture().lids > 0.95, "its eyes are half shut within a frame");
  step(4);
  assert.ok(posture().lids < 0.8);
});

test("its eyes rest where what it is about lies, between two looks elsewhere", () => {
  for (const seed of [3, 7, 11]) {
    /** Where its eyes are on the whole over a minute, and for how much of it they are on `place`. */
    const over = (place) => {
      const { engine, step, eyes } = alive(seed);
      engine.regard = place;
      let [x, y, n, on] = [0, 0, 0, 0];
      step(60, (t) => {
        if (Math.round(t * 60) % 6) return;
        const [ex, ey] = eyes();
        x += ex;
        y += ey;
        n++;
        if (place !== null && Math.hypot(ex - place[0], ey - place[1]) < 0.2) on++;
      });
      return { x: x / n, y: y / n, on: on / n };
    };
    const [ahead, right, left] = [over(null), over([0.55, 0.32]), over([-0.55, -0.22])];
    assert.ok(Math.abs(ahead.x) < 0.15 && Math.abs(ahead.y) < 0.15, `seed ${seed}: about nothing its eyes are at ${ahead.x.toFixed(2)}, ${ahead.y.toFixed(2)}`);
    assert.ok(right.x > 0.18 && right.y > 0.1, `seed ${seed}: at ${right.x.toFixed(2)}, ${right.y.toFixed(2)} for somebody up on its right`);
    assert.ok(left.x < -0.18 && left.y < -0.04, `seed ${seed}: at ${left.x.toFixed(2)}, ${left.y.toFixed(2)} for work down on its left`);
    // Most of the time, and not all of it: it still looks about.
    for (const { on } of [right, left]) assert.ok(on > 0.35 && on < 0.85, `seed ${seed}: there ${(100 * on).toFixed(0)} % of the time`);
  }
});

test("a pointer that comes by is still looked at, and then its eyes go back", () => {
  const { engine, step, eyes } = alive(5);
  engine.regard = [0.55, 0.32];
  step(6);
  // The pointer comes in on the other side, and moves about there.
  let there = null;
  step(2.5, (t) => {
    engine.lookX = -0.8 + 0.1 * Math.sin(t * 9);
    engine.lookY = 0.1;
    if (there === null && eyes()[0] < -0.5) there = t;
  });
  assert.ok(there !== null && there < 0.8, `its eyes are on the pointer after ${there} s`);
  // It lies still, and is forgotten.
  let back = 0;
  step(30, (t) => {
    if (t > 12 && eyes()[0] > 0.3) back++;
  });
  assert.ok(back > 5 * 60, `its eyes are back where they rest for ${(back / 60).toFixed(1)} s of eighteen`);
});

test("one that minds nothing has no such place", () => {
  /** Where its eyes and its head are, every tenth of a second for half a minute. */
  const day = (place) => {
    const { engine, step, eyes } = alive(9, { aware: false });
    engine.regard = place;
    const seen = [];
    step(30, (t) => {
      if (Math.round(t * 60) % 6 === 0) seen.push([...eyes(), engine.stage.yaw].map((v) => v.toFixed(4)).join());
    });
    return seen.join(";");
  };
  assert.equal(day([0.55, 0.32]), day(null));
});

/** What it does of its own over `minutes`, by name and how often; and when its numbers began (s). */
function does(engine, step, minutes) {
  const done = new Map();
  const numbers = [];
  let [was, played] = [null, false];
  step(minutes * 60, (t) => {
    const { doing, playing } = engine;
    if (doing !== was && doing !== null) done.set(doing, (done.get(doing) ?? 0) + 1);
    if (playing && !played) numbers.push(t);
    [was, played] = [doing, playing];
  });
  return { done, numbers };
}

test("what it is about has a say in what it does between its numbers", () => {
  const count = (aim, names, seed) => {
    const { engine, step } = alive(seed, { aware: false, rests: 30 });
    if (aim !== null) engine.leans(bodyOf(aim).lean);
    const { done } = does(engine, step, 30);
    return names.reduce((sum, name) => sum + (done.get(name) ?? 0), 0);
  };
  let [yawns, plainYawns, hops, plainHops, looks, plainLooks] = [0, 0, 0, 0, 0, 0];
  for (const seed of [2, 6, 13]) {
    yawns += count("rest", ["yawn", "sigh"], seed);
    plainYawns += count(null, ["yawn", "sigh"], seed);
    hops += count("play", ["hop", "wiggle"], seed);
    plainHops += count(null, ["hop", "wiggle"], seed);
    looks += count("explore", ["around", "twice"], seed);
    plainLooks += count(null, ["around", "twice"], seed);
  }
  assert.ok(yawns >= 1.4 * plainYawns && yawns > plainYawns + 3, `at rest it yawns and sighs ${yawns} times, and ${plainYawns} times about nothing`);
  assert.ok(hops >= 1.4 * plainHops && hops > plainHops + 3, `in a game it hops and wiggles ${hops} times, and ${plainHops} times about nothing`);
  assert.ok(looks >= 1.4 * plainLooks && looks > plainLooks + 3, `having a look around it looks about ${looks} times, and ${plainLooks} times about nothing`);
});

test("what only its kind does comes more often when it keeps to itself, and its favourite three times as often", () => {
  const theme = "fox";
  const own = smallThings(theme).own.map(({ name }) => name);
  assert.ok(own.length > 0);
  const count = (lean, names, seed) => {
    const { engine, step } = alive(seed, { theme, aware: false, rests: 30 });
    if (lean !== null) engine.leans(lean);
    const { done } = does(engine, step, 30);
    return names.reduce((sum, name) => sum + (done.get(name) ?? 0), 0);
  };
  let [kept, plain, liked, unliked] = [0, 0, 0, 0];
  for (const seed of [2, 6, 13]) {
    kept += count(bodyOf("own").lean, own, seed);
    plain += count(null, own, seed);
    liked += count(bodyOf("company", { favourite: "sigh", hour: null, play: 1, close: 1 }).lean, ["sigh"], seed);
    unliked += count(bodyOf("company").lean, ["sigh"], seed);
  }
  assert.ok(kept > plain, `${kept} times what only a fox does, and ${plain} times about nothing`);
  assert.ok(liked >= 1.5 * unliked && liked > unliked + 2, `${liked} sighs for one that likes to sigh, and ${unliked} for one that doesn't`);
});

test("at rest and looking on it does none of its numbers; in a game they come sooner, and never one upon the other", () => {
  for (const aim of ["rest", "watch"]) {
    const { engine, step } = alive(4, { aware: false, rests: 20 });
    engine.leans(bodyOf(aim).lean);
    const { numbers, done } = does(engine, step, 20);
    assert.equal(numbers.length, 0, `${aim}: ${numbers.length} numbers`);
    for (const { name } of [OWN.owl, ...EVERYONE]) assert.equal(done.has(name), false, `${aim}: ${name}`);
    assert.ok(done.size > 0, `${aim}: it stands there like a picture`);
  }
  const game = alive(4, { aware: false, rests: 60 });
  game.engine.leans(bodyOf("play").lean);
  const plain = alive(4, { aware: false, rests: 60 });
  const [often, seldom] = [does(game.engine, game.step, 30).numbers, does(plain.engine, plain.step, 30).numbers];
  assert.ok(often.length > seldom.length, `${often.length} numbers in a game, ${seldom.length} about nothing`);
  // The user's own measure is the shortest there is: one that asked for a number every twelve seconds gets no more.
  const quick = alive(4, { aware: false, rests: RESTS_LEAST });
  quick.engine.leans(bodyOf("play").lean);
  const { numbers } = does(quick.engine, quick.step, 20);
  for (let i = 1; i < numbers.length; i++) assert.ok(numbers[i] - numbers[i - 1] >= RESTS_LEAST * 0.6, `two numbers ${(numbers[i] - numbers[i - 1]).toFixed(1)} s apart`);
});

test("one that was told to do none of them does none, whatever it is about", () => {
  for (const aim of AIMS) {
    const { engine, step } = alive(4, { aware: false, rests: Infinity });
    engine.leans(bodyOf(aim).lean);
    assert.equal(does(engine, step, 15).numbers.length, 0, aim);
  }
});

test("a new aim does not bring a number at once", () => {
  // Its rest between two numbers had all but run out when it took up something new.
  const { engine, step } = alive(4, { aware: false, rests: 30 });
  let first = null;
  step(120, (t) => {
    if (first === null && engine.playing) first = t;
  });
  assert.ok(first !== null);
  const again = alive(4, { aware: false, rests: 30 });
  again.step(first - 1);
  again.engine.leans(bodyOf("play").lean);
  let soon = false;
  again.step(4, () => void (soon ||= again.engine.playing));
  assert.equal(soon, false, "it took up a game, and at once did a number that was due anyway");
});

test("\"trick\" is its number and \"own\" a small thing only its kind has, and not the same one twice", () => {
  for (const theme of ["owl", "fox", "tea", "ghost"]) {
    const { engine, step } = alive(6, { theme, aware: false, rests: Infinity });
    step(1);
    assert.equal(engine.act("trick"), true, theme);
    step(0.3);
    assert.equal(engine.doing, OWN[theme].name, theme);
    step(OWN[theme].dur + 1.5);
    assert.equal(engine.playing, false, theme);
    const own = smallThings(theme).own.map(({ name }) => name);
    if (own.length === 0) continue;
    const did = [];
    for (let i = 0; i < 2; i++) {
      assert.equal(engine.act("own"), true, `${theme}: nothing of its own`);
      step(0.2);
      did.push(engine.doing);
      step(12);
    }
    for (const name of did) assert.ok(own.includes(name), `${theme}: ${name} is everybody's`);
    if (own.length > 1) assert.notEqual(did[0], did[1], `${theme}: the same thing twice`);
  }
});
