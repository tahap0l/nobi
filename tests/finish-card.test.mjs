// The way from a finished turn to a tidy desk, on a session's page: what Rust is asked and when, what a press hands over,
// and that nothing goes out without one (src/island/finish.ts, src/ui/finish*.ts).

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const { fire } = await import("./fake-dom.mjs");
globalThis.HTMLElement ??= class {};
globalThis.window ??= globalThis;
Object.getPrototypeOf(document.createElement("div")).getBoundingClientRect = () => ({ left: 10, top: 20, width: 90, height: 32 });
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { Focus } = await import("../src/core/focus.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { finishWaits, lookNow, sessionOf } = await import("../src/island/finish.ts");
const { checksOver } = await import("../src/island/hooks.ts");
const { buildFinish } = await import("../src/ui/finish.ts");

await setLang("en");
const ANCHOR = { x: 10, y: 20, w: 90, h: 32 };
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
// Time goes by when a test says so.
const real = performance.now.bind(performance);
let ahead = 0;
performance.now = () => real() + ahead;
const later = (ms) => void (ahead += ms);

const row = (file, over = {}) => ({ file, created: false, gone: false, added: 3, removed: 1, binary: false, diff: "@@ -1 +1 @@\n-a\n+b", cut: false, back: true, mine: true, before: false, secret: false, repo: false, ...over });
const standing = (over = {}) => ({
  root: "/w", branch: "main", main: "main", propose: "nobi/fix-cart", head: "a1", changes: 3, mine: 2, secrets: 0, ahead: 0, commits: [], remote: "github.com/ada/shop",
  pushed: false, underway: false, merged: false, tree: "", running: false, pull: null, ...over,
});
const made = { title: "Fix the cart", text: "why" };
const committed = (over = {}) => standing({ branch: "fix/cart", propose: "", mine: 0, changes: 1, ahead: 1, commits: [made], head: "b2", ...over });
const pull = (over = {}) => ({ number: 12, title: "Fix the cart", state: "open", draft: true, base: "main", checks: [], ...over });
const sorry = (why, over = {}) => ({ why, said: "", names: [], changed: [], ...over });

let asked;
let says;
let copied;
let s;
let card;
const calls = (name) => asked.filter(([one]) => one === name).map(([, ...args]) => args);

beforeEach(async () => {
  asked = [];
  copied = [];
  says = {
    finishLook: standing(), finishFiles: { id: "p1", files: [row("src/a.ts"), row(".env", { secret: true, created: true }), row("users.txt", { mine: false })], moreMine: 0, moreOthers: 0, looked: true, missed: 0, way: { go: "typed", what: ["pre-commit"], changed: [] } },
    finishClose: null, finishWaits: null, finishCommit: { commit: "b2c3d4e", files: 1 }, finishWords: "Fix it\n\nProperly", finishLine: "git commit …",
    finishTarget: { gh: "ready", repo: "github.com/ada/shop", base: "main", page: true, pull: null }, finishPush: undefined, finishOpen: pull(), finishPull: pull(), finishPage: true,
    finishAddress: "https://github.com/ada/shop/actions/runs/1", finishForget: null, finishTidy: "main", finishStop: null, sessionTell: null, worktreeOf: null,
  };
  for (const name of Object.keys(says)) {
    IslandBridge[name] = async (...args) => {
      asked.push([name, ...args]);
      const said = says[name];
      if (said?.why) throw said;
      return typeof said === "function" ? said(...args) : said;
    };
  }
  Bridge.log = async () => {};
  Bridge.mindWho = async () => null;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: async (text) => void copied.push(text) } } });
  State.sessions = [];
  State.approvals = [];
  State.paused = false;
  State.quiet = null;
  s = State.touch("one", "/w/src", "w");
  Object.assign(s, { over: true, prompt: "fix the cart total", draft: "", hears: true, parents: [{ pid: 1 }], changes: [{ file: "src/a.ts" }] });
  State.setState(s, "finished");
  [State.mode, State.view, State.detailId] = ["expanded", "session", "one"];
  card = buildFinish({ focusSession: (id) => asked.push(["focusSession", id]), says: (...args) => asked.push(["says", ...args]) });
  later(60_000);
});

