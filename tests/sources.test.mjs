// The links under an answer that was looked up on the web, and what a question that nobody answers comes to.

import { test } from "node:test";
import assert from "node:assert/strict";

import { sorryOf } from "../src/core/bridge.ts";
import { siteOf } from "../src/talk/sources.ts";

test("a link says whose page it is", () => {
  assert.equal(siteOf({ title: "Owl - Wikipedia", url: "https://en.wikipedia.org/wiki/Owl" }), "en.wikipedia.org");
  assert.equal(siteOf({ title: "", url: "https://www.trthaber.com/haber/1" }), "trthaber.com");
  // Google sends its pages by an address of its own, and names them in the title.
  assert.equal(siteOf({ title: "mgm.gov.tr", url: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/x" }), "mgm.gov.tr");
  // The way to its own search says what was looked for.
  assert.equal(siteOf({ title: "izmir yarın hava", url: "https://www.google.com/search?q=izmir%20yar%C4%B1n%20hava" }), "izmir yarın hava");
  assert.equal(siteOf({ title: "", url: "nonsense" }), "nonsense");
});

test("a call that fails is read whichever way it says so", () => {
  assert.deepEqual(sorryOf({ text: "OpenAI needs a key.", help: "key" }), { text: "OpenAI needs a key.", help: "key" });
  assert.deepEqual(sorryOf("Error: no island"), { text: "no island", help: "" });
  assert.deepEqual(sorryOf(new Error("Runs inside Nobi")), { text: "Runs inside Nobi", help: "" });
  for (const nothing of [null, undefined, ""]) assert.deepEqual(sorryOf(nothing), { text: "", help: "" });
});
