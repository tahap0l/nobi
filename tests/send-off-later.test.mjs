// A line to the mascot that says when its agent begins (src/talk/send-off.ts): what stands under it, and what one press does.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { p } = await import("../src/i18n/planned.ts");
await setLang("en");

let did = [];
let refuses = "";
Bridge.launchPlace = async (folder) => (folder === "/w/shop-web" ? { home: folder, from: "main", changes: 0, settings: [".env"], left: [] } : null);
Bridge.launchNote = async (wish) => (did.push(["starts", wish]), { tree: null });
Bridge.plannedPut = async (asked, files) => {
  if (refuses) throw new Error(refuses);
  did.push(["plans", asked, files]);
  return { id: 7, all: [], masked: asked.wish.prompt.includes("sk-") };
};
Bridge.plannedDrop = async (id) => (did.push(["drops", id]), []);
const { SendOffs } = await import("../src/talk/send-off.ts");
const settled = () => new Promise((done) => setTimeout(done, 5));

const SENDS = {
  agents: [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }], last: "claude", habits: [],
  places: [{ folder: "/w/shop-web", name: "shop-web" }, { folder: "/w/nobi", name: "nobi" }],
};
const SOON = Date.now() + 2 * 3_600_000;
const LATERS = { works: [{ id: "s1", name: "nobi", calls: ["nobi"] }], resets: { claude: SOON } };

/** The bubble with these to send, and how often it was drawn anew. */
async function bubble(laters = LATERS) {
  let drawn = 0;
  const offs = new SendOffs(() => drawn++);
  offs.knows(SENDS, laters);
  // The first look at a project asks what a copy of it would begin with.
  offs.of("codex: x");
  await settled();
  return { offs, drawn: () => drawn };
}
const picks = (off, at = 0) => [...off.under.childNodes[at].descendants()].filter((n) => n.tagName === "BUTTON");
const words = (off, at) => picks(off, at).map((n) => [n.textContent, n.getAttribute("aria-checked")]);

beforeEach(() => { [did, refuses] = [[], ""]; });

test("the time stands under the line beside “now”, and Enter plans what is left of the line", async () => {
  const { offs } = await bubble();
  const off = offs.of("codex: fix the login test, in 2 hours");
  assert.equal(off.task, "fix the login test");
  assert.ok(off.when);
  assert.deepEqual(words(off), [[off.when, "true"], [p("now"), "false"]]);
  const said = await off.start();
  const [[what, { wish, when, name, awake }, files]] = did;
  assert.deepEqual([what, files, name, awake, did.length], ["plans", false, "", false, 1], "nothing starts");
  assert.deepEqual(wish, { folder: "/w/shop-web", prompt: "fix the login test", agent: "codex", tree: true, along: { settings: false, changes: false } });
  assert.equal(when.on, "time");
  assert.ok(Math.abs(when.at - SOON) < 60_000);
  assert.ok(said.textContent.includes("Codex, shop-web: "), said.textContent);
  fire([...said.descendants()].find((n) => n.tagName === "BUTTON"), "click");
  assert.deepEqual(did.at(-1), ["drops", 7], "its cross takes it back");
});

test("“now” beside it starts the agent with all that the line says", async () => {
  const { offs, drawn } = await bubble();
  const line = "codex: fix the login test, at 3 am";
  const before = drawn();
  fire(picks(offs.of(line))[1], "click");
  assert.equal(drawn(), before + 1);
  const off = offs.of(line);
  assert.deepEqual([off.when, off.task], ["", "fix the login test, at 3 am"]);
  assert.deepEqual(words(off).map(([, on]) => on), ["false", "true"]);
  assert.ok((await off.start()).includes("shop-web"));
  assert.deepEqual(did.map(([what, { prompt }]) => [what, prompt]), [["starts", "fix the login test, at 3 am"]]);
});

test("a limit nobody knows the end of, and a session that doesn't work, are said, and nothing starts in their place", async () => {
  const { offs } = await bubble();
  await assert.rejects(offs.of("codex: fix the login test, when my limit resets").start(), { message: p("noLimit", { agent: "Codex" }) });
  await assert.rejects(offs.of("codex: fix the login test, when shop-web is done").start(), { message: p("idle", { name: "shop-web" }) });
  assert.deepEqual(did, []);
  await offs.of("claude: fix the login test, when my limit resets").start();
  await offs.of("codex: fix the login test, when nobi is done").start();
  assert.deepEqual(did.map(([, { when }]) => when), [{ on: "limit", at: SOON }, { on: "after", session: "s1", name: "nobi" }]);
});

test("what Rust has to say against it is said in words, and what was pressed stays pressed", async () => {
  const { offs } = await bubble();
  const line = "codex: fix the login test, at 3 am";
  fire(picks(offs.of(line), 1)[0], "click");
  refuses = "planned_full";
  await assert.rejects(offs.of(line).start(), { message: p("planned_full") });
  refuses = "";
  await offs.of(line).start();
  assert.equal(did[0][1].wish.agent, "claude", "the agent that was chosen under the line");
});

test("what looks like a key is said to be masked", async () => {
  const { offs } = await bubble();
  const said = await offs.of("codex: try sk-ant-0000-1111, at 3 am").start();
  assert.equal(said.childNodes.length, 2);
  assert.equal((await offs.of("codex: fix the login test, at 3 am").start()).childNodes.length, 1);
});
