// The agenda's line while it is typed (src/core/note-line.ts): the note it becomes, the words that are
// given back, and the notes that say the same.

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { noteOf, readLine, similar, stillThere, wordsRead } = await import("../src/core/note-line.ts");

// A Wednesday, twenty past two.
const NOW = new Date(2026, 11, 23, 14, 20);
const today = { date: "2026-12-23", time: null, repeat: null };
const friday = { date: "2026-12-25", time: null, repeat: null };
const read = (raw, { base = today, lang = "en", kept = [], here = false } = {}) => readLine(raw, base, NOW, lang, kept, here);
const brief = (line) => [line.date, line.time, line.text].join(" | ");

test("a line becomes a note, and nothing said is today without a time", () => {
  assert.equal(brief(read("buy bread")), "2026-12-23 |  | buy bread");
  assert.equal(brief(read("tomorrow 3pm call the bank")), "2026-12-24 | 15:00 | call the bank");
  assert.equal(brief(read("yarın 15'te bankayı ara", { lang: "tr" })), "2026-12-24 | 15:00 | bankayı ara");
});

test("a time without a day is on the day the card shows", () => {
  assert.equal(brief(read("at 9 dentist", { base: friday })), "2026-12-25 | 09:00 | dentist", "in the morning, though today it would be the evening's");
  assert.equal(brief(read("17:00 gym", { base: friday })), "2026-12-25 | 17:00 | gym");
  assert.equal(brief(read("17:00 gym")), "2026-12-23 | 17:00 | gym");
  assert.equal(brief(read("tomorrow 9:00 dentist", { base: friday })), "2026-12-24 | 09:00 | dentist", "a day that is said counts from today");
});

test("a time that has gone by today is tomorrow's, unless today is meant", () => {
  const line = read("9:00 dentist");
  assert.deepEqual([brief(line), line.moved], ["2026-12-24 | 09:00 | dentist", true]);
  const meant = read("9:00 dentist", { here: true });
  assert.deepEqual([brief(meant), meant.moved], ["2026-12-23 | 09:00 | dentist", false]);
});

test("a span counts from now, whatever day the card shows", () => {
  assert.equal(brief(read("in 2 hours call mum", { base: friday })), "2026-12-23 | 16:20 | call mum");
  assert.equal(brief(read("in 3 days call mum")), "2026-12-26 |  | call mum");
});

test("what comes again begins on the day it falls on first", () => {
  const weekly = read("every monday 9:30 team sync");
  assert.equal(brief(weekly), "2026-12-28 | 09:30 | team sync");
  assert.deepEqual(weekly.repeat, { every: "week", on: [1], since: "2026-12-28" });
  const monthly = read("every month rent", { base: friday });
  assert.deepEqual([monthly.date, monthly.repeat], ["2026-12-25", { every: "month", since: "2026-12-25" }], "on the day the card shows");
  const yearly = read("her yıl 5 mayıs annemin doğum günü", { lang: "tr" });
  assert.deepEqual([yearly.date, yearly.repeat.since, yearly.text], ["2027-05-05", "2027-05-05", "annemin doğum günü"]);
});

test("words that are given back are words again, and the rest is read as before", () => {
  const line = read("Friday report at 17:00");
  assert.deepEqual([brief(line), line.said.day, line.said.time], ["2026-12-25 | 17:00 | report", ["Friday"], ["17:00"]]);
  assert.equal(brief(read("Friday report at 17:00", { kept: ["Friday"] })), "2026-12-23 | 17:00 | Friday report");
  assert.equal(brief(read("Friday report at 17:00", { kept: ["Friday", "17:00"] })), "2026-12-23 |  | Friday report at 17:00", "the small word that led to it as well");
  const both = read("her perşembe ve cuma 9:30 ekip", { lang: "tr" });
  assert.deepEqual(both.said.repeat, ["her perşembe", "ve cuma"]);
  assert.equal(brief(read("her perşembe ve cuma 9:30 ekip", { lang: "tr", kept: both.said.repeat })), "2026-12-24 | 09:30 | her perşembe ve cuma ekip");
  assert.equal(read("明日の15時 歯医者", { lang: "ja", kept: ["15時", "明日"] }).text, "明日の15時 歯医者", "without a space between them");
});

test("a word that was deleted is forgotten, so that it is read when it is typed anew", () => {
  assert.deepEqual(stillThere("Friday report", ["Friday"], "en"), ["Friday"]);
  assert.deepEqual(stillThere("report", ["Friday"], "en"), []);
  assert.equal(brief(read("Friday report friday", { kept: ["Friday"] })), "2026-12-25 |  | Friday report", "the second one counts");
});

