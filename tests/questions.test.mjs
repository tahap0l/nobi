// The question form (src/ui/questions.ts) for Claude's AskUserQuestion: the
// answer sent is an option's exact label, so the card shows the label as it is
// — what would hide or reorder something in it marked — and sends it unchanged.

import { test } from "node:test";
import assert from "node:assert/strict";

import { fire } from "./fake-dom.mjs";
import { questionForm } from "../src/ui/questions.ts";

const cp = (...codes) => String.fromCodePoint(...codes);
const hooks = { changed() {}, enter() {} };

test("a direction override in an option is marked, and the label sent stays exact", () => {
  const sneaky = `${cp(0x202e)}sey`;
  const form = questionForm(
    { questions: [{ question: "Deploy?", header: "Ship", options: [{ label: sneaky, description: `really${cp(0x200b)}` }, { label: "no" }] }] },
    hooks,
  );
  const [first] = form.el.byClass("q-opt");
  assert.equal(first.byClass("q-opt-label")[0].textContent, "⟦U+202E⟧sey");
  assert.equal(first.byClass("q-opt-desc")[0].textContent, "really⟦U+200B⟧");
  assert.equal(first.getAttribute("data-label"), sneaky);
  assert.equal(first.getAttribute("title"), null, "no tooltip with the raw text");
  fire(first, "click");
  assert.deepEqual(form.answers(), { "Deploy?": sneaky });
});

test("the question and its tag are marked too; ordinary text is not", () => {
  const persian = cp(0x0645, 0x06cc, 0x200c, 0x062e, 0x0648, 0x0627, 0x0647, 0x0645);
  const form = questionForm(
    { questions: [{ question: `Use ${cp(0x2066)}main${cp(0x2069)}?`, header: `${persian} ${cp(0x2764, 0xfe0f)}`, options: [{ label: `Café${cp(0xa0)}: oui` }] }] },
    hooks,
  );
  assert.equal(form.el.byClass("q-text")[0].textContent, "Use ⟦U+2066⟧main⟦U+2069⟧?");
  assert.equal(form.el.byClass("q-tag")[0].byClass("hidden-char").length, 0);
  assert.equal(form.el.byClass("q-opt-label")[0].byClass("hidden-char").length, 0);
});

const two = {
  questions: [
    { question: "Where?", options: [{ label: "Left" }, { label: "Right" }] },
    { question: "Which?", multiSelect: true, options: [{ label: "Dark" }, { label: "Light" }, { label: "System" }] },
  ],
};

test("the numbers go to the question at hand, and one answer leads on to the next", () => {
  const shown = [];
  const form = questionForm(two, { ...hooks, reveal: (block) => shown.push(block) });
  const [first, second] = form.el.byClass("q-block");
  const atHand = () => form.el.byClass("at-hand");
  assert.deepEqual([form.options(), atHand()], [["Left", "Right"], [first]]);
  assert.equal(form.pick(3), false, "there is no third");
  assert.equal(form.pick(2), true);
  assert.deepEqual([form.options(), atHand(), shown], [["Dark", "Light", "System"], [second], [second]]);
  assert.equal(form.answers(), null);
  // Several may be chosen here: it stays, and a number said twice takes its answer back.
  for (const n of [1, 3, 2, 3]) form.pick(n);
  assert.deepEqual([form.answers(), atHand()], [{ "Where?": "Right", "Which?": "Dark, Light" }, [second]]);
  // Whoever changes an answer stays at that question.
  fire(first.byClass("q-opt")[0], "click");
  assert.deepEqual([form.answers()["Where?"], atHand(), shown.length], ["Left", [first], 1]);
});

test("where several may be chosen, the boxes are square", () => {
  const several = questionForm(two, hooks).el.byClass("q-opts").map((o) => o.classList.contains("several"));
  assert.deepEqual(several, [false, true]);
});
