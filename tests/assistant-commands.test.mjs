// The island assistant's slash commands (src/ui/assistant.ts): typed in either
// language and in either case — Turkish lower-cases "I" to a dotless "ı", so
// "/SETTINGS" and "/PREVIOUS" must not miss — and a path is never a command.

import { test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { findCommand, slashMessage, suggestions } = await import("../src/ui/assistant.ts");
const { firstPlaceholder } = await import("../src/ui/prompt-library.ts");

/** A command by its Turkish name, the first of its names. */
const named = (text) => findCommand(text)?.cmd.names[0] ?? null;

test("a command is found by any of its names, in Turkish or English", () => {
  assert.equal(named("/ayarlar"), "ayarlar");
  assert.equal(named("/settings"), "ayarlar");
  assert.equal(named("/pause"), "duraklat");
  assert.equal(named("/devam"), "duraklat");
  assert.equal(named("/muzik"), "müzik", "without the Turkish letter");
  assert.equal(named("/rahatsız-etme"), "sessiz");
  assert.equal(named("/previous"), "önceki");
});

test("in capitals too, by Turkish rules and by the default ones", () => {
  assert.equal(named("/AYARLAR"), "ayarlar");
  assert.equal(named("/SETTINGS"), "ayarlar", "Turkish rules would read \"settıngs\"");
  assert.equal(named("/PREVIOUS"), "önceki");
  assert.equal(named("/ÖNCEKİ"), "önceki", "a dotted capital İ");
  assert.equal(named("/MÜZİK"), "müzik");
  assert.equal(named("/RAHATSIZ-ETME"), "sessiz");
  assert.equal(named("/RAHATSIZETME"), "sessiz");
  assert.equal(named("/Resume"), "duraklat");
});

test("what follows the name is its argument", () => {
  assert.equal(findCommand("/odak 30")?.arg, "30");
  assert.equal(findCommand("  /FOCUS   45  ")?.arg, "45");
  assert.equal(findCommand("/odak")?.arg, "");
  assert.equal(findCommand("/odak\n50")?.arg, "50", "on the next line");
});

test("anything else is no command", () => {
  for (const text of ["/", "ayarlar", "/ayarlarx", "/ayar", "/ SETTINGS", "please /pause", "/etc/hosts"]) {
    assert.equal(findCommand(text), null, text);
  }
});

test("suggestions list each command whose name starts with what is typed, once", () => {
  const names = (text) => suggestions(text).map((c) => c.names[0]);
  assert.deepEqual(names("/p"), ["duraklat", "müzik", "önceki"], "prev and previous are one command");
  assert.deepEqual(names("/SE"), ["sessiz", "ayarlar"]);
  assert.deepEqual(names("/PREVI"), ["önceki"], "Turkish rules would read \"prevı\"");
  assert.deepEqual(names("/Ö"), ["önceki"]);
  assert.equal(names("/").length, 7, "a slash alone offers every command");
  assert.deepEqual(names("/odak 3"), [], "past the name, nothing to suggest");
  assert.deepEqual(names("/xyz"), []);
  assert.deepEqual(names("odak"), []);
});

test("a slash that names no command: a path goes out as written, // as one slash", () => {
  assert.equal(slashMessage("//pause"), "/pause");
  assert.equal(slashMessage("/etc/hosts"), "/etc/hosts");
  assert.equal(slashMessage("/usr/bin/env node"), "/usr/bin/env node");
  assert.equal(slashMessage("/README.md says so"), "/README.md says so");
  assert.equal(slashMessage("/C:\\Users\\dev"), "/C:\\Users\\dev");
  assert.equal(slashMessage("/foo"), null, "a command typed wrong");
  assert.equal(slashMessage("/"), null);
});

test("a prompt's first [placeholder] is selected, up to 60 characters on one line", () => {
  assert.deepEqual(firstPlaceholder("Fix [the bug] in [file]"), [4, 13]);
  assert.equal(firstPlaceholder("no placeholder"), null);
  assert.equal(firstPlaceholder("[]"), null, "empty");
  assert.equal(firstPlaceholder(`[${"x".repeat(61)}]`), null, "too long");
  assert.deepEqual(firstPlaceholder(`[${"x".repeat(60)}]`), [0, 62]);
  assert.equal(firstPlaceholder("[two\nlines]"), null);
  assert.deepEqual(firstPlaceholder("see [1]\n[two\nlines] [name]"), [4, 7]);
});
