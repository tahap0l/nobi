// The reviewed-diff dialog's reading of Rust's diff (src/settings/review.ts),
// on the cases in tests/fixtures/hook-diff.json, whose diffs contract.rs checks
// against hooks.rs `unified_diff`. With nothing added or removed there is
// nothing to approve.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { html } = await import("./fake-dom.mjs");
const { diffLines, diffView } = await import("../src/settings/review.ts");

const { cases } = JSON.parse(readFileSync(new URL("./fixtures/hook-diff.json", import.meta.url), "utf8"));

test("each line of Rust's diff gets its class, and the counts what was added and removed", () => {
  assert.ok(cases.length >= 6);
  for (const c of cases) {
    for (const [lang, diff] of [["en", c.diff], ["tr", c.diffTr ?? c.diff]]) {
      const { lines, added, removed } = diffLines(diff);
      assert.deepEqual(lines.map((l) => l.cls), c.classes, `${c.name} (${lang})`);
      assert.deepEqual([added, removed], [c.added, c.removed], `${c.name} (${lang})`);
      assert.equal(lines.map((l) => l.text).join("\n"), diff.replace(/\n$/, ""), "every line kept as written");
    }
  }
});

test("a line that starts with dashes or pluses is read by Rust's prefix, not its own text", () => {
  const c = cases.find((x) => x.name.includes("dashes"));
  assert.ok(c);
  assert.ok(!diffLines(c.diff).lines.some((l) => l.cls === "meta"), "\"- --old\" is a removed line, not a file header");
});

test("the view shows one span per line, none of them empty", () => {
  for (const c of cases) {
    const { el, added, removed } = diffView(c.diff);
    const spans = el.childNodes;
    assert.deepEqual(spans.map((s) => s.className), c.classes.map((cls) => `dl dl-${cls}`), c.name);
    assert.deepEqual([added, removed], [c.added, c.removed]);
    for (const s of spans) assert.notEqual(s.textContent, "", "an empty line would collapse");
  }
  // Rust never writes an empty line, but one would keep its height.
  assert.equal(html(diffView("  a\n\n- b\n").el.childNodes[1]), '<span class="dl dl-ctx"> </span>');
});

test("no change leaves nothing to approve, in either language", () => {
  for (const c of cases.filter((x) => x.diff === "No change.")) {
    for (const diff of [c.diff, c.diffTr]) {
      const { added, removed } = diffLines(diff);
      assert.equal(added + removed, 0, diff);
    }
  }
});
