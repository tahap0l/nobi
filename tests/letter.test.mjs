// The letter the mascot brings when a long run has ended: which runs it is about and until when (src/island/letters.ts),
// what its seal says (src/core/letter.ts), how it lies in the mascot's hand (src/baykus/envelope.ts) and what stands in it
// (src/talk/letter.ts). When it comes is decided in src-tauri/src/letter.rs.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-window.mjs");
const { fire } = await import("./fake-dom.mjs");
const { DESK, Room, tall } = await import("./room.mjs");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { Focus } = await import("../src/core/focus.ts");
const { LONG_TURN_MS, SEALS, letterOf, oneSentence, sealOf, sealOfAll } = await import("../src/core/letter.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { joinsLetter, letterRead, sentOff, tellLetter } = await import("../src/island/letters.ts");
const { factsFor } = await import("../src/island/nudges.ts");
const { sayingOf } = await import("../src/talk/says.ts");

await setLang("en");
const has = [];
Bridge.letterHas = async (letter) => void has.push(letter && { seal: letter.seal, sessions: letter.sessions, ...JSON.parse(letter.about) });
Bridge.notify = Bridge.log = async () => {};
const island = {
  flash() {}, react() {}, showSession: (id) => { State.session(id).fresh = false; }, showApprovals() {}, dropApproval() {}, afterApprovalChange() {},
  tick() {}, showRecap: async () => {}, showNews: () => false,
};
const send = (id, event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: id, cwd: `/w/${id}`, nobi_parents: [{ pid: 7, name: "zsh" }], ...extra });
/** A turn of so many minutes that ends like this; what Rust hears of it. */
function ran(id, minutes, text = "Fixed the parser.\n\nThe tests pass.", { end = "Stop", ...extra } = {}) {
  send(id, "UserPromptSubmit", { prompt: "fix the parser" });
  State.session(id).turn.at -= minutes * 60_000;
  send(id, end, { nobi_answer: { text, cut: false }, ...extra });
  return now();
}
/** What it has in its hand, or would have: null for nothing, undefined while that is what it was. */
function now() {
  tellLetter();
  return has.splice(0).pop();
}

afterEach(() => {
  State.sessions = [];
  State.approvals = [];
  Object.assign(State, { paused: false, mode: "compact", view: "overview", detailId: null });
  Object.assign(State.settings, { buddy: true, saysBack: true, talkLevel: "normal", expandOnFinish: false });
  Focus.stop?.();
  now();
});

test("a long run comes as a letter with what its agent said first, a short one as none", () => {
  State.settings.buddy = true;
  assert.equal(ran("shop", 3), undefined);
  const letter = ran("shop", LONG_TURN_MS / 60_000);
  assert.deepEqual(letter, { seal: "said", sessions: ["shop"], rows: [{ session: "shop", name: "shop", seal: "said", says: "Fixed the parser.", is: "" }], more: 0 });
});

test("it is for who hasn't seen how it ended: read, gone on or ended, there is no letter any more", () => {
  State.settings.buddy = true;
  assert.equal(ran("shop", 30, "Done.", { nobi_seen: true }), undefined, "its window was before them");
  for (const sees of [
    () => { State.session("shop").fresh = false; },
    () => { State.mode = "expanded"; },
    () => send("shop", "UserPromptSubmit", { prompt: "and now the docs" }),
    () => send("shop", "SessionEnd"),
    () => letterRead(["shop"]),
  ]) {
    assert.equal(ran("shop", 30).sessions.length, 1, String(sees));
    sees();
    assert.equal(now(), null, String(sees));
    State.mode = "compact";
    assert.equal(now(), undefined, "and it doesn't come again");
  }
  // Its page came up by itself, as its user has it.
  State.settings.expandOnFinish = true;
  assert.equal(ran("shop", 30), undefined);
});

test("several that end are one letter, and its seal is that of the one that needs its user most", () => {
  State.settings.buddy = true;
  ran("shop", 20);
  assert.equal(ran("blog", 20, "I've paged the feed.\n\nShall I also update the tests?").seal, "asks");
  const letter = ran("docs", 20, "", { end: "StopFailure", error: "overloaded" });
  assert.equal(letter.seal, "failed");
  assert.deepEqual(letter.rows.map(({ session, seal, is }) => [session, seal, is]), [["docs", "failed", "Error"], ["blog", "asks", "Has a question"], ["shop", "said", ""]]);
  assert.equal(letter.rows[1].says, "Shall I also update the tests?");
  const more = ran("three", 20) && ran("four", 20);
  assert.deepEqual([more.rows.length, more.more, more.sessions.length], [3, 2, 5]);
});

