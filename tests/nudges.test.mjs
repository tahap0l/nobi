// What the mascot says by itself: what the island finds to say (src/island/nudges.ts), how the bubble puts it
// (src/talk/says.ts), and the hat for a birthday. When it may is src-tauri/src/nudge.rs. The clock stands at four
// past nine on Thursday, 24 December 2026.

import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fire } from "./fake-dom.mjs";

process.env.TZ = "Europe/Istanbul";
globalThis.location ??= { search: "" };
window.addEventListener ??= () => {};
const NOW = new Date(2026, 11, 24, 9, 4);
mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: NOW });
const { Agenda } = await import("../src/core/agenda.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { Events } = await import("../src/core/events.ts");
const { Focus } = await import("../src/core/focus.ts");
const { isBirthday, Me } = await import("../src/core/me.ts");
const { tellMe } = await import("../src/core/me-tell.ts");
const { wornNow, wornToday } = await import("../src/core/outfit.ts");
const { Weather } = await import("../src/core/readings.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { factsFor, lookWhoWaits } = await import("../src/island/nudges.ts");
const { sayingOf } = await import("../src/talk/says.ts");
await setLang("en");

const DAY = "2026-12-24";
const soon = () => new Promise((done) => setImmediate(done));
Agenda.load();
let events = [];
Bridge.calendarDays = async () => ({ calendars: [{ id: "work", name: "Work", color: 2 }], events });
Events.load();
await soon();
const only = async (...items) => {
  for (const { id } of [...Agenda.all()]) await Agenda.remove(id);
  for (const [id, time, more] of items) await Agenda.put({ id, text: id, date: DAY, time, done: false, ...more });
};
const island = { flash() {}, react() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showSession() {}, showRecap: async () => {}, showNews: () => false };
Bridge.notify = Bridge.log = async () => {};
const send = (session, event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: session, cwd: `/w/${session}`, ...extra });

const told = [];
Bridge.nudgeSet = async (...said) => void told.push(["set", ...said]);
Bridge.nudgeHeard = async (...said) => void told.push(["heard", ...said]);
Bridge.buddyOpenIsland = async () => void told.push(["island"]);
/** The bubble with those facts in it: its lines, its buttons, and what a press leads to. */
function bubble(reason, facts) {
  const ends = [];
  const hands = { close() {}, ask() {}, listens: () => void told.push(["listens"]), over: () => ends.forEach((then) => then(true)), onShut() {}, onEnd: (then) => ends.push(then) };
  const el = sayingOf(reason, JSON.stringify(facts), hands);
  const all = [...el.descendants()];
  const words = (of) => of.textContent.replace(/\s+/g, " ").trim();
  return {
    says: all.filter((e) => e.classList?.contains("answer") || e.classList?.contains("note")).map(words),
    rows: all.filter((e) => e.classList?.contains("row")).map(words),
    buttons: all.filter((e) => e.tagName === "BUTTON").map(words),
    press: (name) => fire(all.find((e) => e.tagName === "BUTTON" && words(e) === name), "click"),
    runsOut: () => ends.forEach((then) => then(false)),
  };
}

afterEach(async () => {
  await only();
  events = [];
  State.sessions = [];
  State.approvals = [];
  State.paused = false;
  State.mode = "compact";
  Object.assign(State.settings, { saysMorning: "ask", islandWeatherCity: "", islandHidden: [], weatherTimes: [] });
  Me.heard({ name: "", birthday: "", words: {} });
  if (Focus.running) Focus.stop();
  told.length = 0;
});

test("the morning has what is still ahead, by its time, and three of it at most", async () => {
  await tellMe("name", "Ada");
  await only(["call the bank", "10:00"], ["yesterday's news", "08:00"], ["water the plants", null], ["done already", "11:00", { done: true }], ["dentist", "16:30"], ["cinema", "20:00"]);
  const facts = factsFor("morning", 0);
  assert.deepEqual(facts.rows.map((row) => `${row.time} ${row.text}`.trim()), ["Water the plants", "10:00 Call the bank", "16:30 Dentist"]);
  assert.deepEqual([facts.name, facts.more, facts.weather], ["Ada", 1, ""]);
  const said = bubble("morning", facts);
  assert.deepEqual(said.says, ["Good morning, Ada", "+1", "Shall I do this every morning?"]);
  assert.deepEqual(said.rows, ["Water the plants", "10:00Call the bank", "16:30Dentist"]);
});

test("a morning with nothing in it is not spoken of", async () => {
  assert.equal(factsFor("morning", 0), null);
  await only(["breakfast", "07:00"]);
  assert.equal(factsFor("morning", 0), null, "over is over");
});

test("it asks once whether it should, and takes the answer", async () => {
  await only(["call the bank", "10:00"]);
  const first = bubble("morning", factsFor("morning", 0));
  assert.deepEqual(first.buttons, ["Yes", "No"]);
  first.press("Yes");
  assert.deepEqual(told.splice(0), [["set", "morning", true], ["heard", "morning", true]]);
  State.settings.saysMorning = "on";
  const next = bubble("morning", factsFor("morning", 0));
  assert.deepEqual([next.says, next.buttons], [["Good morning"], ["Not this again"]]);
  next.press("Not this again");
  assert.deepEqual(told.splice(0), [["set", "morning", false], ["heard", "morning", true]]);
  bubble("morning", factsFor("morning", 0)).runsOut();
  assert.deepEqual(told, [["heard", "morning", false]]);
});

test("whoever was away hears what ended since, and what failed first", async () => {
  for (const [name, minutes] of [["before", 0], ["shop", 20], ["docs", 25], ["seen", 30]]) {
    mock.timers.setTime(NOW.getTime() + minutes * 60_000);
    send(name, "UserPromptSubmit", { prompt: "do it" });
    send(name, name === "docs" ? "StopFailure" : "Stop", name === "docs" ? { error: "server_error" } : {});
  }
  State.session("seen").fresh = false;
  send("busy", "UserPromptSubmit", { prompt: "go on" });
  const facts = factsFor("back", NOW.getTime() + 60_000);
  assert.deepEqual(facts.rows.map(({ text, is }) => `${text}: ${is}`), ["docs: Error", "shop: Done"]);
  assert.match(facts.rows[0].bar, /^--cal: \S+$/);
  const said = bubble("back", facts);
  assert.deepEqual([said.says, said.buttons], [["While you were away"], ["Show", "Not this again"]]);
  said.press("Show");
  assert.deepEqual(told, [["heard", "back", true], ["island"]]);
  assert.equal(factsFor("back", NOW.getTime() + 60 * 60_000), null);
  // With nothing in the day, that is what the morning has to tell.
  State.settings.saysMorning = "on";
  const night = bubble("morning", factsFor("morning", NOW.getTime() + 60_000));
  assert.deepEqual([night.says, night.rows, night.buttons], [["Good morning"], ["docsError", "shopDone"], ["Show", "Not this again"]]);
  mock.timers.setTime(NOW.getTime());
});

test("an agent that waits is named, with how long it has, unless the island is open before the user", () => {
  send("shop", "UserPromptSubmit", { prompt: "do it" });
  Object.assign(State.session("shop"), { state: "question", stateSince: NOW.getTime() - 4 * 60_000 });
  send("docs", "UserPromptSubmit", { prompt: "do it" });
  Object.assign(State.session("docs"), { state: "elsewhere", stateSince: NOW.getTime() - 60_000 });
  const said = bubble("waits", factsFor("waits", 0));
  assert.deepEqual([said.says, said.buttons], [["shop has been waiting for 4 minutes."], ["Show", "Not this again"]]);
  State.mode = "expanded";
  assert.equal(factsFor("waits", 0), null);
});

test("Rust hears of whoever has waited for three minutes, once, and when nobody does any more", () => {
  const chains = [];
  Bridge.nudgeWaits = async (chain) => void chains.push(chain);
  lookWhoWaits();
  send("shop", "UserPromptSubmit", { prompt: "do it" });
  Object.assign(State.session("shop"), { state: "elsewhere", stateSince: NOW.getTime() - 2 * 60_000, parents: [41, 7] });
  lookWhoWaits();
  assert.deepEqual(chains, [], "two minutes are nothing");
  for (const minutes of [1, 2, 9]) lookWhoWaits(NOW.getTime() + minutes * 60_000);
  assert.deepEqual(chains, [[41, 7]]);
  State.session("shop").state = "working";
  lookWhoWaits();
  assert.deepEqual(chains, [[41, 7], null]);
});

test("while somebody focuses, or Nobi is paused, there is less to say", async () => {
  await only(["call the bank", "10:00"]);
  send("shop", "UserPromptSubmit", { prompt: "do it" });
  State.session("shop").state = "question";
  Focus.start(25);
  assert.deepEqual([factsFor("morning", 0), factsFor("waits", 0)?.session], [null, "shop"]);
  Focus.stop();
  State.paused = true;
  assert.equal(factsFor("waits", 0), null);
});

test("the weather is told where it is worth a word, and its card is not put away", async () => {
  const F = JSON.parse(readFileSync(new URL("./fixtures/forecast.json", import.meta.url), "utf8"));
  mock.timers.setTime(F.asOf);
  Bridge.islandWeather = async () => ({ ...F, now: { ...F.now, code: 61 } });
  State.settings.islandWeatherCity = "istanbul";
  Weather.want();
  for (let i = 0; i < 6; i++) await Promise.resolve();
  const facts = factsFor("rain", 0);
  assert.ok(facts?.weather, "it rains");
  const said = bubble("rain", facts);
  assert.deepEqual([said.says, said.buttons], [[facts.weather], ["Not this again"]]);
  State.settings.islandHidden = ["weather"];
  assert.equal(factsFor("rain", 0), null);
  mock.timers.setTime(NOW.getTime());
});

test("a birthday is wished once, with the day for whoever has it told every morning, and the mascot dresses for it", async () => {
  await only(["call the bank", "10:00"]);
  await tellMe("birthday", "12-24");
  const said = bubble("birthday", factsFor("birthday", 0));
  assert.deepEqual([said.says, said.rows, said.buttons], [["Happy birthday!"], [], ["Thanks"]]);
  await tellMe("name", "Ada");
  State.settings.saysMorning = "on";
  const whole = bubble("birthday", factsFor("birthday", 0));
  assert.deepEqual([whole.says, whole.rows], [["Happy birthday, Ada!"], ["10:00Call the bank"]]);
  assert.equal(wornNow("season"), "party");
  assert.deepEqual(wornToday("season", { hats: 1, month: 202612, yarn: 1, day: 20261224 }), ["party", null], "before the hat it knitted");
  assert.deepEqual([wornNow("crown"), wornNow("none")], ["crown", null], "what the user chose stays on");
  await tellMe("birthday", "");
  assert.notEqual(wornNow("season"), "party");
});

const EXAM = { id: 7, kind: "exam", said: "my exam", date: DAY, time: "10:30", wished: false };

test("luck is wished with their own words, and with the day for whoever has it told every morning", async () => {
  Me.heard({ ...Me.known(), ahead: [EXAM, { ...EXAM, id: 8, kind: "birthday", said: "Kerem's birthday" }] });
  await only(["my exam", "10:30"], ["call the bank", "11:00"]);
  const said = bubble("luck", factsFor("luck", 0, NOW, 7));
  assert.deepEqual([said.says, said.rows, said.buttons], [["“My exam” · 10:30", "Good luck!"], [], ["Thanks", "Not this again"]]);
  State.settings.saysMorning = "on";
  const whole = factsFor("luck", 0, NOW, 7);
  assert.deepEqual([whole.rows.map((row) => row.text), whole.more], [["Call the bank"], 0], "the note of the very same is no news beside it");
  assert.deepEqual(factsFor("luck", 0, new Date(2026, 11, 24, 13, 0), 7).rows, [], "a good morning ends at noon");
  said.press("Not this again");
  assert.deepEqual(told.splice(0), [["set", "luck", false], ["heard", "luck", true]]);
  // Taken back meanwhile: then there is nothing to say of it.
  Me.heard({ ...Me.known(), ahead: [] });
  assert.equal(factsFor("luck", 0, NOW, 7), null);
});

test("how it went is asked once and taken up, and who had a bad day may say more", async () => {
  Me.heard({ ...Me.known(), ahead: [EXAM] });
  await only(["call the bank", "11:00"]);
  State.settings.saysMorning = "on";
  const facts = factsFor("went", 0, NOW, 7);
  assert.deepEqual(facts.rows, [], "it is about nothing else");
  const good = bubble("went", facts);
  assert.deepEqual([good.says, good.buttons], [["“My exam”", "How did it go?"], ["Good", "So-so", "Not good"]]);
  good.press("Good");
  assert.deepEqual(told.splice(0), []);
  bubble("went", facts).press("Not good");
  assert.deepEqual(told.splice(0), [["listens"]]);
  State.paused = true;
  assert.equal(factsFor("went", 0, NOW, 7), null);
});

test("who was born on 29 February has a birthday every year", () => {
  assert.ok(isBirthday("02-29", new Date(2028, 1, 29)) && !isBirthday("02-29", new Date(2028, 1, 28)));
  assert.ok(isBirthday("02-29", new Date(2027, 1, 28)) && !isBirthday("", new Date(2027, 1, 28)));
});

test("what the bubble can't read it doesn't say", () => {
  assert.equal(sayingOf("morning", "no json", {}), null);
  assert.equal(sayingOf("gossip", "{}", {}), null);
});
