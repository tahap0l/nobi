// What the agenda says of when (src/core/agenda-said.ts).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { setLang } = await import("../src/i18n/core.ts");
const { earlyName, ruleName, sinceName, whenName } = await import("../src/core/agenda-said.ts");

const NOW = new Date(2026, 11, 23, 15, 20);
const since = "2026-12-07";
const note = (more) => ({ id: "a", text: "x", date: "2026-12-23", time: "15:00", done: false, ...more });

afterEach(() => setLang("en"));

test("how often a note comes again, in words", async () => {
  const say = {
    en: ["every day", "every 3 days", "every week", "every Monday and Thursday", "every Mon, Wed, and Sun", "on weekdays", "every 2 weeks, Monday", "every month", "every 6 months", "every year"],
    tr: ["her gün", "3 günde bir", "her hafta", "her pazartesi ve perşembe", "her pzt, çar ve paz", "hafta içi her gün", "2 haftada bir pazartesi", "her ay", "6 ayda bir", "her yıl"],
  };
  const rules = [
    { every: "day" }, { every: "day", n: 3 }, { every: "week" }, { every: "week", on: [1, 4] }, { every: "week", on: [0, 1, 3] },
    { every: "week", on: [1, 2, 3, 4, 5] }, { every: "week", n: 2, on: [1] }, { every: "month" }, { every: "month", n: 6 }, { every: "year" },
  ];
  for (const lang of ["en", "tr"]) {
    await setLang(lang);
    assert.deepEqual(rules.map((rule) => ruleName({ ...rule, since })), say[lang], lang);
  }
  assert.equal(ruleName({ every: "week", on: [0, 1, 2, 3, 4, 5, 6], since }), "her gün", "seven days of a week are every day");
});

test("when a note is, once or again and again", async () => {
  await setLang("en");
  assert.equal(whenName(note({ date: "2026-12-24" }), NOW), "tomorrow, 15:00");
  assert.equal(whenName(note({ date: "2026-12-28", time: "09:30", repeat: { every: "week", on: [1], since } }), NOW), "every Monday, 09:30");
  assert.equal(whenName(note({ time: null, repeat: { every: "month", since } }), NOW), "every month");
});

test("how long a reminder has waited is counted from the thing itself", async () => {
  await setLang("en");
  assert.equal(sinceName(note(), NOW), "20 min. ago");
  assert.equal(sinceName(note({ time: "15:20" }), NOW), "now");
  assert.equal(sinceName(note({ time: "12:00" }), NOW), "3 hr. ago");
  assert.equal(sinceName(note({ time: "15:30", early: 10 }), NOW), "in 10 min.", "reminded early, it is still to come");
  assert.equal(sinceName(note({ later: "2026-12-23 15:20" }), NOW), "20 min. ago", "put off, it is no younger for that");
  assert.equal(sinceName(note({ time: null, later: "2026-12-23 15:10" }), NOW), "10 min. ago", "one without a time of its own");
  assert.equal(sinceName(note({ time: null }), NOW), "");
});

test("how early it reminds", async () => {
  await setLang("en");
  assert.deepEqual([0, 10, 60, 1440].map(earlyName), ["on time", "10 min before", "1 hr before", "1 day before"]);
});
