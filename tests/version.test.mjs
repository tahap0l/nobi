import assert from "node:assert/strict";
import { test } from "node:test";
import { compareVersions } from "../src/core/version.ts";

test("versions compare by number, not by text", () => {
  assert.ok(compareVersions("4.9.0", "4.10.0") < 0);
  assert.ok(compareVersions("4.2.0", "4.1.9") > 0);
  assert.equal(compareVersions("4.1.0", "v4.1.0"), 0);
});

test("anything that is not a version compares as equal", () => {
  for (const other of ["", "latest", "4.1", "4.1.0-beta.1", "4.1.0.1"]) assert.equal(compareVersions("4.1.0", other), 0);
});
