// The weather card's sentence, and what it is told in.
import assert from "node:assert/strict";
import test from "node:test";
import { degrees, outlook, unitsFor, wetOf, windSpeed } from "../src/core/weather-words.ts";

/** Hours that begin at 13:00 and on, one code (and temperature) each. It is between one and two. */
const ahead = (codes, temps = []) => codes.map((code, i) => ({ time: `${String((13 + i) % 24).padStart(2, "0")}:00`, code, temperature: temps[i] ?? 10 }));
const says = (code, codes, temperature = 10, temps) => {
  const o = outlook({ code, temperature, ahead: ahead(codes, temps) });
  return o && `${o.key}${o.time ? ` ${o.time}` : ""}${o.news ? "" : " (no news)"}`;
};

test("what falls", () => {
  assert.deepEqual([0, 3, 45, 51, 65, 71, 77, 80, 82, 85, 95, 99].map(wetOf),
    [null, null, null, "rain", "rain", "snow", "snow", "rain", "rain", "snow", "storm", "storm"]);
});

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
  assert.equal(outlook({ code: 2, temperature: 4 }), null);
});

test("Fahrenheit and miles only where they are used", () => {
  assert.equal(unitsFor("auto", "en-US", "America/New_York"), "imperial");
  assert.equal(unitsFor("auto", "en-US", "Europe/Istanbul"), "metric", "an English system isn't an American one");
  assert.equal(unitsFor("auto", "en-CA", "America/Toronto"), "metric");
  assert.equal(unitsFor("auto", "tr", ""), "metric");
  assert.equal(unitsFor("imperial", "tr-TR", "Europe/Istanbul"), "imperial");
  assert.equal(unitsFor("metric", "en-US", "America/New_York"), "metric");
  assert.deepEqual([degrees(17.6, "metric"), degrees(0, "imperial"), degrees(-40, "imperial")], [18, 32, -40]);
  assert.deepEqual([windSpeed(18, "metric"), windSpeed(18, "imperial")], [18, 11]);
});
