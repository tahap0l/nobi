// A script's or an agent's question on its card, what was said in rows under the sessions, and what the pill makes of
// both (src/ui/asked.ts, said-rows.ts, pill.ts).

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

globalThis.requestAnimationFrame = (now) => (now(), 0);
await import("./fake-window.mjs");
const { fire } = await import("./fake-dom.mjs");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { buildAsked } = await import("../src/ui/asked.ts");
const { buildPill, pillSays } = await import("../src/ui/pill.ts");
const { buildSaidRows } = await import("../src/ui/said-rows.ts");

let clock = 0;
mock.method(performance, "now", () => clock);
HTMLElement.prototype.focus = function () {
  document.activeElement = this;
};

const did = [];
const actions = Object.fromEntries(["answer", "putAway", "turnTo", "askLater", "goThere"].map((name) => [name, (...how) => did.push([name, ...how])]));
const said = (id, kind, more = {}) => ({
  id, kind, from: "deploy.sh", place: "shop-api", title: `#${id}`, body: "", at: Date.now(), until: Date.now() + 600_000, options: [], text: false, percent: 0,
  parents: [], ...more,
});

beforeEach(() => {
  setLang("en");
  did.length = 0;
  document.activeElement = null;
  [State.approvals, State.sessions, State.said, State.flash, State.askId, State.paused, State.outOfReach] = [[], [], [], null, null, false, null];
  State.askLater.clear();
  [State.mode, State.view, State.saidSeen] = ["expanded", "ask", 0];
});

/** The card with these questions waiting, a while after it came up. */
function card(...questions) {
  State.said = questions;
  const view = buildAsked(actions);
  view.sync();
  clock += 1_000;
  return view;
}
const answers = (view) => view.el.byClass("ask-answer");
const only = (el, name) => el.byClass(name)[0];

test("an answer is taken once, and none in the moment the card comes up", () => {
  State.said = [said(1, "ask")];
  const view = buildAsked(actions);
  view.sync();
  const [yes, no] = answers(view);
  assert.deepEqual([yes.textContent, no.textContent], ["Yes", "No"]);
  fire(no, "click");
  assert.deepEqual(did, [], "that press was meant for what stood there before");
  clock += 500;
  fire(no, "click");
  fire(yes, "click");
  assert.deepEqual(did, [["answer", 1, { yes: false }]]);
});

test("an answered card is a picture of its answer for a moment, takes no other, and the next one is drawn anew", () => {
  const view = card(said(1, "ask"), said(2, "ask", { options: ["Staging", "Production"] }));
  const [yes, no] = answers(view);
  fire(no, "click");
  assert.ok(view.leave("allow") > 0, "it stays a moment");
  assert.deepEqual([view.el.dataset.leaves, no.classList.contains("answer"), yes.classList.contains("answer")], ["allow", true, false]);
  State.said = State.said.filter((s) => s.id !== 1);
  view.sync();
  assert.deepEqual(answers(view), [yes, no], "nothing changes in a picture");
  clock += 1_000;
  fire(yes, "click");
  assert.deepEqual(did, [["answer", 1, { yes: false }]]);
  view.left();
  view.sync();
  assert.deepEqual([view.el.dataset.leaves, answers(view).map((a) => a.textContent)], [undefined, ["Staging", "Production"]]);
  assert.equal(answers(view).some((a) => a.classList.contains("answer")), false);
  // Put away, or gone: no answer is lit.
  assert.ok(view.leave("back") > 0);
  assert.equal(answers(view).some((a) => a.classList.contains("answer")), false);
});

test("the answer is told by its place, whatever stands in it", () => {
  const view = card(said(1, "ask", { options: ["Staging", "Staging", "\u202Enoitcudorp"] }));
  assert.deepEqual(answers(view).map((a) => a.textContent), ["Staging", "Staging", "⟦U+202E⟧noitcudorp"]);
  fire(answers(view)[1], "click");
  assert.deepEqual(did, [["answer", 1, { option: 1 }]]);
});

test("the words of a request's card are only quoted", () => {
  const view = card(said(1, "ask", { options: ["Allow", "deny", "Allow it"] }));
  assert.deepEqual(answers(view).map((a) => a.textContent), ["“Allow”", "“deny”", "Allow it"]);
  setLang("tr");
  const inTurkish = card(said(2, "ask", { options: ["İzin ver", "Allow", "Olur"] }));
  assert.deepEqual(answers(inTurkish).map((a) => a.textContent), ["“İzin ver”", "“Allow”", "Olur"]);
});

