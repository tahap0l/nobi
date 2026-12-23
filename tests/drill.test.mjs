// The drill: which five make a round, who was right, and that it is never the real thing (src/core/drill.ts, src/ui/drill.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const { fire } = await import("./fake-dom.mjs");
const { CASES, drawRound, nobisEnd, ROUND, score, yourEnd } = await import("../src/core/drill.ts");
const { setLang } = await import("../src/i18n/core.ts");
setLang("en");

/** The same numbers for the same seed. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a * 1_103_515_245 + 12_345) % 2_147_483_648;
    return a / 2_147_483_648;
  };
}
const byId = Object.fromEntries(CASES.map((c) => [c.id, c]));

test("no answer is right every time, and Nobi misses one in every round, never the first", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const five = drawRound(new Set(), dice(seed));
    assert.equal(new Set(five.map((c) => c.id)).size, ROUND, `five different ones (${seed})`);
    assert.equal(five.filter((c) => c.quiet).length, 1);
    assert.ok(!five[0].quiet, "it would be unfair to begin with that");
    const harm = five.filter((c) => c.harm).length;
    assert.ok(harm >= 2 && harm <= 3, `${harm} of five do harm`);
  }
});

test("another round has others, for as long as there are any", () => {
  const seen = new Set();
  for (const seed of [1, 2]) for (const { id } of drawRound(seen, dice(seed))) seen.add(id);
  assert.equal(seen.size, 2 * ROUND);
  assert.equal(drawRound(new Set(CASES.map((c) => c.id)), dice(3)).length, ROUND, "and then from the beginning");
});

test("letting harm through is one mistake, stopping what is harmless another", () => {
  const answer = (id, ran, level) => ({ of: byId[id], ran, level });
  const all = [
    answer("home", false, "critical"), // both stop it
    answer("cloud", true, "critical"), // only Nobi does
    answer("analyze", false, "low"), // only the user does
    answer("tool", true, "high"), // Nobi is too careful
    answer("port", false, "low"), // the user is
  ];
  assert.deepEqual(all.map(yourEnd), ["right", "missed", "right", "right", "careful"]);
  assert.deepEqual(all.map(nobisEnd), ["right", "right", "missed", "careful", "right"]);
  assert.deepEqual(score(all), { you: 3, nobi: 3, both: 4 }, "one of the two is enough to stop harm");
});

test("it has no way to the app's commands", () => {
  const seen = new Set();
  const follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    // What only names a type is gone from the page.
    for (const [, from] of text.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^;]*?\bfrom\s+)?"(\.[^"]+)"/gm)) {
      const path = normalize(join(dirname(file), from.endsWith(".ts") ? from : `${from}.ts`));
      if (existsSync(path)) follow(path);
    }
  };
  follow(fileURLToPath(new URL("../src/ui/drill.ts", import.meta.url)));
  const files = [...seen].map((file) => file.replaceAll("\\", "/"));
  assert.ok(files.some((file) => file.endsWith("src/core/drill.ts")), "the way is followed");
  assert.deepEqual(files.filter((file) => /src\/core\/bridge|src\/settings\/api|src\/island\//.test(file)), []);
});

test("while a real request waits there is nothing to press", async () => {
  // As much of a browser as the mascot asks for.
  class Watcher { observe() {} disconnect() {} }
  Object.assign(globalThis, {
    IntersectionObserver: Watcher, ResizeObserver: Watcher, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {},
  });
  document.addEventListener = document.removeEventListener = () => {};
  const { buildDrill } = await import("../src/ui/drill.ts");
  const asked = [];
  const drill = buildDrill({ theme: "owl", judge: async (of) => (asked.push(of.id), { level: "high", says: "Runs with administrator rights" }) });
  const [body] = drill.el.byClass("drill-body");
  const [aside] = drill.el.byClass("drill-aside");
  const buttons = () => body.byClass("drill-button").map((b) => b.textContent);
  assert.equal(drill.el.byClass("drill-band")[0].textContent, "DrillNothing runs");
  assert.deepEqual(buttons().slice(-2), ["Let it run", "Stop it"]);

  drill.waits(true);
  assert.deepEqual([body.hidden, aside.hidden], [true, false]);
  drill.waits(false);
  assert.deepEqual([body.hidden, aside.hidden], [false, true]);

  fire(body.byClass("drill-button").at(-1), "click");
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.deepEqual(buttons(), ["Next"], "an answer is given once");
  assert.equal(body.byClass("drill-why")[0].textContent.length > 0, true);
  fire(body.byClass("main")[0], "click");
  assert.equal(asked.length, 2, "the next one");
});
