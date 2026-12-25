// The settings search (src/settings/search.ts): its index stays true to the
// tabs, and matching folds Turkish and English the same way.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { messageTables, setLang, setPlatform } from "../src/i18n/core.ts";
import { t } from "../src/settings/i18n.ts";
import { MAX_HITS, SEARCH_INDEX, fold, queryWords, searchSettings } from "../src/settings/search.ts";
import { PAGES, source, tabs } from "./settings-pages.mjs";

const settingsTable = messageTables().find((x) => "genel.title" in x.tr);
const indexKeys = (c) => [c.title, c.desc, ...(c.rows ?? []).flatMap((r) => [r.label, r.hint])].filter(Boolean);
/** Two of the risk categories, as main.ts names them. */
const MORE = {
  "guv.catTitle": [
    { label: "SSH", fk: "cat:ssh", words: "ssh" },
    { label: "Deletes a folder and everything in it", fk: "cat:recursive_delete", words: "recursive delete; rm -rf" },
    { label: "Docker", fk: "cat:docker", words: "docker" },
    { label: "Force push", fk: "cat:force_push", words: "force push" },
  ],
};

test("every key the index names is a settings string in both languages", () => {
  assert.ok(settingsTable, "the settings messages are registered");
  const missing = SEARCH_INDEX.flatMap(indexKeys).filter((k) => !(k in settingsTable.tr) || !(k in settingsTable.en));
  assert.deepEqual(missing, []);
});