/** Draws it, lets Rust answer, and draws it again. */
const draw = async () => {
  card.sync(s);
  await settle();
  card.sync(s);
};
const station = (name) => card.el.byClass("fin-step").find((one) => one.dataset.key === name);
const track = () => card.el.byClass("fin-step").map((one) => `${one.dataset.key} ${one.className.split(" ").pop()}`).join(", ");
const shown = (el) => { for (let at = el; at && at !== card.el; at = at.parentNode) if (at.hidden) return false; return true; };
const button = (text) => card.el.byTag("button").find((one) => one.textContent === text && shown(one));
const press = async (one) => {
  assert.ok(one && !one.disabled, "there is no such button");
  fire(one, "click");
  await draw();
};
const open = async (name) => {
  await draw();
  await press(station(name));
};
const field = (cls) => card.el.byClass(cls).find(shown);
const write = (el, text) => {
  el.value = text;
  fire(el, "input");
};
const word = () => card.el.byClass("res-refused").find(shown)?.textContent ?? "";

test("it is looked at once the turn is over, and only while the page is open", async () => {
  s.over = false;
  await draw();
  assert.deepEqual([asked, card.el.hidden], [[], true], "its agent is at it");
  s.over = true;
  await draw();
  assert.deepEqual(asked, [["finishLook", "one", "/w/src", "fix the cart total", "claude"]]);
  assert.equal(track(), "commit is-next, pull is-later, checks is-later, tidy is-later");
  assert.ok(station("pull").disabled);
  await draw();
  assert.equal(calls("finishLook").length, 1, "not with every stroke");
  // Its agent has gone elsewhere since: the work lies where the turn was taken.
  s.result = { turned: { root: "/w" } };
  later(7_000);
  await draw();
  assert.deepEqual(calls("finishLook")[1].slice(0, 2), ["one", "/w"]);
  State.paused = true;
  later(60_000);
  await draw();
  assert.deepEqual([calls("finishLook").length, card.el.hidden], [2, true]);
  State.paused = false;
  says.finishLook = null;
  await draw();
  assert.ok(card.el.hidden, "no repository");
  assert.deepEqual(asked.filter(([name]) => name !== "finishLook"), [], "and nobody else is asked anything");
});

test("its page names the branch that the commit was made on", async () => {
  s.branch = "main";
  s.result = { turned: { root: "/w/.trees/other" } };
  says.finishLook = committed();
  await draw();
  assert.equal(s.branch, "main", "that is another folder's");
  s.root = "/w";
  s.result = { turned: { root: "/w" } };
  says.finishLook = committed({ head: "b3" });
  await draw();
  assert.equal(s.branch, "fix/cart");
  says.finishLook = committed({ branch: "", head: "b4" });
  later(7_000);
  await draw();
  assert.equal(s.branch, "fix/cart", "on none it is named as its agent has it");
});

test("a slow look is no reason to wait once the turn's files are known, and never for longer than a minute", async () => {
  // The first look came before the files were known, and took ten seconds: a hundred and fifty would have gone by.
  says.finishLook = () => (later(10_000), null);
  s.result = { turned: null };
  await draw();
  assert.ok(card.el.hidden);
  says.finishLook = () => (later(10_000), standing());
  await draw();
  assert.equal(calls("finishLook").length, 1, "nothing is new");
  s.result.turned = { root: "/w" };
  await draw();
  assert.deepEqual([calls("finishLook").length, card.el.hidden], [2, false]);
  later(59_000);
  await draw();
  assert.equal(calls("finishLook").length, 2);
  later(1_500);
  await draw();
  assert.equal(calls("finishLook").length, 3);
  // Another turn is another result.
  s.result = { turned: null };
  await draw();
  assert.equal(calls("finishLook").length, 4);
});

test("a press can only stand behind a button while the page shows one", async () => {
  State.mode = "compact";
  await draw();
  finishWaits();
  assert.deepEqual(calls("finishWaits"), []);
  [State.mode, State.view, State.detailId] = ["expanded", "session", "one"];
  finishWaits();
  finishWaits();
  assert.deepEqual(calls("finishWaits"), [[true]]);
  s.over = false;
  finishWaits();
  assert.deepEqual(calls("finishWaits"), [[true], [false]]);
  State.mode = "compact";
  finishWaits();
  assert.equal(calls("finishWaits").length, 2);
});

