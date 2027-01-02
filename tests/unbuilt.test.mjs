import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { UNBUILT, versionsOf, wrongIn } from "../scripts/check-unbuilt.mjs";

const lock = readFileSync("Cargo.lock", "utf8");

test("what the audit leaves out is a name in the lock file, and what is built is past it", () => {
  assert.deepEqual(wrongIn(lock), []);
  for (const crate of UNBUILT) assert.ok(versionsOf(lock, crate.split("@")[0]).includes(crate.split("@")[1]), `${crate} is gone: so is the reason to leave it out`);
  const older = lock.replace('name = "zbus"\nversion = "5.19.3"', 'name = "zbus"\nversion = "5.19.2"');
  assert.notEqual(older, lock);
  assert.match(wrongIn(older).join(), /^zbus 5\.19\.2 has/);
});

test("every advisory that is left out has its reason beside it", () => {
  const audit = readFileSync(".cargo/audit.toml", "utf8");
  const left = audit.match(/RUSTSEC-\d{4}-\d{4}/g);
  assert.deepEqual(left, ["RUSTSEC-2026-0724", "RUSTSEC-2026-0740", "RUSTSEC-2026-0741", "RUSTSEC-2026-0752"]);
  assert.match(audit, /check-unbuilt|workflow looks for that/);
});
