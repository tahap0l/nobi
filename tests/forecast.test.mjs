// The forecast as Rust hands it over (tests/fixtures/forecast.json, which widgets/weather.rs is held to), cut
// to a moment; what falls; and the times somebody is outside.
//
// Istanbul, Wednesday 23 December, asked at 14:15: yesterday was milder; from six to nine it rains, in the
// night once more, and by the morning it has frozen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clockOf, fallsIn, fallsNow, HOUR, kindOf, MINUTE, ticks, weatherAt, wetOf } from "../src/core/forecast.ts";
import { bestTime, outingOn, outings, outside, sinceYesterday } from "../src/core/outside.ts";

const F = JSON.parse(readFileSync(new URL("./fixtures/forecast.json", import.meta.url), "utf8"));
/** The moment at which the place's clock says so. */
const when = (clock) => ticks(clock) - F.offset * 1000;
const at = (clock, f = F) => weatherAt(f, when(clock));
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const mine = (kind, from, minutes = 40, days = EVERY_DAY) => ({ kind, from, minutes, days });

test("what falls at a code", () => {
  assert.deepEqual([0, 3, 45, 51, 65, 71, 77, 80, 82, 85, 95, 99].map(wetOf),
    [null, null, null, "rain", "rain", "snow", "snow", "rain", "rain", "snow", "storm", "storm"]);
});

test("the forecast goes on with the clock", () => {
  const w = at("2026-12-23T14:20");
  assert.deepEqual([w.clock, w.since, w.temperature, w.wind, w.humidity, w.high, w.low], ["2026-12-23T14:20", null, 7.4, 21.6, 81, 7.7, 3.7]);
  assert.deepEqual([w.ahead[0].at, w.past.length, w.days.map((d) => d.date)], ["2026-12-23T14:00", 38, ["2026-12-23", "2026-12-24"]]);
  const later = at("2026-12-23T15:00");
  assert.equal(later.ahead[0].at, "2026-12-23T15:00", "on the minute");
});

test("a night without a network", () => {
  const w = at("2026-12-24T07:30");
  assert.deepEqual([w.since, w.temperature, w.isDay, w.ahead[0].at], ["14:15", -0.6, false, "2026-12-24T07:00"], "the running hour's numbers, and from when they are");
  assert.deepEqual([w.wind, w.humidity, w.high], [null, null, 3.8], "what only a new answer knows is not told");
  assert.deepEqual(w.days.map((d) => d.date), ["2026-12-24"]);
  assert.equal(at("2026-12-23T15:20").since, null, "an hour is no age");
  assert.equal(at("2026-12-24T23:10"), null, "it is over");
  assert.equal(at("2026-12-25T09:00"), null);
});

test("an answer without its hours says what it is like now, for as long as that holds", () => {
  const bare = { ...F, hours: [], days: [] };
  assert.deepEqual([at("2026-12-23T14:20", bare).temperature, at("2026-12-23T14:20", bare).ahead, at("2026-12-23T14:20", bare).high], [7.4, [], null]);
  assert.equal(at("2026-12-23T16:00", bare), null);
});

test("a day on which nothing falls that is worth a word has the picture of its sky", () => {
  const drizzle = (chance, rain = 0.1) => {
    const hours = F.hours.map((h) => (h.at.startsWith("2026-12-24") ? { ...h, code: h.at.endsWith("T05:00") ? 51 : h.at.slice(11) < "12:00" ? 3 : 1, rain: h.at.endsWith("T05:00") ? rain : 0, chance: h.at.endsWith("T05:00") ? chance : 0 } : h));
    return weatherAt({ ...F, hours, days: F.days.map((d) => (d.date === "2026-12-24" ? { ...d, code: 51 } : d)) }, when("2026-12-23T14:20")).days[1].code;
  };
  assert.equal(drizzle(15), 1, "mostly clear by daylight");
  assert.equal(drizzle(35), 51, "worth a word: then the picture says so too");
  assert.equal(drizzle(15, 1.2), 51);
  assert.deepEqual(at("2026-12-23T14:20").days.map((d) => d.code), [63, 71], "where it falls it stays");
});

test("a place whose hours begin at half past", () => {
  const w = weatherAt({ ...F, offset: 19_800, hours: F.hours.map((h) => ({ ...h, at: h.at.replace(":00", ":30") })) }, ticks("2026-12-23T14:20") - 19_800_000);
  assert.equal(w.ahead[0].at, "2026-12-23T13:30");
});

test("what falls in an hour, as far as it is worth saying", () => {
  const hour = (code, rain, chance, temperature = 8) => fallsIn({ code, rain, chance, temperature });
  assert.equal(hour(61, 0.4, 55), "rain");
  assert.equal(hour(51, 0.1, 15), null, "a drizzle hardly any run of the model has");
  assert.equal(hour(63, 1.2, 25), "rain", "much of it is said all the same");
  assert.equal(hour(3, 0, 70), "rain", "most runs have rain, though the first stays dry");
  assert.equal(hour(3, 0, 70, -2), "snow");
  assert.equal(hour(95, 0, 35), "storm");
  assert.equal(hour(95, 0, 10), null);
  assert.deepEqual([[61, -3], [3, -3], [3, 8], [95, 8]].map(([code, temperature]) => kindOf({ code, temperature })), ["rain", "snow", "rain", "storm"]);
});