test("a commit has what stands there: the ticks, the branch and the words", async () => {
  await open("commit");
  assert.deepEqual(calls("finishFiles"), [["one", "/w/src"]]);
  const files = () => card.el.byClass("fin-files")[0];
  const names = () => files().byClass("change-row").map((one) => one.title ?? one.getAttribute("title"));
  assert.deepEqual(names(), [".env", "src/a.ts"], "the user's own are behind a press");
  assert.ok(files().textContent.includes("secret") && files().textContent.includes("1 other change"));
  assert.ok(button("Commit (1)"), "the key file isn't ticked");
  assert.equal(field("fin-branch").value, "nobi/fix-cart");
  assert.equal(field("fin-text").value, "Fix the cart total");
  assert.ok(card.el.textContent.includes("pre-commit"), "what runs with it is named");

  write(field("fin-text"), "  ");
  assert.ok(button("Commit (1)").disabled);
  write(field("fin-text"), "Count once");
  write(field("fin-branch"), "fix/once ");
  await press(files().byClass("res-fold").find((one) => one.dataset.key === "others"));
  const tick = (name) => files().byClass("check").find((one) => one.dataset.key === `tick ${name}`);
  tick("users.txt").checked = true;
  fire(tick("users.txt"), "change");
  await draw();

  let done;
  says.finishCommit = () => new Promise((resolve) => (done = resolve));
  await press(button("Commit (2)"));
  const sent = ["one", { id: "p1", files: ["src/a.ts", "users.txt"], moreMine: false, moreOthers: false }, "fix/once", "Count once", ANCHOR];
  assert.deepEqual(calls("finishCommit"), [sent]);
  assert.equal(station("commit").className.split(" ").pop(), "is-runs");
  fire(button("Commit (2)") ?? button("Commit (1)"), "click");
  await settle();
  assert.equal(calls("finishCommit").length, 1, "one press, one commit");
  assert.equal(button("Stop"), undefined, "what is done in a moment has no such button");
  later(2_000);
  await draw();
  await press(button("Stop"));
  assert.deepEqual(calls("finishStop"), [["/w/src"]]);

  says.finishLook = committed();
  done({ commit: "b2c3d4e", files: 2 });
  await draw();
  assert.equal(track(), "commit is-done, pull is-next, checks is-later, tidy is-later");
  assert.ok(s.steps.some((step) => step.text === "✓ Committed · b2c3d4e · 2 files"));
  assert.deepEqual(calls("says"), [], "it stands on the page");
  assert.deepEqual([button("Commit (2)"), calls("finishClose")], [undefined, [["one"]]], "its part is put away, and so is what it showed");
});

test("whoever has left the page meanwhile is told how it came out", async () => {
  await open("commit");
  State.mode = "compact";
  await press(button("Commit (1)"));
  later(1_000);
  says.finishCommit = sorry("hook", { said: "1 problem" });
  await open("commit");
  await press(button("Commit (1)"));
  assert.deepEqual(calls("says"), [[`✓ ${s.name} · Committed`, "ok"], [`✗ ${s.name} · A hook said no`, "error"]]);
});

test("on everybody's branch it stays only where the user says so", async () => {
  await open("commit");
  await press(button("main"));
  await press(button("Commit (1)"));
  assert.deepEqual(calls("finishCommit")[0].slice(2, 4), [null, "Fix the cart total"]);
});

test("what comes of a refusal: a sentence, the hook's own words, and the files anew", async () => {
  says.finishCommit = sorry("hook", { said: "1 problem\n", names: [] });
  await open("commit");
  write(field("fin-text"), "Mine");
  await press(button("Commit (1)"));
  await draw();
  assert.equal(word(), "A hook said no");
  assert.equal(card.el.byClass("res-output").find(shown).textContent, "1 problem");
  assert.equal(calls("finishFiles").length, 2, "they are looked at again");
  assert.equal(field("fin-text").value, "Mine", "and nobody has to write it twice");
  // The next button may stand where this one was.
  fire(button("Commit (1)"), "click");
  await settle();
  assert.equal(calls("finishCommit").length, 1);
  later(1_000);
  says.finishCommit = sorry("nobody_knows");
  await press(button("Commit (1)"));
  assert.equal(word(), "It didn't work");
});

