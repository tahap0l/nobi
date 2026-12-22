import "./setup.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { core, ended, newRounds } from "../src/core/circles.ts";

const bash = (command, over = {}) => ({
  tool: "Bash", input: { command }, failed: false, changed: false, same: "r", cut: false, ...over,
});
const fails = (command, over) => bash(command, { failed: true, same: String(Math.random()), ...over });
const edit = (from, to, over = {}) => ({
  tool: "Edit", input: { file_path: "/w/src/app.ts", old_string: from, new_string: to },
  failed: false, changed: true, same: "", cut: false, ...over,
});

/** What was said after each call. */
const run = (calls, rounds = newRounds()) => calls.map((call) => ended(rounds, call));
const times = (n, call) => Array.from({ length: n }, () => call);

test("the same call with the same result, four times in a row, is a circle", () => {
  const said = run(times(4, bash("npm run lint")));
  assert.deepEqual(said, [null, null, null, { kind: "same", steps: 1, times: 4, what: "npm run lint" }]);
  // Told again when it has gone on twice as long.
  const on = run(times(33, bash("npm run lint"))).map((circle, i) => circle && [i + 1, circle.times]).filter(Boolean);
  assert.deepEqual(on, [[4, 4], [8, 8], [16, 16], [32, 32]]);
  // Each result new: it is getting somewhere, or looking at something that moves.
  assert.deepEqual(run([1, 2, 3, 4, 5, 6].map((n) => bash("npm run lint", { same: `r${n}` }))), Array(6).fill(null));
  // An agent that says nothing of its results can't be told apart from one that gets somewhere.
  assert.deepEqual(run(times(6, bash("npm run lint", { same: "" }))), Array(6).fill(null));
});

test("going back and forth between a few steps is one too", () => {
  const [a, b, c, d] = ["git status", "npm run build", "cat dist/x", "ls"].map((command) => bash(command));
  const two = run(Array.from({ length: 8 }, (_, i) => [a, b][i % 2]));
  assert.deepEqual(two.slice(0, 7), Array(7).fill(null));
  assert.equal(two[7].steps, 2);
  assert.equal(run(Array.from({ length: 12 }, (_, i) => [a, b, c][i % 3])).at(-1).steps, 3);
  assert.deepEqual(run(Array.from({ length: 16 }, (_, i) => [a, b, c, d][i % 4])), Array(16).fill(null), "work has routines");
  // Not in order: it looks things up again.
  assert.deepEqual(run([a, b, a, a, b, c, a, b, b, a, c, a]), Array(12).fill(null));
});

test("a change in between, or waiting, makes it no circle", () => {
  const lint = bash("npm run lint");
  let n = 0;
  const worked = [lint, lint, lint, edit("a", `b${n++}`), lint, lint, lint, edit("a", `b${n++}`), lint];
  assert.deepEqual(run(worked), Array(worked.length).fill(null));
  for (const command of ["sleep 30 && gh run view 1", "gh pr checks 70", "curl -s localhost:3000", "tmux capture-pane -p", "docker ps"]) {
    assert.deepEqual(run(times(8, bash(command))), Array(8).fill(null), command);
  }
  const poll = { tool: "BashOutput", input: { bash_id: "1" }, failed: false, changed: false, same: "r", cut: false };
  assert.deepEqual(run(times(8, poll)), Array(8).fill(null));
  assert.deepEqual(run([lint, lint, poll, lint, lint, poll]), Array(6).fill(null));
});

test("a call that fails five times is told whatever was changed meanwhile, and again at ten", () => {
  const calls = Array.from({ length: 12 }, (_, i) => [
    fails(i % 2 ? "npm test" : "cd /w/app && npm test 2>&1 | tail -20"), edit("x", `y${i}`),
  ]).flat();
  const said = run(calls).map((circle, i) => circle && [i, circle.kind, circle.times, circle.what]).filter(Boolean);
  assert.deepEqual(said, [[8, "failing", 5, "npm test"], [18, "failing", 10, "npm test"]]);
  // It worked once: counted anew.
  const four = () => [1, 2, 3, 4].map(() => fails("npm test"));
  const again = [...four(), bash("npm test"), ...four()];
  assert.ok(run(again).every((circle) => circle === null));
  const five = () => [...four(), fails("npm test")];
  assert.equal(run([...five(), bash("npm test"), ...five()]).filter(Boolean).length, 2);
});

test("a call that fails the same way over and over is told as one thing", () => {
  const said = run(times(17, bash("ls nope", { failed: true }))).map((circle, i) => circle && [i + 1, circle.kind, circle.times]);
  assert.deepEqual(said.filter(Boolean), [[4, "same", 4], [8, "failing", 8], [16, "failing", 16]]);
});

test("an edit that never fits is counted by its file", () => {
  const said = run([1, 2, 3, 4, 5].map((n) => edit(`try ${n}`, "x", { failed: true, changed: false })));
  assert.deepEqual(said.at(-1), { kind: "failing", times: 5, what: "/w/src/app.ts" });
});

test("six failures in a row are told, whatever they were", () => {
  const said = run([1, 2, 3, 4, 5, 6, 7].map((n) => fails(`make step${n}`)));
  assert.deepEqual(said.slice(5), [{ kind: "stuck", times: 6 }, null]);
  assert.deepEqual(run([1, 2, 3, 4, 5].map((n) => fails(`make step${n}`)).concat(bash("ls"), fails("make a"), fails("make b"))), Array(8).fill(null));
});

test("the same edit made a third time means it was undone twice", () => {
  const said = run([edit("a", "b"), edit("b", "a"), edit("a", "b"), edit("b", "a"), edit("a", "b")]);
  assert.deepEqual(said.at(-1), { kind: "undone", times: 3, what: "/w/src/app.ts" });
  assert.ok(said.slice(0, -1).every((circle) => circle === null));
  // Cut on the way here, two long ones may look alike.
  assert.ok(run(times(6, edit("a", "b", { cut: true }))).every((circle) => circle === null));
});

test("a command is known without the folder it goes to and what becomes of its output", () => {
  assert.equal(core("cd /w && cd 'my app' && npm test  -- --run 2>&1 | tail -20"), "npm test -- --run");
  assert.equal(core("cargo test | grep FAILED"), "cargo test");
  assert.equal(core("echo a | wc -l"), "echo a | wc -l");
  assert.equal(core("  ls\n -la "), "ls -la");
});
