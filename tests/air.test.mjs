// The air and its pollen, out of the hours (src/core/air.ts).
import assert from "node:assert/strict";
import test from "node:test";
import { airAt } from "../src/core/air.ts";

const day = (date, make) => Array.from({ length: 24 }, (_, h) => ({ at: `${date}T${String(h).padStart(2, "0")}:00`, europe: 30, us: 40, pollen: Array(6).fill(null), ...make(h) }));
const now = Date.parse("2026-05-10T12:40:00Z");
const at = (make, us = false, offset = 0) => airAt({ offset, hours: day("2026-05-10", make) }, now, us);

test("the index of the hour, by the scale this part of the world counts by", () => {
  assert.deepEqual([at((h) => ({ europe: h })).index, at((h) => ({ europe: h })).step], [12, 0]);
  assert.equal(at((h) => ({ europe: h }), false, 3 * 3600).index, 15, "by the place's own clock");
  assert.deepEqual([20, 21, 40, 60, 61, 80, 100, 101, 400].map((europe) => at(() => ({ europe })).step), [0, 1, 1, 2, 3, 3, 4, 5, 5]);
  assert.deepEqual([50, 51, 100, 101, 151, 201, 301].map((us) => at(() => ({ us }), true).step), [0, 1, 1, 2, 3, 4, 5]);
  assert.equal(at(() => ({ europe: null })).index, null);
  assert.equal(airAt({ offset: 0, hours: day("2026-05-09", () => ({})) }, now, false), null, "yesterday's numbers");
});

test("pollen by the mean of the day, the worst first; nobody counts it everywhere", () => {
  assert.equal(at(() => ({})).pollen, null);
  assert.deepEqual(at(() => ({ pollen: [0, 0, 0, 0, 0, 0] })).pollen, []);
  assert.deepEqual(at((h) => ({ pollen: [0, 5, h < 12 ? 0 : 120, null, 30, 0.4] })).pollen,
    [{ plant: "grass", step: 3 }, { plant: "olive", step: 2 }, { plant: "birch", step: 1 }]);
});
