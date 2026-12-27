import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { AGENTS_CAN, NEVER_HELD } = await import("../src/core/agents-can.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const NAMES = new Map(JSON.parse(read("website/data/agents.json")).map(({ id, name }) => [name, id]));

test("the table of what an agent can do says what the installation guide says", () => {
  const guide = read("docs/install.md");
  const table = guide.slice(guide.indexOf("| Agent | Its permission requests"));
  const told = {};
  for (const row of table.slice(0, table.indexOf("\n\n")).split("\n").slice(2)) {
    const [names, asks, , tell, tried] = row.split("|").slice(1).map((cell) => cell.trim());
    for (const name of names.split(", ")) {
      told[NAMES.get(name)] = {
        asks: /\bon the island/i.test(asks) ? "island" : asks === "It asks about nothing" ? "nothing" : "window",
        takes: tell.startsWith("Yes") ? "yes" : tell.startsWith("A message") ? "end" : "paste",
        stops: tell.includes("no Stop") ? "no" : tell.includes("ends its turn itself") ? "told" : "yes",
        tried: tried === "Not yet" ? null : tried.startsWith("By its documents") ? "docs" : tried.match(/\d+(?:\.\d+)+/g).at(-1),
      };
    }
  }
  const said = Object.fromEntries(Object.entries(AGENTS_CAN).map(([id, { starts, ...can }]) => [id, can]));
  assert.deepEqual(said, told);
});

test("those whose commands can't be held are those Rust can't hold", () => {
  const rows = read("src-tauri/src/agents.rs").split("const ROWS")[1].split("\n];")[0];
  const never = [...rows.matchAll(/row\("[^"]+", Provider::(\w+), Way::No,/g)].map((m) => m[1].toLowerCase());
  assert.ok(never.length > 3);
  // Cursor asks about each command and each call to an MCP server.
  assert.deepEqual([...NEVER_HELD].sort(), never.filter((name) => name !== "cursor").sort());
});

test("those it says Nobi can start are those it starts", () => {
  const list = read("src-tauri/src/launch/who.rs").split("pub const AGENTS")[1].split("\n];")[0];
  const starts = [...list.matchAll(/\bagent\("([a-z]+)"/g)].map((m) => m[1]).sort();
  assert.ok(starts.length > 10);
  assert.deepEqual(Object.entries(AGENTS_CAN).filter(([, { starts }]) => starts).map(([id]) => id).sort(), starts);
});
