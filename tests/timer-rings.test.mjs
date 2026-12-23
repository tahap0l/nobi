// A timer that has run out: its sound (src/core/sound.ts), and what ends it in the mascot's bubble
// (src/talk/says.ts). How often it rings is Rust's (src-tauri/src/timers.rs).

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
const { Sound } = await import("../src/core/sound.ts");
const { Timers } = await import("../src/core/timers.ts");
const { sayingOf } = await import("../src/talk/says.ts");
const { setLang } = await import("../src/i18n/core.ts");
await setLang("en");

const heard = mock.method(Sound, "preview", () => {});
const names = () => heard.mock.calls.map(({ arguments: [name] }) => name);
beforeEach(() => heard.mock.resetCalls());

test("it is heard while everything else is quiet, unless its sound is off", () => {
  Sound.quiet = true;
  for (const name of ["reminder", "approval", "timer"]) Sound.play(name);
  assert.deepEqual(names(), ["timer"]);
  Sound.setMuted(["timer"]);
  Sound.play("timer");
  Sound.setMuted([]);
  Sound.setEnabled(false);
  Sound.play("timer");
  Sound.setEnabled(true);
  Sound.quiet = false;
  assert.equal(names().length, 1);
});

test("while Nobi listens it waits, and rings when that is over", () => {
  Sound.hold(true);
  Sound.play("timer");
  assert.deepEqual(names(), []);
  Sound.hold(false);
  assert.deepEqual(names(), ["timer"]);
});

test("whoever answers it, or closes the bubble, has heard it", async () => {
  const over = mock.method(Timers, "over", () => {});
  const set = mock.method(Timers, "set", async () => null);
  const shut = [];
  let closed = 0;
  const hands = { close: () => closed++, ask() {}, over() {}, onShut: (_, then, within) => shut.push([then, within]) };
  const say = () => sayingOf("timer", JSON.stringify({ id: "tea", text: "tea", at: Date.now(), length: 60_000 }), hands);
  for (const button of [...say().descendants()].filter((el) => el.tagName === "BUTTON")) {
    fire(button, "click");
    await new Promise((done) => setImmediate(done));
  }
  assert.deepEqual([over.mock.callCount(), closed, set.mock.calls[0].arguments], [2, 2, ["tea", 300_000]]);
  const [[then, within]] = shut;
  then();
  assert.deepEqual([over.mock.callCount(), within], [3, true], "also with a talk it was said into");
});
