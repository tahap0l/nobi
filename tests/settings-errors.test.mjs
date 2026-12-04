// What Settings makes of an error from Rust (src/settings/api.ts): a known
// code in its own words, anything else as Rust wrote it. contract.rs checks
// that the codes listed here are the ones Rust answers with.

import { test } from "node:test";
import assert from "node:assert/strict";

const { setLang } = await import("../src/i18n/core.ts");
const { errCode, errText } = await import("../src/settings/api.ts");
const { isStale } = await import("../src/settings/review.ts");

test("a code is read with what follows its colon", () => {
  assert.deepEqual(errCode("save_failed: disk full"), { code: "save_failed", detail: "disk full" });
  assert.deepEqual(errCode("settings_unreadable"), { code: "settings_unreadable", detail: "" });
  assert.deepEqual(errCode(new Error("stale_preview")), { code: "stale_preview", detail: "" }, "the Error a rejected call makes");
  assert.deepEqual(errCode("Error: relay_missing"), { code: "relay_missing", detail: "" }, "its \"Error: \" left out");
  assert.deepEqual(errCode("  not_nobi_settings  "), { code: "not_nobi_settings", detail: "" });
  assert.deepEqual(errCode("save_failed: a\nb"), { code: "save_failed", detail: "a\nb" }, "a detail over two lines");
  assert.deepEqual(errCode("save_failed:"), { code: "save_failed", detail: "" });
});

test("Rust's own sentences and unknown codes are not codes", () => {
  for (const err of [
    "Could not read settings.json: permission denied",
    "Geçerli bir Nobi ayar dosyası değil: expected value",
    "agenda_full",
    "save_failed disk full",
    "SAVE_FAILED: x",
    "",
    null,
    undefined,
    { code: "save_failed" },
  ]) {
    assert.equal(errCode(err), null, String(err));
  }
});

test("a known code is said in the page's language, anything else as Rust wrote it", () => {
  setLang("en");
  assert.equal(errText("save_failed: disk full"), "The settings couldn't be written to disk: disk full");
  assert.equal(errText("save_failed"), "The settings couldn't be written to disk.");
  assert.equal(errText(new Error("Could not read settings.json")), "Could not read settings.json", "no \"Error: \"");
  setLang("tr");
  assert.equal(errText("save_failed: disk full"), "Ayarlar diske yazılamadı: disk full");
  assert.equal(errText("Error: Nobi bunu yapamadı"), "Nobi bunu yapamadı");
  for (const lang of ["tr", "en"]) {
    setLang(lang);
    for (const code of ["stale_preview", "relay_missing", "settings_unreadable", "not_nobi_settings"]) {
      const said = errText(code);
      assert.notEqual(said, code, `${code} (${lang}) is put in words`);
      assert.ok(said.length > 10, `${code} (${lang})`);
    }
  }
});

test("a write refused because the file changed is told apart, in either wording", () => {
  assert.ok(isStale(new Error("stale_preview")));
  assert.ok(isStale("The file changed since the preview."), "older builds' English");
  assert.ok(isStale("Dosya önizlemeden sonra değişti."), "older builds' Turkish");
  assert.equal(isStale("save_failed: disk full"), false);
});
