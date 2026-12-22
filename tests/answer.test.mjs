// What an agent said at the end of its turn, as one line (src/core/answer.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { firstWords, readAnswer } = await import("../src/core/answer.ts");

test("the marks go and the words stay", () => {
  assert.equal(
    firstWords("## Done\n\nI fixed the **parser** in `src/main.ts`:\n\n- one _more_ test\n- see [the docs](https://x.y/z)\n"),
    "Done. I fixed the parser in src/main.ts: one more test. see the docs",
  );
  assert.equal(firstWords("1. First\n2) Second\n> quoted\n- [x] done"), "First. Second. quoted. done");
  assert.equal(firstWords("Bitti! Üç dosya değişti."), "Bitti! Üç dosya değişti.");
  // Names keep their underscores.
  assert.equal(firstWords("Renamed snake_case_name and __init__."), "Renamed snake_case_name and init.");
});

test("code, rules and tables are no first words", () => {
  assert.equal(firstWords("```ts\nconst a = 1;\n```\nThat is all."), "That is all.");
  assert.equal(firstWords("~~~\n```\nx\n~~~\nAfter"), "After");
  assert.equal(firstWords("---\n***\n| a | b |\n| --- | --- |\n| 1 | 2 |"), "a · b. 1 · 2");
  assert.equal(firstWords("```\nonly code, and never closed"), "");
});

test("a long answer is cut at a word", () => {
  const line = firstWords("word ".repeat(200));
  assert.ok(line.length <= 281 && line.endsWith("word…"), line.slice(-20));
  assert.equal(firstWords("ş".repeat(400), 10), `${"ş".repeat(10)}…`);
  // Never through a character that takes two units.
  assert.equal(firstWords("🦉".repeat(20), 5), `${"🦉".repeat(5)}…`);
});

test("an answer made to be slow is not", () => {
  for (const nasty of ["[".repeat(16_000), "_ ".repeat(8_000), "`*".repeat(8_000), "](".repeat(8_000), "#".repeat(16_000)]) {
    const started = performance.now();
    firstWords(nasty);
    assert.ok(performance.now() - started < 200, nasty.slice(0, 4));
  }
});

test("what the relay sent is checked before it is kept", () => {
  assert.deepEqual(readAnswer({ text: " Done ", cut: true }), { text: "Done", cut: true, line: "Done" });
  for (const odd of [null, undefined, {}, { text: 3 }, { text: "  " }, "text"]) assert.equal(readAnswer(odd), null);
});
