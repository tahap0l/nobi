// Revealing what would hide something in agent-chosen text (src/ui/reveal.ts),
// shared by the approval card and the History tab.

import { test } from "node:test";
import assert from "node:assert/strict";

import { revealedText } from "../src/ui/reveal.ts";

const words = {
  hidden: "hidden",
  bidi: "bidi",
  control: "control",
  oddSpace: "odd space",
  blankLines: (n) => `[${n} blank lines]`,
  spaces: (n) => `[${n} spaces]`,
};

test("a bidi override, a zero-width space and a control character become markers", () => {
  const text = `rm -rf ~/tmp${String.fromCodePoint(0x202e)}gpj.txt`;
  assert.equal(revealedText(text, words), "rm -rf ~/tmp⟦U+202E⟧gpj.txt");
  assert.equal(revealedText(`a${String.fromCodePoint(0x200b)}b`, words), "a⟦U+200B⟧b");
  assert.equal(revealedText(`a${String.fromCodePoint(0x7)}b`, words), "a⟦U+0007⟧b");
});

test("long runs of blank lines or spaces are counted, short ones stay", () => {
  assert.equal(revealedText("ls\n\n\n\n\n\nrm x", words), "ls\n[5 blank lines]\nrm x");
  assert.equal(revealedText(`ls${" ".repeat(50)}; rm x`, words), "ls[50 spaces]; rm x");
  assert.equal(revealedText("a\n\nb  c", words), "a\n\nb  c");
});

test("emoji joiners and presentation selectors are how emoji draw, not hidden", () => {
  const family = String.fromCodePoint(0x1f469, 0x200d, 0x1f4bb);
  const heart = String.fromCodePoint(0x2764, 0xfe0f);
  assert.equal(revealedText(`${family} ${heart}`, words), `${family} ${heart}`);
});
