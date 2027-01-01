// A talk with the mascot from the press of the wave to its end (src/talk/live.ts), with a pretend line.

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const { Bridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { talking } = await import("../src/talk/live.ts");
const { signingNews } = await import("../src/talk/live-signin.ts");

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
/** Whether the user is there to talk. */
let there;
/** What the voice was told before the first word. */
let told;

beforeEach(async () => {
  setLang("en");
  [asked, line, does, kept, there] = [[], null, async () => "Done.", null, true];
  Bridge.liveOpen = async () => (asked.push("open"), { id: 7, way: "key" });
  Bridge.liveCall = async (id, offer, prompt, voice) => (asked.push(`call ${id} ${offer} ${voice}`), (told = prompt), "the answer");
  Bridge.liveStands = async (_, state, works) => void asked.push(works ? `${state}, works` : state);
  Bridge.liveLoud = async (_, user, voice) => void asked.push(`loud ${user} ${voice}`);
  Bridge.liveEnd = async (id, why) => void asked.push(`end ${id} ${why}`);
  log = document.createElement("div");
  const open = async (tells, devices) => {
    line = {
      tells, devices, sent: [], muted: [], closed: 0, loud: 0,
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
    there: () => there,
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

test("the wave's name is in the language the bubble has by now", async () => {
  await setLang("tr");
  assert.deepEqual([talk.button.title, talk.button.getAttribute("aria-label")], ["Konuş", "Konuş"]);
  await setLang("en");
  assert.equal(talk.button.title, "Talk");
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
  await pass(65_000);
  assert.equal(talk.on(), true);
  does = null;
  talk.end();
  await begun();
  await pass(61_000);
  assert.deepEqual([talk.on(), asked.at(-2)], [false, "end 7 silence"]);
  assert.equal(lines().at(-1), "It was quiet, so I hung up.");
});

test("how long a silence may last, and the voice, are the user's to say", async () => {
  State.settings = { ...State.settings, talkSilence: 30, talkVoice: "cinder" };
  await begun();
  assert.equal(asked.at(-2), "call 7 the offer cinder");
  await pass(29_000);
  assert.equal(talk.on(), true);
  await pass(2_000);
  assert.equal(talk.on(), false);
  State.settings = { ...State.settings, talkSilence: 60, talkVoice: "" };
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

/** Presses the wave where nobody is signed in, and gives what is shown then. `size`: what there is to fetch first. */
async function offered(size = 0) {
  Bridge.liveOpen = async () => { throw "nobody"; };
  Bridge.liveSigning = async () => ({ state: "", percent: 0, why: "", size });
  Bridge.liveSignIn = async (anew) => void asked.push(`signs in ${anew}`);
  Bridge.liveSignInStop = async () => (asked.push("not now"), goes("", { why: "stopped" }));
  fire(talk.button, "click");
  await pass(50);
  const view = log.byClass("live-why")[0];
  return { view, press: async (n) => (fire(view.byClass("act")[n], "click"), pass(50)) };
}
const goes = (state, more) => signingNews({ state, percent: 0, why: "", size: 0, ...more });

test("where nobody is signed in one can do that, and then the talk begins by itself", async () => {
  const open = Bridge.liveOpen;
  const { view, press } = await offered();
  assert.equal(view.textContent, "Sign in with your ChatGPT account to talk.Continue with ChatGPTWith an API key");
  await press(0);
  goes("starts");
  assert.deepEqual([view.textContent, asked.at(-1)], ["Getting ready…Cancel", "signs in false"]);
  goes("browser");
  assert.match(view.textContent, /^Sign in in your browser/);
  await press(0);
  assert.match(view.textContent, /^You aren't signed in\.Continue with ChatGPT/);
  await press(0);
  goes("", { why: "codex-gone" });
  assert.equal(view.textContent, "I couldn't start Codex.Continue with ChatGPTWith an API key");
  await press(0);
  Bridge.liveOpen = open;
  goes("in");
  await pass(50);
  assert.deepEqual([talk.on(), log.byClass("live-why").length, asked.at(-1)], [true, 0, "call 7 the offer vesper"]);
});

test("what has to be fetched first is on the button, and how much of it is here", async () => {
  const { view, press } = await offered(173);
  assert.equal(view.byClass("act")[0].textContent, "Continue with ChatGPT (173 MB)");
  await press(0);
  goes("fetches", { percent: 42 });
  const bar = view.byClass("live-get")[0];
  assert.deepEqual([view.byClass("answer")[0].textContent, bar.hidden, bar.childNodes[0].style.width], ["Downloading… 42%", false, "42%"]);
  const cancel = view.byClass("act")[0];
  goes("fetches", { percent: 43 });
  assert.ok(cancel === view.byClass("act")[0], "the button stays under the pointer");
  goes("starts");
  assert.deepEqual([view.byClass("answer")[0].textContent, bar.hidden], ["Getting ready…", true]);
  for (const [why, says] of [
    ["fetch:room:1586", "There isn't enough room on the disk: 1.6 GB must be free."],
    ["fetch:offline", "I can't reach the file. Check your connection."],
    ["fetch:broken", "The file came damaged, so I deleted it. Try again."],
    ["fetch:disk", "I couldn't write the file to the disk."],
  ]) {
    goes("", { why, size: 173 });
    assert.equal(view.textContent, `${says}Continue with ChatGPT (173 MB)With an API key`);
  }
});

test("signed in while the user is somewhere else, no microphone opens", async () => {
  const { press } = await offered();
  await press(0);
  there = false;
  goes("in");
  await pass(50);
  assert.deepEqual([talk.on(), log.childElementCount], [false, 0]);
  there = true;
  // Nor when it was not here that he pressed it.
  await offered();
  goes("in");
  await pass(50);
  assert.deepEqual([talk.on(), log.childElementCount], [false, 0]);
});

test("a second press of the wave finds the one that goes on, not another one below it", async () => {
  await offered(173);
  Bridge.liveSigning = async () => ({ state: "fetches", percent: 7, why: "", size: 0 });
  fire(talk.button, "click");
  await pass(50);
  assert.deepEqual(log.byClass("live-why").map((view) => view.textContent), ["Downloading… 7%Cancel"]);
  assert.equal(log.childElementCount, 1);
});

test("why there is no talk is said in one plain sentence, with something to do about it", async () => {
  Bridge.liveOpen = async () => { throw "codex-old"; };
  fire(talk.button, "click");
  await pass(50);
  const why = log.byClass("live-why")[0];
  assert.equal(why.textContent, "This version of Codex can't talk. Update it and try again.Try again");
  assert.ok(!asked.some((a) => a.startsWith("end")), "there was nothing to end");
  // Whatever comes up, no more than that is shown of it: the word for it stands in the log.
  Bridge.liveOpen = async () => { throw new Error("something long, with what was said in it"); };
  fire(why.byClass("act")[0], "click");
  await pass(50);
  assert.equal(log.byClass("live-why").at(-1).textContent, "That didn't work. Try again.Try again");
  assert.equal(log.byTag("code").length, 0);
});

test("the end that Rust tells of is this talk's, and isn't told back", async () => {
  await begun();
  talk.news({ id: 6, state: "over", why: "locked" });
  assert.equal(talk.on(), true);
  talk.news({ id: 7, state: "over", why: "locked" });
  assert.deepEqual([talk.on(), line.closed, lines().at(-1)], [false, 1, "The screen was locked, so I hung up."]);
  assert.ok(!asked.some((a) => a.startsWith("end")));
});

// ── What the user has set on the page Voice ───────────────────────────────────

test("a talk goes through the microphone and the speaker the user chose, in the language they chose", async () => {
  const was = State.settings;
  const [mic, speaker] = [{ id: "m2", name: "Headset" }, { id: "s2", name: "Headset" }];
  State.settings = { ...was, talkMic: mic, talkSpeaker: speaker, talkLang: "de", mascotTheme: "owl" };
  try {
    await begun();
    assert.deepEqual(line.devices, { mic, speaker });
    assert.match(told, /- Speak German \(Deutsch\)\./);
    assert.equal(asked.at(-2), "call 7 the offer flitz", "a voice made for that language");
    talk.end();
    // None chosen: the system's own, and the language Nobi speaks.
    State.settings = was;
    await begun();
    assert.deepEqual(line.devices, { mic: { id: "", name: "" }, speaker: { id: "", name: "" } });
    assert.match(told, /- Speak English/);
  } finally {
    State.settings = was;
  }
});

test("where the user doesn't want to talk over it, it isn't sent the microphone while it speaks", async () => {
  const was = State.settings;
  State.settings = { ...was, talkOver: false };
  try {
    await begun();
    assert.match(told, /The user isn't heard while you speak/);
    const heard = [];
    line.hears = (on) => void heard.push(on);
    await pass(200);
    assert.deepEqual(heard, [], "nobody speaks: it listens");
    line.loud = 0.6;
    await pass(200);
    assert.deepEqual(heard, [false], "its voice is heard: what is said into it doesn't reach it");
    line.loud = 0;
    await pass(150);
    assert.deepEqual(heard, [false], "a breath between two words is no end");
    await pass(400);
    assert.deepEqual(heard, [false, true], "it has finished, and listens again");
    assert.deepEqual(line.muted, [], "the microphone was never closed for it");
  } finally {
    State.settings = was;
  }
});

test("it can be talked over unless the user says otherwise", async () => {
  await begun();
  assert.match(told, /When the user begins to speak, stop at once/);
  const heard = [];
  line.hears = (on) => void heard.push(on);
  line.loud = 0.6;
  await pass(300);
  assert.deepEqual(heard, []);
});

test("what is said isn't written down where the user has switched that off, and the end still is", async () => {
  const was = State.settings;
  State.settings = { ...was, talkText: false };
  try {
    await begun();
    says("user", "What's on tomorrow?", 100);
    says("mascot", "The dentist at nine.", 2_000);
    await pass(50);
    assert.deepEqual(lines(), []);
    // What it did stands there as a short list all the same: a slip for each thing, with its button.
    const slip = document.createElement("div");
    slip.textContent = "Tea 9:55";
    place.show(slip, "M0 0");
    assert.deepEqual(log.byClass("live-did").map((did) => did.textContent), ["Tea 9:55"]);
    talk.news({ id: 7, state: "over", why: "locked" });
    assert.deepEqual(lines(), ["Tea 9:55", "The screen was locked, so I hung up."]);
    assert.deepEqual(kept, [{ asked: "What's on tomorrow?", answer: "The dentist at nine." }], "the bubble goes on from it all the same");
  } finally {
    State.settings = was;
  }
});
