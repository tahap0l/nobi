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

test("characters Unicode reserves as invisible are marked, assigned or not", () => {
  // default-ignorables-unmarked: \p{Cf} leaves out the unassigned ones, which draw nothing too.
  for (const code of [0x2065, 0xfff0, 0xfff8, 0xe0000, 0xe0002, 0xe001f, 0xe0080, 0xe00ff, 0xe01f0, 0xe0fff]) {
    const hex = code.toString(16).toUpperCase().padStart(4, "0");
    assert.equal(revealedText(`a${String.fromCodePoint(code)}b`, words), `a⟦U+${hex}⟧b`, `U+${hex}`);
  }
});

test("the invisible characters with a job are the engine's: keycaps, tag flags, joining scripts", () => {
  // A keycap keeps its selector; after a bare digit the selector only carries a bit.
  const keycap = String.fromCodePoint(0x31, 0xfe0f, 0x20e3);
  assert.equal(revealedText(`step ${keycap}`, words), `step ${keycap}`);
  assert.equal(revealedText(`v1${String.fromCodePoint(0xfe0f)}.2`, words), "v1⟦U+FE0F⟧.2");
  // England's flag is drawn with tags; the same tags spelling anything else are text smuggled in.
  const tags = (s) => [...s].map((c) => String.fromCodePoint(0xe0000 + c.codePointAt(0))).join("");
  const england = String.fromCodePoint(0x1f3f4) + tags("gbeng") + String.fromCodePoint(0xe007f);
  assert.equal(revealedText(`${england} England`, words), `${england} England`);
  const smuggled = String.fromCodePoint(0x1f3f4) + tags("rm") + String.fromCodePoint(0xe007f);
  assert.equal(
    revealedText(smuggled, words),
    `${String.fromCodePoint(0x1f3f4)}⟦U+E0072⟧⟦U+E006D⟧⟦U+E007F⟧`,
  );
  // A Persian word needs its non-joiner; between Latin letters it only hides a seam.
  const persian = String.fromCodePoint(0x0645, 0x06cc, 0x200c, 0x062e, 0x0648, 0x0627, 0x0647, 0x0645);
  assert.equal(revealedText(persian, words), persian);
  assert.equal(revealedText(`pay${String.fromCodePoint(0x200c)}pal`, words), "pay⟦U+200C⟧pal");
  // A joiner between emoji whose skin tone sits before it, as in a family.
  const tone = String.fromCodePoint(0x1f469, 0x1f3fd, 0x200d, 0x1f4bb);
  assert.equal(revealedText(tone, words), tone);
});

test("prose keeps its spaces and blank runs but still marks what hides or reorders text", () => {
  const nbsp = String.fromCodePoint(0xa0);
  const rlo = String.fromCodePoint(0x202e);
  // A French colon's no-break space and a long run of blanks are how prose is set.
  assert.equal(revealedText(`Café${nbsp}: oui`, words, "prose"), `Café${nbsp}: oui`);
  assert.equal(revealedText(`a${" ".repeat(50)}b\n\n\n\n\nc`, words, "prose"), `a${" ".repeat(50)}b\n\n\n\n\nc`);
  // As code they are marked; in prose a direction override, a control or a line separator still is.
  assert.equal(revealedText(`Café${nbsp}:`, words), "Café⟦U+00A0⟧:");
  assert.equal(revealedText(`${rlo}sey${String.fromCodePoint(0x7)}`, words, "prose"), "⟦U+202E⟧sey⟦U+0007⟧");
  assert.equal(revealedText(`a${String.fromCodePoint(0x2028)}b`, words, "prose"), "a⟦U+2028⟧b");
});
