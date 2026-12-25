// Which of the assistant's targets are in sight (src/ui/assistant-targets.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { ASSISTANT_TARGETS, TARGETS_SHOWN, targetsInSight } = await import("../src/ui/assistant-targets.ts");

test("the chosen one and those used last, in the list's own order", () => {
  assert.deepEqual(targetsInSight("grok", ["grok", "claude", "chatgpt", "gemini"]), ["chatgpt", "claude", "grok"]);
  assert.deepEqual(targetsInSight("chatgpt", []), ["here", "code", "chatgpt"], "filled up from the top of the list");
  assert.deepEqual(targetsInSight("claude", ["grok", "claude", "chatgpt"]), ["chatgpt", "claude", "grok"], "none moves because another is pressed");
});

test("whatever was kept, there are as many as there should be, and the chosen one is among them", () => {
  for (const { id } of ASSISTANT_TARGETS) {
    const near = targetsInSight(id, ["gone", "", id, id, "perplexity"]);
    assert.equal(near.length, TARGETS_SHOWN);
    assert.ok(near.includes(id));
  }
  assert.equal(targetsInSight("no longer there", ["nor this"]).length, TARGETS_SHOWN);
});
