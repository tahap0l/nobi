// scripts/check-invisible.mjs, run in a throwaway repository: what it must
// find, and what it must let through. Every character below is written as an
// escape, as the checker asks of the repository's own files.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const checker = fileURLToPath(new URL("../scripts/check-invisible.mjs", import.meta.url));

/** Runs the checker in a new repository holding `files` (name → contents). */
function check(files) {
  const dir = mkdtempSync(join(tmpdir(), "nobi-invisible-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir });
    for (const [name, contents] of Object.entries(files)) writeFileSync(join(dir, name), contents);
    execFileSync("git", ["add", "-A"], { cwd: dir });
    const run = spawnSync(process.execPath, [checker], { cwd: dir, encoding: "utf8" });
    return { code: run.status, out: run.stdout, err: run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const clean = {
  "README.md": "# Hello\n\nA heart \u{2764}\u{FE0F}, a keycap 1\u{FE0F}\u{20E3}, an owl \u{1F989}.\n",
  "main.ts": "export const greeting = 'hi';\n",
  // An image is never read, whatever it holds.
  "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x2e, 0x20]),
};

test("clean files pass, emoji presentation selectors and images included", () => {
  const { code, out, err } = check(clean);
  assert.equal(code, 0, err);
  assert.match(out, /OK/);
});

test("variation selectors, format controls, NULs and UTF-16 are caught", () => {
  const bad = {
    "selector.txt": "x\u{FE00}y\n",
    "supplement.md": "payload\u{E0100}\u{E0101}\n",
    "music.ts": "const a\u{1D173} = 1;\n",
    "shorthand.rs": "fn main() {}\u{1BCA0}\n",
    // A NUL makes git call the file binary; the override after it must still be found.
    // (Not "nul.mjs": Windows keeps NUL, with any extension, for a device, and
    // Git for Windows can't add a file of that name.)
    "with-nul.mjs": "// one\u{0000}two\n// \u{202E}desrever\n",
    // A selector after a plain letter is not an emoji's.
    "letter.md": "a\u{FE0F}\n",
    "utf16.ps1": Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Write-Host hi\n", "utf16le")]),
  };
  const { code, err } = check({ ...clean, ...bad });
  assert.equal(code, 1);
  for (const name of Object.keys(bad)) assert.match(err, new RegExp(`^${name.replace(".", "\\.")}`, "m"), name);
  assert.match(err, /^with-nul\.mjs:2:4 {2}U\+202E/m);
  for (const name of Object.keys(clean)) assert.doesNotMatch(err, new RegExp(`^${name.replace(".", "\\.")}`, "m"));
});
