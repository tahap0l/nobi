// What is left with those who are asked for it (src/core/plans.ts, src/core/limits.ts): what Rust read, as the island
// keeps it. How each maker says it is tested in Rust (src-tauri/src/plans.rs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { PLAN_SOURCES, TROUBLES, asRead, planName } = await import("../src/core/plans.ts");
const { PLAN_NAMES, WINDOWS, crossed, current, nearestOf, planOf, restore } = await import("../src/core/limits.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { limitLine, limitSummary, limitText, moneyText } = await import("../src/ui/limit-text.ts");

const NOW = Date.UTC(2027, 0, 2, 9, 0, 0);
const DAY = 86_400_000;
const reading = (more) => ({ who: "kimi", windows: [], money: [], trouble: null, ...more });
setLang("en");

test("both sides have the same words", () => {
  const rust = readFileSync(new URL("../src-tauri/src/plans.rs", import.meta.url), "utf8").split("#[cfg(test)]\nmod tests")[0];
  const whose = rust.split("pub enum Whose {")[1].split("\n}")[0];
  assert.deepEqual([...whose.matchAll(/^ {4}(\w+),$/gm)].map((m) => m[1].toLowerCase()), [...PLAN_SOURCES]);
  const errors = [...rust.matchAll(/(?:Err|ok_or|map_err)\((?:\|[^|]*\| ?)?"(\w+)"\)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set([...errors, "nothing"])].sort(), [...TROUBLES].sort());
  for (const [, key] of rust.matchAll(/=> "(day|sevenDay|month|fiveHour|budget)"/g)) assert.ok(WINDOWS.includes(key), key);
  for (const who of PLAN_SOURCES) assert.ok(planName(who) === null || PLAN_NAMES.includes(planName(who)), who);
});

test("a reading takes the place of the one before, and silence doesn't", () => {
  const first = asRead(reading({ windows: [{ key: "fiveHour", used: 12, resetsAt: NOW + 1000 }, { key: "month", used: 91, resetsAt: NOW + 9 * DAY }] }), null, NOW);
  assert.deepEqual(first.month, { used: 91, resetsAt: NOW + 9 * DAY, at: NOW });
  const next = asRead(reading({ windows: [{ key: "sevenDay", used: 3, resetsAt: null }] }), first, NOW);
  assert.ok(next.sevenDay && !next.month && !next.fiveHour);
  assert.equal(asRead(reading({ trouble: "away" }), first, NOW), first, "nobody was there to say it");
  for (const trouble of ["signedOut", "wrongKey", "nothing"]) assert.equal(asRead(reading({ trouble }), first, NOW), null, trouble);
  assert.equal(asRead(reading({ windows: [{ key: "year", used: 3, resetsAt: null }] }), null, NOW), null);
});

test("the month, the day and a key's budget count like the other windows", () => {
  const kimi = asRead(reading({ windows: [{ key: "fiveHour", used: 91, resetsAt: NOW + 1000 }, { key: "month", used: 91, resetsAt: NOW + 9 * DAY }] }), null, NOW);
  const openrouter = asRead(reading({ who: "openrouter", windows: [{ key: "budget", used: 96, resetsAt: null }] }), null, NOW);
  assert.deepEqual(nearestOf({ kimi, openrouter }, NOW), { plan: "openrouter", key: "budget", window: openrouter.budget });
  assert.equal(nearestOf({ kimi }, NOW).key, "fiveHour", "the shorter one stops work first");
  assert.deepEqual(crossed(null, kimi, NOW).map(({ key }) => key), ["fiveHour", "month"]);
  assert.deepEqual(crossed(kimi, kimi, NOW), []);
  assert.equal(current(kimi, "month", NOW + 10 * DAY), null);
  assert.deepEqual([planOf("Kimi"), planOf("Grok"), planOf("Goose")], ["kimi", "grok", null]);
  const kept = restore(JSON.stringify({ kimi, openrouter, deepseek: kimi }), NOW + 2000);
  assert.deepEqual(Object.keys(kept), ["kimi", "openrouter"]);
  assert.ok(kept.kimi.month && !kept.kimi.fiveHour, "what has reset meanwhile doesn't come back");
});

test("one line says whose it is, and an amount is an amount", () => {
  const window = { used: 42.4, resetsAt: null, at: NOW };
  assert.equal(limitText({ plan: "claude", key: "sevenDay", window }), "weekly limit 42%");
  assert.equal(limitText({ plan: "kimi", key: "month", window }), "Kimi · monthly limit 42%");
  assert.equal(limitText({ plan: "openrouter", key: "budget", window }), "OpenRouter · budget 42%");
  assert.match(limitLine({ plan: "grok", key: "day", window }), /^Grok · Day 42%/);
  assert.equal(moneyText({ amount: 4.2, currency: "USD", left: true }), "$4.20 left");
  assert.equal(moneyText({ amount: 110, currency: "CNY", left: true }), "CN¥110.00 left");
  assert.equal(moneyText({ amount: 3.5, currency: "USD", left: false }), "$3.50 this month");
  // A window says more than an amount; with none of them, what was switched on is there.
  const money = { deepseek: [{ amount: 4.2, currency: "USD", left: true }] };
  assert.equal(limitSummary({}, NOW, money), "DeepSeek · $4.20 left");
  assert.equal(limitSummary({ claude: { fiveHour: { ...window, at: NOW }, sevenDay: null, at: NOW } }, NOW, money), "5-hour limit 42%");
  assert.equal(limitSummary({}, NOW), "");
});
