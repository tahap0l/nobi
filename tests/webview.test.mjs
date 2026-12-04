// Browser habits kept out of the app's windows (src/core/webview.ts): the
// reload keys and the webview's own right-click menu, whose Reload would drop
// every card on screen while Claude Code still waits on it.

import { test } from "node:test";
import assert from "node:assert/strict";

/** Just enough of an element for `closest()` and the `instanceof` checks. */
class FakeElement {
  constructor(tag, { parent = null, editable = null, type } = {}) {
    this.tag = tag;
    this.parent = parent;
    this.editable = editable;
    if (type !== undefined) this.type = type;
  }
  /** `closest("input, textarea, [contenteditable]")`, the one selector the module asks. */
  closest(selector) {
    assert.equal(selector, "input, textarea, [contenteditable]");
    for (let el = this; el; el = el.parent) {
      if (el.tag === "input" || el.tag === "textarea" || el.editable !== null) return el;
    }
    return null;
  }
  get isContentEditable() {
    for (let el = this; el; el = el.parent) {
      if (el.editable !== null) return el.editable !== "false";
    }
    return false;
  }
}
globalThis.HTMLInputElement = class extends FakeElement {
  constructor(type = "text", parent = null) {
    // An input with an unknown type reads back as "text", as in a browser.
    super("input", { parent, type });
  }
};
globalThis.HTMLTextAreaElement = class extends FakeElement {
  constructor(parent = null) {
    super("textarea", { parent });
  }
};

const { isReloadKey, keepsContextMenu } = await import("../src/core/webview.ts");

const press = (key, mods = {}) => ({ key, code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

test("F5, Ctrl+R and Cmd+R reload, with or without Shift", () => {
  assert.ok(isReloadKey(press("F5")));
  assert.ok(isReloadKey(press("F5", { ctrlKey: true })));
  assert.ok(isReloadKey(press("BrowserRefresh")));
  assert.ok(isReloadKey(press("r", { ctrlKey: true, code: "KeyR" })));
  assert.ok(isReloadKey(press("R", { ctrlKey: true, shiftKey: true, code: "KeyR" })));
  assert.ok(isReloadKey(press("r", { metaKey: true, code: "KeyR" })));
  assert.ok(isReloadKey(press("R", { metaKey: true, shiftKey: true, code: "KeyR" })));
});

test("on any keyboard layout: the key in R's place, or the one that types r", () => {
  // Russian: the key in R's place types "к".
  assert.ok(isReloadKey(press("к", { ctrlKey: true, code: "KeyR" })));
  // Dvorak: R's place types "p", and "r" sits where O is.
  assert.ok(isReloadKey(press("p", { ctrlKey: true, code: "KeyR" })));
  assert.ok(isReloadKey(press("r", { ctrlKey: true, code: "KeyO" })));
});

test("Ctrl+Alt+R (AltGr on many layouts), a plain r and other shortcuts don't", () => {
  assert.equal(isReloadKey(press("r", { ctrlKey: true, altKey: true, code: "KeyR" })), false);
  assert.equal(isReloadKey(press("r", { metaKey: true, altKey: true, code: "KeyR" })), false);
  assert.equal(isReloadKey(press("r", { code: "KeyR" })), false);
  assert.equal(isReloadKey(press("R", { shiftKey: true, code: "KeyR" })), false);
  assert.equal(isReloadKey(press("t", { ctrlKey: true, code: "KeyT" })), false);
  assert.equal(isReloadKey(press("F6")), false);
  assert.equal(isReloadKey(press("Enter", { ctrlKey: true, code: "Enter" })), false);
});

test("a field text is typed into keeps its own menu", () => {
  for (const type of ["text", "search", "url", "email", "password", "number", "tel"]) {
    assert.ok(keepsContextMenu(new HTMLInputElement(type)), type);
  }
  assert.ok(keepsContextMenu(new HTMLTextAreaElement()));
  assert.ok(keepsContextMenu(new FakeElement("div", { editable: "true" })));
  assert.ok(keepsContextMenu(new FakeElement("div", { editable: "" })), "contenteditable with no value");
  const note = new FakeElement("div", { editable: "true" });
  assert.ok(keepsContextMenu(new FakeElement("b", { parent: note })), "a word inside the editable note");
});

test("nothing else gets one: no Reload on a checkbox, a slider, a button or the page", () => {
  for (const type of ["checkbox", "radio", "range", "color", "file", "button", "submit"]) {
    assert.equal(keepsContextMenu(new HTMLInputElement(type)), false, type);
  }
  assert.equal(keepsContextMenu(new FakeElement("button")), false);
  assert.equal(keepsContextMenu(new FakeElement("div")), false);
  assert.equal(keepsContextMenu(new FakeElement("div", { editable: "false" })), false);
  assert.equal(keepsContextMenu(null), false);
  assert.equal(keepsContextMenu({}), false, "a target with no closest(), like a text node");
});
