// What can be said of a finished turn, and what can't (src/core/result.ts).

import assert from "node:assert/strict";
import test from "node:test";

const { newProof, noteCall, verdictOf, isFresh, foldersOf, ownOf } = await import("../src/core/result.ts");

const file = (name) => ({ file: name, created: false, gone: false, added: 1, removed: 0, binary: false, diff: "", cut: false, back: true });
const turned = (over = {}) => ({ root: "/w", files: [file("a.ts")], more: 0, print: "A", why: null, shared: false, large: 0, missed: 0, ...over });
const check = (over = {}) => ({ id: "1", line: "npm test", env: "E", moved: false, ...over });
const ran = (over = {}) => ({ check: "1", line: "npm test", outcome: "passed", counts: null, code: 0, ms: 5, tree: "A", env: "E", wrote: false, said: "", ...over });
const saw = (...calls) => {
  const proof = { ...newProof(), start: "taken" };
  for (const call of calls) noteCall(proof, { tool: "Bash", command: "", failed: false, counts: null, changed: false, tells: true, ...call });
  return proof;
};
const result = (over = {}) => ({
  goal: "g", agent: "", model: "", ms: 1, proof: saw(), turned: turned(), now: null, checks: { checks: [], offers: [] }, ran: [], running: null, costFrom: null, given: new Set(), brought: false, clashes: null, wary: false, ...over,
});
const passed = { command: "npm test", counts: { passed: 14, failed: 0, skipped: 2 } };

test("each of the seven is said where it is so", () => {
  const one = { checks: [check()], offers: [] };
  const two = { checks: [check(), check({ id: "2", line: "npm run lint" })], offers: [] };
  for (const [name, r, is] of [
    ["a check runs", result({ checks: one, running: { id: "1", line: "npm test", at: 1 }, ran: [ran({ outcome: "failed" })] }), "waiting"],
    ["the user's check failed", result({ checks: one, ran: [ran({ outcome: "failed" })] }), "failed"],
    ["the agent's own tests failed", result({ proof: saw({ command: "npm test", failed: true }) }), "failed"],
    ["all of the user's checks passed", result({ checks: two, ran: [ran(), ran({ check: "2", line: "npm run lint" })] }), "verified"],
    ["one of two", result({ checks: two, ran: [ran()] }), "partly"],
    ["only the agent's own run", result({ proof: saw(passed) }), "partly"],
    ["the same with a check nobody ran", result({ checks: one, proof: saw(passed) }), "partly"],
    ["a file is another since", result({ checks: one, ran: [ran()], now: { same: false, files: 1, print: "B" } }), "stale"],
    ["the agent wrote after its tests", result({ proof: saw(passed, { tool: "Edit", changed: true }) }), "stale"],
    ["nothing was run", result({ proof: saw({ command: "ls" }) }), "untested"],
    ["a check is there and nobody ran it", result({ checks: one, proof: { ...saw(), untold: true } }), "untested"],
    ["tests ran, and there were none", result({ proof: saw({ command: "npm test", counts: { passed: 0, failed: 0, skipped: 0 } }) }), "untested"],
    ["its agent doesn't tell what came of a command", result({ proof: saw({ command: "npm test", tells: false }) }), "said"],
    ["nobody saw it begin", result({ proof: newProof() }), "said"],
    ["it was first heard of in the middle", result({ ms: null, proof: { ...saw({ command: "ls" }), start: "late" } }), "said"],
  ]) assert.equal(verdictOf(r), is, name);
});

test("the agent's word alone never makes a turn verified", () => {
  const own = saw(passed);
  for (const checks of [null, { checks: [], offers: [] }, { checks: [check()], offers: [] }]) {
    assert.notEqual(verdictOf(result({ proof: own, checks })), "verified");
  }
  // Nor is it worth anything once its agent has read somebody else's orders; what it admits still counts.
  assert.equal(verdictOf(result({ proof: own, wary: true })), "said");
  assert.equal(verdictOf(result({ proof: saw({ command: "npm test", failed: true }), wary: true })), "failed");
  assert.equal(verdictOf(result({ wary: true, checks: { checks: [check()], offers: [] }, ran: [ran()] })), "verified", "the user's own check does");
});

test("the agent's own run holds for what it ran on", () => {
  const verdict = (...calls) => verdictOf(result({ proof: saw(...calls) }));
  // Without a look at the folder: whatever isn't known to only read may have written.
  for (const command of ["npx prettier --write .", "sed -i s/a/b/ a.ts", "node fix.js", "echo x > a.ts", "npm run lint -- --fix", "git checkout b.ts", "$(cat what)"]) {
    assert.equal(verdict(passed, { command }), "stale", command);
  }
  for (const command of ["git status --short", "cat a.ts | head -20", "npm run lint", "cargo clippy 2>&1 | tail -3", "ls > /dev/null", "cd web && rg foo", "git diff --stat && echo done"]) {
    assert.equal(verdict(passed, { command }), "partly", command);
  }
  // With one the content alone tells, whatever ran since.
  const own = (print, ...more) => {
    const proof = saw(passed);
    proof.runs[0].print = print;
    for (const call of more) noteCall(proof, { tool: "Bash", command: "", failed: false, counts: null, changed: false, tells: true, ...call });
    return proof;
  };
  assert.equal(verdictOf(result({ proof: own("A", { command: "node look.js" }) })), "partly");
  assert.equal(verdictOf(result({ proof: own("B") })), "stale", "somebody else has written meanwhile");
  assert.equal(verdictOf(result({ proof: own("A"), now: { same: false, files: 1, print: "B" } })), "stale");
  assert.equal(verdictOf(result({ proof: own("A"), now: { same: null, files: 0, print: null } })), "stale", "nobody can look any more");
});

