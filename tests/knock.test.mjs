// The mascot knocks on the window an agent waits in: whom the island names for it (src/island/knocks.ts), how it knocks
// (src/baykus/owl.ts) and how that sounds (src/core/sound.ts). Whether it goes at all is decided in src-tauri/src/knock.rs,
// and what its page does on the way and there is looked at in a browser (scripts/check-mascot.mjs).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-window.mjs");
const { DESK, Room, tall } = await import("./room.mjs");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { State } = await import("../src/core/state.ts");
const { tellWhoWaits, whoWaits } = await import("../src/island/knocks.ts");

const told = [];
Bridge.knockWaits = async (waits, pressing) => void told.push([waits.map(({ session }) => session), pressing]);

const session = (id, state, since, more = {}) => Object.assign(State.touch(id, `/w/${id}`, id), { state, stateSince: since, ...more });
/** One whose turn ended with a question to its user. */
const asks = (id, since, more = {}) => session(id, "question", since, { over: true, fresh: true, answer: { line: "Fixed.", asks: "Shall I go on?" }, ...more });

afterEach(() => {
  State.sessions = [];
  State.approvals = [];
  State.paused = false;
  tellWhoWaits();
  told.length = 0;
});

test("whoever waits in a window of their own is named, the one that has waited longest first", () => {
  session("works", "working", 1);
  session("done", "done", 2);
  session("elsewhere", "elsewhere", 40);
  asks("asks", 30);
  assert.deepEqual(whoWaits(), [{ session: "asks", since: 30 }, { session: "elsewhere", since: 40 }]);
  // Somebody has read its question: nobody has to be called for it.
  State.session("asks").fresh = false;
  assert.deepEqual(whoWaits().map(({ session }) => session), ["elsewhere"]);
  State.paused = true;
  assert.deepEqual(whoWaits(), [], "paused, Nobi calls nobody");
});

test("Rust hears of them once, and again when that changes: another question, a request on its card, nobody left", () => {
  tellWhoWaits();
  assert.deepEqual(told, [], "nobody waits, and nobody did");
  asks("asks", 30);
  tellWhoWaits();
  tellWhoWaits();
  assert.deepEqual(told.splice(0), [[["asks"], false]]);
  State.session("asks").stateSince = 90;
  tellWhoWaits();
  assert.deepEqual(told.splice(0), [[["asks"], false]], "it asks something else");
  State.approvals = [{ id: "r1", sessionId: "works" }];
  tellWhoWaits();
  assert.deepEqual(told.splice(0), [[["asks"], true]], "what is asked on the island comes first");
  State.sessions = [];
  tellWhoWaits();
  assert.deepEqual(told.splice(0), [[[], false]]);
});

/** One of them in this mood, on the desktop. */
function stands(theme, mood, { still = false } = {}) {
  const engine = new OwlEngine(3);
  engine.reducedMotion = still;
  engine.setSkin(theme);
  engine.narrow = true;
  engine.setMood(mood);
  return engine;
}

/** So many seconds of it, drawn twenty times a second; `each` hears how far its foot is up and how far it reaches. */
function watch(engine, seconds, each) {
  const room = new Room();
  for (let i = 1; i <= Math.round(seconds * 60); i++) {
    engine.update(1 / 60);
    if (i % 3) continue;
    room.clear();
    engine.draw(room, 100, tall(100));
    each?.(i / 60, engine.stage.tap, room.reach(100, tall(100)));
  }
}

/** When each of the three taps is heard (seconds after it begins). */
const HEARD = (() => {
  const source = readFileSync(new URL("../src/core/sound.ts", import.meta.url), "utf8");
  const cue = /^ {2}knock: \[\n([\s\S]*?)^ {2}\],/m.exec(source);
  return [...cue[1].matchAll(/at: ([\d.]+)/g)].map(([, at]) => Number(at));
})();

test("every mascot taps three times as it is heard, in the room it has, and then stands as before", () => {
  assert.equal(HEARD.length, 3);
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const engine = stands(theme, "question");
    watch(engine, 2);
    engine.knock();
    const ups = [];
    watch(engine, 1.5, (t, tap, far) => {
      ups.push([t, tap]);
      for (const side of ["left", "top"]) assert.ok(far[side] >= DESK[side], `${theme}: cut off at the ${side}, ${far[side]} of ${DESK[side]}`);
      for (const side of ["right", "bottom"]) assert.ok(far[side] <= DESK[side], `${theme}: cut off at the ${side}, ${far[side]} of ${DESK[side]}`);
    });
    const highest = (from, to) => Math.max(...ups.filter(([t]) => t >= from && t <= to).map(([, tap]) => tap));
    HEARD.forEach((at, i) => {
      assert.ok(highest(i ? HEARD[i - 1] : 0, at) > 0.7, `${theme}: before tap ${i + 1} its foot is up by ${highest(i ? HEARD[i - 1] : 0, at)}`);
      assert.ok(highest(at, at + 0.02) < 0.05, `${theme}: tap ${i + 1} is heard while its foot is up`);
    });
    assert.equal(highest(HEARD[2], 9), 0, `${theme}: it goes on after the third`);
    assert.equal(engine.stage.tap, 0);
  }
});

test("its foot and its hand do it, and where it keeps still neither moves", () => {
  const feet = (engine) => {
    const at = [];
    watch(engine, 1.2, () => at.push(engine.stage.footfall(10, 0.5).y));
    return Math.min(...at);
  };
  const knocking = stands("owl", "idle");
  watch(knocking, 1);
  knocking.knock();
  assert.ok(feet(knocking) < -3, "its foot stays on the ground");
  const still = stands("owl", "idle", { still: true });
  still.knock();
  assert.ok(Math.abs(feet(still)) < 1e-9, "the system asks for less movement, and it knocks");
  assert.equal(still.stage.tap, 0);
});
