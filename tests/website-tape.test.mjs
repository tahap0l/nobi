// The website's first page shows what Nobi's risk engine says to seven commands, and its island asks about two more.
// The words are written into the page; here they are held to tests/fixtures/website-tape.json, which
// `the_website_reads_the_seven_commands_as_the_engine_does` (src-tauri/src/contract.rs) holds to the engine.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DEFAULT_SETTINGS } from "../src/core/settings-model.ts";
import { lightAt } from "../src/baykus/lantern-light.ts";
import { findingMarks } from "../src/ui/target-box.ts";
import { caught, lineAt, middleOf, topOf, towards } from "../website/beam.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(`${root}${file}`, "utf8");
const page = read("website/index.html");
const CASES = JSON.parse(read("tests/fixtures/website-tape.json")).cases;

const script = read("website/public/i18n.js");
const from = script.indexOf("  const COPY = {");
const COPY = new Function(`${script.slice(from, script.indexOf("\n  };\n", from) + 5)}; return COPY;`)();
const plain = (html) => html.replace(/<[^>]+>/g, "").replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const capital = (word) => word[0].toUpperCase() + word.slice(1);

/** The lines of the list, as the page has them. */
const lines = [...page.matchAll(/<li class="line[^"]*" data-case="(\w+)" data-level="(\w+)">([\s\S]*?)<\/li>/g)].map(([, id, level, html]) => ({ id, level, html, code: html.match(/<code>(.*?)<\/code>/)[1] }));

test("the page says of each command what the engine says", () => {
  assert.equal(lines.length, 7);
  for (const { id, level, html, code } of lines) {
    const its = CASES.find((one) => one.id === id);
    assert.equal(plain(code), its.command, id);
    assert.equal(level, its.level, id);
    assert.ok(html.includes(`<b data-i18n="${level}">`), `${id}: the word for its level`);
    const says = html.match(/class="says" data-i18n="(\w+)"/)[1];
    if (level === "low") {
      assert.equal(says, "none", id);
      continue;
    }
    // The first finding is the most serious one.
    assert.equal(says, `says${capital(id)}`);
    for (const lang of ["tr", "en"]) assert.equal(COPY[lang][says], its.findings[0][lang], `${id} (${lang})`);
  }
});

test("what is marked in a command is what the card marks", () => {
  for (const { id, code } of lines) {
    const its = CASES.find((one) => one.id === id);
    const findings = its.findings.map(({ level, marks }) => ({ level, excerpt: marks, category: "", label: "" }));
    const wanted = findingMarks(its.command, findings, null).filter(({ level }) => level !== "low").map(({ start, end, level }) => [level, its.command.slice(start, end)]);
    const shown = [...code.matchAll(/<mark data-level="(\w+)">(.*?)<\/mark>/g)].map(([, level, text]) => [level, plain(text)]);
    assert.deepEqual(shown, wanted, id);
  }
});

test("both languages of a finding are the engine's own pair", () => {
  const engine = ["src-tauri/src/risk.rs", ...readdirSync(`${root}src-tauri/src/risk`).filter((name) => name.endsWith(".rs")).map((name) => `src-tauri/src/risk/${name}`)].map(read).join("\n");
  for (const { id, findings } of CASES) {
    for (const { tr, en } of findings) {
      // Side by side, the one first or the other.
      const at = engine.indexOf(`"${en}"`);
      assert.ok(at > 0 && engine.slice(at - 160, at + 160).includes(`"${tr}"`), `${id}: ${tr} / ${en}`);
    }
  }
});

test("the island's story asks about the same two commands, in the engine's words", () => {
  const story = read("src/demo-story.ts");
  const [script, tests] = ["script", "tests"].map((id) => CASES.find((one) => one.id === id));
  assert.ok(story.includes(`const SCRIPT = "${script.command}"`) && story.includes(`const TESTS = "${tests.command}"`));
  assert.deepEqual([script.level, tests.level, tests.findings], ["critical", "low", []]);
  // LOW findings aren't on the card's list.
  for (const { tr, en } of script.findings.filter(({ level }) => level !== "low")) assert.ok(story.includes(`L("${tr}", "${en}")`), en);
  // They are the two that stand side by side as the same question.
  const terminals = page.slice(page.indexOf('class="terminals"'), page.indexOf("same-text"));
  for (const { command } of [script, tests]) assert.ok(plain(terminals).includes(command), command);
});

test("a hold on the page takes as long as in the app", () => {
  const held = read("website/lantern.ts").match(/HOLD[^=]*= \{ high: (\d+), critical: (\d+) \}/);
  assert.deepEqual(held.slice(1).map(Number), [DEFAULT_SETTINGS.holdMs, DEFAULT_SETTINGS.holdCriticalMs]);
});

test("the light is brightest near the lantern and in the middle, and ends softly", () => {
  for (let far = 0.05; far < 0.95; far += 0.05) {
    assert.ok(lightAt(far, 0) > lightAt(far + 0.05, 0), `it falls off at ${far}`);
    for (let aside = 0; aside < 36; aside += 2) assert.ok(lightAt(far, aside) >= lightAt(far, aside + 2), `${far}, ${aside}`);
    assert.ok(lightAt(far, 30) < 0.02 * lightAt(far, 0), "no edge can be seen");
  }
  assert.equal(lightAt(1, 0), 0);
  assert.equal(caught(0), 1);
  assert.ok(caught(20) < 0.01);
});

test("the pointer finds the line it is on, whichever is lit, and stays on it", () => {
  const rows = { row: 50, gap: 7, open: 132, count: 7 };
  for (let lit = 0; lit < rows.count; lit++) {
    for (let line = 0; line < rows.count; line++) {
      const top = topOf(rows, line, lit);
      const tall = rows.row - rows.gap + (line === lit ? rows.open : 0);
      for (const y of [top, top + tall / 2, top + tall - 1]) assert.equal(lineAt(rows, y, lit), line, `${line} while ${lit} is lit, at ${y}`);
      assert.equal(middleOf(rows, line, lit), top + tall / 2);
    }
    // What lights up under a pointer that stands still remains under it: the light doesn't go back and forth.
    for (let y = 0; y < 7 * rows.row + rows.open; y += 3) {
      let at = lit;
      const seen = [];
      while (!seen.includes(at)) {
        seen.push(at);
        at = lineAt(rows, y, at);
      }
      assert.equal(lineAt(rows, y, at), at, `at ${y}, from ${lit}`);
    }
  }
  assert.equal(lineAt(rows, -20, 3), 0);
  assert.equal(lineAt(rows, 9999, 3), 6);
  assert.equal(towards(10, 0), 0);
  assert.equal(towards(0, 10), 90);
});
