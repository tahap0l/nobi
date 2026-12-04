// The plan card (src/ui/plan.ts): Claude's ExitPlanMode Markdown read into
// plain elements. "Approve plan" sends the plan back whole, so every character
// stays on the card, what would hide or reorder text is marked, and no plan the
// relay forwards (64 KiB) may hold up the island.

import { test } from "node:test";
import assert from "node:assert/strict";

import { html } from "./fake-dom.mjs";
import { planView } from "../src/ui/plan.ts";

const markers = (el) => el.byClass("hidden-char").map((m) => m.textContent);
const cp = (...codes) => String.fromCodePoint(...codes);

test("headings, lists, code, links and tables are plain elements", () => {
  assert.equal(
    html(planView("# Plan ##\n\n1. **Read** `src/a.ts`\n2. Fix [the bug](https://x.test/1 \"issue\")\n   - test it\n\n| a | b |\n| --- | :-: |\n| 1 | 2 | 3 |")),
    '<div class="plan"><h3>Plan</h3><ol><li><strong>Read</strong> <code>src/a.ts</code></li><li>Fix <span class="plan-link">the bug</span> ' +
      '<span class="plan-url">(https://x.test/1 "issue")</span><ul><li>test it</li></ul></li></ol>' +
      '<div class="plan-table"><table><thead><tr><th>a</th><th style="text-align: center">b</th><th></th></tr></thead>' +
      '<tbody><tr><td>1</td><td style="text-align: center">2</td><td>3</td></tr></tbody></table></div></div>',
  );
  // `snake_case` stays text, an unclosed mark too, and a title needs a blank before it.
  assert.equal(html(planView("call snake_case_name *not closed")), '<div class="plan"><p>call snake_case_name *not closed</p></div>');
  assert.equal(html(planView('[a]( "t u")')), '<div class="plan"><p><span class="plan-link">a</span> <span class="plan-url">("t u")</span></p></div>');
});

test("what would hide or reorder text is marked, in prose and in code", () => {
  const rlo = cp(0x202e);
  const el = planView(`Delete the ${rlo}cache${rlo}\n\nRun \`rm -rf ${rlo}x\` then see <https://x.test/${cp(0x200b)}a>\n\n\`\`\`sh\nls\n\n\n\n\n\nrm -rf /\n\`\`\``);
  assert.deepEqual(markers(el), ["⟦U+202E⟧", "⟦U+202E⟧", "⟦U+202E⟧", "⟦U+200B⟧", el.byClass("hidden-char")[4].textContent]);
  assert.match(el.byTag("pre")[0].textContent, /^ls\n.+\nrm -rf \/$/s, "a run of blank lines in a code block is counted");
  // A byte-order mark or a line separator at the end of a line is shown, not trimmed away.
  assert.deepEqual(markers(planView(`Step one${cp(0xfeff)}\nStep two${cp(0x2028)}`)), ["⟦U+FEFF⟧", "⟦U+2028⟧"]);
});

test("ordinary prose is not marked: joining scripts, emoji, typographic spaces", () => {
  const persian = cp(0x0645, 0x06cc, 0x200c, 0x062e, 0x0648, 0x0627, 0x0647, 0x0645);
  const family = cp(0x1f469, 0x200d, 0x1f4bb);
  const el = planView(`${persian} ${family}\n\nCafé${cp(0xa0)}: *voilà*${cp(0x202f)}!`);
  assert.deepEqual(markers(el), []);
  assert.ok(el.textContent.includes(persian) && el.textContent.includes(family));
});

test("a hostile plan is read in linear time and nothing in it is left off", () => {
  const n = 65000;
  for (const [name, plan] of [
    ["unclosed bold", "**a ".repeat(n / 4)],
    ["unclosed italics", "*a ".repeat(n / 3)],
    ["unclosed underscores", " _a".repeat(n / 3)],
    ["unclosed strike-through", "~~a ".repeat(n / 4)],
    ["unclosed links", "[".repeat(n)],
    ["blanks in a link", "[a](" + " ".repeat(n) + "x"],
    ["blanks in a heading", "# a" + " ".repeat(n) + "b"],
    ["blanks in a table rule", "a|b\n|-" + " ".repeat(n) + "x"],
    ["a fence before a line separator", "`".repeat(n) + "\u2028x"],
    ["a list item before a line separator", "- " + " ".repeat(n) + "a\u2028"],
    ["everything at once", "*a _b ~~c `d [e](".repeat(n / 18)],
  ]) {
    const start = performance.now();
    const el = planView(plan);
    const took = performance.now() - start;
    assert.ok(took < 1500, `${name}: ${Math.round(took)} ms`);
    // Every letter of it is on the card (the marks around them are Markdown).
    const letters = (s) => (s.replace(/⟦U\+[0-9A-F]+⟧/g, "").match(/[a-z]/g) ?? []).length;
    assert.equal(letters(el.textContent), letters(plan), `${name}: letters left off`);
  }
});

test("a very wide table is drawn ragged rather than filled out", () => {
  const plan = "|".repeat(3000) + "\n-|\n" + "a|\n".repeat(3000);
  const start = performance.now();
  const el = planView(plan);
  assert.ok(performance.now() - start < 1500);
  // 3000 header cells and one per row, not 3000 per row.
  assert.ok(el.byTag("td").length === 3000 && el.byTag("th").length === 2999, `${el.byTag("td").length} cells`);
  // A narrow one is filled out so every row has its borders.
  const narrow = planView("| a | b | c |\n|---|---|---|\n| 1 |");
  assert.equal(narrow.byTag("td").length, 3);
});
