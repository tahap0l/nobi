// When something that is planned starts (src/core/starts.ts): what is typed there, in every language, and said again.

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { at, firstOf, momentIn, rhythmOf, startsAt, RHYTHMS } = await import("../src/core/starts.ts");
const { momentSaid, notPlanned, standsSaid, startsSaid, titleOf, typedAs } = await import("../src/core/planned-said.ts");
const { dayKey } = await import("../src/core/agenda.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { t } = await import("../src/i18n/island.ts");

/** Friday, eight in the evening. */
const NOW = new Date(2027, 0, 1, 20, 0, 0);
const HOUR = 3_600_000;

/** What is planned for a line, in short: "2027-01-02 03:00", "again 09:00 week:1,2,3,4,5 since 2027-01-01". */
function planned(line, lang, { rhythm = null, now = NOW, asked = true } = {}) {
  const read = momentIn(line, now, lang, asked);
  const when = read && startsAt(read.moment, rhythm, now);
  if (!when) return null;
  const rest = read.rest ? ` | ${read.rest}` : "";
  if (when.on === "again") return `again ${when.time} ${when.rule.every}${when.rule.n ?? ""}${when.rule.on ? `:${when.rule.on}` : ""} since ${when.rule.since}${rest}`;
  const moment = new Date(when.at);
  return `${dayKey(moment)} ${String(moment.getHours()).padStart(2, "0")}:${String(moment.getMinutes()).padStart(2, "0")}${rest}`;
}

const TYPED = {
  tr: [
    ["3", "2027-01-02 03:00"], ["3:00", "2027-01-02 03:00"], ["03.30", "2027-01-02 03:30"], ["21", "2027-01-01 21:00"],
    ["gece 3", "2027-01-02 03:00"], ["yarın 9", "2027-01-02 09:00"], ["yarın 9:30", "2027-01-02 09:30"], ["2 saat sonra", "2027-01-01 22:00"],
    ["pazartesi 08:30", "2027-01-04 08:30"], ["hafta içi 9", "again 09:00 week:1,2,3,4,5 since 2027-01-01"],
    ["her gün 9'da", "again 09:00 day since 2027-01-02"], ["her pazartesi 9", "again 09:00 week:1 since 2027-01-04"],
    ["yarın", null], ["", null], ["bir ara", null], ["24", null], ["9:75", null], ["her ay 1'inde 9'da", null],
  ],
  en: [
    ["3 am", "2027-01-02 03:00"], ["3", "2027-01-02 03:00"], ["tonight at 3", "2027-01-02 03:00"], ["tomorrow 9:30", "2027-01-02 09:30"],
    ["in 2 hours", "2027-01-01 22:00"], ["every weekday at 9", "again 09:00 week:1,2,3,4,5 since 2027-01-04"], ["today 15:00", null], ["tomorrow", null],
  ],
  de: [["um 3 Uhr", "2027-01-02 15:00"], ["3", "2027-01-02 03:00"], ["morgen 9", "2027-01-02 09:00"], ["werktags um 9", "again 09:00 week:1,2,3,4,5 since 2027-01-04"]],
  ja: [["午前3時", "2027-01-02 03:00"], ["毎日9時", "again 09:00 day since 2027-01-02"], ["2時間後", "2027-01-01 22:00"]],
};

test("what is typed for a time is read, and a bare number is an hour", () => {
  for (const [lang, lines] of Object.entries(TYPED)) for (const [line, is] of lines) assert.equal(planned(line, lang), is, `${lang}: ${line}`);
});

test("what can be typed there as an example is read in every language, and the first of them is the small hours", async () => {
  const { p } = await import("../src/i18n/planned.ts");
  const { LANGS } = await import("../src/i18n/core.ts");
  for (const lang of Object.keys(LANGS)) {
    await setLang(lang);
    const lines = p("place").split(/, |、|，/);
    assert.deepEqual(lines.map((line) => planned(line, lang)), ["2027-01-02 03:00", "2027-01-02 09:30", "2027-01-01 22:00"], `${lang}: ${lines}`);
  }
  await setLang("en");
});

test("the hours most of this is planned for have names of their own", () => {
  const small = {
    es: ["a las 3 de la madrugada", "a las 3 de la mañana"], "pt-BR": ["às 3 da madrugada", "3h da madrugada"], ja: ["夜中の3時", "深夜3時", "早朝の3時"],
    ko: ["새벽 3시"], "zh-Hans": ["凌晨3点"], "zh-Hant": ["凌晨3點"], pl: ["o 3 w nocy"], de: ["um 3 Uhr nachts"], fr: ["à 3 h du matin"], tr: ["gece 3'te"],
  };
  for (const [lang, lines] of Object.entries(small)) for (const line of lines) assert.equal(planned(line, lang), "2027-01-02 03:00", `${lang}: ${line}`);
  assert.equal(planned("朝の9時", "ja"), "2027-01-02 09:00");
  assert.equal(planned("夜の11時", "ja"), "2027-01-01 23:00");
  assert.equal(planned("cada día a las 3 de la madrugada", "es"), "again 03:00 day since 2027-01-02");
});

test("a moment that is over is none, but for what comes again", () => {
  const over = { date: "2027-01-01", time: "15:00", from: null, repeat: null };
  assert.equal(startsAt(over, null, NOW), null);
  assert.equal(startsAt(over, "once", NOW), null);
  assert.equal(startsAt(over, "day", NOW).on, "again");
  assert.deepEqual(startsAt({ ...over, from: 90_000 }, null, NOW), { on: "time", at: NOW.getTime() + 90_000 });
});

test("in a whole line the rest stays what it is about", () => {
  assert.equal(planned("fix the login test at 3 am", "en", { asked: false }), "2027-01-02 03:00 | fix the login test");
  assert.equal(planned("gece 3'te login testini düzelt", "tr", { asked: false }), "2027-01-02 03:00 | login testini düzelt");
  assert.equal(planned("fix the login test", "en", { asked: false }), null);
  assert.equal(planned("fix the login test tomorrow", "en", { asked: false }), null, "no time of day");
});

test("a rhythm that was chosen counts for more than the words, and a chosen once for once", () => {
  assert.equal(planned("9", "tr", { rhythm: "day" }), "again 09:00 day since 2027-01-02");
  assert.equal(planned("9", "tr", { rhythm: "workdays" }), "again 09:00 week:1,2,3,4,5 since 2027-01-02");
  assert.equal(planned("pazartesi 9:00", "tr", { rhythm: "week" }), "again 09:00 week:1 since 2027-01-04");
  assert.equal(planned("her pazartesi 9", "tr", { rhythm: "once" }), "2027-01-04 09:00");
  for (const rhythm of RHYTHMS) {
    const when = startsAt(momentIn("9", NOW, "tr", true).moment, rhythm, NOW);
    assert.equal(rhythmOf(when.on === "again" ? when.rule : null), rhythm);
  }
  assert.equal(rhythmOf({ every: "day", n: 3 }), null);
  assert.equal(rhythmOf({ every: "week", on: [1, 4] }), null);
  assert.equal(rhythmOf({ every: "week", on: [6, 0, 1, 2, 3, 4, 5] }), "day");
});

test("the first time of one that comes again is the next day it falls on, if its hour is over", () => {
  const first = (line, now = NOW) => firstOf(startsAt(momentIn(line, now, "tr", true).moment, null, now), now);
  assert.equal(first("hafta içi 9"), at("2027-01-04", "09:00"));
  assert.equal(first("hafta içi 21"), at("2027-01-01", "21:00"));
  assert.equal(firstOf({ on: "after", session: "s", name: "shop" }, NOW), null);
  // A monthly one of the 31st is the last day of a shorter month.
  assert.equal(firstOf({ on: "again", time: "09:00", rule: { every: "month", since: "2026-12-31" } }, new Date(2027, 1, 1)), at("2027-02-28", "09:00"));
});

test("it is said as short as it goes, and what stands in the field when it is changed says the same", async () => {
  await setLang("tr");
  assert.equal(momentSaid(at("2027-01-01", "22:00"), NOW), "22:00");
  assert.equal(momentSaid(at("2027-01-02", "03:00"), NOW), "yarın 03:00");
  assert.equal(startsSaid({ on: "limit", at: at("2027-01-01", "23:10") }, NOW), "Limit yenilenince · 23:10");
  assert.equal(startsSaid({ on: "after", session: "s", name: "shop-web" }, NOW), "shop-web bitince");
  assert.equal(startsSaid({ on: "again", time: "09:00", rule: { every: "week", on: [1, 2, 3, 4, 5], since: "2027-01-01" } }, NOW), "hafta içi her gün 09:00");
  for (const lang of ["tr", "en", "de", "fr", "pl", "ru", "ja", "ko", "vi", "zh-Hans"]) {
    await setLang(lang);
    for (const moment of [at("2027-01-01", "23:05"), at("2027-01-02", "03:00"), at("2027-03-09", "13:30")]) {
      const line = typedAs({ on: "time", at: moment }, NOW);
      const again = momentIn(line, NOW, lang, true);
      assert.ok(again, `${lang}: ${line}`);
      assert.equal(startsAt(again.moment, null, NOW).at, moment, `${lang}: ${line}`);
    }
  }
});

const ONE = {
  id: 1, name: "", wish: { folder: "/w/shop", prompt: "\n fix the login test\nand run it", agent: "codex", tree: false, along: {} }, files: [],
  when: { on: "time", at: at("2027-01-02", "03:00") }, next: at("2027-01-02", "03:00"), awake: false, paused: false, asks: null, begins: false, run: null, last: null, says: "",
};

test("how one stands is said of whoever is to act on it", async () => {
  await setLang("en");
  const stands = (more, waits = false) => standsSaid({ ...ONE, ...more }, waits, NOW);
  assert.deepEqual(stands({}), { is: "clock", says: "tomorrow, 03:00" });
  assert.deepEqual(stands({ asks: { is: "missed", at: at("2027-01-01", "15:00") }, next: null }), { is: "asks", says: "Didn't start: 15:00" });
  assert.deepEqual(stands({ asks: { is: "stuck", says: "Codex wasn't found on this computer." }, next: null }), { is: "asks", says: "Codex wasn't found on this computer." });
  assert.deepEqual(stands({ asks: { is: "broke" }, when: { on: "after", session: "s", name: "shop-web" }, next: null }), { is: "asks", says: "shop-web didn't finish" });
  const run = { at: NOW.getTime(), session: "s", folder: "/w/shop", tree: null };
  assert.equal(stands({ run }).says, "Working");
  assert.deepEqual(stands({ run }, true), { is: "asks", says: "Waiting for an answer" });
  const daily = { on: "again", time: "09:00", rule: { every: "day", since: "2027-01-01" }, day: "2027-01-02" };
  assert.deepEqual(stands({ when: daily, next: at("2027-01-02", "09:00") }), { is: "clock", says: "tomorrow, 09:00" });
  assert.deepEqual(stands({ when: daily, next: null, paused: true }), { is: "rests", says: "Paused" });
  assert.equal(stands({ when: daily, next: null, paused: true, asks: { is: "failed" } }).says, "Failed three times in a row");
  assert.equal(stands({ begins: true, next: null }).says, "Starting…");
  assert.equal(titleOf(ONE), "fix the login test");
  assert.equal(titleOf({ ...ONE, name: "Login" }), "Login");
  assert.equal(titleOf({ name: "", wish: { ...ONE.wish, prompt: "" }, files: ["login.png"] }), "login.png");
});

test("why it can't be is said in the page's words, and a sentence of Rust's as it is", async () => {
  await setLang("en");
  assert.equal(notPlanned(new Error("planned_full")), "Ten can be scheduled at most.");
  assert.equal(notPlanned("That folder can't be used: it has to be a folder on this computer."), "That folder can't be used: it has to be a folder on this computer.");
  assert.equal(notPlanned(""), t("as.failed"));
});

test("summer time: three in the morning that isn't there is four", () => {
  process.env.TZ = "Europe/Berlin";
  // The clocks go from two to three in the night to 28 March 2027.
  const moment = at("2027-03-28", "02:30");
  assert.equal(new Date(moment).getHours(), 3);
  assert.equal(at("2027-03-28", "09:00") - at("2027-03-27", "09:00"), 23 * HOUR);
  process.env.TZ = "Europe/Istanbul";
});
