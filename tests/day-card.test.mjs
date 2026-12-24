// The day card as somebody uses it (src/ui/cards/day.ts, day-line.ts), and a note whose time has come in the
// mascot's bubble (src/talk/says.ts). The clock stands at twenty past two on Wednesday, 23 December 2026.

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fire } from "./fake-dom.mjs";

process.env.TZ = "Europe/Istanbul";
globalThis.location ??= { search: "" };
mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: new Date(2026, 11, 23, 14, 20) });
const { Agenda } = await import("../src/core/agenda.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { Events } = await import("../src/core/events.ts");
const { buildDay, dayInShort } = await import("../src/ui/cards/day.ts");
const { allDue } = await import("../src/talk/says.ts");
const { setLang } = await import("../src/i18n/core.ts");
await setLang("en");
// The preview's own notes come with the first card; `only` takes them away.
Agenda.load();
/** What the user's other calendars have. */
let events = [];
Bridge.calendarDays = async () => ({ calendars: [{ id: "work", name: "Work", color: 2 }], events });
Events.load();

const TODAY = "2026-12-23";
const note = (id, more = {}) => ({ id, text: id, date: TODAY, time: null, done: false, ...more });
const soon = () => new Promise((done) => setImmediate(done));
const only = async (...items) => {
  for (const { id } of [...Agenda.all()]) await Agenda.remove(id);
  for (const item of items) await Agenda.put(item);
};
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();

let made, card, input, form;
beforeEach(async () => {
  await only();
  made = buildDay(() => {});
  card = made.el;
  [input] = card.byClass("day-input");
  [form] = card.byClass("day-form");
  input.blur = () => {};
  input.setSelectionRange = () => {};
  card.byClass("day-head")[0].matches = () => false;
});
const type = (line) => {
  input.value = line;
  fire(input, "input");
};
const enter = async () => {
  fire(form, "submit");
  await soon();
};
const pieces = () => card.byClass("day-chip").map(words);
const press = async (el) => {
  assert.ok(el, "there is something to press");
  fire(el, "click");
  await soon();
};
const piece = (name) => card.byClass("day-chip").find((el) => words(el) === name);
const rows = () => card.byClass("agenda-item");
const act = (row, name) => [...row.descendants()].find((el) => el.tagName === "BUTTON" && (words(el) === name || el.getAttribute("title") === name));
const says = () => words(card.byClass("day-says")[0]);
const kept = () => Agenda.all().map(({ id, ...item }) => item);

test("a note is understood while it is typed, and a press gives its words back", async () => {
  type("call the bank tomorrow at 3");
  assert.deepEqual(pieces(), ["Tomorrow", "15:00", "on time"]);
  await press(piece("Tomorrow"));
  assert.deepEqual(pieces(), ["15:00", "on time"]);
  await enter();
  assert.deepEqual(kept(), [{ text: "call the bank tomorrow", date: TODAY, time: "15:00", done: false }]);
  assert.equal(input.value, "");
});

test("the bell says how early it reminds, a press at a time", async () => {
  type("team sync 16:00");
  for (const next of ["on time", "5 min before", "10 min before"]) {
    assert.equal(pieces().at(-1), next);
    await press(card.byClass("day-early")[0]);
  }
  await enter();
  assert.equal(Agenda.all()[0].early, 30);
});

test("a note for another day says when it will remind, and can be taken back", async () => {
  type("every monday 9:30 team sync");
  await enter();
  assert.equal(says(), "I'll remind you: every Monday, 09:30");
  assert.deepEqual(kept(), [{ text: "team sync", date: "2026-12-28", time: "09:30", done: false, repeat: { every: "week", on: [1], since: "2026-12-28" } }]);
  await press(act(card, "Undo"));
  assert.deepEqual(Agenda.all(), []);
  assert.equal(says(), "");
});

test("two times a day are two notes: the preview shows both, and one press takes both back", async () => {
  type("pills every day at 9 and 21");
  assert.deepEqual(pieces().slice(0, 2), ["every day", "09:00 and 21:00"]);
  await enter();
  const daily = (since) => ({ every: "day", since });
  assert.deepEqual(kept(), [
    { text: "pills", date: TODAY, time: "21:00", done: false, repeat: daily(TODAY) },
    { text: "pills", date: "2026-12-24", time: "09:00", done: false, repeat: daily("2026-12-24") },
  ], "each begins with the next time it has: it is twenty past two");
  assert.equal(says(), "I'll remind you: every day, 09:00 and 21:00");
  await press(act(card, "Undo"));
  assert.deepEqual(Agenda.all(), []);
  // Given back, the words are words again, both times of them.
  type("pills every day at 9 and 21");
  await press(piece("09:00 and 21:00"));
  assert.deepEqual(pieces(), ["every day"]);
  await enter();
  assert.deepEqual(kept().map((n) => [n.text, n.time]), [["pills at 9 and 21", null]]);
});

test("a note that is changed into two is one of them, and comes back whole", async () => {
  await only(note("pills", { date: "2026-12-25", time: "08:00" }));
  await press([...card.descendants()].find((el) => el.className?.includes?.("cal-day") && words(el).includes("25")));
  await press(card.byClass("agenda-text")[0]);
  type("pills friday at 9 and 21");
  await enter();
  assert.deepEqual(Agenda.all().map((n) => [n.id === "pills", n.date, n.time]), [[true, "2026-12-25", "09:00"], [false, "2026-12-25", "21:00"]]);
});

test("where one of them can't be kept, none is, and what was typed stays", async () => {
  const put = Agenda.put;
  let asked = 0;
  Agenda.put = (item) => (++asked === 2 ? Promise.reject(new Error("agenda_full")) : put(item));
  try {
    type("pills every day at 9 and 21");
    await enter();
    await soon();
  } finally {
    Agenda.put = put;
  }
  assert.deepEqual([asked, Agenda.all().length, input.value], [2, 0, "pills every day at 9 and 21"]);
});

test("what comes again begins on the day the line names, and says so", async () => {
  type("starting monday every day at 8 run");
  assert.deepEqual(pieces().slice(0, 3), ["every day", "Monday 28", "08:00"]);
  await enter();
  assert.deepEqual(kept(), [{ text: "run", date: "2026-12-28", time: "08:00", done: false, repeat: { every: "day", since: "2026-12-28" } }]);
  assert.equal(says(), "I'll remind you: Monday 28 · every day, 08:00");
});

test("a day and nothing else is where somebody wants to go", async () => {
  await only(note("dentist", { date: "2026-12-25" }));
  type("friday");
  await enter();
  assert.deepEqual([rows().length, words(rows()[0]), Agenda.all().length], [1, "dentist", 1]);
  type("rent every month");
  await enter();
  assert.equal(Agenda.all().at(-1).repeat.since, "2026-12-25", "what is typed there is about that day");
});

test("what waits for an answer stands first and carries its answers", async () => {
  await only(note("gym", { time: "19:00" }), note("bank", { time: "14:00" }));
  const [first, second] = rows();
  assert.deepEqual([first.classList.contains("waits"), words(second)], [true, "19:00gymin 4h 40min"]);
  assert.match(words(first), /^14:00bank20 min\. ago/);
  assert.deepEqual(dayInShort(), { text: "14:00", tip: "bank · 20 min. ago", warn: true });
  await press(act(first, "+10 min"));
  assert.equal(says(), "I'll remind you: 14:30");
  assert.equal(Agenda.all().find((i) => i.id === "bank").later, "2026-12-23 14:30");
  assert.equal(rows()[0].classList.contains("waits"), false);
  assert.match(words(rows()[0]), /^14:00bankin 10 min/, "and it is the next thing by its new time");
  await press(act(card, "Undo"));
  await press(act(rows()[0], "Got it"));
  assert.deepEqual([Agenda.waiting().length, Agenda.all()[0].done], [0, false], "read, and still to be done");
});

test("one that comes again says when, and stands in the days it will come", async () => {
  await only(note("vitamins", { time: "09:00", repeat: { every: "day", since: "2026-12-01" }, seen: "2026-12-23 09:00" }));
  await press(card.byClass("agenda-check")[0]);
  assert.equal(says(), "Done. Next: tomorrow, 09:00");
  assert.deepEqual(Agenda.all().map((i) => [i.date, i.done]), [[TODAY, true], ["2026-12-24", false]]);
  type("friday");
  await enter();
  assert.equal(card.byClass("agenda-comes").length, 1, "a sign in the place of the tick: what can be ticked is tomorrow's");
});

test("a note that is there already is shown while it is typed", async () => {
  await only(note("a", { text: "Call the bank", date: "2026-12-29" }), note("b", { text: "Buy bread" }));
  type("bank");
  assert.deepEqual([says(), rows().length], ["Similar notes:", 1]);
  assert.match(words(rows()[0]), /Tuesday.*Call the bank/);
  type("ban a");
  assert.equal(rows().length, 1, "it is only a part of a word, and more follows");
  type("");
  assert.match(words(rows()[0]), /Buy bread/);
});

test("a note that is changed keeps its words, its rule and what nobody touched", async () => {
  const sync = note("a", { text: "Friday report by 5pm", date: TODAY, time: "16:00", star: true, repeat: { every: "week", on: [3], since: "2026-12-02" } });
  await only(sync);
  await press(card.byClass("agenda-text")[0]);
  assert.deepEqual(pieces(), ["every Wednesday", "16:00", "on time"], "Friday and 5pm are words of it");
  type("Friday report by 5pm 17:30");
  await enter();
  assert.deepEqual(Agenda.all(), [{ ...sync, time: "17:30" }]);
});

test("the mascot's note is answered in its bubble, or leaves when it is answered elsewhere", async () => {
  const bank = note("bank", { time: "14:00" });
  const laundry = note("laundry", { time: "14:10" });
  await only(bank, laundry);
  const over = [];
  const shut = [];
  const hands = { close() {}, ask() {}, over: (el) => over.push(el), onShut: (_, then) => shut.push(then) };
  const el = allDue([bank, laundry], hands);
  const [first, second] = el.byClass("due");
  document.documentElement.append(el);
  assert.deepEqual([...first.descendants()].filter((b) => b.tagName === "BUTTON").map(words), ["Done", "+10 min", "+1h", "Tomorrow"]);
  await press(act(first, "Tomorrow"));
  assert.deepEqual([Agenda.all().find((i) => i.id === "bank").date, over.length, over[0] === first], ["2026-12-24", 1, true]);
  await Agenda.tick(laundry);
  assert.deepEqual([over.length, over[1] === second], [2, true], "ticked on the island");
  // Closed by hand, it has been read.
  await only(bank);
  shut[0]();
  await soon();
  assert.deepEqual([Agenda.waiting().length, Agenda.all()[0].done], [0, false]);
});

const plan = (more = {}) => ({
  id: "plan", calendar: "work", title: "Weekly plan", start: `${TODAY} 15:00`, end: `${TODAY} 16:00`, allDay: false, place: "", meet: "Zoom", free: false, early: 5, over: false, ...more,
});
/** The other calendars have these now, and it was more than five minutes ago that somebody asked. */
const calendars = async (...all) => {
  events = all;
  mock.timers.tick(301_000);
  Events.want();
  await soon();
};

test("an event stands among the notes, with a meeting to join and nothing to tick", async () => {
  await only(note("gym", { time: "19:00" }));
  await calendars(plan({ place: "Room 4" }), plan({ id: "standup", title: "Stand-up", start: `${TODAY} 09:00`, end: `${TODAY} 09:15` }));
  const [first, second, third] = rows();
  assert.match(words(first), /^15:00 ?Weekly plan ?Room 4 ?in \d+ min ?Join$/);
  assert.equal(first.byClass("agenda-check").length, 0);
  assert.ok(words(second).includes("gym") && third.getAttribute("class").includes("gone"), "what is over is last");
  assert.equal(act(third, "Join"), undefined, "and there is nothing to join any more");
  const [today] = card.byClass("cal-day").filter((el) => el.getAttribute("class").includes("today"));
  assert.deepEqual([today.byClass("event").length, today.getAttribute("aria-label").endsWith("1 open · 2 events")], [2, true]);
  assert.match(dayInShort().tip, /15:00 · Weekly plan/);
});

test("one that is about to begin is at the top, can be read, and says so in the bubble", async () => {
  await only(note("gym", { time: "19:00" }));
  const minutes = (n) => { const d = new Date(Date.now() + 301_000 + n * 60_000); return `${TODAY} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const near = plan({ start: minutes(4), end: minutes(64) });
  await calendars(near);
  assert.ok(rows()[0].getAttribute("class").includes("waits"));
  assert.ok(dayInShort().warn);

  const over = [];
  const el = allDue([near], { close() {}, ask() {}, over: (one) => over.push(one), onShut() {} });
  const [due] = el.byClass("due");
  document.documentElement.append(el);
  assert.match(words(due), /^\d\d:\d\d · in 4 min · Zoom ?Weekly plan ?Join$/);
  await press(act(rows()[0], "Got it"));
  assert.deepEqual([over.length, rows()[0].getAttribute("class").includes("waits"), dayInShort().warn], [1, false, false], "read on the card, it leaves the bubble");
  assert.ok(act(rows()[0], "Join"), "it can still be joined");
});

test("opened large it has a month, what follows the day, and all that was typed", async () => {
  await calendars();
  await only(note("gym", { time: "19:00" }), note("dentist", { date: "2027-01-12", time: "10:00" }), note("pills", { repeat: { every: "day", n: 1, since: TODAY } }));
  type("call mum");
  const large = made.large();
  large.draw(true);
  assert.deepEqual([large.el.byClass("day-input")[0], input.value], [input, "call mum"]);
  const days = () => large.el.byClass("agenda-day").map(words);
  assert.deepEqual(days(), ["TodayWednesday, December 23", "Tue, January 12in 20 days"]);
  assert.deepEqual(large.el.byClass("agenda-item").map((row) => words(row.byClass("agenda-label")[0])), ["gym", "pills", "dentist"], "what comes every day is told once");

  const cell = (day) => large.el.byClass("cal-day").find((el) => el.dataset.day === day);
  assert.equal(cell("2026-12-23").byClass("cal-dots")[0].children.length, 2);
  await press(cell("2027-01-08"));
  assert.equal(words(large.el.byClass("month-name")[0]), "January 2027", "a day of the month after leafs on");
  assert.deepEqual(days(), ["Fri, January 8in 16 days", "Tue, January 12in 20 days"]);

  made.draw(true);
  assert.equal(card.byClass("day-input")[0], input, "small again, the line is back beside the week");
  assert.ok(card.byClass("cal-day").some((el) => el.dataset.day === "2027-01-08" && el.getAttribute("class").includes("chosen")), "on the day that was chosen");
});

test("the arrow keys go through a month, and on into the next", async () => {
  const large = made.large();
  large.draw(true);
  const [grid] = large.el.byClass("month-grid");
  const at = () => large.el.byClass("cal-day").find((el) => el.getAttribute("tabindex") === "0").dataset.day;
  const key = (name) => {
    document.activeElement = large.el.byClass("cal-day").find((el) => el.dataset.day === at());
    fire(grid, "keydown", { key: name, stopPropagation() {} });
    return at();
  };
  assert.equal(at(), TODAY);
  assert.deepEqual(["ArrowRight", "ArrowDown", "Home", "End", "ArrowDown"].map(key), ["2026-12-24", "2026-12-31", "2026-12-27", "2027-01-02", "2027-01-09"]);
  assert.deepEqual(["PageUp", "PageUp", "ArrowLeft"].map(key), ["2026-12-09", "2026-11-09", "2026-11-08"]);
  document.activeElement = undefined;
});
