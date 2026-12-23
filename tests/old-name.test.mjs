// The app had another name before 3.0. Whatever people read says Nobi; only the
// code that moves an old install over, takes it out or guards one that is still
// there may name it, and only in the form its files have (CLAUDE.md).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Its files' form, in what looks for an old install, and in the tests of that. */
const NEEDS_IT = [
  "hook/src/main.rs",
  "src-tauri/nsis/hooks.nsh",
  "src-tauri/src/agent_hooks.rs",
  "src-tauri/src/hooks.rs",
  "src-tauri/src/migrate.rs",
  "src-tauri/src/mind/keys.rs",
  "src-tauri/src/risk.rs",
  "src-tauri/src/risk/regression.rs",
  "src-tauri/src/risk/shell.rs",
  "src-tauri/src/rules.rs",
  "src-tauri/src/settings.rs",
  "src-tauri/tauri.linux.conf.json",
];

/** As its files spell it, and as people did: with its letters, or with those escaped. */
const AS_FILES = /nobetci/i;
const AS_PEOPLE = /n(?:ö|\\u00f6)bet(?:ç|\\u00e7)i/i;

test("the app's old name is only where an old install is looked for", () => {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter((file) => file && file !== "tests/old-name.test.mjs");
  const named = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    } catch {
      continue; // deleted, not committed yet
    }
    assert.ok(!AS_PEOPLE.test(text), `${file} calls the app by its old name`);
    if (AS_FILES.test(text) || AS_FILES.test(file)) named.push(file);
  }
  assert.deepEqual(named.sort(), [...NEEDS_IT].sort());
});

test("the installer still knows what the old install was called", () => {
  // Its script names it once, and never as nothing: `RMDir /r "$LOCALAPPDATA\${NOBI_OLD}"` would take everybody's data.
  const script = readFileSync(new URL("../src-tauri/nsis/hooks.nsh", import.meta.url), "utf8");
  assert.match(script, /^!define NOBI_OLD "Nobetci"$/m);
  assert.match(script, /^!define NOBI_OLD_EXE "nobetci"$/m);
  assert.equal(script.match(/nobetci/gi).length, 2);
});
