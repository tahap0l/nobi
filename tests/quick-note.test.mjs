// A note typed in one line: where its time is, and what is no time.
import assert from "node:assert/strict";
import test from "node:test";
import { leadingTime, readNote } from "../src/core/quick-note.ts";

const read = (raw) => { const n = readNote(raw); return `${n.time ?? "-"} | ${n.text}`; };

test("a time at either end", () => {
  assert.equal(read("16:00 Call the bank"), "16:00 | Call the bank");
  assert.equal(read("  Call   the bank 9:05 "), "09:05 | Call the bank");
  assert.equal(read("4pm call the bank"), "16:00 | call the bank");
  assert.equal(read("call the bank 4 pm"), "16:00 | call the bank");
  assert.equal(read("4 p.m. call the bank"), "16:00 | call the bank");
  assert.equal(read("@9 stand-up"), "09:00 | stand-up");
  assert.equal(read("stand-up @9:30"), "09:30 | stand-up");
  assert.equal(read("14.30 Toplantı"), "14:30 | Toplantı");
});

test("a number is no time", () => {
  for (const text of ["9 eggs", "Buy 12", "pay 12.50", "Release 4.6", "PR #27", "room 101", "25:00 nothing", "9:75 nothing", "call mum", "2026 goals"]) {
    assert.equal(read(text), `- | ${text}`, text);
  }
  assert.equal(read("16:00"), "- | 16:00", "a time and no note");
});

test("a time typed first becomes a chip, once a space ends it", () => {
  assert.deepEqual(leadingTime("16:00 Call"), { time: "16:00", rest: "Call" });
  assert.deepEqual(leadingTime("16:00 "), { time: "16:00", rest: "" });
  assert.equal(leadingTime("16:0"), null);
  assert.equal(leadingTime("16:00"), null, "there may be more of it to come");
  assert.equal(leadingTime("9 eggs"), null);
});
