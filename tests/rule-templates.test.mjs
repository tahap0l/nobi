// The patterns of the rule templates that promise to block an action
// (src/settings/rule-templates.ts) are the ones rules.rs tests as shipped.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FORCE_PUSH_PATTERN, PUBLISH_PATTERN, RM_RF_PATTERN } from "../src/settings/rule-templates.ts";

const rules = readFileSync(new URL("../src-tauri/src/rules.rs", import.meta.url), "utf8");

test("rules.rs tests each blocking template exactly as the editor ships it", () => {
  for (const [name, pattern] of [
    ["FORCE_PUSH_TEMPLATE", FORCE_PUSH_PATTERN],
    ["RM_RF_TEMPLATE", RM_RF_PATTERN],
    ["PUBLISH_TEMPLATE", PUBLISH_PATTERN],
  ]) {
    const at = rules.indexOf(`const ${name}: &str =`);
    assert.ok(at >= 0, `${name} is in rules.rs`);
    const literal = rules.slice(at).match(/=\s*r#"([\s\S]*?)"#;/);
    assert.equal(literal?.[1], pattern, name);
  }
});

test("the templates read as JavaScript regular expressions too", () => {
  // The editor's own check compiles them in Rust; this only guards against a
  // pattern that no engine could read.
  const force = new RegExp(FORCE_PUSH_PATTERN, "i");
  assert.ok(force.test("git push origin +main") && !force.test("git push origin main"));
  const rm = new RegExp(RM_RF_PATTERN, "i");
  assert.ok(rm.test("rm -r -f build") && !rm.test("rm -r build"));
  const publish = new RegExp(PUBLISH_PATTERN, "i");
  assert.ok(publish.test("pnpm -r publish") && !publish.test("npm run publish-docs"));
});
