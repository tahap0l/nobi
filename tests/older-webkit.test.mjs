// macOS 11 and 12 may have a WebKit of 2020: what came later stops a whole window there, not one feature.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";

const files = readdirSync("src", { recursive: true }).map(String).filter((name) => name.endsWith(".ts"));

test("nothing asks for what Safari 14 doesn't have", () => {
  const LATER = [/\bstructuredClone\(/, /\.requestSubmit\(/, /[^.]\.at\(-[12]\)/, /\bObject\.hasOwn\(/, /\.findLast(?:Index)?\(/, /\.to(?:Sorted|Reversed|Spliced)\(/, /\bPromise\.withResolvers\b/, /\bObject\.groupBy\(/];
  assert.ok(files.length > 200);
  for (const name of files) {
    const code = readFileSync(`src/${name}`, "utf8").replace(/\/\*[^]*?\*\/|\/\/ .*$/gm, "");
    for (const one of LATER) assert.ok(!one.test(code), `${name}: ${one}`);
    // A look behind in a pattern is a syntax error there. In the translations it is a word about patterns.
    if (!/i18n|locales/.test(name)) assert.ok(!/\(\?<[=!]/.test(code), `${name}: a look behind`);
  }
});

test("an answer is laid out word by word, and none of it is lost", async () => {
  const WORDS = /\s*\S+\s?|\s+/g;
  const source = readFileSync("src/talk/chat.ts", "utf8");
  assert.ok(source.includes(`text.match(${WORDS})`), "the same pattern as here");
  for (const text of ["one two  three", "  first", "last \n", "a\n\nb c", "tek"]) assert.equal(text.match(WORDS).join(""), text);
  assert.deepEqual("one two three".match(WORDS), ["one ", "two ", "three"]);
});
