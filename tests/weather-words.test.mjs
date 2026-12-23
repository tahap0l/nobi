// The weather's one line, and what it is told in.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clockOf, HOUR, ticks, weatherAt } from "../src/core/forecast.ts";
import { dayOutlook, degrees, degreesBy, headline, outlook, unitsFor, windSpeed } from "../src/core/weather-words.ts";

/** Hours that begin at 13:00 and on, one code (and temperature) each. It is between one and two. */
const ahead = (codes, temps = []) => codes.map((code, i) => ({
  at: clockOf(ticks("2026-12-23T13:00") + i * HOUR), code, temperature: temps[i] ?? 10, rain: code >= 51 ? 1 : 0, chance: code >= 51 ? 80 : 5,
}));
const words = (o) => o && [o.key, o.time, o.to && `– ${o.to}`, o.chance != null && `${o.chance}%`, o.by, o.degrees, !o.news && "(no news)"].filter(Boolean).join(" ");
const says = (code, codes, temperature = 10, temps) => words(outlook({ code, temperature, ahead: ahead(codes, temps) }));

test("the one thing to know about the hours to come", () => {
  assert.equal(says(2, [2, 3, 61, 61, 3]), "from.rain 15:00");
  assert.equal(says(2, [2, 73, 61]), "from.snow 14:00");
  assert.equal(says(0, [0, 0, 0, 95]), "from.storm 16:00");
  assert.equal(says(61, [61, 61, 3, 3]), "until.rain 15:00");
  assert.equal(says(61, [61, 3, 61, 61, 3, 3]), "until.rain 17:00", "one dry hour is no end of it");
  assert.equal(says(61, [3, 3, 3]), "until.rain 14:00", "it stops before the hour is out, not before now");
  assert.equal(says(2, [61, 61, 3]), "soon.rain", "13:00 is over: no \"from 13:00\"");
  assert.equal(says(2, [95, 61, 3]), "soon.storm");
  assert.equal(says(73, [73, 73, 3]), "until.snow 15:00", "a dry last hour is");
  assert.equal(says(61, [61, 61, 61]), "on.rain");
  assert.equal(says(1, [1, 1, 1], 4, [3, 1, -0.5]), "frost 15:00");
  assert.equal(says(1, [1, 1], -3, [-4, -5]), "dry (no news)", "it is freezing already");
  assert.equal(says(2, [2, 2, 1]), "dry (no news)");
  assert.equal(says(2, []), null, "a forecast that doesn't say");
  assert.equal(says(2, [...Array(13).fill(2), 61]), "dry (no news)", "half a day is as far as it looks");
});

test("maybe is not dry, and no news either", () => {
  const hours = ahead([2, 2, 51]);
  Object.assign(hours[2], { rain: 0.1, chance: 45 });
  assert.equal(words(outlook({ code: 2, temperature: 10, ahead: hours })), "is.rain 45% (no news)");
});

const F = JSON.parse(readFileSync(new URL("./fixtures/forecast.json", import.meta.url), "utf8"));
const at = (clock) => weatherAt(F, ticks(clock) - F.offset * 1000);
const HOME = { kind: "home", from: "18:00", minutes: 40, days: [1, 2, 3, 4, 5] };
const WORK = { kind: "work", from: "08:15", minutes: 40, days: [1, 2, 3, 4, 5] };
const line = (clock, times) => words(headline(at(clock), times));

test("the headline: my own times first, when they are near and there is something to say", () => {
  assert.equal(line("2026-12-23T14:20"), "from.rain 18:00", "without a time of one's own");
  assert.equal(line("2026-12-23T14:20", [WORK, HOME]), "at.rain 18:00");
  assert.equal(line("2026-12-23T09:30", [WORK, HOME]), "from.rain 18:00", "too far off yet: what comes in general");
  assert.equal(line("2026-12-23T18:35", [WORK]), "until.rain 21:00", "the rain that falls comes before tomorrow's ice");
  assert.equal(line("2026-12-24T05:10", [WORK]), "at.ice 08:15");
  assert.equal(line("2026-12-24T09:30", [HOME]), "from.snow 19:00", "a quiet way home is no headline");
});

