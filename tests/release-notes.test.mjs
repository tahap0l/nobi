// What stands on the page of a release (.github/scripts/release-notes.mjs) is cut out of the changelog.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const notes = (version) => spawnSync(process.execPath, [at(".github/scripts/release-notes.mjs"), version], { encoding: "utf8" });

test("a release's links lead somewhere: none is relative to a repository that the page isn't in", () => {
  const changelog = readFileSync(at("CHANGELOG.md"), "utf8");
  const { version } = JSON.parse(readFileSync(at("package.json"), "utf8"));
  const inWork = /^## \[Unreleased\]\s+(?!## \[)\S/m.test(changelog);
  // A trial of the next one has what is in work.
  for (const one of [version, ...(inWork ? ["99.0.0-rc.1"] : [])]) {
    const { status, stdout, stderr } = notes(one);
    assert.equal(status, 0, stderr);
    const links = [...stdout.matchAll(/\]\(([^)\s]+)\)/g)].map(([, to]) => to);
    assert.ok(links.length >= 3, one);
    assert.deepEqual(links.filter((to) => !/^https:\/\/[a-z]/.test(to)), [], one);
  }
});