test("whoever asks is named, all they say is text, and nothing of a request is on the card", () => {
  const view = card(said(1, "ask", { from: "Claude Code", title: "<b>Allow</b> rm -rf ~?", body: "<img src=x onerror=alert(1)>\u200B" }));
  assert.equal(only(view.el, "ask-who").textContent, "Claude Code asks");
  assert.equal(only(view.el, "sr-only").textContent, "Claude Code asks: <b>Allow</b> rm -rf ~?", "a screen reader hears of it");
  assert.equal(only(view.el, "ask-place").textContent, "shop-api");
  assert.equal(only(view.el, "ask-title").textContent, "<b>Allow</b> rm -rf ~?");
  assert.equal(only(view.el, "ask-body").textContent, "<img src=x onerror=alert(1)>⟦U+200B⟧");
  assert.deepEqual([view.el.byTag("img").length, view.el.byTag("b").length], [0, 0]);
  const classes = [...view.el.descendants()].map((el) => el.className).join(" ");
  assert.doesNotMatch(classes, /btn-allow|btn-deny|hold|risk|lvl|lamp/);
  assert.deepEqual(answers(view).map((a) => a.textContent), ["Yes", "No"], "never Allow");
  card(said(2, "ask", { from: "" }));
  assert.equal(only(card(said(2, "ask", { from: "" })).el, "ask-who").textContent, "A script asks");
});

test("a number chooses an answer and gives none", () => {
  const view = card(said(1, "ask", { options: ["Frankfurt", "Paris", "Stockholm"] }));
  assert.equal(view.key("3"), true);
  assert.equal(document.activeElement, answers(view)[2]);
  assert.equal(view.key("4"), false, "there is no fourth");
  assert.equal(view.key("ArrowDown"), true);
  assert.equal(document.activeElement, answers(view)[0]);
  assert.equal(view.key("x"), false);
  assert.deepEqual(did, []);
});

test("a written answer stays with its question, and an empty one is none", () => {
  const [first, second] = [said(1, "ask", { text: true }), said(2, "ask", { text: true, options: ["v2"] })];
  const view = card(first, second);
  const [box, form, send] = ["ask-box", "ask-form", "ask-send"].map((name) => only(view.el, name));
  assert.deepEqual([box.hasAttribute("data-keys-first"), answers(view).length, send.disabled], [true, 0, true]);
  const write = (text) => {
    box.value = text;
    fire(box, "input");
  };
  write("  ");
  fire(form, "submit");
  assert.deepEqual([did, send.disabled], [[], true]);
  write("v2.1");
  State.askId = 2;
  view.sync();
  assert.deepEqual([box.value, box.hasAttribute("data-keys-first"), answers(view).length], ["", false, 1], "the other one's own box");
  State.askId = 1;
  view.sync();
  assert.equal(box.value, "v2.1");
  clock += 1_000;
  fire(form, "submit");
  assert.deepEqual(did, [["answer", 1, { text: "v2.1" }]]);
});

test("several stand in line, and the time of each is told in its last minute", () => {
  const view = card(said(1, "ask"), said(2, "ask", { until: Date.now() + 41_500, parents: [7, 8] }), said(3, "notify"));
  const [next, left] = ["ask-next", "ask-left"].map((name) => only(view.el, name));
  assert.deepEqual([next.hidden, next.textContent, left.hidden], [false, "1/2", true]);
  fire(next, "click");
  assert.deepEqual(did, [["turnTo", 2]]);
  State.askId = 2;
  view.sync();
  assert.deepEqual([next.textContent, left.hidden, left.textContent], ["2/2", false, "42s"]);
  const [go, close] = view.el.byClass("icon-btn");
  fire(go, "click");
  fire(close, "click");
  assert.deepEqual(did.slice(1), [["goThere", [7, 8]], ["putAway", 2]]);
});