test("rain that falls now is said before a wind on the way home; else the wind is", () => {
  const storm = { ...F, hours: F.hours.map((h) => (h.at >= "2026-12-23T18:00" && h.at < "2026-12-23T21:00" ? { ...h, code: 3, rain: 0, chance: 10, gust: 80 } : h.at.startsWith("2026-12-24") ? { ...h, code: 3, rain: 0, chance: 0 } : h)) };
  const line = (now) => words(headline(weatherAt({ ...storm, now: { ...F.now, code: now } }, ticks("2026-12-23T14:20") - F.offset * 1000), [HOME]));
  assert.equal(line(61), "until.rain 15:00");
  assert.equal(line(3), "at.wind 18:00");
});

test("on a dry day: against yesterday, the frost, and tomorrow from five o'clock on", () => {
  // The same days with the rain taken out; tomorrow evening's snow stays.
  const dry = { ...F, hours: F.hours.map((h) => (h.at < "2026-12-24T12:00" ? { ...h, code: h.code >= 51 ? 3 : h.code, rain: 0, chance: 5 } : h)) };
  const line = (clock, f = dry) => words(headline(weatherAt(f, ticks(clock) - F.offset * 1000), []));
  assert.equal(line("2026-12-23T14:20"), "colder 6");
  assert.equal(line("2026-12-23T21:10"), "frost 07:00", "it is no longer that much colder");
  const mild = { ...dry, hours: dry.hours.map((h) => ({ ...h, temperature: h.at < "2026-12-24T12:00" ? 9 : h.temperature })) };
  assert.equal(line("2026-12-23T16:59", mild), "dry (no news)");
  assert.equal(line("2026-12-23T17:00", mild), "tomorrow.snow", "the day's own number says so");
});

test("one of the days: when it falls, or how likely, or that it stays dry", () => {
  const w = at("2026-12-23T14:20");
  assert.equal(words(dayOutlook(w, "2026-12-23")), "is.rain 18:00 – 21:00");
  assert.equal(words(dayOutlook(w, "2026-12-24")), "is.snow 19:00 – 21:00", "the rain of the small hours is slept through");
  assert.equal(dayOutlook(w, "2026-12-25"), null);
  const day = (codes) => dayOutlook({ days: w.days, ahead: ahead(codes).map((h, i) => ({ ...h, at: clockOf(ticks("2026-12-24T00:00") + i * HOUR) })) }, "2026-12-24");
  assert.equal(words(day(Array(24).fill(63))), "is.rain 80%", "all day long");
  assert.equal(words(day([...Array(9).fill(2), 61, 3, 61, 61, ...Array(11).fill(3)])), "is.rain 09:00 – 13:00", "a dry hour doesn't part it");
  assert.equal(words(day([2, 61, 61, ...Array(21).fill(2)])), "is.rain 01:00 – 03:00", "at night, when there is nothing else to say");
  assert.equal(words(day(Array(24).fill(1))), "dry (no news)");
});

test("Fahrenheit and miles only where they are used", () => {
  assert.equal(unitsFor("auto", "en-US", "America/New_York"), "imperial");
  assert.equal(unitsFor("auto", "en-US", "Europe/Istanbul"), "metric", "an English system isn't an American one");
  assert.equal(unitsFor("auto", "en-CA", "America/Toronto"), "metric");
  assert.equal(unitsFor("auto", "tr", ""), "metric");
  assert.equal(unitsFor("imperial", "tr-TR", "Europe/Istanbul"), "imperial");
  assert.equal(unitsFor("metric", "en-US", "America/New_York"), "metric");
  assert.deepEqual([degrees(17.6, "metric"), degrees(0, "imperial"), degrees(-40, "imperial")], [18, 32, -40]);
  assert.deepEqual([degreesBy(6, "metric"), degreesBy(6, "imperial")], [6, 11]);
  assert.deepEqual([windSpeed(18, "metric"), windSpeed(18, "imperial")], [18, 11]);
});
