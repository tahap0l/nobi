// The agenda's typed times (src/core/clock-time.ts): read into the "HH:MM"
// agenda.rs keeps, whatever the webview's locale would have shown.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { readClockTime } = await import("../src/core/clock-time.ts");

test("24-hour times in the usual spellings", () => {
  for (const [typed, read] of [
    ["14:30", "14:30"],
    ["9:05", "09:05"],
    ["9.05", "09:05"],
    ["09:05", "09:05"],
    ["9", "09:00"],
    ["930", "09:30"],
    ["0930", "09:30"],
    ["2359", "23:59"],
    ["0", "00:00"],
    [" 7:45 ", "07:45"],
  ])
    assert.equal(readClockTime(typed), read, typed);
});

test("a.m. and p.m. are read too", () => {
  for (const [typed, read] of [
    ["2:30 pm", "14:30"],
    ["2pm", "14:00"],
    ["2 P.M.", "14:00"],
    ["12 am", "00:00"],
    ["12:15 pm", "12:15"],
    ["11:59 PM", "23:59"],
    ["930am", "09:30"],
  ])
    assert.equal(readClockTime(typed), read, typed);
});

test("an empty field is no time; anything else is not read", () => {
  assert.equal(readClockTime(""), "");
  assert.equal(readClockTime("   "), "");
  for (const typed of ["24:00", "25:00", "9:75", "9:5", "noon", "13 pm", "0 am", "12345", "-1", "9:30:00", "9h30"])
    assert.equal(readClockTime(typed), null, typed);
});
