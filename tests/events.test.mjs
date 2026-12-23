// The events of the user's other calendars beside their notes (src/core/events.ts, coming.ts): on the pill, in
// the order of the day, as what comes next. It is twenty past two on Wednesday, 23 December 2026.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.TZ = "Europe/Istanbul";
await import("./fake-dom.mjs");
globalThis.location ??= { search: "" };
const { Agenda, dayKey } = await import("../src/core/agenda.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { comingAhead, comingNext, following, inOrder } = await import("../src/core/coming.ts");
const { Events, isOn, waits } = await import("../src/core/events.ts");
const { State } = await import("../src/core/state.ts");
const { monthDays } = await import("../src/core/week.ts");
const { joinName } = await import("../src/ui/cards/day-event.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { setLang } = await import("../src/i18n/core.ts");
await setLang("en");

const NOW = new Date(2026, 11, 23, 14, 20);
const AT = "2026-12-23 14:20";
const TODAY = "2026-12-23";
const event = (title, start, end, more = {}) => ({
  id: title, calendar: "work", title, start: start.length > 5 ? start : `${TODAY} ${start}`, end: end.length > 5 ? end : `${TODAY} ${end}`,
  allDay: false, place: "", meet: null, free: false, early: 5, over: false, ...more,
});
const wholeDay = (title, from, to) => event(title, `${from} 00:00`, `${to} 00:00`, { allDay: true });
const note = (id, time, more = {}) => ({ id, text: id, date: TODAY, time, done: false, ...more });

let asked = [];
let has = [];
/** What the calendars have now, asked for anew. */
const calendars = async (...events) => {
  has = events;
  asked = [];
  Events.want();
  await new Promise((done) => setImmediate(done));
};
Bridge.calendarDays = async (from, to) => {
  asked.push([from, to]);
  return { calendars: [{ id: "work", name: "Work", color: 2 }], events: has.filter((e) => e.start < `${to} 00:00` && e.end > `${from} 00:00`) };
};
const only = async (...items) => {
  for (const { id } of [...Agenda.all()]) await Agenda.remove(id);
  for (const item of items) await Agenda.put(item);
};

// The page's clock is the test's: what is near is near this Wednesday, and every look is a new one.
const RealDate = Date;
let passed = 0;
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [NOW])); }
  static now() { return NOW.getTime() + (passed += 6 * 60_000); }
};
Events.load();
await new Promise((done) => setImmediate(done));

beforeEach(async () => {
  State.approvals = [];
  State.sessions = [];
  State.quiet = null;
  await only();
  await calendars();
});

test("an event stands in sight as long as Rust says", () => {
  const { cases } = JSON.parse(readFileSync(new URL("fixtures/event-rings.json", import.meta.url), "utf8"));
  for (const { why, now, waits: still, ...e } of cases) assert.equal(waits(e, now), still, why);
});

