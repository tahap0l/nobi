// Prompt Studio (src/settings/tabs/prompts.ts): what "Copy text" puts on the clipboard, and how long it says so.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.CSS ??= { escape: String };
document.querySelector ??= () => null;
document.addEventListener ??= () => {};
document.removeEventListener ??= () => {};
const { api } = await import("../src/settings/api.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { promptsTab, rewriterChanged } = await import("../src/settings/tabs/prompts.ts");

let page;
let clipboard;
let open;
const draw = () => (page = promptsTab.render());
const settled = () => new Promise((done) => setImmediate(done));
const at = (fk) => [...page.descendants()].find((e) => e.getAttribute("data-fk") === fk);
const says = () => page.byClass("copy-feedback")[0];
const type = (fk, text) => {
  at(fk).value = text;
  fire(at(fk), "input");
};
const press = async (fk) => {
  fire(at(fk), "click");
  await settled();
};

beforeEach(async () => {
  setLang("en");
  open = "prompts";
  setNav({ rerender: draw, go() {}, current: () => open, badges() {}, focusPage() {}, announce() {} });
  clipboard = "what was there before";
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => void (clipboard = text) } });
  api.rewritePrompt = async (text) => `Better: ${text}`;
  draw();
  type("prompt-draft", "fix the login");
  await press("prompt-review");
  assert.equal(at("prompt-revised").value, "Better: fix the login");
});

test("“Copied” speaks of the text that was copied, and goes with the first edit", async () => {
  await press("prompt-copy");
  assert.equal(clipboard, "Better: fix the login");
  assert.match(says().textContent, /^Copied\./);
  type("prompt-revised", "Better still");
  assert.equal(says().textContent, "");
  draw();
  assert.equal(says().textContent, "", "nor does a redraw bring it back");
  await press("prompt-copy");
  assert.equal(clipboard, "Better still");
  assert.match(says().textContent, /^Copied\./);
});

test("with nothing left to copy the button is off, and no press takes away what is on the clipboard", async () => {
  await press("prompt-copy");
  for (const nothing of ["", " \n "]) {
    type("prompt-revised", nothing);
    assert.ok(at("prompt-copy").disabled);
    assert.equal(says().textContent, "");
    await press("prompt-copy");
    assert.equal(clipboard, "Better: fix the login");
    assert.equal(says().textContent, "");
  }
  type("prompt-revised", "New");
  assert.ok(!at("prompt-copy").disabled, "something to copy again");
  await press("prompt-copy");
  assert.equal(clipboard, "New");
});

test("a text that is changed while it is being copied is not said to be copied", async () => {
  let done;
  navigator.clipboard.writeText = () => new Promise((resolve) => (done = resolve));
  await press("prompt-copy");
  type("prompt-revised", "Another");
  done();
  await settled();
  assert.equal(says().textContent, "");
});

test("that it couldn't be copied stays red when the page is drawn anew", async () => {
  navigator.clipboard.writeText = async () => {
    throw new Error("no clipboard");
  };
  await press("prompt-copy");
  for (const drawn of ["at once", "anew"]) {
    assert.equal(says().textContent, "Couldn't copy to the clipboard.", drawn);
    assert.ok(says().classList.contains("bad"), drawn);
    draw();
  }
  type("prompt-revised", "Another");
  assert.ok(!says().classList.contains("bad"));
});

test("a window that comes back says nothing of what was copied before", async () => {
  await press("prompt-copy");
  assert.equal(promptsTab.onAway(), true);
  draw();
  assert.equal(says().textContent, "");
  assert.equal(at("prompt-revised").value, "Better: fix the login", "the text itself stays");
  assert.equal(promptsTab.onAway(), false, "nothing was left to forget");
});

test("it names whoever answers now, also when that is changed elsewhere", async () => {
  const by = () => page.byClass("prompt-by")[0].textContent;
  api.mindWho = async () => ({ who: "claude", name: "Claude", agreed: true });
  promptsTab.onShow();
  await new Promise((done) => setTimeout(done, 60));
  assert.match(by(), /^Claude rewrites it/);
  api.mindWho = async () => ({ who: "gemini", name: "Gemini", agreed: true });
  rewriterChanged();
  await new Promise((done) => setTimeout(done, 60));
  assert.match(by(), /^Gemini rewrites it/);
  open = "genel";
  api.mindWho = async () => assert.fail("nobody looks at the page");
  rewriterChanged();
});
