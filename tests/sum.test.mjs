// Sums and measures typed in one line (src/core/sum.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { workOut, readNumber } = await import("../src/core/sum.ts");
const plain = (line, lang = "en") => workOut(line, lang)?.plain ?? null;
/** Without the spaces a language puts into its numbers. */
const text = (line, lang = "en") => workOut(line, lang)?.text.replace(/[\u00a0\u202f]/g, " ") ?? null;

test("a sum is worked out by the rules of arithmetic", () => {
  for (const [line, want] of [
    ["2+2", "4"], ["12*7+3", "87"], ["12 x 7", "84"], ["2+3*4", "14"], ["(2+3)*4", "20"], ["2^10", "1024"], ["2^3^2", "512"],
    ["10/4", "2.5"], ["10 ÷ 4", "2.5"], ["0.1+0.2", "0.3"], ["-5+3", "-2"], ["5 - -3", "8"], ["√81+1", "10"], ["12*7=", "84"], ["3/4", "0.75"],
    ["7*(3+", null], ["2+", null], ["hello", null], ["42", null], ["12:30", null], ["1/12/2026", null], ["24.12.2026", null], ["2 eggs", null],
  ]) assert.equal(plain(line), want, line);
  assert.equal(plain("10/0"), null, "no answer is no answer");
  assert.equal(plain(`${"(".repeat(300)}1`), null, "and nothing deep enough to fall into");
});

test("a share is of the number beside it", () => {
  for (const [line, lang, want] of [
    ["18% of 340", "en", "61.2"], ["%18 340", "tr", "61,2"], ["340'ın %18'i", "tr", "61,2"], ["18 % von 340", "de", "61,2"],
    ["250 + 20%", "en", "300"], ["250 - 20%", "en", "200"], ["20% 50", "en", "10"], ["100*5%", "en", "5"],
  ]) assert.equal(plain(line, lang), want, line);
});

test("numbers are read as the language writes them", () => {
  assert.deepEqual(["1.234,5", "1.234", "1,5", "1.5", "1.234.567"].map((n) => readNumber(n, "tr")), [1234.5, 1234, 1.5, 1.5, 1234567]);
  assert.deepEqual(["1,234.5", "1,234", "1,5", "1.234"].map((n) => readNumber(n, "en")), [1234.5, 1234, 1.5, 1.234]);
  assert.equal(text("1.500*3", "tr"), "4.500");
  assert.equal(text("1,500*3", "en"), "4,500");
});

test("a measure is turned into the other one, by name or by sign", () => {
  for (const [line, lang, want] of [
    ["10 km mi", "en", "6.21 miles"], ["10 km in miles", "en", "6.21 miles"], ["10 km", "en", "6.21 miles"], ["10 km kaç mil", "tr", "6,21 mil"],
    ["5 pounds kg", "en", "2.27 kilograms"], ["72 °F in °C", "en", "22.22°C"], ["-40 f c", "en", "-40°C"], ["20 °C °F", "en", "68°F"],
    ["100 km/h mph", "en", "62.14 mph"], ["10 Meilen in Kilometer", "de", "16,09 Kilometer"], ["5 футов в метрах", "ru", null], ["2 GB MB", "en", "2,000 MB"],
    ["90 min h", "en", "1.5 hours"], ["10 km kg", "en", null], ["3 days", "en", null], ["10 km run with the dog tomorrow", "en", null],
  ]) assert.equal(text(line, lang), want, line);
});
