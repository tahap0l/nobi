// The letters a line begins with, and the icons the island draws for them (src/ui/signs.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-dom.mjs");
const { sayIn, signOf } = await import("../src/ui/signs.ts");
await import("../src/i18n/island.ts");
const { messageTables } = await import("../src/i18n/core.ts");

test("a sign is the first letter of a line, and nothing else is one", () => {
  assert.deepEqual(signOf("✓ nobi finished"), { sign: "done", text: "nobi finished" });
  assert.deepEqual(signOf("✎ shop · cart.ts"), { sign: "write", text: "shop · cart.ts" });
  for (const line of ["nobi finished", "✓", "", " ✓ x", "constructor is a word", "npm run ✓"]) assert.deepEqual(signOf(line), { sign: null, text: line });
});

test("the words stay text, whatever they are", () => {
  const el = document.createElement("span");
  sayIn(el, "» <img src=x onerror=alert(1)>");
  assert.equal(el.textContent, "<img src=x onerror=alert(1)>");
  assert.equal(el.childNodes.length, 2);
  sayIn(el, "Editing · views.ts");
  assert.equal(el.childNodes.length, 1);
  assert.equal(el.textContent, "Editing · views.ts");
});

test("every sign in the island's texts has an icon", () => {
  const bare = new Set();
  for (const { tr, en } of messageTables()) {
    for (const text of [...Object.values(tr), ...Object.values(en)]) {
      const [, letter] = /^([^\p{L}\p{N}\p{P}\s{}$+<>~=^|`]|»|✓)\s/u.exec(text) ?? [];
      if (letter && !signOf(text).sign) bare.add(letter);
    }
  }
  assert.deepEqual([...bare], []);
  assert.ok(readFileSync(new URL("../src/core/edit-ticker.ts", import.meta.url), "utf8").includes("✎ "));
});