test("the umbrella: it rains at the place now, and we know it", () => {
  assert.equal(fallsNow({ code: 61, since: null }), "rain");
  assert.equal(fallsNow({ code: 3, since: null }), null);
  assert.equal(fallsNow({ code: 61, since: "09:40" }), null, "old numbers put up no umbrella");
  assert.equal(fallsNow(null), null);
});

test("my times: what awaits each of the next ones", () => {
  const all = (clock, times) => outings(at(clock), times).map((o) => `${o.kind} ${o.time} ${o.matter} ${o.n}`);
  assert.deepEqual(all("2026-12-23T14:20", [mine("work", "08:15"), mine("home", "18:00")]), ["home 18:00 rain 70", "work 08:15 ice -1"],
    "the next one first; the wet road freezes in the night");
  assert.deepEqual(all("2026-12-23T18:10", [mine("home", "18:00")]), ["home 18:00 rain 70"], "on the way still");
  assert.deepEqual(all("2026-12-23T18:30", [mine("home", "18:00")]), ["home 18:00 maybe 35"], "nearly there: the next one is tomorrow's");
  assert.deepEqual(all("2026-12-23T14:20", [mine("dog", "17:00"), mine("run", "15:00", 30)]), ["run 15:00 fine 7", "dog 17:00 maybe 35"]);
  assert.deepEqual(all("2026-12-23T14:20", [mine("home", "18:00", 40, [6, 7])]), [], "only on its days");
  assert.deepEqual(all("2026-12-23T14:20", []), []);
});

test("my times on a day I look at", () => {
  const w = at("2026-12-23T14:20");
  assert.deepEqual(outingOn(w, mine("work", "08:15"), "2026-12-24"), { matter: "ice", n: -1 });
  assert.equal(outingOn(w, mine("work", "08:15", 40, [5]), "2026-12-24"), null, "not on a Thursday");
  assert.deepEqual(outingOn(w, mine("work", "08:15"), "2026-12-23").matter, "fine", "this morning, over by now");
  assert.equal(outingOn(w, mine("work", "08:15"), "2026-12-29"), null, "as far as the forecast reaches");
});

/** Hours from 08:00 on, each as given. */
const hours = (...rows) => rows.map((row, i) => ({
  at: clockOf(ticks("2026-07-04T08:00") + i * HOUR), temperature: 20, feelsLike: 20, code: 1, isDay: true, rain: 0, chance: 0, gust: 10, uv: 1, ...row,
}));
const told = (rows, minutes = 60, kind) => {
  const o = outside(hours(...rows), ticks("2026-07-04T08:00") + 5 * MINUTE, minutes, kind);
  return o && `${o.matter} ${o.n}`;
};

test("what matters outside, the worst first", () => {
  assert.equal(told([{}, {}]), "fine 20");
  assert.equal(told([{ code: 95, chance: 40, rain: 2 }, {}]), "storm 40");
  assert.equal(told([{ code: 73, chance: 80, rain: 1, temperature: -1 }, {}]), "snow 80");
  assert.equal(told([{ code: 66, chance: 80, rain: 1, temperature: 0.2 }, {}]), "ice 0", "rain that freezes as it falls");
  assert.equal(told([{ code: 61, chance: 80, rain: 1 }, {}]), "rain 80");
  assert.equal(told([{ gust: 47 }, {}]), "fine 20");
  assert.equal(told([{ gust: 47 }, {}], 60, "bike"), "wind 47", "by bike a wind matters earlier");
  assert.equal(told([{ chance: 35 }, {}]), "maybe 35");
  assert.equal(told([{ feelsLike: 35 }, {}]), "hot 35");
  assert.equal(told([{ feelsLike: -9 }, {}]), "cold -9");
  assert.equal(told([{ uv: 7.6 }, {}]), "sun 8");
  assert.equal(told([{}, { code: 61, chance: 80, rain: 1 }], 50), "fine 20", "back before it begins");
  assert.equal(told([{}, { code: 61, chance: 80, rain: 1 }], 70), "rain 80");
  assert.equal(outside(hours({}), ticks("2026-07-05T08:00"), 60), null, "as far as the forecast reaches");
});

test("colder than yesterday, from six degrees on", () => {
  assert.equal(sinceYesterday(at("2026-12-23T14:20")), -6);
  assert.equal(sinceYesterday(at("2026-12-23T01:00")), 0, "four degrees are nothing to speak of");
  assert.equal(sinceYesterday(at("2026-12-22T10:00")), 0, "nor what isn't known");
});

test("the best time to be outside, by daylight and dry", () => {
  assert.equal(bestTime(at("2026-12-23T09:10"), "2026-12-23"), "13:00");
  assert.equal(bestTime(at("2026-12-23T18:30"), "2026-12-23"), null, "the sun is down");
  assert.equal(bestTime(at("2026-12-23T18:30"), "2026-12-24"), "13:00");
  assert.equal(bestTime({ ahead: hours({ code: 61, rain: 2, chance: 90 }, { gust: 80 }, {}) }, "2026-07-04"), "10:00");
  assert.equal(bestTime({ ahead: hours({ code: 61, rain: 2, chance: 90 }, { gust: 80 }) }, "2026-07-04"), null, "none of them is good");
});
