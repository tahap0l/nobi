// The agenda's dates (src/core/agenda.ts) and the calendar card's week
// (src/core/week.ts), across clock changes. Berlin moves its clocks at 02:00
// and 03:00; Santiago at midnight, so one day there has no 00:00 at all
// (6 September 2026) and another has two 23:00s (4 April 2026).

process.env.TZ = "Europe/Berlin";

const { afterEach, test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { Agenda, addDays, dayAfterRollover, dayKey, parseDay } = await import("../src/core/agenda.ts");
const { firstWeekday, monthDays, weekCaption, weekDays, weeksTo } = await import("../src/core/week.ts");

const ZONES = ["Europe/Berlin", "America/Santiago", "Australia/Lord_Howe"];

afterEach(() => {
  process.env.TZ = "Europe/Berlin";
});

/** `count` calendar dates from `start`, worked out in UTC, where no day is skipped or doubled. */
function utcDates(start, count, step = 1) {
  const [y, m, d] = start.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1, d + i * step)).toISOString().slice(0, 10));
}

// ── Day keys ────────────────────────────────────────────────────────────────

test("a day key is the local date, at any hour of a day the clocks change", () => {
  process.env.TZ = "Europe/Berlin";
  assert.equal(dayKey(new Date(2026, 2, 29, 2, 30)), "2026-03-29", "an hour that doesn't exist");
  assert.equal(dayKey(new Date(2026, 9, 25, 2, 30)), "2026-10-25", "an hour that happens twice");
  assert.equal(dayKey(new Date(2026, 9, 25, 23, 59, 59)), "2026-10-25");
  process.env.TZ = "America/Santiago";
  assert.equal(new Date(2026, 8, 6).getHours(), 1, "Santiago skips this midnight");
  assert.equal(dayKey(new Date(2026, 8, 6)), "2026-09-06", "a midnight that doesn't exist is the day's first moment");
  assert.equal(dayKey(new Date(2026, 3, 4, 23, 30)), "2026-04-04", "the doubled hour before midnight");
  assert.equal(parseDay("2026-09-06").getHours(), 12);
});

test("stepping a day at a time walks every date once, in every zone", () => {
  for (const zone of ZONES) {
    process.env.TZ = zone;
    const walked = ["2025-12-25"];
    for (let i = 1; i < 800; i++) walked.push(addDays(walked[i - 1], 1));
    assert.deepEqual(walked, utcDates("2025-12-25", 800), zone);
    const back = ["2028-03-02"];
    for (let i = 1; i < 800; i++) back.push(addDays(back[i - 1], -1));
    assert.deepEqual(back, utcDates("2028-03-02", 800, -1), `${zone}, backwards`);
    assert.equal(addDays("2025-12-25", 799), walked[799], `${zone}, in one step`);
  }
});

test("months, years and leap days roll over", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
  assert.equal(addDays("2026-01-31", 7), "2026-02-07");
  assert.equal(addDays("2026-11-30", 0), "2026-11-30");
});

// ── What comes next today ───────────────────────────────────────────────────

const item = (id, date, time, done = false) => ({ id, text: id, date, time, done });

test("the next item is today's first unfinished one whose minute hasn't passed", async () => {
  // Out of order on purpose: the agenda keeps them sorted by date and time.
  for (const it of [
    item("lunch", "2026-12-04", "12:00"),
    item("standup", "2026-12-04", "09:30"),
    item("done", "2026-12-04", "10:00", true),
    item("allday", "2026-12-04", null),
    item("tomorrow", "2026-12-05", "08:00"),
    item("late", "2026-12-04", "23:59"),
    item("yesterday", "2026-12-03", "23:00"),
  ]) {
    await Agenda.put(item(it.id, it.date, it.time, it.done));
  }
  const at = (h, m, s = 0, day = 4) => Agenda.next(new Date(2026, 11, day, h, m, s))?.id;
  assert.equal(at(0, 0), "standup");
  assert.equal(at(9, 30, 59), "standup", "its own minute still counts");
  assert.equal(at(9, 31), "lunch", "a finished item is passed over");
  assert.equal(at(12, 1), "late");
  assert.equal(at(23, 59, 59), "late");
  assert.equal(at(0, 0, 0, 5), "tomorrow", "after midnight, the new day's");
  assert.equal(at(8, 1, 0, 5), undefined, "nothing left that day");
  await Agenda.put(item("standup", "2026-12-04", "09:30", true));
  assert.equal(at(9, 0), "lunch", "ticked off, it is no longer next");
});

test("at midnight the card moves on with today, unless the user went elsewhere or is writing", () => {
  assert.equal(dayAfterRollover("2026-12-04", "2026-12-04", "2026-12-05", false), "2026-12-05");
  assert.equal(dayAfterRollover("2026-12-10", "2026-12-04", "2026-12-05", false), "2026-12-10");
  assert.equal(dayAfterRollover("2026-12-04", "2026-12-04", "2026-12-05", true), "2026-12-04");
});

// ── The calendar's week ─────────────────────────────────────────────────────

