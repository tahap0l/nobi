// What slows the computer down (src/core/slow.ts), out of what Rust measured (programs.rs).

import { test } from "node:test";
import assert from "node:assert/strict";

const { takers, whySlow } = await import("../src/core/slow.ts");

const GB = 1024 ** 3;
const program = (id, name, cpu, memory = 0.2) => ({ id, name, busiest: "", cpu, memory: memory * GB, show: true, quit: true });
const agent = (id, cpu, memory = 0.5) => ({ id, busiest: "", cpu, memory: memory * GB });
const load = (more = {}) => ({
  seconds: 30, cores: 12, cpu: 40, memory: 16 * GB, programs: [program(1, "Chrome", 6, 3), program(2, "Spotify", 2)], agents: [],
  system: 4, short: false, hot: false, saving: false, ...more,
});
const roomy = { name: "", free: 90 * GB, total: 500 * GB };
const why = (more, disk = roomy) => whySlow(load(more), disk).map((c) => c.why);

test("whoever takes most of either comes first; memory counts for less while there is enough of it", () => {
  const keys = (l) => takers(l).map((t) => t.key);
  assert.deepEqual(keys(load({ agents: [agent("s1", 4), agent("s2", 30)] })), ["s2", "p1", "s1", "p2"]);
  // Three gigabytes of sixteen: nine for a computer that has them, nineteen for one that runs short.
  const l = { programs: [program(1, "Chrome", 1, 3), program(2, "Blender", 15)] };
  assert.deepEqual([keys(load(l)), keys(load({ ...l, short: true }))], [["p2", "p1"], ["p1", "p2"]]);
  assert.deepEqual(keys(load({ programs: [program(3, "clock", 0.1, 0.01)] })), [], "next to nothing is no row");
});

test("nothing in the way is said as well", () => {
  assert.deepEqual(why({}), []);
  assert.deepEqual(why({ programs: [program(1, "Chrome", 34)] }), [], "a third of it, and there is more to be had");
  assert.deepEqual(whySlow(load({ hot: true })), [{ why: "hot" }], "without a disk that could be asked");
});

test("the worst comes first, and each by its own rule", () => {
  assert.deepEqual(why({ short: true, programs: [program(1, "Chrome", 70, 9)], hot: true, saving: true }, { ...roomy, free: 3 * GB }), ["disk", "memory", "program", "hot", "saving"]);
  assert.deepEqual(why({ cpu: 85, programs: [program(1, "Chrome", 34)] }), ["program"], "a third of it, and nothing is left");
  assert.deepEqual(why({ agents: [agent("a", 28), agent("b", 24)] }), ["agents"], "they count together");
  assert.deepEqual(why({ system: 55 }), ["system"]);
  assert.deepEqual([why({ cpu: 96, programs: [program(1, "make", 25), program(2, "Chrome", 24)] }), why({ cpu: 96, programs: [program(1, "make", 60)] })], [["many"], ["program"]], "nobody in particular");
  assert.deepEqual([why({ cores: 4, programs: [program(1, "node", 24)] }), why({ cores: 12, programs: [program(1, "node", 8)] })], [["program"], []], "one processor of four is a good part");
});

test("who has the memory may be an agent", () => {
  const [cause] = whySlow(load({ short: true, agents: [agent("s1", 2, 11)] }), roomy);
  assert.deepEqual(cause, { why: "memory", key: "s1", agent: "s1", name: "", memory: 11 * GB });
  const [other] = whySlow(load({ short: true }), roomy);
  assert.deepEqual([other.key, other.agent, other.name], ["p1", null, "Chrome"]);
});
