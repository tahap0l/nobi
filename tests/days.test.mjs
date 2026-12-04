// Local day boundaries for the history statistics (src/settings/days.ts),
// across daylight-saving changes. The time zone is set before any Date is made.

process.env.TZ = "America/New_York";

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { localDayStarts, validDayStarts, countedFrom } = await import("../src/settings/days.ts");

const HOUR = 3_600_000;

test("seven days end with the coming midnight", () => {
  const now = new Date(2026, 5, 10, 15, 30); // 10 June 2026, 15:30 local
  const starts = localDayStarts(7, now);
  assert.equal(starts.length, 8);
  assert.equal(starts[7], new Date(2026, 5, 11).getTime());
  assert.equal(starts[0], new Date(2026, 5, 4).getTime());
  assert.ok(validDayStarts(starts, 7));
});

test("the spring-forward day is 23 hours and the fall-back day 25", () => {
  const spring = localDayStarts(3, new Date(2026, 2, 9, 12)); // around 8 March 2026
  const lengths = spring.slice(1).map((t, i) => (t - spring[i]) / HOUR);
  assert.ok(lengths.includes(23), `spring lengths ${lengths}`);
  const fall = localDayStarts(3, new Date(2026, 10, 2, 12)); // around 1 November 2026
  const fallLengths = fall.slice(1).map((t, i) => (t - fall[i]) / HOUR);
  assert.ok(fallLengths.includes(25), `fall lengths ${fallLengths}`);
  assert.ok(validDayStarts(spring, 3) && validDayStarts(fall, 3));
});

test("boundaries Rust would refuse are refused here too", () => {
  const good = localDayStarts(2, new Date(2026, 0, 15, 9));
  assert.equal(validDayStarts(good, 3), false, "wrong count");
  assert.equal(validDayStarts([good[1], good[0], good[2]], 2), false, "not ascending");
  assert.equal(validDayStarts([good[0], good[0] + 21 * HOUR, good[2]], 2), false, "a 21-hour day");
  assert.equal(validDayStarts([good[0], good[1] + 0.5, good[2]], 2), false, "not a whole instant");
});

test("countedFrom starts at the oldest midnight, or by the offset when Rust falls back", () => {
  const now = new Date(2026, 0, 15, 9);
  const starts = localDayStarts(7, now);
  assert.equal(countedFrom(starts, 7, now.getTimezoneOffset(), now.getTime()), starts[0]);
  const fallback = countedFrom([], 7, now.getTimezoneOffset(), now.getTime());
  assert.equal(fallback, starts[0], "no DST change in the window: the offset gives the same midnight");
});

test("the boundaries Rust takes are the ones taken here (tests/fixtures/day-starts.json)", async () => {
  const { readFileSync } = await import("node:fs");
  const { cases } = JSON.parse(readFileSync(new URL("./fixtures/day-starts.json", import.meta.url), "utf8"));
  for (const c of cases) assert.equal(validDayStarts(c.starts, c.days), c.valid, c.name);
  // A real week from its zone: what the window sends is what Rust was shown.
  for (const c of cases.filter((x) => x.zone)) {
    process.env.TZ = c.zone;
    const [y, m, d, hh, mm] = c.now;
    assert.deepEqual(localDayStarts(c.days, new Date(y, m - 1, d, hh, mm)), c.starts, c.name);
  }
  process.env.TZ = "America/New_York";
});