test("the week starts on Monday in Turkish, and on the system's first day in English", () => {
  assert.equal(firstWeekday("tr", "en-US"), 1);
  assert.equal(firstWeekday("en", "en-US"), 7);
  assert.equal(firstWeekday("en", "en-GB"), 1);
  assert.equal(firstWeekday("en", "not a locale"), 1);
});

test("the week holds today and starts on its first day", () => {
  // Wednesday 2 December 2026.
  const wed = new Date(2026, 11, 2, 18, 45);
  const keys = (days) => days.map(dayKey);
  assert.deepEqual(keys(weekDays(wed, 1)), utcDates("2026-11-30", 7), "from Monday");
  assert.deepEqual(keys(weekDays(wed, 7)), utcDates("2026-11-29", 7), "from Sunday");
  assert.deepEqual(keys(weekDays(wed, 6)), utcDates("2026-11-28", 7), "from Saturday");
  assert.deepEqual(keys(weekDays(new Date(2026, 10, 30), 1)), utcDates("2026-11-30", 7), "today is the first day");
  assert.deepEqual(keys(weekDays(new Date(2026, 11, 6, 23, 59), 1)), utcDates("2026-11-30", 7), "today is the last day");
  assert.deepEqual(keys(weekDays(wed, 1, 1)), utcDates("2026-12-07", 7), "next week");
  assert.deepEqual(keys(weekDays(wed, 1, -5)), utcDates("2026-10-26", 7), "five weeks back");
  assert.ok(weekDays(wed, 1).every((d) => d.getHours() === 12));
});

test("a month stands on six weeks that hold all of it", () => {
  for (const [year, month, first, from] of [[2026, 12, 1, "2026-11-30"], [2026, 12, 7, "2026-11-29"], [2027, 2, 1, "2027-02-01"], [2027, 8, 7, "2027-08-01"], [2028, 1, 6, "2028-01-01"]]) {
    assert.deepEqual(monthDays(new Date(year, month - 1, 15, 23, 59), first).map(dayKey), utcDates(from, 42), `${year}-${month}`);
  }
});

test("a week across a clock change still has seven dates, one each", () => {
  for (const zone of ZONES) {
    process.env.TZ = zone;
    for (const [today, monday] of [
      [new Date(2026, 2, 29, 12), "2026-03-23"],
      [new Date(2026, 9, 25, 12), "2026-10-19"],
      [new Date(2026, 8, 6, 12), "2026-08-31"],
      [new Date(2026, 3, 5, 12), "2026-03-30"],
    ]) {
      const days = weekDays(today, 1);
      assert.deepEqual(days.map(dayKey), utcDates(monday, 7), `${zone} ${dayKey(today)}`);
    }
  }
});

test("a week across two months names both, and two years both years", () => {
  const caption = (today, lang) => weekCaption(weekDays(today, 1), lang);
  assert.equal(caption(new Date(2026, 11, 2), "tr"), "Kas – Ara 2026");
  assert.equal(caption(new Date(2026, 11, 2), "en"), "Nov – Dec 2026");
  assert.equal(caption(new Date(2026, 11, 30), "tr"), "Ara 2026 – Oca 2027");
  assert.equal(caption(new Date(2026, 11, 30), "en"), "Dec 2026 – Jan 2027");
  assert.equal(caption(new Date(2026, 11, 9), "tr"), "Aralık 2026");
  assert.equal(caption(new Date(2026, 11, 9), "en"), "December 2026");
});

// ── What an earlier day left undone ─────────────────────────────────────────

test("what is left over is said, and moves to today with a time that is still to come", async () => {
  const now = new Date(2026, 11, 23, 12, 30);
  const today = dayKey(now);
  for (const { id } of [...Agenda.all()]) await Agenda.remove(id);
  const put = (id, date, time, done = false) => Agenda.put({ id, text: id, date, time, done });
  await put("late", addDays(today, -1), "09:00");
  await put("tonight", addDays(today, -3), "19:00");
  await put("done", addDays(today, -1), null, true);
  await put("own", today, "14:00");
  await put("later", addDays(today, 1), null);
  assert.deepEqual(Agenda.leftOver(today).map((i) => i.id).sort(), ["late", "tonight"]);
  await Agenda.carryOver(now);
  assert.deepEqual(Agenda.leftOver(today), []);
  assert.deepEqual(Object.fromEntries(Agenda.on(today).map((i) => [i.id, i.time])), { late: null, tonight: "19:00", own: "14:00" });
  assert.equal(Agenda.next(now)?.id, "own");
});

test("a day is found in its week, however far, and across a clock change", () => {
  process.env.TZ = "Europe/Berlin";
  const wednesday = new Date(2026, 2, 25, 14, 20);
  for (const [to, monday, sunday] of [["2026-03-25", 0, 0], ["2026-03-29", 0, 1], ["2026-03-30", 1, 1], ["2026-03-22", -1, 0], ["2027-03-24", 52, 52]]) {
    assert.equal(weeksTo(wednesday, parseDay(to), 1), monday, `${to}, weeks from Monday`);
    assert.equal(weeksTo(wednesday, parseDay(to), 7), sunday, `${to}, weeks from Sunday`);
  }
});
