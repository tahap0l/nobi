// The agenda as the pages use it (src/core/agenda.ts), and what the pill makes of a reminder nobody has
// answered (src/ui/pill.ts). Outside the app the list lives in memory, by the same rules as Rust's.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
await import("./fake-dom.mjs");
const { Agenda } = await import("../src/core/agenda.ts");
const { State } = await import("../src/core/state.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { setLang } = await import("../src/i18n/core.ts");

await setLang("en");
const NOW = new Date(2026, 11, 23, 15, 20);
const note = (id, more = {}) => ({ id, text: id, date: "2026-12-23", time: null, done: false, ...more });
const ids = (items) => items.map((i) => i.id);
const only = async (...items) => {
  for (const { id } of [...Agenda.all()]) await Agenda.remove(id);
  for (const item of items) await Agenda.put(item);
};

beforeEach(() => {
  State.sessions = [];
  State.approvals = [];
  State.quiet = null;
});

test("a reminder waits until somebody answers it, the latest first", async () => {
  await only(note("bank", { time: "15:00" }), note("laundry", { time: "14:00" }), note("gym", { time: "19:00" }), note("bread"));
  assert.deepEqual(ids(Agenda.waiting(NOW)), ["bank", "laundry"]);
  assert.deepEqual(ids(Agenda.waiting(new Date(2026, 11, 23, 14, 59))), ["laundry"], "not before its minute");
  await Agenda.remove("laundry");
  assert.deepEqual(ids(Agenda.waiting(NOW)), ["bank"], "looked up anew when the list changes");
});

test("a page that holds an old copy of a note answers the note as it is now", async () => {
  await only(note("bank", { time: "15:00" }));
  const old = Agenda.all()[0];
  await Agenda.put({ ...old, text: "call the other bank" });
  await Agenda.tick(old);
  assert.deepEqual([Agenda.all()[0].text, Agenda.all()[0].done], ["call the other bank", true]);
});

test("the last thing done is taken back in one go", async () => {
  await only(note("vitamins", { date: "2020-01-01", repeat: { every: "day", since: "2020-01-01" } }), note("bread"));
  const before = JSON.stringify(Agenda.all());
  await Agenda.tick(Agenda.all()[0]);
  assert.equal(Agenda.all().length, 3, "a tick on its day, and the series on its next");
  await Agenda.undo("vitamins");
  assert.equal(JSON.stringify(Agenda.all()), before);
});

test("a series is seen on the days it will come, and what is next is looked for beyond today", async () => {
  await only(note("sync", { date: "2026-12-28", time: "09:30", repeat: { every: "week", on: [1], since: "2026-12-07" } }), note("dentist", { date: "2026-12-25", time: "10:00" }));
  assert.deepEqual(ids(Agenda.comingOn("2027-01-04")), ["sync"]);
  assert.deepEqual([Agenda.comingOn("2026-12-28"), Agenda.comingOn("2026-12-21"), Agenda.comingOn("2027-01-05")], [[], [], []], "it stands on the first itself, and the past is past");
  assert.equal(Agenda.next(NOW), undefined);
  assert.equal(Agenda.ahead(NOW)?.id, "dentist");
  assert.equal(Agenda.ahead(NOW, 1), undefined, "nothing tomorrow");
});

test("a note that was put off is next at the time it was put off to", async () => {
  await only(note("bank", { time: "15:00", later: "2026-12-23 15:30" }), note("gym", { time: "19:00" }));
  assert.deepEqual([Agenda.next(NOW).id, Agenda.next(NOW).time], ["bank", "15:30"]);
  assert.equal(Agenda.next(new Date(2026, 11, 23, 15, 31)).id, "gym");
  assert.equal(Agenda.all()[0].time, "15:00", "the note itself keeps its time");
});

test("the pill holds a reminder, in plain colour while it is quiet, and a request comes before it", async () => {
  const says = () => pillSays(NOW.getTime(), () => "Wed, Dec 23");
  await only(note("call the bank", { time: "15:00" }));
  assert.deepEqual([says().text, says().tone, says().news], ["call the bank · 20 min. ago", "warn", true]);
  assert.equal(says().whole, false, "what the user wrote is cut where it is long");
  State.flash = { text: "This setting couldn't be saved", tone: "error", until: NOW.getTime() + 1 };
  assert.equal(says().whole, true, "a message of Nobi's own is said to its end");
  State.flash = null;
  await Agenda.put(note("hang up the laundry", { time: "14:00" }));
  assert.equal(says().text, "2 notes waiting · call the bank · 20 min. ago");
  State.quiet = "hours";
  assert.deepEqual([says().tone, says().news], ["", false]);
  State.approvals = [{ requestId: "r", sessionId: "s", kind: "permission", risk: { level: "low", engineLevel: "low" } }];
  assert.match(says().text, /needs your approval|session/i);
  State.approvals = [];
  await only(note("bread"));
  assert.equal(says().text, "Wed, Dec 23");
});

test("after an hour without an answer a reminder steps back to a sign, and still waits", async () => {
  const at = (h, m) => new Date(2026, 11, 23, h, m);
  const says = (when) => pillSays(when.getTime(), () => "Wed, Dec 23").text;
  await only(note("call the bank", { time: "15:00" }));
  assert.equal(says(at(15, 0)), "call the bank · now");
  assert.equal(says(at(15, 59)), "call the bank · 59 min. ago");
  assert.deepEqual([says(at(16, 0)), ids(Agenda.calling(at(16, 0))), ids(Agenda.waiting(at(16, 0)))], ["Wed, Dec 23", [], ["call the bank"]]);
  await Agenda.put(note("hang up the laundry", { time: "16:30" }));
  assert.equal(says(at(16, 30)), "2 notes waiting · hang up the laundry · now", "a new one speaks for both");
  await only(note("call the bank", { time: "09:00" }));
  assert.equal(says(at(17, 0)), "call the bank · 8 hr. ago", "what came while Nobi was closed has its hour from now on");
  assert.equal(says(at(18, 0)), "Wed, Dec 23");
  const [bank] = Agenda.all();
  await Agenda.later(bank, 10);
  const { later } = Agenda.all()[0];
  assert.equal(Agenda.calling(new Date(later.replace(" ", "T"))).length, 1, "put off, it calls again");
});

test("what nobody has answered is among the left over of the next day", async () => {
  await only(note("call the bank", { time: "15:00" }), note("read", { time: "14:00", seen: "2026-12-23 14:00" }));
  assert.deepEqual([ids(Agenda.waiting(new Date(2026, 11, 24, 9, 0))), ids(Agenda.leftOver("2026-12-24"))], [[], ["read", "call the bank"]]);
});