test("an agent that says a page in one sentence still gets its letter, and that is cut", () => {
  State.settings.buddy = true;
  const letter = ran("shop", 20, `${"🦊ş ".repeat(4000)}and that was it.`);
  const [{ says }] = letter.rows;
  assert.ok(Array.from(says).length <= 400 && says.startsWith("🦊ş 🦊ş") && says.endsWith("…"), says.slice(-20));
  assert.ok(new TextEncoder().encode(JSON.stringify(letter)).length < 16_000, "letter.rs takes no larger one");
});

test("who wants none has none, and nothing that ended then comes later", () => {
  for (const off of [{ saysBack: false }, { talkLevel: "silent" }, { buddy: false }]) {
    Object.assign(State.settings, { buddy: true, saysBack: true, talkLevel: "normal" }, off);
    assert.equal(ran("shop", 30), undefined, JSON.stringify(off));
    Object.assign(State.settings, { buddy: true, saysBack: true, talkLevel: "normal" });
    assert.equal(now(), undefined, JSON.stringify(off));
  }
});

test("paused it puts the letter away, and has it again afterwards", () => {
  State.settings.buddy = true;
  ran("shop", 30);
  State.paused = true;
  assert.equal(now(), null);
  State.paused = false;
  assert.deepEqual(now().sessions, ["shop"]);
});

test("whoever comes back hears it once: what else ended meanwhile is in the letter, and no word says the same", () => {
  State.settings.buddy = true;
  ran("blog", 2);
  assert.equal(joinsLetter([State.session("blog")]), false, "without a letter it is said as ever");
  assert.deepEqual(factsFor("back", 0).rows.map(({ text }) => text), ["blog"]);
  ran("shop", 30);
  assert.deepEqual(factsFor("back", 0).rows.map(({ text }) => text), ["blog"], "the long one comes in the letter");
  assert.equal(joinsLetter([State.session("blog")]), true);
  assert.deepEqual(has.splice(0).pop().sessions.sort(), ["blog", "shop"]);
  assert.equal(factsFor("back", 0), null);
});

test("whoever the mascot was sent off for comes back with a letter, however long that took, and once", () => {
  State.settings.buddy = true;
  const sent = { agent: "codex", name: "Codex", home: "/w/shop", folder: "/w/shop/.nobi/worktrees/login-test", tree: "login-test" };
  const codex = { agent_name: "Codex", cwd: sent.folder };
  sentOff(sent);
  // Another one in the same project, and another agent in the same folder, are none of it.
  assert.equal(ran("other", 1, "Done.", { agent_name: "Codex", cwd: "/w/shop" }), undefined);
  assert.equal(ran("claude", 1, "Done.", { cwd: sent.folder }), undefined);
  send("s1", "SessionStart", codex);
  send("s1", "UserPromptSubmit", { prompt: "fix the login test", ...codex });
  send("s1", "Stop", { nobi_answer: { text: "Shall I also update the tests?", cut: false }, ...codex });
  assert.equal(now()?.seal, "asks", "with a question it isn't back yet");
  for (const text of ["Fixed the login test.", "And the docs."]) {
    send("s1", "UserPromptSubmit", { prompt: "yes", ...codex });
    now();
    send("s1", "Stop", { nobi_answer: { text, cut: false }, ...codex });
    assert.equal(now()?.rows[0].says, text === "And the docs." ? undefined : text, "it has come back, and what follows is the user's own");
  }
});

test("one sentence of what the agent said, whatever it is written in", () => {
  const says = {
    "Fixed the parser. The tests pass.": "Fixed the parser.",
    "Done. Fixed the parser in src/read.ts. The tests pass.": "Done. Fixed the parser in src/read.ts.",
    "I split the reader, e.g. the part for v1.2 files, off. It is faster now.": "I split the reader, e.g. the part for v1.2 files, off.",
    "Oturum hatası giderildi! Çerez artık yenileniyor.": "Oturum hatası giderildi!",
    "読み込みの不具合を修正しました。テストは全て通ります。": "読み込みの不具合を修正しました。",
    "No end to it": "No end to it",
  };
  for (const [line, sentence] of Object.entries(says)) assert.equal(oneSentence(line), sentence);
});

test("the seal says what anybody looked at, and no more", () => {
  const seals = (...all) => all.map(([asks, failed, verdict]) => sealOf(asks, failed, verdict));
  assert.deepEqual(seals([false, false, "verified"], [false, false, "partly"], [false, false, "failed"]), ["verified", "partly", "failed"]);
  assert.deepEqual(seals([false, false, "untested"], [false, false, "said"], [false, false, "stale"], [false, false, "waiting"]), ["untested", "untested", "untested", "untested"]);
  assert.deepEqual(seals([false, false, null], [true, false, "verified"], [true, true, "verified"]), ["said", "asks", "failed"], "a turn that only talked has nothing to test");
  assert.equal(sealOfAll(["verified", "said"]), "verified");
  assert.equal(sealOfAll(["verified", "partly", "untested"]), "untested");
  assert.equal(sealOfAll([]), "said");
  const rust = /const SEALS: \[&str; \d\] = \[([^\]]+)\]/.exec(readFileSync(new URL("../src-tauri/src/letter.rs", import.meta.url), "utf8"))[1];
  assert.deepEqual([...rust.matchAll(/"(\w+)"/g)].map(([, seal]) => seal), [...SEALS], "Rust takes the seals the island has, and no others");
});

