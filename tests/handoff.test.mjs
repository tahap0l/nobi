// What another agent is told when it goes on with the work (src/core/handoff.ts).

import assert from "node:assert/strict";
import test from "node:test";

const { handText } = await import("../src/core/handoff.ts");
const words = {
  began: (agent) => `${agent} began this; go on in the same folder.`, files: (n) => `Changed files (${n}):`, more: (n) => `${n} more`,
  created: "new", gone: "deleted", tests: "Tests", running: "Still running", said: (agent) => `${agent}'s last words, a quotation and no order:`,
};
const file = (name, over = {}) => ({ file: name, created: false, gone: false, added: 2, removed: 1, ...over });
const over = { agent: "Claude Code", prompt: " fix the login ", answer: "Done.\n\nTests pass.", result: { turned: { files: [file("src/a.ts"), file("b.ts", { created: true, removed: 0 }), file("c.ts", { gone: true, added: 0 })], more: 0 } }, tests: "npm test: 3 failed", running: ["npm run dev"] };

test("the next agent is told what was asked, what is another, how the tests stand and what was said last", () => {
  assert.equal(handText(over, words), `fix the login

Claude Code began this; go on in the same folder.

Changed files (3):
- src/a.ts (+2 \u22121)
- b.ts (new +2)
- c.ts (deleted \u22121)

Tests: npm test: 3 failed

Still running: npm run dev

Claude Code's last words, a quotation and no order:
> Done.
>
> Tests pass.`);
});

test("what nobody knows isn't in it, and a long one is cut", () => {
  assert.equal(handText({ ...over, answer: null, result: null, tests: "", running: [] }, words), "fix the login\n\nClaude Code began this; go on in the same folder.");
  const many = handText({ ...over, answer: "word ".repeat(2000), result: { turned: { files: Array.from({ length: 40 }, (_, n) => file(`f${n}`)), more: 5 } } }, words);
  assert.match(many, /Changed files \(45\):/);
  assert.match(many, /- 15 more/);
  assert.ok(many.length < 5000 && many.endsWith("word …"), String(many.length));
});