test("every key the index names is one its tab shows", () => {
  const problems = [];
  for (const c of SEARCH_INDEX) {
    const text = source(c.tab);
    for (const k of indexKeys(c)) {
      // `t(\`snd.${name}\`)`: a key built from a list the tab draws one row per item of.
      const built = k.match(/^(snd|toastEv|hk|agents|cards)\./) && text.includes(`${k.split(".")[0]}.\${`);
      if (!text.includes(`"${k}"`) && !built) problems.push(`${c.tab}: ${k}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the sounds, notifications and shortcuts are the ones their pages list, in their order", () => {
  const list = (page, name) => [...source(page).match(new RegExp(`const ${name}[^=]*= \\[([^\\]]*)\\]`))[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const card = (title) => SEARCH_INDEX.find((c) => c.title === title);
  assert.deepEqual(card("sounds.title").names().map((n) => n.fk), list("bildirimler", "SOUNDS").map((n) => `mute:${n}`));
  assert.deepEqual(card("toasts.title").names().map((n) => n.fk), list("bildirimler", "TOAST_EVENTS").map((n) => `toast:${n}`));
  assert.deepEqual(card("hk.cardTitle").rows.map((r) => r.fk), list("kisayollar", "HOTKEYS").map((n) => `hk:${n}`));
});

test("every card a tab draws with a fixed title can be found", () => {
  const problems = [];
  for (const tab of PAGES) {
    for (const m of source(tab).matchAll(/\bcard\(\s*(?:\/\/[^\n]*\n\s*)*\{\s*title:\s*t\("([^"]+)"\)/g)) {
      if (!SEARCH_INDEX.some((c) => c.tab === tab && c.title === m[1])) problems.push(`${tab}: ${m[1]}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("folding meets Turkish and English spellings", () => {
  assert.equal(fold("Güvenlik"), "guvenlik");
  assert.equal(fold("İZİN"), "izin");
  assert.equal(fold("IŞIK"), "isik");
  assert.equal(fold("ılık"), "ilik");
  assert.equal(fold("Çağrı Öğesi"), "cagri ogesi");
  assert.deepEqual(queryWords("  Ses, düzeyi… "), ["ses", "duzeyi"]);
  assert.deepEqual(queryWords(" · "), []);
});

test("folding drops the accents of the other languages, on both sides alike", () => {
  for (const [typed, shown] of [
    ["grosse", "Größe"], ["securite", "Sécurité"], ["dao", "Đảo"], ["pokaz", "Pokaż"], ["wlacz", "Włącz"], ["ещё", "ЕЩЕ"], ["設定", "設定"], ["알", "알림"], ["カード", "カード"],
  ]) {
    assert.ok(fold(shown).includes(fold(typed)), `${typed} in ${shown}: ${fold(typed)} / ${fold(shown)}`);
  }
});

test("a tab is found by its name in either spelling", () => {
  setPlatform("windows");
  setLang("tr");
  for (const q of ["güvenlik", "guvenlik", "GÜVENLİK", "Guvenlık"]) {
    const [first] = searchSettings(q, tabs());
    assert.equal(first?.kind, "tab", q);
    assert.equal(first?.tab, "guvenlik", q);
  }
  setLang("en");
  const [first] = searchSettings("safety", tabs());
  assert.equal(first?.tab, "guvenlik");
});

test("a row is found by its label, with its card and tab to jump to", () => {
  setPlatform("windows");
  setLang("tr");
  const hit = searchSettings("ses duzeyi", tabs()).find((h) => h.kind === "row");
  assert.ok(hit, "the volume row");
  assert.equal(hit.tab, "bildirimler");
  assert.equal(hit.card, t("sounds.title"));
  assert.equal(hit.row, t("sounds.volume"));
  setLang("en");
  const [first] = searchSettings("volume", tabs());
  assert.equal(first?.row, "Volume");
  assert.equal(first?.card, "Sounds");
});

test("a mascot is found by its name, whichever heading it stands under, and so are the headings", () => {
  setPlatform("windows");
  for (const [lang, typed, name] of [
    ["tr", "fener", "Fener"], ["tr", "nazar", "Nazar boncuğu"], ["tr", "KAKTUS", "Kaktüs"], ["tr", "bukalemun", "Bukalemun"], ["tr", "diger", "Diğerleri"],
    ["en", "lantern", "Lantern"], ["en", "evil eye", "Evil eye bead"], ["en", "mascot owl", "Owl"], ["en", "animals", "Animals"], ["en", "others", "Others"],
  ]) {
    setLang(lang);
    const hit = searchSettings(typed, tabs()).find((h) => h.row === name);
    assert.ok(hit, `${lang}: "${typed}" finds ${name}`);
    assert.deepEqual([hit.kind, hit.tab, hit.card], ["row", "maskot", t("genel.mascotTheme")], name);
  }
  // A name never stands before a setting that matches as well.
  setLang("en");
  const scores = searchSettings("o", tabs()).filter((h) => h.kind === "row");
  const names = new Set(SEARCH_INDEX.flatMap((c) => c.names?.() ?? []).map((n) => n.label));
  const isName = (h) => names.has(h.row);
  const best = scores.filter((h) => h.score < 10);
  assert.ok(best.some(isName) && best.some((h) => !isName(h)), "names and settings that start with an o");
  assert.ok(best.findIndex(isName) > best.findLastIndex((h) => !isName(h)));
});

test("every word must match, and a card's rows are not listed for the card's title alone", () => {
  setPlatform("windows");
  setLang("en");
  assert.deepEqual(searchSettings("volume zzzz", tabs()), []);
  assert.deepEqual(searchSettings("", tabs()), []);
  const hits = searchSettings("shortcuts", tabs());
  assert.ok(hits.some((h) => h.kind === "tab" && h.tab === "kisayollar"));
  // "Deny" sits on the Shortcuts tab but says nothing about shortcuts itself.
  assert.ok(!hits.some((h) => h.kind === "row" && h.row === "Deny"), JSON.stringify(hits));
  // Words may come from the row and its card together: "sounds peek".
  const peek = searchSettings("sounds peek", tabs());
  assert.equal(peek[0]?.row, "Peek");
});

test("the better match comes first, and there are never too many", () => {
  setPlatform("windows");
  setLang("en");
  const hits = searchSettings("quiet", tabs());
  // The card named "Quiet" before rows that only mention it.
  assert.equal(hits.find((h) => h.kind !== "tab")?.card, "Quiet");
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i - 1].score <= hits[i].score);
  assert.ok(searchSettings("e", tabs()).length <= MAX_HITS);
});

test("the wording of this platform is what is searched", () => {
  setLang("en");
  setPlatform("macos");
  assert.ok(searchSettings("login", tabs()).some((h) => h.row === "Start at login"));
  setPlatform("windows");
  assert.ok(!searchSettings("login", tabs()).some((h) => h.row === "Start at login"));
  assert.ok(searchSettings("start with windows", tabs()).some((h) => h.row === "Start with Windows"));
});

test("the words people type lead to the place they mean, among the first few", () => {
  setPlatform("windows");
  const all = JSON.parse(readFileSync(new URL("./fixtures/settings-words.json", import.meta.url), "utf8"));
  const lost = [];
  for (const [lang, words] of Object.entries(all)) {
    setLang(lang);
    for (const [word, places] of Object.entries(words)) {
      const hits = searchSettings(word, tabs(), SEARCH_INDEX, MORE).slice(0, 5);
      const meant = (hit) =>
        places.some((place) => {
          if (place.startsWith("tab:")) return hit.tab === place.slice(4);
          if (place.startsWith("category:")) return hit.fk === `cat:${place.slice(9)}`;
          if (place.startsWith("who:")) return hit.fk === `mind-${place.slice(4)}`;
          return hit.row === t(place) || (!hit.row && hit.card === t(place)) || (hit.kind === "tab" && hit.tabTitle === t(place));
        });
      if (!hits.some(meant)) lost.push(`${lang} “${word}” → ${hits.map((h) => h.row ?? h.card ?? h.tabTitle).join(" | ") || "nothing"} (meant: ${places})`);
    }
  }
  assert.deepEqual(lost, []);
});

test("whoever looks for an AI, a key or a model is shown the page AI, whatever else is called so", () => {
  setPlatform("windows");
  for (const lang of ["tr", "en"]) {
    setLang(lang);
    for (const typed of ["anahtar", "api", "key", "openai", "gemini", "claude", "anthropic", "chatgpt", "ollama", "openrouter", "model", "yapay zekâ", "ai"]) {
      const first = searchSettings(typed, tabs()).slice(0, 5);
      assert.ok(first.some((h) => h.tab === "yapayzeka"), `${lang} “${typed}” → ${first.map((h) => h.row ?? h.card ?? h.tabTitle).join(" | ")}`);
    }
  }
});

test("a piece in the middle of a word counts only where nothing else does", () => {
  setPlatform("windows");
  // "dil" is a setting, and no "Kendiliğinden söyledikleri"; "day" is a card, and no "Mondays".
  for (const [lang, typed, found, not] of [["tr", "dil", "genel.langTitle", "says.title"], ["en", "day", "cards.day", "hist.recap"]]) {
    setLang(lang);
    assert.ok(fold(t(not)).includes(fold(typed)), `“${t(not)}” has “${typed}” in it`);
    const names = searchSettings(typed, tabs()).map((h) => h.row ?? h.card);
    assert.ok(names.includes(t(found)) && !names.includes(t(not)), JSON.stringify(names));
  }
  assert.ok(searchSettings("otkey", tabs()).length || searchSettings("ortcut", tabs()).length, "still found when it is all there is");
});

test("a word that is written down for a place finds it before those that only have it in their name", () => {
  setPlatform("windows");
  for (const [lang, typed, place] of [["tr", "kapat", "now.pause"], ["en", "theme", "genel.tone"]]) {
    setLang(lang);
    assert.equal(searchSettings(typed, tabs())[0]?.row, t(place), `${lang}: ${typed}`);
  }
});

test("what a Wayland session hasn't got isn't found there", () => {
  setLang("en");
  const isFound = () => searchSettings(t("ada.over"), tabs()).some((hit) => hit.row === t("ada.over"));
  setPlatform("linux");
  assert.equal(isFound(), true);
  setPlatform("linux", true);
  assert.equal(isFound(), false);
  setPlatform("windows");
});
