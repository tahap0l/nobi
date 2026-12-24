// The framework that tells the island what plays on a Mac (src-tauri/macos/mediaremote): its sources are somebody
// else's and stay as they are, and every way to a Mac's app builds, carries and signs it. Whether macOS answers it
// can only be seen on a Mac (scripts/mediaremote-test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { FROM, LINE, OLDEST, TO } from "../scripts/mediaremote.mjs";
import { sourceEntries } from "../scripts/third-party-notices.mjs";

const root = join(import.meta.dirname, "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const all = readdirSync(FROM, { recursive: true, withFileTypes: true }).filter((it) => it.isFile())
  .map((it) => relative(FROM, join(it.parentPath, it.name)).split(sep).join("/"));

test("its sources are byte for byte those of the tag that is named", () => {
  const known = new Map(read("src-tauri/macos/mediaremote/SHA256SUMS").trim().split("\n").map((line) => line.split("  ").reverse()));
  const theirs = all.filter((file) => file !== "SHA256SUMS" && file !== "ORIGIN.md");
  assert.deepEqual(theirs.sort(), [...known.keys()].sort(), "none is missing, and none is added");
  for (const file of theirs) assert.equal(createHash("sha256").update(readFileSync(join(FROM, file))).digest("hex"), known.get(file), file);
  assert.match(read("src-tauri/macos/mediaremote/ORIGIN.md"), /tag `v0\.9\.1`, commit `ca788dc4375c50433e64c7891a8002eda2018a3d`/);
});

test("one line builds all of it, for both processors and Nobi's oldest macOS", () => {
  const built = LINE.filter((word) => word.endsWith(".m")).map((file) => relative(FROM, file).split(sep).join("/"));
  assert.deepEqual(built.sort(), all.filter((file) => file.endsWith(".m")).sort());
  const line = LINE.join(" ");
  assert.match(line, /-arch arm64 -arch x86_64/);
  assert.equal(OLDEST, "11.0");
  assert.ok(line.includes(`-mmacosx-version-min=${OLDEST}`));
});

test("the app carries it, and Perl's half beside it", () => {
  const { build, bundle } = JSON.parse(read("src-tauri/tauri.macos.conf.json"));
  assert.match(build.beforeBundleCommand, /node scripts\/mediaremote\.mjs/);
  const at = (name) => resolve(root, "src-tauri", bundle.macOS.files[name] ?? "missing");
  assert.equal(at("Frameworks/MediaRemoteAdapter.framework"), TO);
  assert.equal(at("Resources/mediaremote-adapter.pl"), join(FROM, "bin", "mediaremote-adapter.pl"));
  // remote.rs looks for the two just there.
  const rust = read("src-tauri/src/widgets/media/mac/remote.rs");
  for (const part of ['FRAMEWORK: &str = "MediaRemoteAdapter.framework"', 'LIBRARY: &str = "MediaRemoteAdapter"', 'SCRIPT: &str = "mediaremote-adapter.pl"',
    'join("Frameworks").join(FRAMEWORK).join(LIBRARY)', 'join("Resources").join(SCRIPT)']) assert.ok(rust.includes(part), part);
});

test("a release signs it before the app around it, and its licence goes along", () => {
  const signs = [...read(".github/workflows/release.yml").matchAll(/^ {10}sign "\$app(.*)"$/gm)].map((m) => m[1]);
  assert.deepEqual(signs, ["/Contents/Resources/nobi-hook", "/Contents/Frameworks/MediaRemoteAdapter.framework", ""]);
  const [entry] = sourceEntries(root);
  assert.deepEqual([entry.version, entry.license], ["0.9.1 (macOS)", "BSD-3-Clause"]);
  assert.match(entry.texts[0], /Copyright \(c\) 2025, Jonas van den Berg and contributors/);
});
