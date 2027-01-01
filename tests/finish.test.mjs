// From a finished turn to a tidy desk: what is next, and what the texts say for a start (src/core/finish.ts).

import assert from "node:assert/strict";
import test from "node:test";

const { trackOf, isTicked, messageFor, pullFor, named } = await import("../src/core/finish.ts");

const commit = { title: "Fix the cart", text: "" };
const stand = (over = {}) => ({
  root: "/w", branch: "fix/cart", main: "main", propose: "", head: "a", changes: 0, mine: 0, secrets: 0, ahead: 0, commits: [], remote: "github.com/ada/shop",
  pushed: false, underway: false, merged: false, tree: "", running: false, pull: null, ...over,
});
const pull = (over = {}) => ({ number: 12, title: "Fix", state: "open", draft: true, base: "main", checks: [], ...over });
const check = (is) => ({ name: is, is });
const marks = (...args) => trackOf(...args).map(({ step, mark }) => `${step} ${mark}`).join(", ");

test("one thing is next, and what is done has its mark", () => {
  for (const [name, its, worked, track] of [
    ["no repository", null, true, ""],
    ["nothing was done", stand(), true, ""],
    ["somebody else's changes are none of the session's", stand({ changes: 3 }), true, ""],
    ["a merge is on its way", stand({ mine: 2, underway: true }), true, ""],
    ["it has changed files", stand({ mine: 2, changes: 3 }), true, "commit next, pull later, checks later, tidy later"],
    ["and committed some before", stand({ mine: 1, ahead: 1, commits: [commit] }), true, "commit next, pull open, checks later, tidy later"],
    ["they are committed", stand({ ahead: 1, commits: [commit] }), true, "commit done, pull next, checks later, tidy later"],
    ["on everybody's branch, for a server that has nothing", stand({ branch: "main", ahead: 3 }), true, "commit done, pull next, checks later, tidy later"],
    ["they are on the server", stand({ commits: [commit], pushed: true }), true, "commit done, pull next, checks later, tidy later"],
    ["on the server before this session came", stand({ commits: [commit], pushed: true }), false, ""],
    ["not on the server, whoever made them", stand({ ahead: 1, commits: [commit] }), false, "commit done, pull next, checks later, tidy later"],
    ["a pull request without checks", stand({ commits: [commit], pushed: true, pull: pull() }), false, "commit done, pull done, checks later, tidy later"],
    ["its checks run", stand({ commits: [commit], pushed: true, pull: pull({ checks: [check("failed"), check("running")] }) }), false, "commit done, pull done, checks runs, tidy later"],
    ["one has failed", stand({ commits: [commit], pushed: true, pull: pull({ checks: [check("failed"), check("passed")] }) }), false, "commit done, pull done, checks failed, tidy later"],
    ["all is well", stand({ commits: [commit], pushed: true, pull: pull({ checks: [check("passed"), check("skipped")] }) }), false, "commit done, pull done, checks done, tidy later"],
    ["another commit goes there", stand({ ahead: 1, commits: [commit], pull: pull() }), false, "commit done, pull next, checks later, tidy later"],
    ["it was closed", stand({ commits: [commit], pushed: true, pull: pull({ state: "closed" }) }), true, "commit done, pull next, checks later, tidy later"],
    ["it is merged", stand({ merged: true, pull: pull({ state: "merged", checks: [check("passed")] }) }), false, "commit done, pull done, checks done, tidy next"],
    ["by git's word alone", stand({ merged: true, pushed: true }), false, "commit done, pull done, tidy next"],
    ["only a secret is left out", stand({ mine: 1, secrets: 1, ahead: 1, commits: [commit] }), true, "commit open, pull next, checks later, tidy later"],
    ["it has made nothing but a secret", stand({ mine: 1, secrets: 1 }), true, "commit open, pull later, checks later, tidy later"],
    ["and the agent goes on", stand({ merged: true, mine: 1 }), true, "commit next, pull done, tidy open"],
    ["in somebody else's worktree", stand({ merged: true, tree: "other" }), false, "commit done, pull done"],
    ["without a server there is only the commit", stand({ mine: 1, remote: "" }), true, "commit next"],
    ["and then nothing", stand({ remote: "", commits: [commit] }), true, ""],
  ]) {
    assert.equal(marks(its, worked), track, name);
    assert.ok(trackOf(its, worked).filter(({ mark }) => mark === "next").length <= 1, name);
  }
});

test("only the session's own is ticked, and nothing with a key in it", () => {
  const file = (over) => ({ mine: true, before: false, secret: false, repo: false, created: false, ...over });
  assert.equal(isTicked(file()), true);
  assert.equal(isTicked(file({ before: true })), true);
  assert.equal(isTicked(file({ mine: false })), false);
  assert.equal(isTicked(file({ secret: true })), false);
  assert.equal(isTicked(file({ repo: true })), true, "a submodule that is known moves on");
  assert.equal(isTicked(file({ repo: true, created: true })), false, "one that got in there doesn't");
});

test("a message says what was asked for, then what the agent said first", () => {
  const said = "The cart counted each item twice. I fixed that and added a test.";
  for (const [prompt, told, wary, message] of [
    ["fix the cart total, please.", said, false, `Fix the cart total, please\n\n${said}`],
    ["- [ ] **fix** the `cart` total. Then run the tests!\nand more", "", false, "Fix the cart total"],
    ["/fix the login page on a phone", "", false, "The login page on a phone"],
    ["devam et", said, false, "The cart counted each item twice"],
    ["devam et", "", false, "Devam et"],
    ["devam et", said, true, "Devam et"],
    ["fix the cart total", said, true, "Fix the cart total"],
    ["ilk sayfayı düzelt", "", false, "İlk sayfayı düzelt"],
    ["implement the login page", "", false, "Implement the login page"],
    ["ログイン画面の不具合を直してください。テストも。", "", false, "ログイン画面の不具合を直してください"],
    ["", "", false, ""],
  ]) assert.equal(messageFor(prompt, told, wary), message, prompt);
  const long = messageFor(`please make ${"a very long wish ".repeat(20)}come true`, "x ".repeat(900), false);
  const [subject, empty, body, ...more] = long.split("\n");
  assert.ok(Array.from(subject).length <= 72 && subject.endsWith("…") && !/\s…$/.test(subject), subject);
  assert.ok(empty === "" && Array.from(body).length <= 320 && !more.length);
  // As far as it speaks of what it did, and not of what it could do next.
  const offers = "The settings have tabs now. The one that was open last is remembered, in src/settings/tabs/index.ts. The arrow keys move between them, and every test passes. Next I could move the search box.";
  assert.equal(messageFor("split the settings into tabs", offers, false).split("\n\n")[1], "The settings have tabs now. The one that was open last is remembered, in src/settings/tabs/index.ts. The arrow keys move between them, and every test passes.");
});

test("a pull request is called after its first commit, and lists them all", () => {
  const two = { title: "Test it", text: "why" };
  assert.deepEqual(pullFor([two]), two);
  assert.deepEqual(pullFor([commit, two]), { title: "Fix the cart", text: "- Fix the cart\n- Test it" });
  assert.deepEqual(pullFor([]), { title: "", text: "" });
  assert.deepEqual(named(["a/b.ts", "c.ts", "d/e/f.ts"], 2), { names: ["b.ts", "c.ts"], more: 1 });
});
