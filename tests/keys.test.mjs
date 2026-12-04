// Shortcut names on screen (src/ui/keys.ts): one shortcut is named the same
// way in Settings and on the approval card, in the keyboard's own words.

import { test } from "node:test";
import assert from "node:assert/strict";

import { setLang, setPlatform } from "../src/i18n/core.ts";
import { accelText, keyLabel } from "../src/ui/keys.ts";

const on = (platform, lang, fn) => {
  setPlatform(platform);
  setLang(lang);
  try {
    fn();
  } finally {
    setPlatform("windows");
    setLang("en");
  }
};

test("a PC names Super after its keyboard and joins with plus signs", () => {
  on("windows", "en", () => {
    assert.equal(accelText("Alt+Super+D", true), "Alt+Win+D");
    assert.equal(accelText("Ctrl+Alt+D"), "Ctrl+Alt+D");
    assert.equal(keyLabel("Super"), "Win");
  });
  on("linux", "en", () => assert.equal(accelText("Ctrl+Super+N"), "Ctrl+Super+N"));
});

test("a Mac writes symbols in Apple's order, or the full names in Settings", () => {
  on("macos", "en", () => {
    assert.equal(accelText("Ctrl+Alt+D", true), "⌃⌥D");
    // Stored in any order, shown in ⌃ ⌥ ⇧ ⌘ order.
    assert.equal(accelText("Super+Shift+Ctrl+K", true), "⌃⇧⌘K");
    assert.equal(keyLabel("Alt"), "⌥ Option");
    assert.equal(keyLabel("Super"), "⌘ Command");
    assert.equal(accelText("Ctrl+Alt+D"), "⌃ Control+⌥ Option+D");
  });
});

test("named keys speak the UI language; letters, digits and F-keys stay", () => {
  on("windows", "tr", () => {
    assert.equal(accelText("Ctrl+Alt+Space", true), "Ctrl+Alt+Boşluk");
    assert.equal(keyLabel("D"), "D");
    assert.equal(keyLabel("7"), "7");
    assert.equal(keyLabel("F5"), "F5");
  });
  on("windows", "en", () => {
    assert.equal(keyLabel("Space"), "Space");
    assert.equal(keyLabel("PageUp"), "Page Up");
    assert.equal(keyLabel("ArrowLeft"), "←");
    assert.equal(keyLabel("NumpadAdd"), "Num +");
    assert.equal(keyLabel("Numpad7"), "Num 7");
  });
  on("macos", "tr", () => assert.equal(accelText("Super+Space", true), "⌘Boşluk"));
});

test("punctuation is a character only where that character is certain", () => {
  // Windows and X11 find these three by the label on the user's own layout.
  on("windows", "en", () => {
    assert.equal(keyLabel("Comma"), ",");
    assert.equal(keyLabel("Period"), ".");
    assert.equal(keyLabel("Minus"), "-");
    // A position: "[" on a US layout, "ğ" on a Turkish one — keep the name.
    assert.equal(keyLabel("BracketLeft"), "BracketLeft");
    assert.equal(keyLabel("Backquote"), "Backquote");
  });
  // A Mac names every position as on a US keyboard (hk.desc@mac).
  on("macos", "en", () => {
    assert.equal(keyLabel("BracketLeft"), "[");
    assert.equal(keyLabel("Backquote"), "`");
    assert.equal(accelText("Ctrl+Alt+Comma", true), "⌃⌥,");
  });
});
