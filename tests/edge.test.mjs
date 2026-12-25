// The line along the folded island's edge (src/island/edge.ts): where it runs, and what it says of the requests that wait.

import { test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { DECISION_WINDOW_MS } = await import("../src/core/state.ts");
const { edgeOf, edgePath } = await import("../src/island/edge.ts");

/** Every point a path names. */
const points = (path) => {
  const out = [];
  let [x, y] = [0, 0];
  for (const [, what, args] of path.matchAll(/([MHVAZ])([^MHVAZ]*)/g)) {
    const n = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (what === "M") [x, y] = n;
    else if (what === "H") [x] = n;
    else if (what === "V") [y] = n;
    else if (what === "A") [x, y] = n.slice(-2);
    out.push([x, y]);
  }
  return out;
};

test("it runs from one end of the screen's edge to the other, inside the pill", () => {
  const [w, h, r] = [228, 34, 16];
  const ends = { top: [[1, 0], [227, 0]], bottom: [[1, 34], [227, 34]], left: [[0, 1], [0, 33]], right: [[228, 1], [228, 33]] };
  for (const [cling, [from, to]] of Object.entries(ends)) {
    const all = points(edgePath(w, h, r, cling));
    assert.deepEqual([all[0], all.at(-1)], [from, to], cling);
    for (const [x, y] of all) assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `${cling}: ${x},${y}`);
  }
  assert.match(edgePath(w, h, r, null), /^M114 1.*Z$/, "one that floats has it all round");
});

test("the small form and a pill of two lines have it too", () => {
  for (const [w, h] of [[64, 34], [444, 50]]) assert.ok(!edgePath(w, h, 16, "top").includes("NaN"));
  assert.ok(!/-\d/.test(edgePath(20, 10, 16, "top")), "nor does it turn inside out on its way");
});

const waits = (level, left, kind = "permission") => ({ kind, risk: { level }, expiresAt: 1_000_000 + left });

test("the worst level, and the time of whichever ends first", () => {
  assert.equal(edgeOf([], 1_000_000), null);
  const one = edgeOf([waits("medium", DECISION_WINDOW_MS / 2), waits("critical", DECISION_WINDOW_MS)], 1_000_000);
  assert.deepEqual(one, { level: "critical", left: 0.5, last: false });
  assert.equal(edgeOf([waits("low", 0, "question")], 1_000_000).level, "", "a question has no level");
  assert.deepEqual(edgeOf([waits("low", 19_000)], 1_000_000).last, true);
  assert.equal(edgeOf([waits("low", -5)], 1_000_000).left, 0);
  assert.equal(edgeOf([waits("low", 2 * DECISION_WINDOW_MS)], 1_000_000).left, 1);
});
