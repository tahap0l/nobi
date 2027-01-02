// A turn from its first event to its card: what the island asks Rust, what it makes of the answers, and what a press
// does (src/island/results.ts, src/ui/result-card.ts).

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const { fire } = await import("./fake-dom.mjs");
globalThis.HTMLElement ??= class {};
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { verdictOf } = await import("../src/core/result.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { callBegins, callOver, checksWait, giveBack, lookAgain, turnBegins, turnEnds } = await import("../src/island/results.ts");
const { buildResultCard, countsText } = await import("../src/ui/result-card.ts");

await setLang("en");
Bridge.log = async () => {};
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const file = (name, over = {}) => ({ file: name, created: false, gone: false, added: 3, removed: 1, binary: false, diff: "@@ -1 +1 @@\n-a\n+b", cut: false, back: true, ...over });
const turned = (over = {}) => ({ root: "/w", files: [file("src/a.ts")], more: 0, print: "A", why: null, shared: false, large: 0, missed: 0, ...over });

let asked;
let says;
beforeEach(() => {
  asked = [];
  says = {
    turnBegins: true, turnEnds: turned(), turnNow: { same: true, files: 0, print: "A" }, turnRestore: { done: [], left: [] }, turnForget: null,
    treeClashes: { others: [], more: 0, why: null }, treeBring: null, checksOf: { checks: [], offers: ["npm test"] }, checkAdd: null, checkRemove: null, checksWait: null, checkRun: [], checkStop: null,
  };
  for (const name of Object.keys(says)) {
    IslandBridge[name] = async (...args) => {
      asked.push([name, ...args]);
      const said = says[name];
      if (said instanceof Error) throw said;
      return typeof said === "function" ? said(...args) : said;
    };
  }
  State.sessions = [];
  State.paused = false;
});

const begin = async (s, late) => {
  s.over = false;
  s.prompt = "fix it";
  turnBegins(s, late);
  await settle();
};
const end = async (s) => {
  turnEnds(s);
  s.over = true;
  await settle();
};
const ran = (command, over = {}) => ({ tool: "Bash", input: { command }, failed: false, changed: false, ...over });
const check = { id: "1", line: "npm test", env: "E", moved: false };
const result = { check: "1", line: "npm test", outcome: "passed", counts: [14, 0, 0], code: 0, ms: 5, tree: "A", env: "E", wrote: false, said: "14 passed" };
const texts = (el, cls) => el.byClass(cls).map((one) => one.textContent);

test("a turn is taken at both ends, and its card says what git says", async () => {
  const s = State.touch("one", "/w/src", "w");
  s.root = "/w";
  await begin(s);
  assert.deepEqual(asked, [["turnBegins", "one", "/w/src", false]]);
  assert.equal(s.proof.start, "taken");
  s.lastTurn = { ms: 1, files: 0, added: 0, removed: 0, tools: 1, approved: 0, denied: 0, automatic: 0, unasked: 0, deleted: 0 };
  callOver(s, ran("sed -i s/a/b/ src/a.ts"));
  says.turnEnds = turned({ files: [file("src/a.ts"), file("b.ts", { created: true, added: 7, removed: 0 })] });
  await end(s);
  assert.deepEqual([s.lastTurn.files, s.lastTurn.added, s.lastTurn.removed], [2, 10, 1], "though no tool of its agent has told of any");

  const card = buildResultCard((ms) => `${ms} ms`);
  assert.equal(card.sync(s), true);
  await settle();
  card.sync(s);
  assert.deepEqual([card.el.dataset.verdict, texts(card.el, "res-badge")], ["untested", ["Not tested"]]);
  assert.deepEqual(texts(card.el, "change-file"), ["src/a.ts", "b.ts"]);
  assert.deepEqual(texts(card.el, "change-new"), ["new"]);
  // Nothing of it stays as the next one begins.
  await begin(s);
  assert.equal(s.result, null);
  assert.equal(card.sync(s), false);
  assert.equal(card.el.hidden, true);
});

test("what the agent's tests ran on is taken as they end, unless something else is at work", async () => {
  const s = State.touch("one", "/w", "w");
  const good = (over) => ran("npm test", { counts: { passed: 14, failed: 0, skipped: 0 }, ...over });
  let marked;
  says.turnMark = () => new Promise((resolve) => { marked = resolve; });
  IslandBridge.turnMark = async (...args) => (asked.push(["turnMark", ...args]), says.turnMark());
  const marks = () => asked.filter(([name]) => name === "turnMark").length;
  await begin(s);
  callBegins(s), callOver(s, good());
  await settle();
  marked("A");
  await settle();
  assert.equal(s.proof.runs[0].print, "A");
  // A formatter ran since and changed nothing: the folder says so.
  callBegins(s), callOver(s, ran("npx prettier --write ."));
  assert.equal(marks(), 1, "only a run is worth a look");
  await end(s);
  assert.equal(verdictOf(s.result), "partly");
  says.turnEnds = turned({ print: "B" });
  await begin(s);
  callBegins(s), callOver(s, good());
  await settle();
  // The next call begins before the look is over: what it saw may be the next one's.
  callBegins(s);
  marked("B");
  await settle();
  assert.equal(s.proof.runs[0].print, null);
  callOver(s, ran("node fix.js"));
  await end(s);
  assert.equal(verdictOf(s.result), "stale");
  // Two calls side by side, and an agent that tells of no beginnings: nobody looks.
  await begin(s);
  callBegins(s), callBegins(s), callOver(s, good());
  await begin(s);
  callOver(s, good());
  assert.equal(marks(), 2);
});

test("a beginning nobody saw in time is said to be one", async () => {
  const s = State.touch("one", "/w", "w");
  let taken;
  says.turnBegins = () => new Promise((resolve) => { taken = resolve; });
  s.over = false;
  turnBegins(s);
  await settle();
  callOver(s, ran("make"));
  taken(true);
  await settle();
  assert.equal(s.proof.start, "late");
  await end(s);
  const card = buildResultCard(String);
  card.sync(s);
  assert.deepEqual(texts(card.el, "res-note-text"), ["The first changes may be missing"]);

  // Its first call was on its way before anybody was asked to look.
  says.turnBegins = true;
  await begin(s, true);
  assert.equal(s.proof.start, "late");
  // Outside a repository there is nothing to take, and nothing is claimed.
  says.turnBegins = false;
  await begin(s);
  assert.equal(s.proof.start, "none");
  says.turnEnds = turned({ root: "", files: [], print: null, why: "none" });
  await end(s);
  assert.equal(card.sync(s), false, "nothing to show");
});

test("what an agent doesn't tell is not taken for good", async () => {
  const s = State.touch("codex", "/w", "Codex · w");
  s.agent = "Codex";
  await begin(s);
  callOver(s, ran("npm test"));
  await end(s);
  assert.equal(verdictOf(s.result), "said");
  await begin(s);
  callOver(s, ran("npm test", { counts: { passed: 3, failed: 0, skipped: 0 } }));
  await end(s);
  assert.equal(verdictOf(s.result), "partly", "its runner's own numbers tell");
  // One that has told of a failure once would tell again.
  s.agent = "Grok";
  await begin(s);
  callOver(s, ran("ls /nowhere", { failed: true }));
  callOver(s, ran("npm test"));
  await end(s);
  assert.equal(s.result.proof.runs[0].outcome, "passed");
});

test("the user's check: chosen once, run at a press, and worth as much as the content it ran on", async () => {
  const s = State.touch("one", "/w", "w");
  await begin(s);
  await end(s);
  const card = buildResultCard((ms) => `${ms} ms`);
  card.sync(s);
  await settle();
  card.sync(s);
  const [run] = card.el.byClass("res-run");
  run.getBoundingClientRect = () => ({ left: 1, top: 2, width: 90, height: 32 });
  assert.equal(run.textContent, "Choose a test");
  fire(run, "click");
  const [offer] = card.el.byClass("res-chip");
  assert.equal(offer.textContent, "npm test");
  says.checkAdd = { checks: [check], offers: [] };
  says.checksOf = says.checkAdd;
  fire(offer, "click");
  await settle();
  card.sync(s);
  assert.deepEqual(asked.find(([name]) => name === "checkAdd"), ["checkAdd", "/w", "npm test"]);
  assert.equal(asked.some(([name]) => name === "checkRun"), false, "choosing one doesn't run it");
  assert.equal(run.textContent, "Check");

  let done;
  says.checkRun = () => new Promise((resolve) => { done = resolve; });
  fire(run, "click");
  await settle();
  card.sync(s);
  const [, session, ids, anchor] = asked.find(([name]) => name === "checkRun");
  assert.deepEqual([session, ids, anchor], ["one", ["1"], { x: 1, y: 2, w: 90, h: 32 }]);
  assert.deepEqual([card.el.dataset.verdict, run.textContent], ["waiting", "Stop"]);
  fire(run, "click");
  assert.deepEqual(asked.at(-1), ["checkStop", "one"]);
  done([result]);
  await settle();
  card.sync(s);
  assert.deepEqual([card.el.dataset.verdict, texts(card.el, "res-why")], ["verified", ["npm test: 14 passed"]]);

  // Somebody writes something, and takes it back.
  says.turnNow = { same: false, files: 1, print: "B" };
  await lookAgain(s);
  card.sync(s);
  assert.deepEqual([card.el.dataset.verdict, texts(card.el, "res-why")], ["stale", ["npm test: 14 passed · a file changed since"]]);
  says.turnNow = { same: true, files: 0, print: "A" };
  await lookAgain(s);
  card.sync(s);
  assert.equal(card.el.dataset.verdict, "verified");

  // Refused, it says why, and what was known stays known.
  for (const [word, said] of [["terminal_only", /run it in the terminal/], ["orders", /orders/], ["input_not_physical", /couldn't be verified/]]) {
    says.checkRun = new Error(word);
    fire(run, "click");
    await settle();
    card.sync(s);
    assert.match(texts(card.el, "res-refused")[0], said);
    assert.equal(card.el.dataset.verdict, "verified");
  }
  says.checkRun = [{ ...result, outcome: "failed", counts: [13, 1, 0], said: "not ok 3" }];
  fire(run, "click");
  await settle();
  card.sync(s);
  assert.deepEqual([card.el.dataset.verdict, texts(card.el, "res-output")], ["failed", ["not ok 3"]]);
});

test("a file goes back and comes again, and one that was written since stays", async () => {
  const s = State.touch("one", "/w", "w");
  says.turnEnds = turned({ files: [file("a.ts"), file("b.ts"), file("big.bin", { back: false, binary: true })] });
  await begin(s);
  await end(s);
  const card = buildResultCard(String);
  card.sync(s);
  const button = (label) => [...card.el.byClass("change-open")].find((one) => one.getAttribute("aria-label") === label);
  assert.equal(button("Restore: big.bin"), undefined);
  says.turnRestore = (_, files) => ({ done: files, left: [] });
  fire(button("Restore: a.ts"), "click");
  await settle();
  card.sync(s);
  assert.deepEqual(asked.find(([name]) => name === "turnRestore"), ["turnRestore", "one", ["a.ts"], false]);
  assert.deepEqual([...s.result.given], ["a.ts"]);
  fire(button("Apply again: a.ts"), "click");
  await settle();
  card.sync(s);
  assert.deepEqual(asked.filter(([name]) => name === "turnRestore").at(-1), ["turnRestore", "one", ["a.ts"], true]);
  assert.equal(s.result.given.size, 0);
  // All of them only at the second press.
  const all = () => card.el.byClass("res-all")[0];
  says.turnRestore = { done: ["a.ts"], left: ["b.ts"] };
  const before = asked.filter(([name]) => name === "turnRestore").length;
  fire(all(), "click");
  assert.equal(all().textContent, "Undo all of them?");
  assert.equal(asked.filter(([name]) => name === "turnRestore").length, before);
  fire(all(), "click");
  await settle();
  card.sync(s);
  assert.deepEqual(asked.filter(([name]) => name === "turnRestore").at(-1), ["turnRestore", "one", ["a.ts", "b.ts"], false]);
  assert.match(texts(card.el, "res-refused")[0], /b\.ts/);
});

test("the phone hears how a turn ended when its user has asked for that, and of no command or file", async () => {
  const lines = [];
  IslandBridge.phoneDone = async (line) => void lines.push(line);
  const go = async () => {
    const s = State.touch("one", "/home/ada/shop-web/.nobi/worktrees/tabs", "Fix the webhook for ACME");
    await begin(s);
    callOver(s, ran("npm test -- src/secret.ts", { counts: { passed: 14, failed: 0, skipped: 2 } }));
    await end(s);
  };
  const before = State.settings;
  await go();
  State.settings = { ...before, phoneApprovals: false, phoneDone: true };
  await go();
  assert.deepEqual(lines, [], "nobody has asked for it, or no phone is connected");
  State.settings = { ...before, phoneApprovals: true, phoneDone: true };
  await go();
  State.settings = before;
  assert.deepEqual(lines, ["✓ shop-web: Partly verified · 14 passed, 2 skipped · 1 file"]);
});

test("a part is one by git's count, whatever stands in its lines", async () => {
  const s = State.touch("one", "/w", "w");
  // Each of these ends a line for a pattern, and none does for git.
  const diff = "@@ -1 +1 @@\n-a\n+b\r@@ x\u2028@@ y\n@@ -9 +9 @@\n-d\n+e";
  says.turnEnds = turned({ files: [file("src/a.ts", { diff })] });
  await begin(s);
  await end(s);
  const card = buildResultCard(String);
  card.sync(s);
  fire(card.el.byClass("change-row")[0], "click");
  card.sync(s);
  assert.equal(card.el.byClass("res-part").length, 2);
});

test("one part of a file goes back by itself, and the whole file still can", async () => {
  const s = State.touch("one", "/w", "w");
  const diff = "@@ -1,2 +1,2 @@\n-a\n+b\n c\n@@ -9 +9 @@ f\n-d\n+e";
  says.turnEnds = turned({ files: [file("src/a.ts", { diff }), file("src/one.ts"), file("src/cut.ts", { diff, cut: true }), file("src/born.ts", { diff, created: true })] });
  const asked = [];
  let is = true;
  IslandBridge.turnRestorePart = async (...all) => (asked.push(all), is);
  await begin(s);
  await end(s);
  const card = buildResultCard(String);
  card.sync(s);
  const open = (name) => (fire(card.el.byClass("change-row").find((row) => row.textContent.startsWith(name)), "click"), card.sync(s));
  for (const name of ["src/a.ts", "src/one.ts", "src/cut.ts", "src/born.ts"]) open(name);
  const parts = () => card.el.byClass("res-part");
  assert.equal(parts().length, 2, "only of a file with more than one, all of which is seen");
  const press = async (n) => {
    fire(parts()[n].byClass("change-open")[0], "click");
    await settle();
    card.sync(s);
  };
  await press(1);
  assert.deepEqual(asked, [["one", "src/a.ts", 1, false]]);
  assert.deepEqual(parts().map((part) => part.classList.contains("is-given")), [false, true]);
  await press(1);
  assert.deepEqual([asked.at(-1), [...s.result.parts]], [["one", "src/a.ts", 1, true], []], "and comes again");
  is = false;
  await press(0);
  assert.equal(s.result.parts.size, 0, "somebody has written to it since");
  is = true;
  await press(0);
  says.turnRestore = { done: ["src/a.ts"], left: [] };
  await giveBack(s, ["src/a.ts"], false);
  assert.deepEqual([s.result.parts.size, s.result.given.has("src/a.ts")], [0, true]);
});

test("another work tree that stands against this one is named, with the files", async () => {
  const s = State.touch("one", "/w", "w");
  says.treeClashes = { others: [{ root: "/w-fix", branch: "fix-login", base: "abc", files: ["src/a.ts", "b.ts"], both: [], changed: 2 }, { root: "/w-x", branch: "x", base: "abc", files: [], both: ["src/a.ts"], changed: 1 }], more: 0, why: null };
  await begin(s);
  await end(s);
  await lookAgain(s);
  const card = buildResultCard(String);
  card.sync(s);
  assert.deepEqual([texts(card.el, "res-note-text"), texts(card.el, "review-file")], [["Clashes with fix-login"], ["a.ts +1"]]);
});

test("agents with the same task stand side by side, and what one doesn't tell is left open", async () => {
  const { began } = await import("../src/island/races.ts");
  const home = "/src/shop";
  const at = (tree) => `${home}/.nobi/worktrees/${tree}`;
  began({ at: 1, home, runs: [{ agent: "claude", name: "Claude Code", tree: "a" }, { agent: "codex", name: "Codex", tree: "b" }, { agent: "gemini", name: "Gemini CLI", tree: "c" }] });
  const one = State.touch("one", at("a"), "shop");
  const two = State.touch("two", at("b"), "shop");
  two.agent = "Codex";
  says.turnEnds = turned({ root: at("a"), files: [file("package.json", { diff: '@@\n+    "left-pad": "^1.0.0",' }), file("src/a.ts")] });
  await begin(one);
  callOver(one, ran("npm test", { counts: { passed: 14, failed: 0, skipped: 0 } }));
  await end(one);
  one.result.costFrom = 1;
  one.usage = { model: "x", context: 1, costUsd: 1.25, at: 1 };
  await begin(two);
  const went = [];
  const card = buildResultCard((ms) => `${ms > 1e6 ? "long" : "short"}`, () => {}, (id) => went.push(id));
  card.sync(one);
  const rows = () => card.el.byClass("race-row").map((row) => row.textContent);
  assert.deepEqual(texts(card.el, "race-verdict"), ["Partly verified", "At work", "Not begun yet"]);
  assert.match(rows()[0], /^Claude CodePartly verified2 files\+6\u22122Check: \u2013Its own tests: 14 passed1 package · short · \u2248 \$0\.25$/);
  // The other one is done, and says less.
  says.turnEnds = turned({ root: at("b") });
  two.proof.untold = true;
  await end(two);
  card.sync(one);
  assert.match(rows()[1], /^CodexThe agent says it's done1 file\+3\u22121Check: \u2013Its own tests: \u2013short$/);
  fire(card.el.byClass("race-row")[1], "click");
  assert.deepEqual(went, ["two"]);
  assert.equal(rows().some((row) => /best|winner/i.test(row)), false);

  // Its work comes into the project, and goes out of it again.
  const brings = () => [...card.el.byClass("res-fold")].find((b) => /project/.test(b.textContent));
  assert.equal(brings().textContent, "Bring into the project");
  says.treeBring = { done: ["src/a.ts"], left: ["package.json"] };
  fire(brings(), "click");
  await settle();
  card.sync(one);
  assert.deepEqual(asked.filter(([name]) => name === "treeBring").at(-1), ["treeBring", at("a"), false]);
  assert.match(texts(card.el, "res-refused")[0], /One file is in the project now.*package\.json/);
  assert.equal(brings().textContent, "Take out of the project");
});

test("the click guard listens only while a check's button is there", () => {
  const s = State.touch("one", "/w", "w");
  s.over = true;
  const card = { goal: "", agent: "", model: "", ms: 1, proof: s.proof, turned: turned(), now: null, checks: { checks: [check], offers: [] }, ran: [], running: null, costFrom: null, given: new Set(), brought: false, clashes: null, wary: false };
  const told = () => asked.filter(([name]) => name === "checksWait").map(([, on]) => on);
  [State.mode, State.view, State.detailId] = ["expanded", "session", "one"];
  checksWait();
  assert.deepEqual(told(), [], "nothing to check yet");
  s.result = card;
  checksWait();
  checksWait();
  assert.deepEqual(told(), [true]);
  s.result = { ...card, running: { id: "1", line: "npm test", at: 1 } };
  checksWait();
  assert.deepEqual(told(), [true], "the press that started it still has to be looked at");
  State.view = "overview";
  checksWait();
  assert.deepEqual(told().at(-1), false);
});

test("numbers are told the bad ones first, and none are none", () => {
  assert.equal(countsText({ passed: 11, failed: 3, skipped: 2 }), "3 failed, 11 passed, 2 skipped");
  assert.equal(countsText({ passed: 0, failed: 0, skipped: 0 }), "no test ran");
});
