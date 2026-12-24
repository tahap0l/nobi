// What the island shows while somebody talks with the mascot out loud (src/ui/talk-sign.ts, src/ui/pill.ts).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const { Bridge } = await import("../src/core/bridge.ts");
const { Speech } = await import("../src/core/speech.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { headerSign, pillSign } = await import("../src/ui/talk-sign.ts");
setLang("en");

const ended = [];
Bridge.liveEnd = async (id, why) => void ended.push(`${id} ${why}`);
const pill = () => pillSays(0, () => "");
afterEach(() => {
  State.talk = null;
  State.approvals = [];
  State.sessions = [];
});

test("the microphone is said to be open on the pill and in the header, for as long as it is", () => {
  const signs = [pillSign(), headerSign()];
  const [onPill, inHeader] = signs;
  const sync = () => signs.forEach((sign) => sign.sync());
  sync();
  assert.deepEqual([onPill.el.hidden, inHeader.el.hidden], [true, true]);
  State.talk = { id: 7, state: "on", works: false };
  sync();
  assert.deepEqual([onPill.el.hidden, onPill.el.title, inHeader.el.hidden, inHeader.el.textContent], [false, "Microphone on", false, "Microphone on"]);
  assert.deepEqual([pill().text, pill().tone], ["Microphone on", "hear"]);
  State.talk = { id: 7, state: "muted", works: false };
  sync();
  assert.deepEqual([onPill.el.dataset.mic, inHeader.el.textContent, pill().tone], ["muted", "Microphone off", ""]);
  State.talk = null;
  sync();
  assert.ok(onPill.el.hidden && inHeader.el.hidden);
});

test("a press in the header ends the talk", () => {
  const sign = headerSign();
  State.talk = { id: 7, state: "on", works: false };
  sign.sync();
  fire(sign.el, "click");
  assert.deepEqual(ended, ["7 user"]);
});

test("what waits for the user goes first in the pill's line; the sign stays beside it", () => {
  State.talk = { id: 7, state: "on", works: false };
  State.approvals = [{ requestId: "r", sessionId: "s", risk: { level: "low" } }];
  assert.equal(pill().tone, "warn");
  State.approvals = [];
  State.sessions = [{ id: "s", name: "shop", state: "elsewhere", lastEventAt: 0 }];
  assert.match(pill().text, /shop/);
  State.sessions = [{ id: "s", name: "shop", state: "working", lastEventAt: 0 }];
  assert.equal(pill().text, "Microphone on", "that somebody works is no news");
});

test("what the mascot had to keep to itself during a long talk is old news after it", () => {
  const [said, was, clock] = [[], Speech.later, Date.now];
  Speech.later = (line) => void said.push(line);
  Speech.apply({ ...State.settings, speak: true, soundEnabled: true, soundVolume: 0.35, speakVoice: "", mascotTheme: "owl" }, "en");
  try {
    for (const [seconds, told] of [[5, ["shop needs approval"]], [300, []]]) {
      said.length = 0;
      Speech.hold(true);
      Speech.say("shop needs approval", 0, true);
      Date.now = () => clock() + seconds * 1000;
      Speech.hold(false);
      Date.now = clock;
      assert.deepEqual(said, told, `after ${seconds} s`);
    }
  } finally {
    [Speech.later, Date.now] = [was, clock];
  }
});
