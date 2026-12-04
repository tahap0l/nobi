// The rule tester's tool inputs (src/settings/tester.ts buildInput), on the
// cases in tests/fixtures/tester-inputs.json. contract.rs runs the same inputs
// through the risk engine: each must be read as the request it stands for,
// or the tester's verdict would not be the one a real request gets.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-dom.mjs");
const { buildInput, TESTER_TOOLS } = await import("../src/settings/tester.ts");

const { cases } = JSON.parse(readFileSync(new URL("./fixtures/tester-inputs.json", import.meta.url), "utf8"));

test("each tool's typed target becomes the input a real request of it carries", () => {
  for (const c of cases) assert.deepEqual(buildInput(c.tool, c.target), c.input, `${c.tool}: ${c.target}`);
});

test("every tool the tester offers has a case", () => {
  const covered = new Set(cases.map((c) => (c.tool.startsWith("mcp__") ? "mcp" : c.tool)));
  for (const tool of TESTER_TOOLS) assert.ok(covered.has(tool), tool);
});

test("the tool's name is read whatever its case", () => {
  assert.deepEqual(buildInput("bash", "ls"), { command: "ls" });
  assert.deepEqual(buildInput("WEBFETCH", "https://example.com"), { url: "https://example.com" });
  assert.deepEqual(buildInput("MCP__x__y", '{"a":1}'), { a: 1 });
});