test("a request comes before every question, and a question before the sessions", () => {
  State.said = [said(1, "ask")];
  State.approvals = [{ requestId: "r1", sessionId: "s", kind: "permission", risk: { level: "low" } }];
  assert.equal(State.defaultView(), "approval");
  State.approvals = [];
  assert.deepEqual([State.defaultView(), State.mood, State.asked.id], ["ask", "question", 1]);
  State.askLater.add(1);
  assert.deepEqual([State.defaultView(), State.asked], ["empty", null], "set aside, it waits in its row");
  State.askId = 1;
  assert.equal(State.asked.id, 1, "until the user turns to it");
});

test("a row says one line, unfolds on a press, one at a time, and takes itself away", () => {
  State.said = [said(1, "notify", { title: "Backup done", body: "42 GB\nin 9 minutes" }), said(2, "notify", { title: "Deployed" }), said(3, "ask"), said(4, "progress", { percent: 64.9 })];
  const list = buildSaidRows(actions);
  list.sync();
  const rows = () => list.el.children;
  assert.deepEqual(rows().map((row) => row.getAttribute("data-kind")), ["ask", "progress", "notify", "notify"]);
  assert.equal(only(rows()[1], "said-side").textContent, "64%", "never more than there is");
  const [later, first] = [rows()[2], rows()[3]];
  const press = (row) => fire(only(row, "said-line"), "click");
  const open = () => rows().filter((row) => only(row, "said-line").getAttribute("aria-expanded") === "true");
  assert.equal(only(first, "said-text").textContent, "Backup done42 GB in 9 minutes");
  press(first);
  assert.deepEqual([open(), only(first, "said-whole").textContent], [[first], "Backup done42 GB\nin 9 minutes"]);
  press(later);
  assert.deepEqual([open(), list.el.classList.contains("reads")], [[later], true]);
  press(later);
  assert.deepEqual([open(), list.el.classList.contains("reads")], [[], false]);
  fire(only(first, "said-away"), "click");
  press(rows()[0]);
  fire(only(rows()[0], "said-act"), "click");
  assert.deepEqual(did, [["putAway", 1], ["turnTo", 3], ["turnTo", 3]]);
  // One that goes while it is being read leaves the others as they were.
  press(first);
  State.said = State.said.filter((s) => s.id !== 1);
  list.sync();
  assert.deepEqual([rows().length, list.el.classList.contains("reads")], [3, false]);
  State.said = [];
  list.sync();
  assert.equal(list.el.hidden, true);
});

test("the pill names whoever asks, counts several, and shows how far a script has come", () => {
  const says = () => {
    const { text, tone, done } = pillSays(Date.now(), () => "Wed, Dec 23");
    return [text, tone, done];
  };
  State.said = [said(1, "progress", { title: "Building", percent: 40.6 })];
  assert.deepEqual(says(), ["Building · 40%", "", 0.406]);
  State.said = [...State.said, said(2, "ask")];
  assert.deepEqual(says(), ["deploy.sh asks", "said", undefined]);
  State.said = [...State.said, said(3, "ask")];
  assert.deepEqual(says(), ["2 questions waiting", "said", undefined]);
  State.askLater.add(2).add(3);
  assert.deepEqual(says(), ["Building · 40%", "", 0.406]);
  State.said = [said(4, "notify")];
  assert.deepEqual(says(), ["Wed, Dec 23", "", undefined], "a line is told once, and then a sign says that it is there");
});

test("the folded island has a sign for what was said until it is read or answered", () => {
  State.mode = "compact";
  const pill = buildPill({ open() {}, refit() {}, stop() {}, stay() {} });
  const [sign, few] = ["compact-says", "compact-few"].map((name) => only(pill.el, name));
  const now = () => {
    pill.sync();
    return [sign.hidden ? "" : `${sign.textContent} ${sign.title}`, few.getAttribute("data-tone"), few.childElementCount];
  };
  assert.deepEqual(now(), ["", "", 0]);
  State.said = [said(1, "notify"), said(2, "notify")];
  assert.deepEqual(now(), ["2 2 new notices", "", 0]);
  State.saidSeen = 2;
  assert.deepEqual(now(), ["", "", 0]);
  State.said = [...State.said, said(3, "ask")];
  assert.deepEqual(now(), ["", "said", 1], "the pill's own words say it, and the small form has its sign");
  State.askLater.add(3);
  assert.deepEqual(now(), ["1 1 question waiting", "said", 1]);
});
