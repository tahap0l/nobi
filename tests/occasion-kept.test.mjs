// What the bubble keeps of a line with a day of theirs in it (src/talk/ahead.ts): what it may, the chip that says which day
// that is, and its cross. The clock stands at three in the afternoon on Tuesday, 29 December 2026.

import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 11, 29, 15, 0) });
const { Me } = await import("../src/core/me.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { dayIn, keepDay } = await import("../src/talk/ahead.ts");

const ALLOWED = { buddy: true, saysDays: true, talkLevel: "normal", muse: false, museKeeps: true };
beforeEach(async () => {
  await setLang("en");
  Object.assign(State.settings, ALLOWED);
  Me.heard({ name: "", birthday: "", words: {} });
});
const keep = (line) => keepDay(dayIn(line));
const kept = () => Me.ahead().map(({ kind, date, wished }) => [kind, date, wished]);

test("the chip says which day it has understood, and its cross takes it back", async () => {
  const chip = await keep("I have a job interview tomorrow at 10");
  assert.equal(chip.byTag("span")[0].textContent, "Tomorrow, 10:00 · I'll remember that");
  assert.deepEqual(kept(), [["interview", "2026-12-30", false]]);
  fire(chip.byTag("button")[0], "click");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(kept(), []);
});

test("luck is wished at once today, and somebody else's birthday has nothing left to keep", async () => {
  await keep("I have an exam today at 17:00");
  assert.deepEqual(kept(), [["exam", "2026-12-29", true]]);
  assert.equal(await keep("it's my mom's birthday today"), null);
  assert.equal(kept().length, 1);
});

test("the same day said again is one, and what is off goes", async () => {
  await keep("I have an exam on friday");
  await keep("the exam is on friday at 9");
  assert.deepEqual(Me.ahead().map((one) => one.time), ["09:00"]);
  assert.equal(await keep("the exam is cancelled"), null);
  assert.deepEqual(kept(), []);
});

test("it hears of no day that it wouldn't speak of, or while it is to remember nothing; what is off goes all the same", async () => {
  await keep("I have an exam on friday");
  for (const now of [{ buddy: false }, { saysDays: false }, { talkLevel: "silent" }, { muse: true, museKeeps: false }]) {
    Object.assign(State.settings, ALLOWED, now);
    assert.equal(dayIn("we're moving house on saturday"), null, JSON.stringify(now));
    assert.deepEqual(dayIn("the exam is cancelled")?.gone.length, 1, JSON.stringify(now));
  }
  Object.assign(State.settings, ALLOWED, { muse: true });
  assert.ok(dayIn("we're moving house on saturday"));
});