test("an event is on every day it touches, and not on the one it ends with at midnight", () => {
  const trip = wholeDay("trip", "2026-12-23", "2026-12-25");
  assert.deepEqual(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"].map((day) => isOn(trip, day)), [false, true, true, false]);
  const party = event("party", "2026-12-31 20:00", "2027-01-01 02:00");
  assert.deepEqual([isOn(party, "2026-12-31"), isOn(party, "2027-01-01")], [true, true]);
  assert.ok(isOn(event("a moment", "00:00", "00:00"), TODAY), "one without a length");
});

test("days far off are asked for when somebody leafs to them, and once", async () => {
  await calendars(event("plan", "15:00", "16:00"), event("summit", "2027-05-04 10:00", "2027-05-04 12:00"));
  assert.deepEqual(asked, [["2026-12-16", "2027-02-21"]]);
  assert.deepEqual(Events.on("2027-05-04"), [], "it comes in a moment");
  Events.on("2027-05-04");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(Events.on("2027-05-04").map((e) => e.title), ["summit"]);
  Events.on("2027-05-07");
  assert.equal(asked.length, 2, "its week came along");
  assert.deepEqual(Events.on(TODAY).map((e) => e.title), ["plan"], "and today is still at hand");
});

test("the pill says what is about to begin, with its meeting, before a reminder and after a request", async () => {
  const says = () => pillSays(NOW.getTime(), () => "Wed, Dec 23");
  await only(note("call the bank", "14:00"));
  await calendars(event("Weekly plan", "14:23", "15:00", { meet: "Zoom" }));
  assert.deepEqual([says().text, says().tone, says().join?.title], ["Weekly plan · in 3 min", "warn", "Weekly plan"]);
  State.quiet = "hours";
  assert.deepEqual([says().tone, says().news, says().join?.title], ["", false, "Weekly plan"], "quiet: in plain colour, and still to be joined");
  State.quiet = null;
  State.approvals = [{ requestId: "r", sessionId: "s", kind: "permission", risk: { level: "low", engineLevel: "low" } }];
  assert.equal(says().join, undefined, "nothing to join where a request waits");
  State.approvals = [];
  Events.over(Events.on(TODAY)[0]);
  assert.match(says().text, /^call the bank/, "joined: the reminder is next");
  await calendars(event("Dentist", "14:18", "15:00"));
  assert.deepEqual([says().text, says().join], ["Dentist · 2 min. ago", undefined], "no meeting, no button");
});

test("of two at once the one that is nearer to its beginning is said", async () => {
  await calendars(event("first", "14:12", "15:00"), event("second", "14:23", "15:00"));
  assert.deepEqual(Events.waiting(NOW).map((e) => e.title), ["second", "first"]);
});

test("what is some minutes away is for a pill with nothing else to say", async () => {
  await calendars(event("lunch", "14:28", "15:00", { free: true }), event("plan", "14:29", "15:00"));
  assert.equal(Events.nearly(NOW)?.title, "plan");
  await calendars(event("plan", "14:25", "15:00"));
  assert.equal(Events.nearly(NOW), undefined, "it is news by now");
});

test("what comes next is a note or an event, whichever is sooner", async () => {
  await only(note("gym", "19:00"), note("report", null, { date: "2026-12-24" }));
  await calendars(event("over", "09:00", "10:00"), event("plan", "15:00", "16:00"), wholeDay("birthday", "2026-12-24", "2026-12-25"));
  assert.deepEqual([comingNext(NOW).text, comingNext(NOW).time], ["plan", "15:00"]);
  await only(note("call", "14:30"));
  assert.equal(comingNext(NOW).text, "call");
  assert.deepEqual([comingAhead(NOW).text, comingAhead(NOW).time], ["birthday", null]);
  await calendars(event("far", "2027-01-20 09:00", "2027-01-20 10:00"));
  assert.equal(comingAhead(NOW), undefined, "two weeks are enough to look ahead");
});

test("a day's rows are the next things first", () => {
  const rows = [
    wholeDay("holiday", TODAY, "2026-12-24"), event("over", "09:00", "10:00"), event("plan", "15:00", "16:00"), event("running", "13:00", "15:30"),
    event("begins", "14:24", "15:00"), note("bread", null), note("gym", "19:00"), note("rang", "14:00"), note("done", "08:00", { done: true }), note("starred", null, { star: true }),
  ];
  const ids = (day, now) => inOrder(rows, day, now).map((r) => r.id);
  assert.deepEqual(ids(TODAY, AT), ["begins", "rang", "starred", "running", "plan", "gym", "holiday", "bread", "over", "done"]);
  assert.deepEqual(ids(TODAY, "2026-12-22 14:20").slice(0, 4), ["starred", "over", "running", "rang"], "on another day by the clock alone");
});

test("what follows a day is told once, on the first day it is on", async () => {
  const again = (every, since) => ({ repeat: { every, n: 1, since } });
  await only(note("gym", "19:00"), note("pills", "08:00", again("day", TODAY)), note("dentist", "10:00", { date: "2027-01-12" }),
    note("birthday", null, { date: "2027-02-10", ...again("year", "2020-02-10") }), note("done", null, { date: "2026-12-26", done: true }), note("far", null, { date: "2027-03-01" }));
  await calendars(event("standup", "2026-12-24 09:00", "2026-12-24 09:15"), wholeDay("holiday", "2026-12-25", "2026-12-28"), event("late", "2027-01-20 09:00", "2027-01-20 10:00"));
  const days = following(TODAY, Agenda.on(TODAY), NOW).map(({ day, entries }) => [day, ...entries.map((e) => e.id)]);
  assert.deepEqual(days, [["2026-12-24", "standup"], ["2026-12-25", "holiday"], ["2027-01-12", "dentist"], ["2027-02-10", "birthday"]]);
});

test("a page of a month asks once for all the days it lacks", async () => {
  await calendars(event("plan", "2027-11-10 09:00", "2027-11-10 10:00"));
  const page = monthDays(new Date(2027, 10, 1, 12), 1).map(dayKey);
  const busy = () => page.filter((day) => Events.on(day).length);
  asked = [];
  assert.deepEqual(busy(), []);
  await new Promise((done) => setImmediate(done));
  assert.deepEqual([busy(), asked], [["2027-11-10"], [["2027-10-18", "2028-01-26"]]]);
});

test("a button says whose server it leads to, unless everybody knows it", () => {
  assert.equal(joinName(event("a", "15:00", "16:00", { meet: "Zoom" })), "Join");
  assert.equal(joinName(event("a", "15:00", "16:00", { meet: "meet.example.org" })), "Join · meet.example.org");
  assert.equal(joinName(event("a", "15:00", "16:00", { meet: "meet.google-com.meetings.evil.example" })), "Join · …com.meetings.evil.example", "the end of a name is what counts");
});