test("numbers that needn't be the run's never speak for it", () => {
  const some = { passed: 400, failed: 0, skipped: 0 };
  const verdict = (command, counts, failed = false) => verdictOf(result({ proof: saw({ command, counts, failed }) }));
  for (const command of ['pytest -q; echo "==== 400 passed in 3.2s ===="', "npm test; node report.js", "npm test || cat last.log", "npm test | grep pass", "cd api && npm test; cd ../web && npm test", "npm test || npm test"]) {
    assert.equal(verdict(command, some), "said", command);
    assert.equal(verdict(command, { ...some, failed: 2 }), "failed", command);
  }
  // Nothing in these prints any but the runner itself.
  for (const command of ["npm test 2>&1 | tail -20", "npm test | tee out.log", "npm test || true", 'npm test; echo "EXIT $?"', "npm test && echo all tests pass", "cargo test -p a && cargo test -p b"]) {
    assert.equal(verdict(command, some), "partly", command);
  }
  assert.equal(verdict("cargo test -p a && cargo test -p b", null), "partly");
  assert.equal(verdict("cargo test -p a; cargo test -p b", null), "said", "nobody knows what came of the first");
});

test("once nobody can look at the folder any more nothing is verified", () => {
  const r = result({ checks: { checks: [check()], offers: [] }, ran: [ran()], now: { same: null, files: 0, print: null } });
  assert.equal(verdictOf(r), "stale");
});

test("a result holds for one content, one command and one computer", () => {
  const checks = (over) => ({ checks: [check(over)], offers: [] });
  const now = (print) => ({ same: print === "A", files: 0, print });
  assert.equal(isFresh(result({ checks: checks() }), ran()), true);
  for (const [name, r, was] of [
    ["another content", result({ checks: checks(), now: now("B") }), ran()],
    ["another command", result({ checks: checks({ line: "npm run test" }) }), ran()],
    ["another program", result({ checks: checks({ moved: true }) }), ran()],
    ["other packages", result({ checks: checks({ env: "F" }) }), ran()],
    ["a check that is gone", result(), ran()],
    ["nobody knows what it ran on", result({ checks: checks() }), ran({ tree: null })],
    ["nobody knows what is there", result({ checks: checks(), turned: turned({ print: null }) }), ran()],
    ["nobody knows either", result({ checks: checks(), turned: turned({ print: null }), now: now(null) }), ran({ tree: null })],
  ]) assert.equal(isFresh(r, was), false, name);
  // The user changed something, and took it back.
  const back = result({ checks: checks(), ran: [ran()] });
  assert.deepEqual(["B", "A"].map((print) => verdictOf({ ...back, now: now(print) })), ["stale", "verified"]);
  // Checked again on what is there now.
  assert.equal(verdictOf({ ...back, now: now("B"), ran: [ran({ tree: "B" })] }), "verified");
});

test("a run that couldn't be made says nothing either way", () => {
  for (const outcome of ["stopped", "late", "moved", "not", "empty"]) {
    assert.equal(verdictOf(result({ checks: { checks: [check()], offers: [] }, ran: [ran({ outcome })] })), "untested", outcome);
  }
});

test("what a command's end says is weighed by how it was written", () => {
  const of = (call) => ownOf(result({ proof: saw({ command: "npm test", ...call }) }))?.outcome;
  assert.equal(of({}), "passed");
  assert.equal(of({ failed: true }), "failed");
  assert.equal(of({ command: "npm test || true" }), "unknown", "it always ends well");
  assert.equal(of({ command: "npm test | tail", counts: { passed: 3, failed: 1, skipped: 0 } }), "failed", "its own numbers tell");
  assert.equal(of({ command: "npm test | tail", counts: { passed: 3, failed: 0, skipped: 0 } }), "passed");
  assert.equal(of({ failed: true, counts: { passed: 3, failed: 0, skipped: 0 } }), "failed", "it ended badly all the same");
  assert.equal(of({ tells: false }), "unknown");
  assert.equal(of({ command: "cat test.log", counts: { passed: 3, failed: 0, skipped: 0 } }), undefined, "numbers in a file are no run");
  // Later tests stand in the place of the earlier ones, a build doesn't.
  const proof = saw({ command: "npm test", failed: true }, { command: "npm run build" }, passed);
  assert.deepEqual([proof.runs.length, proof.commands, proof.failed], [2, 3, 1]);
  assert.equal(ownOf(result({ proof })).outcome, "passed");
});

test("the folders a turn has worked in are told, the busiest first", () => {
  assert.deepEqual(foldersOf(["src/login/a.ts", "src/login/deep/b.ts", ".github/workflows/ci.yml", "README.md"].map(file)), ["src/login", ".", ".github/workflows"]);
  assert.deepEqual(foldersOf([]), []);
});
