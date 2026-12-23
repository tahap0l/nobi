// A talk with the mascot from the press of the wave to its end (src/talk/live.ts), with a pretend line.

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
// As in the app: signing in is asked of Rust.
window.__TAURI_INTERNALS__ = { invoke: async () => null, transformCallback: () => 0 };
const { Bridge } = await import("../src/core/bridge.ts");
const { SILENCE_MS } = await import("../src/core/live.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { talking } = await import("../src/talk/live.ts");

mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
let clock = 0;
performance.now = () => clock;
/** Lets time pass, and whatever waits for it happen. */
async function pass(ms) {
  for (let left = ms; left > 0; left -= 50) {
    clock += Math.min(50, left);
    mock.timers.tick(Math.min(50, left));
    await new Promise((done) => setImmediate(done));
  }
}

/** What was asked of Rust, in order. */
let asked;
/** The line: what it was told, and what it tells. */
let line;
let log;
let talk;
/** What comes of a wish, and what the bubble has for whoever does it. */
let does;
let place;
/** What the bubble keeps of the talk. */
let kept;

beforeEach(async () => {
  setLang("en");
  [asked, line, does, kept] = [[], null, async () => "Done.", null];
  Bridge.liveOpen = async () => (asked.push("open"), { id: 7, way: "key" });
  Bridge.liveCall = async (id, offer, prompt, voice) => (asked.push(`call ${id} ${offer} ${voice}`), "the answer");
  Bridge.liveStands = async (_, state, works) => void asked.push(works ? `${state}, works` : state);
  Bridge.liveLoud = async (_, user, voice) => void asked.push(`loud ${user} ${voice}`);
  Bridge.liveEnd = async (id, why) => void asked.push(`end ${id} ${why}`);
  log = document.createElement("div");
  const open = async (tells) => {
    line = {
      tells, sent: [], muted: [], closed: 0, loud: 0,
      offer: async () => "the offer",
      answer: async (sdp) => void line.sent.push(`answer: ${sdp}`),
      send: (message) => void line.sent.push(JSON.parse(message)),
      mute: async (on) => void line.muted.push(on),
      levels: () => ({ user: 0, mascot: line.loud }),
      close: () => void line.closed++,
    };
    return line;
  };
  talk = talking({
    turn: () => (log.append(document.createElement("div")), log.lastChild),
    draw: (what) => what(),
    talks: (on) => void asked.push(on ? "talks" : "quiet"),
    before: () => [],
    over: (turns) => (kept = turns),
    doer: (has) => ((place = has), {
      does: ({ text, said, before }) => (asked.push(`does: ${text || said}`), does({ text, said, before })),
      kept: (turns) => turns,
      stop: () => void asked.push("stops"),
    }),
  }, open);
});

afterEach(() => talk.end());

const tells = (message) => line.tells.message(JSON.stringify(message));
const says = (by, delta, from) => tells({ type: `session.${by === "user" ? "input" : "output"}_transcript.delta`, delta, start_ms: from, end_ms: from + 100 });
const lines = () => log.byClass("live-said").flatMap((box) => box.children.map((el) => el.textContent));
const status = () => talk.bar.byTag("span")[0].textContent;
async function begun() {
  fire(talk.button, "click");
  await pass(50);
  tells({ type: "session.started" });
}

test("nothing is opened and nobody is called before the wave is pressed", async () => {
  await pass(5_000);
  assert.deepEqual([asked, line, talk.on(), talk.bar.hidden], [[], null, false, true]);
  await begun();
  assert.deepEqual(asked, ["talks", "open", "opens", "call 7 the offer vesper", "on"], "the island hears of it before the microphone is open");
  assert.deepEqual(line.sent, ["answer: the answer"]);
  assert.deepEqual([talk.on(), talk.bar.hidden, status(), talk.button.title], [true, false, "Listening", "End the talk (Esc)"]);
});

test("Rust hears every few seconds that the talk is on", async () => {
  await begun();
  asked.length = 0;
  await pass(9_000);
  assert.deepEqual(asked, ["on", "on", "on"]);
});

test("what is said stands in the bubble, and the same button ends it", async () => {
  await begun();
  says("mascot", "Eight", 2_000);
  says("user", "What time is it?", 500);
  says("mascot", " o'clock.", 2_200);
  assert.deepEqual(lines(), ["What time is it?", "Eight o'clock."]);
  await pass(8_000);
  fire(talk.button, "click");
  assert.deepEqual([asked.at(-1), asked.at(-2), line.closed, talk.on(), talk.bar.hidden], ["quiet", "end 7 user", 1, false, true]);
  assert.deepEqual(kept, [{ asked: "What time is it?", answer: "Eight o'clock." }], "one can go on in writing");
  assert.match(lines().at(-1), /^We talked for 8/);
  await pass(120_000);
  assert.equal(asked.filter((a) => a.startsWith("end")).length, 1, "it is told once, and nothing goes on");
});

test("a wish is done here, once all of it has been heard, and the voice told what came of it", async () => {
  await begun();
  says("user", "Set a timer", 100);
  tells({ type: "session.delegation.created", delegation: { id: "d1" } });
  assert.deepEqual([status(), asked.at(-1)], ["Looking into it…", "on, works"]);
  await pass(300);
  says("user", " for tea, four minutes.", 300);
  await pass(400);
  assert.ok(!asked.some((a) => a.startsWith("does")), "the rest of the sentence is waited for");
  await pass(500);
  assert.deepEqual(asked.slice(-2), ["does: Set a timer for tea, four minutes.", "on"]);
  assert.deepEqual([line.sent.at(-1).delegation_id, line.sent.at(-1).content, status()], ["d1", "Done.", "Listening"]);
});

test("the voice's own words for a wish are taken at once, and what came of it stands among what is said", async () => {
  await begun();
  says("user", "Tea, ten minutes.", 100);
  does = async ({ text, said, before }) => {
    assert.deepEqual([text, said, before.at(-1).asked], ["timer 10 minutes tea", "Tea, ten minutes.", "Tea, ten minutes."]);
    place.show(Object.assign(document.createElement("div"), { textContent: "Tea 10:00" }), "M0 0");
    return "Done.";
  };
  tells({ type: "delegation.created", item: { id: "d1", content: [{ text: "timer 10 minutes tea" }] } });
  await pass(50);
  says("mascot", "Ten minutes, starting now.", 900);
  assert.deepEqual(lines(), ["Tea, ten minutes.", "Tea 10:00", "Ten minutes, starting now."]);
  assert.equal(log.byClass("live-did").length, 1);
});

test("the mascot hears how loud it is, some sixteen times a second and only while it is", async () => {
  await begun();
  asked.length = 0;
  await pass(1_000);
  assert.deepEqual(asked.filter((a) => a.startsWith("loud")), []);
  for (let i = 0; i < 10; i++) {
    line.loud = i % 2 ? 0.25 : 0.75;
    await pass(100);
  }
  line.loud = 0;
  await pass(3_000);
  const told = asked.filter((a) => a.startsWith("loud"));
  assert.ok(told.length >= 8 && told.length <= 18, String(told.length));
  assert.equal(told.at(-1), "loud 0 0");
});

test("asked to, it closes the microphone of the talk itself", async () => {
  await begun();
  place.mute();
  await pass(50);
  assert.deepEqual([line.muted, asked.at(-1)], [[true], "muted"]);
  place.mute();
  await pass(50);
  assert.deepEqual(line.muted, [true], "said twice it isn't opened again");
});

test("a wish that fails, or that nobody understood, is answered all the same", async () => {
  await begun();
  tells({ type: "session.delegation.created", delegation: { id: "d1" } });
  await pass(3_500);
  assert.match(line.sent.at(-1).content, /say it again/);
  does = async () => { throw new Error("no"); };
  says("user", "Open the thing.", 100);
  tells({ type: "session.delegation.created", delegation: { id: "d2" } });
  await pass(1_000);
  assert.deepEqual([line.sent.at(-1).delegation_id, line.sent.at(-1).content], ["d2", "That didn't work."]);
});

test("the same words are not done twice", async () => {
  await begun();
  says("user", "Set a timer for tea.", 100);
  tells({ type: "session.delegation.created", delegation: { id: "d1" } });
  await pass(1_000);
  tells({ type: "session.delegation.created", delegation: { id: "d2" } });
  await pass(3_500);
  assert.equal(asked.filter((a) => a.startsWith("does")).length, 1);
  assert.match(line.sent.at(-1).content, /say it again/);
});

test("muted is said, and unmuted again", async () => {
  await begun();
  const mute = talk.bar.byClass("tool")[0];
  fire(mute, "click");
  await pass(50);
  assert.deepEqual([line.muted, asked.at(-1), status(), mute.title], [[true], "muted", "Microphone off", "Unmute the microphone"]);
  fire(mute, "click");
  await pass(50);
  assert.deepEqual([line.muted, asked.at(-1), status()], [[true, false], "on", "Listening"]);
});

test("a minute of silence ends it, but not while the mascot speaks or something is done", async () => {
  await begun();
  await pass(50_000);
  line.loud = 0.5;
  await pass(30_000);
  line.loud = 0;
  does = () => new Promise(() => {});
  tells({ type: "delegation.created", item: { id: "d", content: [{ text: "look it up" }] } });
  await pass(SILENCE_MS + 5_000);
  assert.equal(talk.on(), true);
  does = null;
  talk.end();
  await begun();
  await pass(SILENCE_MS + 1_000);
  assert.deepEqual([talk.on(), asked.at(-2)], [false, "end 7 silence"]);
  assert.equal(lines().at(-1), "It was quiet, so I hung up.");
});

test("hung up while it is still connecting, everything is let go of", async () => {
  let let_go;
  Bridge.liveOpen = () => new Promise((done) => (let_go = () => done({ id: 7, way: "codex" })));
  fire(talk.button, "click");
  await pass(50);
  fire(talk.button, "click");
  assert.equal(talk.on(), false);
  let_go();
  await pass(50);
  assert.deepEqual([asked, line], [["talks", "stops", "quiet", "end 7 user"], null], "the microphone is never opened");
});

test("where nobody is signed in one can do that, and then the talk begins by itself", async () => {
  const open = Bridge.liveOpen;
  Bridge.liveOpen = async () => { throw "signed-out"; };
  let signs;
  Bridge.liveSignIn = (anew) => (asked.push(`signs in ${anew}`), new Promise((yes, no) => (signs = { yes, no })));
  Bridge.liveSignInStop = async () => (asked.push("not now"), signs.no("stopped"));
  fire(talk.button, "click");
  await pass(50);
  const view = log.byClass("live-why")[0];
  const press = async (n) => (fire(view.byClass("act")[n], "click"), pass(50));
  assert.deepEqual([view.textContent, view.byTag("code").length], ["Sign in with your ChatGPT account to talk.Continue with ChatGPTAPI key or another", 0]);
  await press(0);
  assert.deepEqual([view.textContent, asked.at(-1)], ["Getting ready…Cancel", "signs in false"]);
  await press(0);
  assert.match(view.textContent, /^You aren't signed in\.Continue with ChatGPT/);
  await press(0);
  signs.no("codex-gone");
  await pass(50);
  assert.match(view.textContent, /^I couldn't start Codex\..*codex-gone$/);
  await press(0);
  Bridge.liveOpen = open;
  signs.yes();
  await pass(50);
  assert.deepEqual([talk.on(), log.byClass("live-why").length, asked.at(-1)], [true, 0, "call 7 the offer vesper"]);
});

test("why there is no talk is said with a word to report and something to do about it", async () => {
  Bridge.liveOpen = async () => { throw "codex-old"; };
  fire(talk.button, "click");
  await pass(50);
  const why = log.byClass("live-why")[0];
  assert.equal(why.byClass("answer")[0].textContent, "This version of Codex can't talk. Update it and try again.");
  assert.deepEqual([why.byTag("code")[0].textContent, why.byClass("act").map((b) => b.textContent)], ["codex-old", ["Try again"]]);
  assert.ok(!asked.some((a) => a.startsWith("end")), "there was nothing to end");
  // Whatever comes up that is no word of ours isn't shown.
  Bridge.liveOpen = async () => { throw new Error("something long, with what was said in it"); };
  fire(why.byClass("act")[0], "click");
  await pass(50);
  assert.equal(log.byTag("code").at(-1).textContent, "broken");
});

test("the end that Rust tells of is this talk's, and isn't told back", async () => {
  await begun();
  talk.news({ id: 6, state: "over", why: "locked" });
  assert.equal(talk.on(), true);
  talk.news({ id: 7, state: "over", why: "locked" });
  assert.deepEqual([talk.on(), line.closed, lines().at(-1)], [false, 1, "The screen was locked, so I hung up."]);
  assert.ok(!asked.some((a) => a.startsWith("end")));
});
