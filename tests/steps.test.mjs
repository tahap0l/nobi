// An answer about the screen, as steps with places in the picture (src/core/steps.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { readAnswer, question } from "../src/core/mind.ts";
import { errandText } from "../src/core/given.ts";
import { inWhole, readSteps, spotIn, withoutSpots } from "../src/core/steps.ts";

const point = (name, at = [0.1, 0.2, 0.3, 0.4]) => `::point ${JSON.stringify({ at, off: [0.01, 0.02], name })}`;
const said = (answer) => readSteps(answer)?.steps.map((step) => [step.say, step.spot?.name ?? null]);

test("a list of steps, each with its place behind it", () => {
  const steps = readSteps(`The update failed.\n\n1. Press **Retry**.\n${point("Retry")}\n2. Open **Details**.\n${point("Details")}\n3. Write the code down.`);
  assert.equal(steps.before, "The update failed.");
  assert.deepEqual(steps.steps.map((step) => [step.say, step.spot?.name ?? null]), [["Press **Retry**.", "Retry"], ["Open **Details**.", "Details"], ["Write the code down.", null]]);
  assert.deepEqual(steps.steps[0].spot, { at: [0.1, 0.2, 0.3, 0.4], off: [0.01, 0.02], name: "Retry" });
});

test("one sentence with a place is one step", () => {
  assert.deepEqual(said(`It is at the top right: **Settings**.\n${point("Settings")}`), [["It is at the top right: **Settings**.", "Settings"]]);
  assert.deepEqual(said(`First Save, then Close.\n${point("Save")}\n${point("Close")}`), [["First Save, then Close.", "Save"], ["**Close**", "Close"]]);
});

test("an answer without a place is an answer like any other", () => {
  assert.equal(readSteps("1. Press Retry.\n2. Wait."), null);
  assert.equal(readSteps("1. Press Retry.\n::point {\"at\":[2,3,4,5],\"off\":[0,0],\"name\":\"far out\"}"), null);
  assert.equal(readSteps(""), null);
});

test("places that all come at the end go to the steps that name them", () => {
  const answer = `1. Open the “File” menu.\n2. Choose *Save as…*.\n3. Type a name.\n${point("Save as…")}\n${point("File")}`;
  assert.deepEqual(said(answer), [["Open the “File” menu.", "File"], ["Choose *Save as…*.", "Save as…"], ["Type a name.", null]]);
  assert.deepEqual(said(`- One\n- Two\n${point("")}\n${point("")}`), [["One", ""], ["Two", ""]], "in their order, where they have no names");
});

test("what stands under a step belongs to it", () => {
  const answer = `1. Fill in the form:\n   - your name\n   - the day\n${point("Form")}\n2. Send it.`;
  assert.deepEqual(said(answer), [["Fill in the form:\n   - your name\n   - the day", "Form"], ["Send it.", null]]);
});

test("nobody reads such a line, not while it is being written either", () => {
  const answer = `Press **Retry**.\n${point("Retry")}\n::do {"timer":"tea","minutes":4}`;
  assert.deepEqual(readAnswer(answer), { text: "Press **Retry**.", acts: [{ do: "timer", text: "tea", ms: 240_000 }] });
  for (let n = 0; n <= answer.length; n++) {
    const { text } = readAnswer(answer.slice(0, n), true);
    assert.ok(!text.includes("::") && !/:$/.test(text), `${n}: ${text}`);
  }
  // As the maker wrote it, on its way still.
  assert.equal(readAnswer("Press it.\n::point {\"box_2d\":[1,2,3,4],\"label\":\"Retry\"}", true).text, "Press it.");
  assert.equal(withoutSpots(`1. A\n${point("A")}\n2. B`), "1. A\n2. B");
  const told = question("And then?", [{ asked: "Where?", answer: `There.\n${point("There")}` }], new Date(), "en");
  assert.ok(told.includes("You: There.") && !told.includes("::point"), "nor is it told on");
});

test("a place in a part of the screen is a place on the whole of it", () => {
  const spot = spotIn(point("OK", [0.5, 0, 1, 0.5]));
  const whole = inWhole(spot, { x: 0.25, y: 0.5, w: 0.5, h: 0.25 });
  assert.deepEqual(whole, { at: [0.5, 0.5, 0.75, 0.625], off: [0.005, 0.005], name: "OK" });
});

test("places are asked for where the user wants to know what to do, and only in a picture they can be shown in", () => {
  const now = new Date(2026, 11, 24);
  const names = { own: "English", to: "English", other: "German" };
  const along = (places) => ({ attached: true, screen: { part: false, pointer: null, places } });
  const mark = "{{places 2000 1125}}";
  assert.ok(errandText("how", along([2000, 1125]), now, names).includes(mark));
  assert.ok(question("Where are the settings?", [], now, "en", along([2000, 1125])).includes(mark));
  for (const errand of ["what", "words", "translate"]) assert.ok(!errandText(errand, along([2000, 1125]), now, names).includes("{{places"), errand);
  assert.ok(!errandText("how", along(null), now, names).includes("{{places"));
  assert.ok(!question("Where are the settings?", [], now, "en", along(null)).includes("{{places"));
});

test("looked at again, whoever answers hears what has been done", () => {
  const along = { attached: true, screen: { part: false, pointer: null, places: null, done: ["Press **File**.", "Choose Save."] } };
  const text = question("How do I save?", [], new Date(), "en", along);
  assert.ok(text.includes("1. Press **File**.\n2. Choose Save."), text);
});
