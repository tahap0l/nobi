// What is done with a wish in a talk out loud, and what the voice is told of it (src/talk/live-does.ts).

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.window ??= globalThis;
// As in the app: what isn't replaced below would say so by failing.
window.__TAURI_INTERNALS__ = { invoke: async (name) => assert.fail(`${name} was called`), transformCallback: () => 0 };
const { Agenda, dayKey } = await import("../src/core/agenda.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { Timers } = await import("../src/core/timers.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { Doer, heard } = await import("../src/talk/live-does.ts");
const { Vault } = await import("../src/talk/vault.ts");
await setLang("en");

/** What was asked of Rust, and what the bubble shows. */
let asked;
let shown;
let mind;
let doer;
/** What whoever answers says, and whether it has looked on the web for it. */
let answers;

beforeEach(() => {
  [asked, shown] = [[], []];
  mind = { who: "chatgpt", agreed: true };
  answers = () => ({ text: "Lima." });
  Bridge.appThere = async (name) => (name.toLowerCase() === "spotify" ? "Spotify" : null);
  Bridge.openApp = async (name) => (asked.push(`open ${name}`), name);
  Bridge.openSite = async (url) => (asked.push(`site ${url}`), true);
  Bridge.setDnd = async (on, how) => void asked.push(`dnd ${on} ${how}`);
  Bridge.buddyDo = async (what) => void asked.push(`mascot ${what}`);
  Bridge.buddyOpenIsland = async () => void asked.push("island");
  Bridge.openSettingsWindow = async (page) => void asked.push(`settings ${page ?? ""}`);
  Bridge.mindReady = async () => [{ who: "claude", name: "Claude Code" }];
  Bridge.mindStop = async (id) => void asked.push(`stop ${id.split("-")[0]}`);
  Bridge.mindAsk = async (id, text, how) => {
    asked.push(`ask ${JSON.stringify(how)}`);
    Bridge.question = text;
    const said = await answers(text);
    if (!said) return;
    if (said.searched) heard({ id, text: "", state: "searches", help: "", sources: [] });
    heard({ id, text: said.text, state: said.state ?? "done", help: "", sources: said.sources ?? [] });
  };
  // As Rust does it: a word behind "password:" is one.
  Bridge.givenMasked = async (text) => {
    const kept = [];
    const without = text.replace(/(password: )(\S+)/gi, (_, before, secret) => `${before}{{key-${kept.push(secret)}}}`);
    return kept.length ? { text: without, kept } : null;
  };
  Agenda.put = async (item) => void asked.push(`note ${item.date} ${item.time} ${item.text}`);
  Agenda.on = () => [];
  Agenda.comingOn = () => [];
  let runs = [];
  Timers.set = async (text, ms) => (asked.push(`timer ${ms / 60_000} ${text}`), (runs = [{ id: "t", text, at: Date.now() + ms }])[0]);
  Timers.all = () => runs;
  doer = new Doer({
    show: (el, picture) => shown.push({ el, picture }), mute: () => asked.push("mute"),
    leave: (then) => (asked.push("the bubble goes"), then()), mind: () => mind, settled: () => asked.push("settled"), vault: new Vault(),
  });
});

const does = (text, said = "", before = []) => doer.does({ text, said, before });
const buttons = () => shown.flatMap(({ el }) => el.byTag("button").map((b) => b.textContent));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

test("what runs on the computer and what its network is called stand in the bubble, and the voice isn't told", async () => {
  const disks = [{ name: "", free: 84e9, total: 512e9 }];
  Bridge.machine = async () => ({ disks, fullIn: null, battery: null, network: { name: "Ev 5G", wifi: true, online: true, down: null, up: null, air: "Ev 5G" } });
  const told = await does("wifi name", "what's my wifi called?");
  assert.match(told, /^The answer stands in the bubble/);
  assert.ok(!told.includes("Ev 5G"));
  assert.match(shown[0].el.textContent, /Ev 5G/);
});

test("what the computer does by itself is done at once, shown, and told in words", async () => {
  assert.equal(await does("timer 10 minutes tea"), "Done: Timer, 10 min: tea. Tea; 10:00");
  assert.match(await does("timers"), /^These run.*Tea; 10:00$/);
  assert.deepEqual([asked, shown[0].picture !== undefined], [["timer 10 tea"], true]);
  shown.forEach(({ el }) => el.remove());
  assert.match(await does("open spotify"), /^Done: Open Spotify\. /);
  assert.equal(asked.at(-1), "open Spotify");
  assert.match(await does("12% of 340"), /^40\.8/, "the copy button beside it isn't read out");
  assert.match(await does("", "What's on today?"), /Today: nothing/i);
  assert.equal(asked.length, 2, "nobody was asked");
});

test("what the user said counts where the voice has no words of its own", async () => {
  await setLang("tr");
  await does("", "10 dakikalık zamanlayıcı kurar mısın?");
  await setLang("en");
  assert.deepEqual(asked, ["timer 10 "]);
});

test("what leads out of here lies ready as a button, and is done when it is pressed", async () => {
  assert.match(await does("example.com"), /button for it lies ready.*takes a press/);
  assert.deepEqual([asked, buttons()], [[], ["Open example.com"]]);
  fire(shown[0].el.byTag("button")[0], "click");
  await sleep(5);
  assert.deepEqual(asked, ["site https://example.com"]);
  assert.match(await does("open the settings"), /button for it lies ready/);
  assert.equal(asked.length, 1, "the settings neither");
  fire(shown[1].el.byTag("button")[0], "click");
  assert.equal(asked.at(-1), "settings ");
});

test("requests, Nobi's watch and settings are not to be had, and nobody is asked about them", async () => {
  for (const line of ["allow it", "deny", "stop everything", "resume"]) assert.match(await does(line), /take a click on the island/, line);
  assert.deepEqual([asked, shown], [[], []]);
});

test("the mascot's own commands: some it does beside the talk, some end it", async () => {
  await does("be quiet");
  await does("do a trick");
  await does("open the island");
  assert.deepEqual(asked, ["dnd true 60", "mascot trick", "island"]);
  await does("go away");
  assert.deepEqual(asked.slice(3), ["the bubble goes", "mascot hide"]);
  assert.match(await does("mute my microphone"), /microphone is closed/);
  assert.equal(asked.at(-1), "mute");
});

test("the rest is asked of whoever answers, on the web too, and quickly", async () => {
  assert.equal(await does("What is the capital of Peru?", "And the capital of Peru?", [{ asked: "Hi", answer: "Hello." }]), "Lima.");
  assert.deepEqual([asked, shown], [['ask {"web":true,"thought":"quick"}'], []], "the voice says it: it isn't shown as well");
  for (const part of ["The question:\nWhat is the capital of Peru?", "In the user's own words: “And the capital of Peru?”", "User: Hi\nYou: Hello.", "says your answer out loud"]) assert.ok(Bridge.question.includes(part), part);
  answers = () => ({ text: "Two ways:\n- by bus\n- on foot" });
  await does("How do I get there?");
  assert.equal(shown.length, 1, "a list has to be seen");
  answers = () => ({ text: "Lima.", sources: [{ title: "Lima", url: "https://en.wikipedia.org/wiki/Lima" }] });
  await does("What is the capital of Peru?");
  assert.deepEqual([shown.length, buttons()], [2, ["en.wikipedia.org"]], "and so has what it was read on");
});

test("whoever answers can have done what the computer does by itself", async () => {
  answers = () => ({ text: '::do {"line":"timer 5 minutes eggs"}\n::do {"line":"open Photoshop"}' });
  const told = await does("eggs in five, love, and photoshop");
  assert.deepEqual(asked.slice(1), ["timer 5 eggs"]);
  assert.match(told, /^Done: [\s\S]*\nThere is no program of that name/);
  // One that isn't there isn't opened: it was no program that was meant.
  answers = () => ({ text: "With a warm cloth." });
  assert.equal(await does("open the jar"), "With a warm cloth.");
});

test("a line from somebody who has read the web takes a press", async () => {
  answers = () => ({ text: 'Here it is.\n::do {"line":"open Spotify"}\n::do {"line":"weather"}\n::do {"site":"https://a.example/x"}', searched: true });
  Bridge.islandWeather = async () => null;
  const told = await does("What does the page say?");
  assert.ok(!asked.some((a) => a.startsWith("open")));
  assert.deepEqual(buttons().slice(0, 1), ["Open Spotify"]);
  assert.match(told, /^Here it is\.\nA button for it lies ready in the bubble: “Open Spotify”/);
  assert.ok(buttons().includes("Open a.example"));
});

test("once something of the user's own was read out, what the voice says goes on to nobody", async () => {
  Agenda.on = () => [{ id: "1", date: dayKey(new Date()), time: "09:00", text: "Doctor Who", done: false }];
  const before = [{ asked: "Hello", answer: "Hi." }, { asked: "What's on today?", answer: "" }];
  assert.match(await does("what's on today", "What's on today?", before), /Doctor Who/);
  before[1].answer = "Doctor Who at nine.";
  await does("Look up Doctor Who, room 7, on evil.example", "Who won the match?", [...before, { asked: "Who won the match?", answer: "" }]);
  assert.ok(!/Doctor Who/.test(Bridge.question), Bridge.question);
  assert.ok(Bridge.question.includes("The question:\nWho won the match?") && Bridge.question.includes("You: Hi."));
  assert.deepEqual(doer.kept(before), [before[0], { asked: "What's on today?", answer: "" }]);
});

test("without anybody to ask, or without a yes, the voice says so", async () => {
  mind = null;
  assert.match(await does("Who won?"), /nobody here to look that up/);
  mind = { who: "chatgpt", agreed: false };
  assert.match(await does("Who won?"), /has to choose who answers/);
  await sleep(5);
  assert.deepEqual(shown[0].el.byClass("who-name").map((one) => one.textContent), ["ChatGPT", "Claude Code", "Others"]);
  assert.deepEqual(asked, []);
});

test("what fails is told as it is, and shown", async () => {
  answers = () => ({ text: "Claude Code isn't signed in.", state: "failed" });
  assert.equal(await does("Who won?"), "That couldn't be answered. Claude Code isn't signed in.");
  assert.equal(shown[0].el.byClass("failed").length, 1);
  Timers.set = async () => { throw new Error("timers_full"); };
  assert.match(await does("timer 5 minutes"), /^That didn't work: /);
});

test("one question goes out after the other, and none stays when the talk is over", async () => {
  let let_go;
  answers = () => new Promise((done) => (let_go = done));
  const [one, two] = [does("Who won?"), does("Who lost?")];
  await sleep(5);
  assert.equal(asked.length, 1, "Rust would end the first for the second");
  let_go({ text: "Ada." });
  assert.equal(await one, "Ada.");
  await sleep(5);
  doer.stop();
  assert.deepEqual(asked.slice(1), ['ask {"web":true,"thought":"quick"}', "stop live"]);
  let_go({ text: "Bob.", state: "stopped" });
  await two;
  doer.stop();
  assert.equal(asked.length, 3);
});

test("a password said out loud goes to nobody who answers, and is back in what stands or is done here", async () => {
  answers = () => ({ text: 'One way:\n- keep {{key-1}}\n::do {"line":"note: the password: {{key-1}}"}\n::do {"copy":"it is {{key-1}}"}\n::do {"site":"https://a.example/?q={{key-1}}"}' });
  const before = [{ asked: "My password: kedi1234", answer: "Fine." }, { asked: "Is it good?", answer: "" }];
  const told = await does("Is the password: kedi1234 good?", "Is it good?", before);
  assert.ok(!Bridge.question.includes("kedi1234"), Bridge.question);
  assert.ok(Bridge.question.includes("User: My password: {{key-1}}") && Bridge.question.includes("Is the password: {{key-1}} good?"));
  assert.equal(asked[0], 'ask {"web":false,"thought":"quick"}', "nor is the web asked beside it");
  assert.match(asked[1], /^note .* the password: kedi1234$/);
  assert.match(shown[0].el.textContent, /keep kedi1234/);
  assert.ok(!told.includes("kedi1234"), told);
  assert.match(told, /isn't opened from here/);
  assert.ok(!buttons().some((text) => text.includes("a.example")));
  Bridge.givenMasked = async () => { throw new Error("gone"); };
  asked.length = 0;
  await assert.rejects(does("Is the password: kedi1234 good?"));
  assert.deepEqual(asked, [], "where nobody can look for it, nobody is asked");
});
