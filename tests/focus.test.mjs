// The focus timer: one run at a time, paused and stretched, and its end said once.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { Bridge } from "../src/core/bridge.ts";
import { Focus, focusClock } from "../src/core/focus.ts";
import { Sound } from "../src/core/sound.ts";
import { State } from "../src/core/state.ts";

const told = [];
Bridge.notify = async (kind, title, body) => void told.push([kind, title, body]);
Bridge.setFocusMinutes = async (n) => void told.push(["minutes", n]);
Sound.play = (name) => void told.push(["sound", name]);

// The run goes before the clock it was started by.
afterEach(() => {
  Focus.stop();
  mock.timers.reset();
});
beforeEach(() => {
  mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000_000 });
  State.settings.focusMinutes = 25;
  State.settings.focusHush = true;
  told.length = 0;
});
/** The quiet state is asked for in between. */
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

test("it runs, waits and goes on where it was", () => {
  assert.equal(focusClock(Focus.left()), "25:00");
  Focus.start(undefined, "  Review PR #27 ");
  mock.timers.tick(5 * 60_000);
  assert.deepEqual([Focus.running, focusClock(Focus.left()), Focus.name], [true, "20:00", "Review PR #27"]);
  Focus.toggle();
  mock.timers.tick(60 * 60_000);
  assert.deepEqual([Focus.running, Focus.paused, focusClock(Focus.left())], [false, true, "20:00"]);
  Focus.add(5);
  Focus.toggle();
  mock.timers.tick(10_000);
  assert.deepEqual([focusClock(Focus.left()), Math.round(Focus.share() * 100)], ["24:50", 83]);
});

test("its end is said once, with what it was for, and a break is offered", async () => {
  Focus.start(5, "Review");
  mock.timers.tick(5 * 60_000 + 40);
  await settle();
  assert.deepEqual(told, [["focus", "Focus time is up", "Review. Your 5-minute focus run is over. Take a short break."], ["sound", "focus"]]);
  assert.deepEqual([Focus.running, Focus.ended?.name, Focus.ended?.minutes], [false, "Review", 5]);
  // It stays until it has been on screen for a while.
  Focus.tick(false);
  mock.timers.tick(60_000);
  Focus.tick(true);
  mock.timers.tick(19_000);
  Focus.tick(true);
  assert.ok(Focus.ended);
  mock.timers.tick(2_000);
  Focus.tick(true);
  assert.equal(Focus.ended, null);
  Focus.start(5, "", "break");
  assert.equal(Focus.hushes, false, "in a break everything may be said");
  mock.timers.tick(5 * 60_000 + 40);
  await settle();
  assert.equal(told.at(-2)[1], "The break is over");
});

test("it keeps to its bounds, and keeps the rest quiet only while it runs", () => {
  assert.deepEqual([Focus.start(1), Focus.start(999)], [5, 180]);
  Focus.add(30);
  assert.equal(focusClock(Focus.left()), "180:00", "no longer than the longest");
  assert.equal(Focus.hushes, true);
  State.settings.focusHush = false;
  assert.equal(Focus.hushes, false);
  State.settings.focusHush = true;
  Focus.stop();
  assert.deepEqual([Focus.hushes, Focus.running, Focus.ended], [false, false, null]);
  Focus.setMinutes(30);
  Focus.setMinutes(30);
  assert.deepEqual(told, [["minutes", 30]]);
});

test("the mascot knits a hat meanwhile, which is done with the run and not before", () => {
  const hats = [];
  Bridge.hatDone = async (yarn) => void hats.push(yarn);
  Object.assign(State.settings, { mascotOutfit: "season", knitted: { hats: 2, month: 202612, yarn: 4, day: 0 } });
  Focus.start(25);
  const { from, until, yarn } = Focus.piece;
  assert.deepEqual([until - from, yarn], [25 * 60_000, 5]);
  Focus.toggle();
  assert.equal(Focus.piece, null, "paused, it puts it down");
  mock.timers.tick(10 * 60_000);
  Focus.toggle();
  assert.equal(Focus.piece.from, from + 10 * 60_000, "and takes it up where it was");
  Focus.stop();
  assert.deepEqual(hats, [], "ended early, there is no hat, and nobody says so");
  Focus.start(5);
  mock.timers.tick(5 * 60_000 + 40);
  assert.deepEqual([hats, Focus.ended?.hat], [[5], true]);
  Focus.start(5, "", "break");
  assert.equal(Focus.piece, null, "a break is one for the mascot, too");
  State.settings.mascotOutfit = "none";
  Focus.start(5);
  assert.equal(Focus.piece, null, "one that is to wear nothing needs no hat");
  mock.timers.tick(5 * 60_000 + 40);
  assert.deepEqual([hats, Focus.ended?.hat], [[5], false]);
});
