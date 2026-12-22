// The weekly recap as a picture (src/core/recap-card.ts): everything stays on
// the card, the card says only what it was handed, and a quiet week has no bars.

import { test } from "node:test";
import assert from "node:assert/strict";

import { CARD_FACTS, CARD_H, CARD_W, cardFileName, recapCard } from "../src/core/recap-card.ts";

const model = (over = {}) => ({
  title: "Last week",
  range: "23 Nov – 29 Nov",
  total: { n: 84, label: "requests" },
  tiles: [
    { n: 76, label: "allowed", tone: "ok" },
    { n: 6, label: "denied", tone: "bad" },
    { n: 31, label: "automatic" },
  ],
  days: [10, 26, 14, 12, 20, 2, 0].map((n, i) => ({ n, label: "MTWTFSS"[i] })),
  facts: ["Busiest day: Tuesday (26)", "High or critical: 4"],
  foot: "From this computer's history; it goes nowhere.",
  ...over,
});

test("everything is drawn inside the card", () => {
  for (const op of recapCard(model({ facts: Array.from({ length: 9 }, (_, i) => `fact ${i}`) }))) {
    if (op.kind === "rect") {
      assert.ok(op.x >= 0 && op.y >= 0 && op.x + op.w <= CARD_W && op.y + op.h <= CARD_H, JSON.stringify(op));
    } else {
      assert.ok(op.y - op.size >= 0 && op.y <= CARD_H, JSON.stringify(op));
      const left = op.align === "left" ? op.x : op.align === "center" ? op.x - op.maxWidth / 2 : op.x - op.maxWidth;
      assert.ok(left >= 0 && left + op.maxWidth <= CARD_W, JSON.stringify(op));
    }
  }
});

test("the card says what it was handed and nothing else", () => {
  const words = recapCard(model())
    .filter((op) => op.kind === "text")
    .map((op) => op.text);
  assert.ok(words.includes("84") && words.includes("Busiest day: Tuesday (26)"));
  assert.ok(!words.some((w) => /project|proje/i.test(w)));
});

test("no more facts than fit", () => {
  const facts = Array.from({ length: 9 }, (_, i) => `fact ${i}`);
  const drawn = recapCard(model({ facts })).filter((op) => op.kind === "text" && op.text.startsWith("fact "));
  assert.equal(drawn.length, CARD_FACTS);
});

test("the facts stay clear of each other and of the footer", () => {
  for (const days of [undefined, []]) {
    const facts = Array.from({ length: CARD_FACTS }, (_, i) => `fact ${i}`);
    const ops = recapCard(model({ facts, ...(days ? { days } : {}) }));
    const drawn = ops.filter((op) => op.kind === "text" && op.text.startsWith("fact "));
    const foot = ops.find((op) => op.kind === "text" && op.text === model().foot);
    drawn.forEach((op, i) => {
      if (i) assert.ok(op.y - drawn[i - 1].y >= op.size, `facts ${i - 1} and ${i} overlap`);
    });
    // A fact's descenders end above where the footer's letters begin.
    assert.ok(drawn.at(-1).y + drawn.at(-1).size * 0.3 <= foot.y - foot.size, JSON.stringify(drawn.at(-1)));
  }
});

test("the busiest day's bar is the tall, accented one", () => {
  const bars = recapCard(model()).filter((op) => op.kind === "rect" && (op.tone === "accent" || op.tone === "bar"));
  assert.equal(bars.length, 7);
  const accent = bars.filter((b) => b.tone === "accent");
  assert.equal(accent.length, 1);
  assert.equal(bars.indexOf(accent[0]), 1);
  assert.ok(bars.every((b) => b.h <= accent[0].h));
});

test("a quiet week has no bars and a zero is never coloured", () => {
  const ops = recapCard(model({ days: Array.from({ length: 7 }, () => ({ n: 0, label: "M" })), tiles: [{ n: 0, label: "denied", tone: "bad" }] }));
  assert.equal(ops.filter((op) => op.kind === "rect" && op.tone === "track").length, 0);
  assert.equal(ops.find((op) => op.kind === "text" && op.text === "0" && op.size === 76).tone, "text");
});

test("a large total gets smaller digits, never a cut number", () => {
  const drawn = (n) => recapCard(model({ total: { n, label: "requests" } })).find((op) => op.kind === "text" && op.text === String(n));
  // 0.65 of the type's size is as wide as a bold digit gets in the systems' fonts.
  for (const n of [0, 84, 384, 1284, 12840, 128400]) {
    const op = drawn(n);
    assert.ok(op.text.length * op.size * 0.65 <= op.maxWidth, JSON.stringify(op));
  }
  assert.ok(drawn(1284).size < drawn(84).size);
});

test("the file is named after the week, and only a week", () => {
  assert.equal(cardFileName("2026-11-23"), "nobi-recap-2026-11-23.png");
  assert.equal(cardFileName("../../x"), null);
  assert.equal(cardFileName(""), null);
});
