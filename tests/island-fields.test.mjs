// The island never takes the keyboard by itself: a field asks for it with `data-typing` as it is pressed (wireInput in
// src/island/island.ts). One that doesn't looks as if it could be typed into, and the letters go to the user's terminal.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const UI = new URL("../src/ui/", import.meta.url);
/** They stand in the launcher, which has the keyboard as long as it is open (syncKeyboard). */
const HAVE_IT = ["assistant.ts", "project-notes.ts", "task-bounds.ts", "when-row.ts"];
const NO_LETTERS = /type: "(checkbox|radio|range|file|color)"/;

/** What an `h("input", {…` in `source` is given, up to its closing bracket. */
function* fields(source) {
  for (const found of source.matchAll(/h\(\s*"(?:input|textarea)",\s*\{/g)) {
    const from = found.index + found[0].length;
    let [at, deep] = [from, 1];
    for (; deep && at < source.length; at++) deep += { "{": 1, "}": -1 }[source[at]] ?? 0;
    yield source.slice(from, at);
  }
}

test("whoever presses a field on the island can type into it", () => {
  const lack = [];
  let seen = 0;
  for (const file of readdirSync(UI, { recursive: true }).map(String).filter((name) => name.endsWith(".ts"))) {
    if (HAVE_IT.includes(file)) continue;
    for (const given of fields(readFileSync(new URL(file.replaceAll("\\", "/"), UI), "utf8"))) {
      if (NO_LETTERS.test(given)) continue;
      seen += 1;
      if (!given.includes('"data-typing"')) lack.push(`${file}: ${given.trim().slice(0, 80)}`);
    }
  }
  assert.deepEqual(lack, []);
  assert.ok(seen > 10, "and the fields were found");
});