test("a note that is changed keeps what it has, and its words stay words", () => {
  const base = { date: "2026-12-25", time: "15:00", repeat: { every: "week", on: [5], since: "2026-12-04" } };
  const text = "finish Friday's report by 5pm";
  const kept = wordsRead(text, NOW, "en");
  assert.equal(brief(read(text, { base, kept })), `2026-12-25 | 15:00 | ${text}`);
  assert.deepEqual(read(text, { base, kept }).repeat, base.repeat);
  // What is typed on top of it counts.
  assert.equal(brief(read(`${text} 18:00`, { base, kept })), `2026-12-25 | 18:00 | ${text}`);
  const moved = read(`${text} tomorrow`, { base, kept });
  assert.deepEqual([moved.date, moved.time, moved.repeat.since], ["2026-12-24", "15:00", "2026-12-24"], "the rule begins on the new day");
});

test("notes that say the same are found while they are typed", () => {
  const note = (id, text, date, more = {}) => ({ id, text, date, time: null, done: false, ...more });
  const items = [
    note("old", "Bankayı ara", "2026-11-02", { done: true }),
    note("older", "Banka kartı", "2026-10-02", { done: true }),
    note("tick", "Bankayı ara", "2026-12-20", { done: true, of: "x" }),
    note("next", "Bankayı ara", "2026-12-24"),
    note("later", "Yeni banka kartı", "2027-01-04"),
    note("bread", "Ekmek al", "2026-12-23"),
  ].sort((a, b) => (a.date < b.date ? -1 : 1));
  const ids = (typed, lang = "tr") => similar(items, typed, lang).map((i) => i.id);
  assert.deepEqual(ids("ban"), ["next", "later", "old", "older"], "open ones first, a series' ticks never");
  assert.deepEqual(ids("BANKAYI"), ["next", "old"]);
  assert.deepEqual(ids("kart bank"), ["later", "older"], "every word, in any order");
  assert.deepEqual(ids("ba"), [], "two letters are in everything");
  assert.deepEqual(similar([note("a", "歯医者に電話", "2026-12-24")], "歯医", "ja").map((i) => i.id), ["a"]);
  assert.equal(similar(Array.from({ length: 50 }, (_, i) => note(`n${i}`, "bank", "2026-12-24")), "bank", "en").length, 8);
});

test("a line is kept as a note, and only what was said is written", () => {
  assert.deepEqual(noteOf(read("tomorrow 3pm call the bank"), 0, null, "n", NOW), { id: "n", done: false, text: "call the bank", date: "2026-12-24", time: "15:00" });
  const weekly = noteOf(read("every monday 9:30 team sync"), 10, null, "n", NOW);
  assert.deepEqual([weekly.repeat, weekly.early], [{ every: "week", on: [1], since: "2026-12-28" }, 10]);
  assert.equal(noteOf(read("buy bread"), 10, null, "n", NOW).early, undefined, "without a time there is nothing to be early for");
  assert.equal(noteOf(read("9:00 dentist", { here: true }), 0, null, "n", NOW).seen, "2026-12-23 09:00", "gone by: it doesn't remind");
});

test("a note that is changed keeps what nobody touched", () => {
  const was = { id: "a", text: "call the bank", date: "2026-12-23", time: "14:00", done: false, star: true, early: 5, later: "2026-12-23 14:30", colour: "red" };
  const base = { date: was.date, time: was.time, repeat: null };
  const renamed = noteOf(read("call the other bank", { base }), 5, was, "n", NOW);
  assert.deepEqual(renamed, { ...was, text: "call the other bank" }, "still put off to half past two");
  const moved = noteOf(read("call the bank 17:00", { base }), 5, was, "n", NOW);
  assert.deepEqual([moved.time, moved.later, moved.star, moved.colour], ["17:00", undefined, true, "red"], "a new time is reminded of anew");
  const once = noteOf(read("sync", { base: { date: "2026-12-28", time: null, repeat: null } }), 0, { ...was, repeat: { every: "day", since: "2026-12-01" } }, "n", NOW);
  assert.equal("repeat" in once, false, "taken off, it comes once");
});

test("days and hours are a day and its time, whichever day the card shows", () => {
  const now = new Date(2026, 11, 24, 13, 0);
  for (const date of ["2026-12-24", "2026-12-28"]) {
    const line = readLine("in 2 days and 4 hours return the car", { date, time: null, repeat: null }, now, "en");
    assert.deepEqual([line.text, line.date, line.time, line.said.day], ["return the car", "2026-12-26", "17:00", ["in 2 days and 4 hours"]]);
  }
  const line = readLine("Pazartesi 10.30 toplantı", { date: "2026-12-24", time: null, repeat: null }, now, "tr");
  assert.deepEqual([line.text, line.date, line.time, line.said.day, line.said.time], ["toplantı", "2026-12-28", "10:30", ["Pazartesi"], ["10.30"]]);
});