test("a file that is taken back while they are shown has them looked at again", async () => {
  s.result = { turned: { root: "/w" }, given: new Set(), parts: new Map() };
  await open("commit");
  await draw();
  assert.equal(calls("finishFiles").length, 1);
  s.result.given.add("src/a.ts");
  await draw();
  s.result.parts.set("src/b.ts", new Set([0]));
  await draw();
  await draw();
  assert.equal(calls("finishFiles").length, 3);
});

test("what may be the agent's doing isn't run from here: the user's terminal, or a message they send", async () => {
  says.finishFiles = { ...says.finishFiles, way: { go: "no", what: ["pre-commit"], changed: [".husky/pre-commit", "package.json"] } };
  await open("commit");
  assert.equal(word(), "What git would run may have been changed · pre-commit, package.json");
  assert.equal(button("Commit (1)"), undefined);
  await press(button("In the terminal"));
  assert.deepEqual(calls("finishLine"), [["/w/src", "/w/src", ["src/a.ts"], "nobi/fix-cart", "Fix the cart total"]]);
  assert.deepEqual([copied, calls("focusSession"), word()], [["git commit …"], [["one"]], "Copied"]);
  await press(button("Have the agent do it"));
  assert.equal(s.draft, "Commit these files on the branch nobi/fix-cart: src/a.ts\n\nMessage:\nFix the cart total");
  assert.deepEqual([calls("sessionTell"), calls("finishCommit")], [[], []], "nothing is sent, nothing is run");
  // One nobody can write to.
  Object.assign(s, { hears: false, parents: [] });
  await draw();
  assert.equal(button("Have the agent do it"), undefined);
});

test("somebody else writes the message only when they are asked", async () => {
  await open("commit");
  assert.equal(button("Write it for me"), undefined, "nobody has a yes");
  Bridge.mindWho = async () => ({ who: "claude", name: "Claude Code", agreed: true, stays: "" });
  await press(station("commit"));
  await press(station("commit"));
  assert.deepEqual(calls("finishWords"), []);
  await press(button("Write it for me"));
  await draw();
  const ticked = { id: "p1", files: ["src/a.ts"], moreMine: false, moreOthers: false };
  assert.deepEqual(calls("finishWords"), [["one", ticked, false]], "without the changes themselves");
  assert.equal(field("fin-text").value, "Fix it\n\nProperly");
  IslandBridge.finishWords = async () => { throw { text: "Claude Code isn't signed in.", help: "" }; };
  await press(button("Write it for me"));
  await draw();
  assert.equal(word(), "Claude Code isn't signed in.");
});

test("two presses: one sends the branch, the other opens the pull request as it reads", async () => {
  says.finishLook = committed();
  await open("pull");
  await draw();
  assert.deepEqual(calls("finishTarget"), [["/w/src"]]);
  assert.ok(card.el.textContent.includes("fix/cart") && card.el.textContent.includes("github.com/ada/shop · main"));
  assert.deepEqual([field("fin-title").value, field("fin-text").value], ["Fix the cart", "why"]);
  assert.ok(button("Open the PR").disabled, "first it has to be there");
  assert.deepEqual([calls("finishPush"), calls("finishOpen")], [[], []]);
  says.finishLook = committed({ ahead: 0, pushed: true });
  await press(button("Push"));
  assert.deepEqual(calls("finishPush"), [["one", "/w/src", "b2", null, ANCHOR]]);
  assert.deepEqual([calls("finishOpen"), button("Push")], [[], undefined]);
  write(field("fin-title"), "Count once");
  later(1_000);
  says.finishOpen = () => {
    says.finishPull = pull({ title: "Count once" });
    says.finishLook = committed({ ahead: 0, pushed: true, pull: says.finishPull });
    return says.finishPull;
  };
  await press(button("Open the PR"));
  assert.deepEqual(calls("finishOpen"), [["/w/src", "b2", { repo: "github.com/ada/shop", base: "main", title: "Count once", text: "why", draft: true }, ANCHOR]]);
  await draw();
  assert.equal(track(), "commit is-done, pull is-done, checks is-later, tidy is-later");
  assert.ok(card.el.textContent.includes("#12 Count once"));
  assert.ok(card.el.byClass("fin-foot").every((foot) => !shown(foot)), "no row without a button");
  await press(button("Open its page"));
  assert.deepEqual(calls("finishPage"), [["/w/src", "pull"]]);
  // Its server is asked now and then, not with every look.
  const before = calls("finishPull").length;
  for (let n = 0; n < 5; n++) { later(5_000); await draw(); }
  assert.ok(calls("finishPull").length - before <= 2, String(calls("finishPull").length));
});

