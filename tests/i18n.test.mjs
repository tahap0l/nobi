// Every user-visible string exists in Turkish and English (CLAUDE.md). The
// types make English cover every Turkish key; this checks the rest: no key,
// platform wording (`@mac`, `@linux`) or singular (`#one`) in one language
// only, the same `{placeholders}` on both sides, and no empty text.

import { test } from "node:test";
import assert from "node:assert/strict";

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { messageTables } from "../src/i18n/core.ts";
// Each module registers its tables when it loads.
import "../src/i18n/island.ts";
import "../src/settings/i18n.ts";
import "../src/core/bridge.ts";
import "../src/ui/keys.ts";

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("the message tables are registered", () => {
  // island, settings and the bridge's own message, at least
  assert.ok(messageTables().length >= 3, `only ${messageTables().length} table(s) registered`);
});

test("Turkish and English have the same keys, variants included", () => {
  const problems = [];
  for (const { tr, en } of messageTables()) {
    for (const k of Object.keys(en)) if (!(k in tr)) problems.push(`English only: ${k}`);
    for (const k of Object.keys(tr)) if (!(k in en)) problems.push(`Turkish only: ${k}`);
  }
  assert.deepEqual(problems, []);
});

test("both languages fill the same placeholders", () => {
  const problems = [];
  for (const { tr, en } of messageTables()) {
    for (const k of Object.keys(tr)) {
      if (!(k in en)) continue;
      const a = placeholders(tr[k]).join(",");
      const b = placeholders(en[k]).join(",");
      if (a !== b) problems.push(`${k}: tr {${a}} ≠ en {${b}}`);
    }
  }
  assert.deepEqual(problems, []);
});

// The text before or after an inline element (a key cap, a link) may be empty
// in one language when its word order puts the element first or last: Turkish
// "Ctrl+Alt+N ile …" has nothing before the key where English has "Press ".
const fragment = (k) => /(?:Before|After)$/.test(k.replace(/(?:@mac|@linux|#one)+$/, ""));

test("no message is empty, except a fragment around an inline element", () => {
  const problems = [];
  for (const { tr, en } of messageTables()) {
    for (const [lang, table, other] of [["tr", tr, en], ["en", en, tr]]) {
      for (const [k, v] of Object.entries(table)) {
        if (typeof v !== "string") problems.push(`${lang} ${k} is not text`);
        else if (!v.trim() && !(fragment(k) && other[k]?.trim())) problems.push(`${lang} ${k}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test("a platform variant or singular sits next to the key it varies", () => {
  const problems = [];
  for (const { tr } of messageTables()) {
    for (const k of Object.keys(tr)) {
      const base = k.replace(/(?:@mac|@linux|#one)+$/, "");
      if (base !== k && !(base in tr)) problems.push(`${k} has no ${base}`);
    }
  }
  assert.deepEqual(problems, []);
});

// A message nobody reads is a translation kept up for nothing, and often the
// sign of a screen that lost a line it meant to show.
test("every message is read somewhere", () => {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const code = readdirSync(src, { recursive: true })
    .filter((f) => f.endsWith(".ts"))
    // A table's own `"key":` is a definition, not a use; what follows it can be
    // one (PLACED in island.ts names its keys as values).
    .map((f) => readFileSync(join(src, f), "utf8").replace(/^(\s*)"[^"\n]+":/gm, "$1"))
    .join("\n");
  // Keys built at run time: t(`hk.${action}`) reads every "hk." key.
  const prefixes = [...code.matchAll(/`([A-Za-z][\w.-]*\.)\$\{/g)].map((m) => m[1]);
  const read = (k) =>
    [`"${k}"`, `'${k}'`, `\`${k}\``].some((q) => code.includes(q)) || prefixes.some((p) => k.startsWith(p));
  const problems = [];
  for (const { tr } of messageTables()) {
    for (const k of Object.keys(tr)) {
      // A platform wording or singular is read through its key.
      if (/(?:@mac|@linux|#one)$/.test(k)) continue;
      if (!read(k)) problems.push(k);
    }
  }
  assert.deepEqual(problems, []);
});