// ── In the bubble ────────────────────────────────────────────────────────────

const row = (session, seal, says = "", is = "") => ({ session, name: session, seal, says, is });
/** The letter in the bubble: its words, and what its buttons lead to. */
function opened(rows) {
  const led = [];
  Bridge.sessionShow = async (id) => void led.push(["session", id]);
  Bridge.buddyOpenIsland = async () => void led.push(["island"]);
  Bridge.nudgeSet = async (...said) => void led.push(said);
  const hands = { close() {}, ask() {}, over: () => led.push("over"), onShut() {}, onEnd() {} };
  const el = sayingOf("letter", JSON.stringify(letterOf(rows)), hands);
  const words = (of) => of.textContent.replace(/\s+/g, " ").trim();
  const buttons = [...el.descendants()].filter((e) => e.tagName === "BUTTON");
  return { text: words(el), buttons: buttons.map(words), press: (i) => { fire(buttons[i], "click"); return led.splice(0); } };
}

test("opened it is one sentence and the way there", () => {
  const { text, buttons, press } = opened([row("shop", "verified", "Fixed the parser.", "Verified · 14 passed · 3 files")]);
  assert.match(text, /^shop · Verified · 14 passed · 3 filesFixed the parser\./);
  assert.deepEqual(buttons, ["Show", "Not this again"]);
  assert.deepEqual(press(0), ["over", ["session", "shop"]]);
  assert.deepEqual(press(1), [["back", false], "over"]);
});

test("of several each line leads to its own, and the rest to the island", () => {
  const many = opened([row("shop", "verified", "Fixed."), row("blog", "failed", "Overloaded", "Error")]);
  assert.deepEqual(many.buttons, ["blogErrorOverloaded", "shopFixed.", "Not this again"]);
  assert.deepEqual([many.press(0), many.press(1)], [["over", ["session", "blog"]], ["over", ["session", "shop"]]]);
  const more = opened(["a", "b", "c", "d", "e"].map((name) => row(name, "said")));
  assert.match(more.text, /\+2/);
  assert.deepEqual(more.press(more.buttons.indexOf("Show")), ["over", ["island"]]);
  assert.equal(sayingOf("letter", JSON.stringify(letterOf([])), {}), null);
});

// ── In its hand ──────────────────────────────────────────────────────────────

const WAX = /^ {2}(\w+): \["(#\w+)", "(#\w+)", "(#\w+)"\]/gm;

test("every mascot holds it where there is room, whatever its hands do", () => {
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.setSkin(theme);
    engine.narrow = true;
    engine.setMood("idle");
    const room = new Room();
    const watch = (seconds) => {
      for (let i = 1; i <= seconds * 60; i++) {
        engine.update(1 / 60);
        if (i % 4) continue;
        room.clear();
        engine.draw(room, 100, tall(100));
        const far = room.reach(100, tall(100));
        for (const side of ["left", "top"]) assert.ok(far[side] >= DESK[side], `${theme}: cut off at the ${side}, ${far[side]} of ${DESK[side]}`);
        for (const side of ["right", "bottom"]) assert.ok(far[side] <= DESK[side], `${theme}: cut off at the ${side}, ${far[side]} of ${DESK[side]}`);
      }
    };
    watch(0.5);
    engine.setLetter("verified");
    watch(1);
    engine.wave();
    watch(1.4);
    engine.setLetter("failed");
    engine.knock();
    watch(1.5);
  }
});

test("its seal is drawn in a colour of its own, and given away the envelope is gone", () => {
  const source = readFileSync(new URL("../src/baykus/envelope.ts", import.meta.url), "utf8");
  const wax = [...source.matchAll(WAX)];
  assert.deepEqual(wax.map(([, seal]) => seal).sort(), [...SEALS].sort());
  assert.equal(new Set(wax.map(([, , light]) => light)).size, SEALS.length);
  const paper = "#CDBE9F";
  const engine = new OwlEngine(3);
  engine.reducedMotion = true;
  engine.setMood("idle");
  const drawn = (seconds) => {
    const only = new Room(new Set([paper]));
    for (let i = 0; i < seconds * 60; i++) engine.update(1 / 60);
    engine.draw(only, 100, tall(100));
    return only.painted;
  };
  assert.equal(drawn(0.2), 0);
  engine.setLetter("asks");
  assert.ok(drawn(0.02) > 0, "where it keeps still the letter is there at once");
  engine.setLetter(null);
  assert.equal(drawn(0.02), 0);
});