test("without gh the browser does it, and a commit on everybody's branch goes on one of its own", async () => {
  says.finishLook = standing({ mine: 0, ahead: 1, commits: [made], head: "b2" });
  says.finishTarget = { gh: "out", repo: "github.com/ada/shop", base: "main", page: true, pull: null };
  await open("pull");
  await draw();
  assert.ok(card.el.textContent.includes("Nobody is signed in to gh"));
  assert.deepEqual([button("Open the PR"), field("fin-title"), button("Open in the browser").disabled], [undefined, undefined, true]);
  write(field("fin-branch"), "fix/once");
  says.finishLook = committed({ branch: "fix/once", ahead: 0, pushed: true });
  await press(button("Push"));
  assert.deepEqual(calls("finishPush"), [["one", "/w/src", "b2", "fix/once", ANCHOR]]);
  await press(button("Open in the browser"));
  assert.deepEqual(calls("finishPage"), [["/w/src", "compare"]]);
  // To a server that has nothing goes everybody's branch, and there is nothing to ask for.
  says.finishLook = standing({ mine: 0, ahead: 2, commits: [], head: "c3" });
  await lookNow(s);
  later(1_000);
  await draw();
  assert.deepEqual([field("fin-branch"), button("Open in the browser")], [undefined, undefined]);
  await press(button("Push"));
  assert.deepEqual(calls("finishPush")[1], ["one", "/w/src", "c3", null, ANCHOR]);
});

test("a push that is refused can be the user's or the agent's", async () => {
  says.finishLook = committed();
  says.finishPush = sorry("remote");
  await open("pull");
  await draw();
  assert.equal(button("In the terminal"), undefined);
  await press(button("Push"));
  assert.equal(word(), "The address it goes to has been changed");
  await press(button("Have the agent do it"));
  assert.equal(s.draft, "Push the branch fix/cart and open a draft pull request into main. Its title: Fix the cart");
  says.finishLine = null;
  later(1_000);
  await press(button("Push"));
  await press(button("In the terminal"));
  assert.deepEqual([calls("finishLine"), copied, word()], [[["/w/src", "/w/src", null, null, ""]], [], "That didn't work — try again."]);
});

test("a check that failed leads to its page, and to the agent as words nobody has sent", async () => {
  const checks = [{ name: "CI / test", is: "failed", url: "page" }, { name: "lint", is: "passed" }];
  says.finishLook = committed({ ahead: 0, pushed: true, pull: pull({ checks }) });
  says.finishPull = pull({ checks });
  await open("checks");
  assert.equal(track(), "commit is-done, pull is-done, checks is-failed, tidy is-later");
  assert.deepEqual(card.el.byClass("fin-check").map((one) => one.className), ["fin-check is-failed", "fin-check is-passed"]);
  assert.equal(card.el.byClass("fin-check")[1].byTag("button").length, 0, "one without a page has none");
  const [tell, page] = card.el.byClass("fin-check")[0].byTag("button");
  await press(page);
  assert.deepEqual(calls("finishPage"), [["/w/src", "check", "CI / test"]]);
  await press(tell);
  assert.deepEqual(calls("finishAddress"), [["/w/src", "CI / test"]]);
  assert.equal(s.draft, "PR #12: the check “CI / test” failed.\nhttps://github.com/ada/shop/actions/runs/1");
  assert.deepEqual(calls("sessionTell"), []);
});

