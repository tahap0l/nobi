// scripts/check-dom-sinks.mjs: the CI guard for CLAUDE.md's "No innerHTML".
// It must catch each way of writing markup into a page, and let comments that
// name a sink, strings and regular expressions through.

import assert from "node:assert/strict";
import { test } from "node:test";

import { sinks, stripComments } from "../scripts/check-dom-sinks.mjs";

const found = (code, isHtml = false) => sinks(code, isHtml).map((s) => s.what);

test("every way of writing markup is caught", () => {
  for (const code of [
    "el.innerHTML = text;",
    "el . outerHTML = text;",
    'el["innerHTML"] = text;',
    "Object.assign(el, { innerHTML: text });",
    'Object.assign(el, { "outerHTML": text });',
    'el.insertAdjacentHTML("beforeend", text);',
    "document.write(text);",
    "document.writeln(text);",
    "frame.srcdoc = text;",
    "range.createContextualFragment(text);",
    "el.setHTMLUnsafe(text);",
    "Document.parseHTMLUnsafe(text);",
    'new DOMParser().parseFromString(text, "text/html");',
  ]) {
    assert.equal(found(code).length, 1, code);
  }
  assert.deepEqual(found('<iframe srcdoc="<b>x</b>"></iframe>', true), ["srcdoc"]);
  // Reported on the line it is on.
  assert.deepEqual(sinks("const a = 1;\n\nel.innerHTML = a;\n", false), [{ line: 3, what: "innerHTML / outerHTML" }]);
});

test("a style attribute is caught, for a built app's settings would leave it out", () => {
  assert.deepEqual(found('el.setAttribute("style", "width:1px");'), ['setAttribute("style")']);
  assert.deepEqual(found('<p style="color:red">x</p>', true), ["a style attribute"]);
  for (const code of ['el.style.cssText = "width:1px";', 'h("i", { style: `width:${n}%` });', "<style>p { color: red }</style>"]) assert.deepEqual(found(code), [], code);
});

test("comments may name a sink; strings and regular expressions stay code", () => {
  for (const code of [
    "// Text nodes only, never innerHTML.",
    "/* nothing here goes through innerHTML */ const a = 1;",
    "/**\n * There is no way to set innerHTML through h().\n */",
    "const url = \"https://example.test\"; // innerHTML",
    "const re = /[\"']/; // innerHTML is not used",
    "const half = a / b; // innerHTML",
    "el.textContent = text;",
    "el.setAttribute(\"title\", text);",
  ]) {
    assert.deepEqual(found(code), [], code);
  }
  assert.deepEqual(found("<!-- innerHTML is not used -->\n<p>x</p>", true), []);
  // A comment marker inside a string or a regular expression starts no comment.
  assert.equal(stripComments('const s = "//"; el.innerHTML = s;').includes("innerHTML"), true);
  assert.equal(stripComments("const re = /\\/\\//; el.innerHTML = re;").includes("innerHTML"), true);
  assert.deepEqual(found("const s = `${a}//`; el.innerHTML = s;"), ["innerHTML / outerHTML"]);
});
