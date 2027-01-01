// "Good night" in the evening (src/core/night.ts, src/talk/night.ts): what the day leaves, with one press each. Nothing
// there, and it is a good night and no more; nor does anybody get a list who is having a bad time.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
window.addEventListener ??= () => {};
const { Agenda, addDays, dayKey } = await import("../src/core/agenda.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { isBedtime } = await import("../src/core/bedtime.ts");
const { Chat, hear } = await import("../src/core/chat.ts");
const { NO_FACTS } = await import("../src/core/chat-facts.ts");
const { linesOf } = await import("../src/core/chat-lines.ts");
const { learnWords, wordsIn } = await import("../src/core/chat-words.ts");
const { Computer } = await import("../src/core/controls.ts");
const { Events } = await import("../src/core/events.ts");
const { nightOf, remindOf, takeAlong } = await import("../src/core/night.ts");
const { State } = await import("../src/core/state.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");
const { pretendFacts } = await import("../src/talk/chat.ts");
const { nightList } = await import("../src/talk/night.ts");

const TODAY = dayKey(new Date());
const TOMORROW = addDays(TODAY, 1);
const [year, month, date] = TODAY.split("-").map(Number);
/** Today at that hour: what is put off is put off from today. */
const at = (hour, minute = 0) => new Date(year, month - 1, date, hour, minute);
const NOBODY = { works: [], waits: null };
const note = (id, text, day, time = null, more = {}) => ({ id, text, date: day, time, done: false, ...more });
const find = (id) => Agenda.all().find((one) => one.id === id);

beforeEach(async () => {
  setLang("en");
  for (const one of [...Agenda.all()]) await Agenda.remove(one.id);
  pretendFacts({});
  State.settings.awakeAgents = false;
});

test("the evening begins at six, and the day goes on until five in the morning", () => {
  assert.deepEqual([17, 18, 23, 0, 4, 5, 12].map((hour) => isBedtime(at(hour, 59))), [false, true, true, true, true, false, false]);
});

test("nothing there is nothing to say", async () => {
  assert.equal(nightOf(at(22), NOBODY), null);
  await Agenda.put(note("a", "over", TODAY, null, { done: true }));
  // The pills come again tomorrow by themselves.
  await Agenda.put(note("b", "in two days", addDays(TODAY, 2)));
  assert.equal(nightOf(at(22), NOBODY), null);
  assert.equal(await nightList(at(22)), null);
});

test("what was left undone goes to tomorrow, and comes back", async () => {
  await Agenda.put(note("a", "finish the offer", TODAY, null, { star: true }));
  await Agenda.put(note("b", "gym", TODAY, "19:00"));
  await Agenda.put(note("c", "pills", TODAY, "08:00", { repeat: { every: "day", since: TODAY } }));
  const { left, next } = nightOf(at(22), NOBODY);
  assert.deepEqual(left.map((one) => one.id), ["a", "b"], "what comes again does so by itself");
  assert.equal(next, TOMORROW);
  const back = await takeAlong(left, at(22));
  assert.deepEqual([find("a").date, find("a").star, find("b").date, find("b").time], [TOMORROW, true, TOMORROW, "19:00"]);
  await back();
  assert.deepEqual([find("a").date, find("b").date], [TODAY, TODAY]);
});

test("after midnight the day that ended is meant, and the one that has begun is next", async () => {
  await Agenda.put(note("a", "send the invoice", addDays(TODAY, -1), "10:00"));
  await Agenda.put(note("b", "dentist", TODAY, "09:30"));
  const { left, next, first } = nightOf(at(0, 40), NOBODY);
  assert.deepEqual([left.map((one) => one.id), next, first.text, first.remind], [["a"], TODAY, "Dentist", "08:30"]);
  const back = await takeAlong(left, at(0, 40));
  assert.deepEqual([find("a").date, find("a").time], [TODAY, "10:00"]);
  await back();
  assert.equal(find("a").date, addDays(TODAY, -1));
});

test("what comes first has an hour, or is a thing without one", async () => {
  const firstOf = () => nightOf(at(22), NOBODY).first;
  await Agenda.put(note("a", "call mum", TOMORROW));
  assert.deepEqual([firstOf().text, firstOf().time, firstOf().remind], ["Call mum", null, "09:00"]);
  await Agenda.put(note("b", "dentist", TOMORROW, "09:30"));
  await Agenda.put(note("c", "flight", TOMORROW, "06:30", { early: 120 }));
  assert.deepEqual([firstOf().text, firstOf().remind], ["Flight", null], "it comes early already");
  await Agenda.remove("c");
  const back = await remindOf(firstOf(), TOMORROW);
  assert.deepEqual([find("b").time, find("b").early], ["09:30", 60]);
  await back();
  assert.equal(find("b").early ?? 0, 0);
  // Half past midnight is no time to be woken for what begins at that hour.
  await Agenda.put(note("d", "the eclipse", TOMORROW, "00:30"));
  assert.equal(firstOf().remind, null);
});

test("a series and somebody else's calendar are left as they are: a note for that day stands beside them", async () => {
  await Agenda.put(note("s", "standup", TOMORROW, "10:00", { repeat: { every: "day", since: TOMORROW } }));
  const { first } = nightOf(at(22), NOBODY);
  const back = await remindOf(first, TOMORROW);
  assert.equal(find("s").early ?? 0, 0);
  const added = Agenda.on(TOMORROW).find((one) => one.id !== "s");
  assert.deepEqual([added.text, added.time], ["Standup 10:00", "09:00"]);
  await back();
  assert.equal(Agenda.on(TOMORROW).length, 1);
  await Agenda.remove("s");

  const was = Events.on;
  Events.on = (day) => (day === TOMORROW ? [{ id: "e", calendar: "c", title: "board meeting", start: `${TOMORROW} 11:00`, end: `${TOMORROW} 12:00`, allDay: false, place: "", meet: null, free: false, early: 5, over: false }] : []);
  try {
    const event = nightOf(at(22), NOBODY).first;
    assert.deepEqual([event.text, event.remind], ["Board meeting", "10:00"]);
    await remindOf(event, TOMORROW);
    assert.deepEqual(Agenda.on(TOMORROW).map((one) => [one.text, one.time]), [["Board meeting 11:00", "10:00"]]);
  } finally {
    Events.on = was;
  }
});

test("who waits is named where nobody is at work", () => {
  const waits = { name: "api", ms: 60_000 };
  assert.deepEqual([nightOf(at(22), { works: [], waits }).waits, nightOf(at(22), { works: ["shop"], waits }).waits], ["api", null]);
});

// ── In the bubble ────────────────────────────────────────────────────────────

const CONTROLS = { sound: null, outputs: [], micOff: null, brightness: null, dark: null, lock: true, shot: false, cup: true, awake: null, whileAgents: false };
const settle = () => new Promise((done) => setTimeout(done, 5));
const rows = (list) => list.children.map((line) => line.textContent);
const buttons = (list) => list.byTag("button");

test("three lines at most, with one press each, and pressed again it is taken back", async () => {
  await Agenda.put(note("a", "finish the offer", TODAY));
  await Agenda.put(note("b", "gym", TODAY));
  await Agenda.put(note("c", "dentist", TOMORROW, "09:30"));
  pretendFacts({ works: ["shop-web", "api"] });
  const asked = [];
  let now = CONTROLS;
  Bridge.controls = async () => now;
  Bridge.control = async (deed) => { asked.push(deed.wish); now = { ...now, awake: deed.wish === "off" ? null : { until: null, agents: true } }; return true; };
  const list = await nightList(at(22));
  assert.deepEqual(rows(list), ["Left undoneFinish the offer +1To tomorrow", "Still at workshop-web +1Stay awake", "Tomorrow09:30 Dentist08:30"]);
  const press = async (i) => { fire(buttons(list)[i], "click"); await settle(); return buttons(list)[i].getAttribute("aria-pressed"); };
  assert.deepEqual([await press(0), await press(1), await press(2)], ["true", "true", "true"]);
  assert.deepEqual([find("a").date, find("b").date, find("c").early, asked], [TOMORROW, TOMORROW, 60, ["done"]]);
  assert.deepEqual([await press(0), await press(1), await press(2)], ["false", "false", "false"]);
  assert.deepEqual([find("a").date, find("b").date, find("c").early ?? 0, asked], [TODAY, TODAY, 0, ["done", "off"]]);
});

test("what is awake already, or can't be kept so, has nothing to press", async () => {
  pretendFacts({ works: ["shop-web"] });
  for (const now of [{ ...CONTROLS, cup: false }, { ...CONTROLS, awake: { until: null, agents: true } }]) {
    Bridge.controls = async () => now;
    const list = await nightList(at(22));
    assert.deepEqual([rows(list), buttons(list).length], [["Still at workshop-web"], 0]);
  }
  // The system says no after all: that is said, and nothing looks done.
  Bridge.controls = async () => CONTROLS;
  Bridge.control = async () => false;
  const list = await nightList(at(22));
  fire(buttons(list)[0], "click");
  await settle();
  assert.deepEqual([rows(list), buttons(list).length], [["Still at workshop-webI couldn't do that."], 0]);
  await Computer.read();
});

// ── When it is said ──────────────────────────────────────────────────────────

const FACTS = { ...NO_FACTS, longMs: null, longText: "", waitsText: "", song: null, timer: null, next: null, hasDay: true, sky: null, degrees: "", hats: 0 };
const around = (lang, lines, when) => ({ lang, lines, theme: "owl", at: when, mood: "calm", did: null, felt: null, name: "", clock: "22:00", day: "", asks: false, listed: (names) => names.join(), facts: FACTS });

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: a good night in the evening brings it, at noon it doesn't, and sad it never does`, async () => {
    await learnWords(lang);
    const lines = await linesOf(lang);
    const words = wordsIn(lang);
    const chat = () => new Chat({ said: [], met: "" }, () => {}, () => 0.99);
    for (const line of words.night.split("|")) {
      if (hear(line, lang)?.what !== "night") continue;
      assert.equal(chat().answer(line, around(lang, lines, at(22))).does, "night", line);
      assert.equal(chat().answer(line, around(lang, lines, at(13))).does, undefined, line);
    }
    const [night] = words.night.split("|");
    assert.equal(hear(night, lang)?.what, "night");
    for (const low of [words.sad.split("|")[0], words.crisis.split("|")[0]]) {
      const c = chat();
      assert.equal(c.answer(low, around(lang, lines, at(22))).does, undefined, low);
      assert.equal(c.answer(night, around(lang, lines, at(22, 1))).does, undefined, `${low}, ${night}`);
      assert.equal(chat().answer(`${night}. ${low}`, around(lang, lines, at(22))).does, undefined, `${night}. ${low}`);
    }
  });
}