test("once it is merged the folder goes back, and a worktree of Nobi's the way it always does", async () => {
  says.finishLook = committed({ ahead: 0, pushed: true, merged: true, pull: pull({ state: "merged" }) });
  await open("tidy");
  assert.ok(card.el.textContent.includes("fix/cart will be deleted") && !card.tidies);
  says.finishTidy = sorry("uncommitted", { names: ["src/a.ts"] });
  await press(button("Back to main"));
  assert.deepEqual([calls("finishTidy"), word()], [[["one", "/w/src", ANCHOR]], "Not in any commit: a.ts"]);
  later(1_000);
  says.finishTidy = () => {
    says.finishLook = standing({ mine: 0, changes: 0 });
    return "main";
  };
  await press(button("Back to main"));
  await draw();
  assert.ok(card.el.hidden, "there is nothing left to do");

  says.finishLook = committed({ ahead: 0, pushed: true, merged: true, tree: "nobi", pull: pull({ state: "merged" }) });
  says.worktreeOf = { path: "/w/.nobi/worktrees/fix", name: "fix", branch: "nobi/fix", agent: "claude", at: 1, leaves: false };
  IslandBridge.worktreeLook = async () => ({ files: 0, commits: 1 });
  await lookNow(s);
  later(1_000);
  await open("tidy");
  await draw();
  assert.ok(card.tidies && button("Remove worktree") && !button("Back to main"));
  await press(station("tidy"));
  assert.equal(button("Remove worktree"), undefined);
});

test("Escape puts the open part away, and in a field it is the field's", async () => {
  await open("commit");
  const event = { key: "Escape", target: { closest: () => ({}) }, left: true, preventDefault() { this.left = false; } };
  for (const listener of card.el.listeners.get("keydown")) listener(event);
  assert.ok(event.left && field("fin-text"));
  event.target = { closest: () => null };
  for (const listener of card.el.listeners.get("keydown")) listener(event);
  await draw();
  assert.ok(!event.left && !field("fin-text"));
});

test("another session's page begins with nothing open, and what was written comes back with its own", async () => {
  await open("commit");
  write(field("fin-text"), "Half a thou");
  const [one, two] = [s, State.touch("two", "/w", "w")];
  Object.assign(two, { over: true, prompt: "test the cart well", changes: [{ file: "b.ts" }] });
  State.setState(two, "finished");
  s = two;
  await draw();
  assert.equal(field("fin-text"), undefined);
  await open("commit");
  assert.equal(field("fin-text").value, "Test the cart well");
  s = one;
  await open("commit");
  assert.equal(field("fin-text").value, "Half a thou");
});

test("how the checks came out is said once, by the switches of a turn that is done", async () => {
  says.finishLook = committed({ ahead: 0, pushed: true, pull: pull() });
  await draw();
  const told = [];
  const island = { react: (e) => told.push(["react", e]), flash: (line, tone, _ms, _word, who) => told.push(["flash", line, tone, who]) };
  Bridge.notify = async (...args) => void told.push(["notify", ...args]);
  const over = { home: "/src/shop", branch: "fix/cart", number: 12, failed: 0, name: "" };
  State.mode = "compact";
  assert.equal(sessionOf(over), s);
  assert.equal(sessionOf({ ...over, number: 13 }), undefined);
  checksOver(island, over);
  const passed = "✓ shop: the checks of PR #12 passed";
  assert.deepEqual(told, [["react", "happy"], ["flash", passed, "ok", "one"], ["notify", "finished", passed, "fix/cart", false, false]]);
  told.length = 0;
  State.quiet = "dnd";
  checksOver(island, { ...over, failed: 2, name: "CI / test" });
  const failed = "✗ shop: PR #12, CI / test failed";
  assert.deepEqual(told, [["notify", "error", failed, "fix/cart", false, false]], "nothing comes up while it is quiet; Rust holds the rest back");
  told.length = 0;
  State.quiet = null;
  const hushes = Object.getOwnPropertyDescriptor(Focus, "hushes") ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Focus), "hushes");
  Object.defineProperty(Focus, "hushes", { configurable: true, get: () => true });
  checksOver(island, over);
  Object.defineProperty(Focus, "hushes", hushes);
  assert.deepEqual(told, [["react", "happy"]]);
});
