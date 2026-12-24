// One place and one name for each thing in Settings, and what leads there still does.
//
// A test here that fails has found a twin: a setting that can be changed on two pages, two
// things of one name, a row nobody finds. The way out is seldom a new entry in this file.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DEFAULT_SETTINGS } from "../src/core/settings-model.ts";
import { messageTables, setLang, setPlatform } from "../src/i18n/core.ts";
import { t as islandText } from "../src/i18n/island.ts";
import "../src/i18n/talk.ts";
import { t } from "../src/settings/i18n.ts";
import { TAB_IDS, placeOf } from "../src/settings/nav.ts";
import { SEARCH_INDEX, searchSettings } from "../src/settings/search.ts";
import { FILES, PAGES, read, source, tabs, titleOf } from "./settings-pages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const FIELDS = Object.keys(DEFAULT_SETTINGS);
const walk = (dir, end) => readdirSync(join(root, dir), { recursive: true }).map((f) => join(dir, String(f))).filter((f) => f.endsWith(end) && statSync(join(root, f)).isFile());
const text = (file) => readFileSync(join(root, file), "utf8");
const LANGS = ["tr", "en"];
const SYSTEMS = ["windows", "macos", "linux"];

function everywhere(check) {
  for (const system of SYSTEMS) {
    setPlatform(system);
    for (const lang of LANGS) {
      setLang(lang);
      check(lang, system);
    }
  }
  setPlatform("windows");
}

// ── One page for each setting ─────────────────────────────────────────────────

/** Settings without a row, and who changes them instead. */
const KEPT = {
  onboarded: "the wizard, once",
  agendaStays: "Rust, once: the first start whose reminders stay",
  buddyPos: "the mouse that carries the mascot",
  buddyEdge: "the mouse, or the mascot's menu",
  islandSpot: "the hand that carries the island",
  islandOver: "nobody yet: what it does over other windows",
  islandApps: "nobody yet: what it does over one program",
  islandPage: "the island: the card that was open last",
  assistantTarget: "the island: whoever was asked last",
  focusMinutes: "the − and + on the card",
  awakeAgents: "the cup on the System card, or a word to the mascot",
  weatherTimes: "the large weather card, where a time says what it means",
  weatherPlaces: "the + on the large weather card",
  weatherAir: "a press on the large weather card",
  mindTold: "Rust: who the user has said yes to",
  mindAddress: "Rust: the user's own server, kept with its key",
  hooksInstalled: "Rust: what stands in Claude Code's file",
};

/** What the wizard asks for, too: nobody can answer that for the user. The language and the mascot come with their pages' own pickers. */
const ASKED_FIRST = ["buddy", "onboarded", "updateNotify"];

/** Commands that change a setting in Rust. */
const COMMANDS = { setDnd: ["dnd", "dndUntil"], buddyAway: ["buddyAway"], setIslandCard: ["islandPage", "islandHidden", "islandMedia"], setFocusMinutes: ["focusMinutes"], setAssistantTarget: ["assistantTarget"] };

/** One choice that makes several settings of itself: src/core/lively.ts. */
const CHOICES = { beLively: ["buddyWhen", "buddyRoam", "buddyMotion"] };

/** The settings a file of src/settings/ changes: `x.dnd = on`, `x.rules.push(…)`, `api.setDnd(…)`, `beLively(x, how)`. */
function changes(text) {
  const found = new Set();
  for (const [, field] of text.matchAll(/\b\w+\.(\w+)(?:\.\w+|\[[^\]\n]*\])*\s*(?:=(?![=>])|\+=|\.(?:push|splice|unshift|sort|reverse)\()/g)) if (FIELDS.includes(field)) found.add(field);
  for (const [, field] of text.matchAll(/\bx\[(\w+)\]\s*=(?![=>])/g)) if (field === "field") for (const f of ["quietFrom", "quietTo"]) found.add(f);
  for (const [command, fields] of Object.entries(COMMANDS)) if (text.includes(`api.${command}(`)) fields.forEach((f) => found.add(f));
  for (const [choice, fields] of Object.entries(CHOICES)) if (text.includes(`${choice}(x`)) fields.forEach((f) => found.add(f));
  return found;
}

test("a setting is changed on one page only", () => {
  const where = new Map(FIELDS.map((f) => [f, []]));
  for (const page of PAGES) for (const field of new Set(FILES[page].flatMap((file) => [...changes(read(file))]))) where.get(field).push(page);
  const wrong = [];
  for (const [field, pages] of where) {
    if (pages.length > 1) wrong.push(`${field}: on ${pages.join(" and ")}; one of them has to be a link (go("${pages[0]}/${field}"))`);
    if (!pages.length && !(field in KEPT)) wrong.push(`${field}: on no page. Is it kept by something else (KEPT), or has its row gone missing?`);
    if (pages.length && field in KEPT) wrong.push(`${field}: on ${pages[0]}, though ${KEPT[field]} changes it`);
  }
  assert.deepEqual(wrong, []);
});

test("nothing else in the window changes a setting, but what the wizard asks for", () => {
  const known = new Set([...Object.values(FILES).flat(), "wizard.ts", "store.ts", "mock.ts", "i18n.ts"]);
  const files = readdirSync(join(root, "src/settings"), { recursive: true }).map(String).filter((f) => f.endsWith(".ts") && !known.has(f.replaceAll("\\", "/")));
  const stray = files.flatMap((f) => [...changes(read(f))].map((field) => `${f}: ${field}`));
  assert.deepEqual(stray, []);
  assert.deepEqual([...changes(read("wizard.ts"))].sort(), ASKED_FIRST);
});

// ── One name for each thing ───────────────────────────────────────────────────

/** Every page, card and row by its name now. */
function names() {
  const all = tabs().map(({ id, title }) => [title, `the page ${id}`]);
  for (const c of SEARCH_INDEX) {
    if (c.title) all.push([t(c.title), `the card ${c.title} on ${c.tab}`]);
    for (const r of c.rows ?? []) all.push([t(r.label), `the row ${r.label} on ${c.tab}`]);
  }
  return all;
}

test("no two pages, cards or rows have the same name", () => {
  const wrong = new Set();
  everywhere((lang) => {
    const taken = new Map();
    for (const [name, what] of names()) {
      const key = name.toLocaleLowerCase(lang).replace(/[…?]/g, "").trim();
      if (taken.has(key)) wrong.add(`${lang} “${name}”: ${taken.get(key)}, and ${what}`);
      else taken.set(key, what);
    }
  });
  assert.deepEqual([...wrong], []);
});

test("the cards have the names here that they have on the island", () => {
  for (const lang of LANGS) {
    setLang(lang);
    for (const page of ["media", "day", "weather", "focus", "system"]) assert.equal(t(`cards.${page}`), islandText(`w.tab.${page}`), `${lang}: ${page}`);
  }
});

/** What has a name here and on the island: [here, there]. */
const ON_THE_ISLAND = [["now.pause", "hdr.pause"], ["now.resume", "hdr.resume"], ["hk.dnd", "as.cmd.dnd"]];
/** What has a name here and in the tray's menu (tray.rs). */
const IN_THE_TRAY = ["now.island", "quiet.dnd"];
/** One event, with a sound and a notification of its own. */
const EVENTS = [["snd.approval", "toastEv.approval"], ["snd.finish", "toastEv.finished"], ["snd.error", "toastEv.error"]];

test("a thing has the same name here, on the island and in the tray", () => {
  const wrong = [];
  for (const lang of LANGS) {
    setLang(lang);
    for (const [here, there] of ON_THE_ISLAND) if (t(here) !== islandText(there)) wrong.push(`${lang}: “${t(here)}” here, “${islandText(there)}” on the island (${there})`);
    for (const [sound, toast] of EVENTS) if (t(sound) !== t(toast)) wrong.push(`${lang}: “${t(sound)}” is heard, “${t(toast)}” is shown`);
  }
  const tray = text("src-tauri/src/tray.rs");
  for (const key of IN_THE_TRAY) {
    const [tr, en] = LANGS.map((lang) => (setLang(lang), t(key)));
    if (!tray.includes(`pick("${en}", "${tr}")`)) wrong.push(`the tray has no “${en}”, “${tr}” (${key})`);
  }
  assert.deepEqual(wrong, []);
});

// ── Everything is found ───────────────────────────────────────────────────────

/** The labels of the rows a page draws with a name of their own; those only for whoever has changed them (`ifChanged`) aside. */
function drawn(page) {
  let text = source(page);
  for (let at = text.indexOf("ifChanged("); at >= 0; at = text.indexOf("ifChanged(", at + 1)) {
    let end = at + "ifChanged(".length;
    for (let depth = 1; depth; end++) depth += text[end] === "(" ? 1 : text[end] === ")" ? -1 : 0;
    text = text.slice(0, at) + text.slice(end);
  }
  return [...text.matchAll(/\b(?:row|one|fold)\(\s*(?:"\w[\w-]*",\s*)?t\("([^"]+)"\)/g)].map((m) => m[1]);
}

test("every row a page draws is in the search", () => {
  const missing = [];
  for (const page of PAGES) {
    const known = new Set(SEARCH_INDEX.filter((c) => c.tab === page).flatMap((c) => [c.title, ...(c.rows ?? []).map((r) => r.label)]));
    for (const label of drawn(page)) if (!known.has(label)) missing.push(`${page}: ${label} (“${t(label)}”) isn't in search.ts`);
  }
  assert.deepEqual([...new Set(missing)], []);
});

test("a thing's own name finds it first", () => {
  const lost = [];
  everywhere((lang, system) => {
    for (const c of SEARCH_INDEX) {
      if (c.on && !c.on.includes(system)) continue;
      const here = (c.rows ?? []).filter((r) => !r.on || r.on.includes(system));
      for (const label of [c.title, ...here.map((r) => r.label)].filter(Boolean)) {
        const hits = searchSettings(t(label), tabs()).slice(0, 3);
        if (!hits.some((h) => h.tab === c.tab && (h.row ?? h.card) === t(label))) lost.push(`${lang}, ${system}: “${t(label)}” finds ${hits.map((h) => h.row ?? h.card ?? h.tabTitle).join(" | ")}`);
      }
    }
  });
  assert.deepEqual([...new Set(lost)], []);
});

// ── No more than one takes in ─────────────────────────────────────────────────

/** Lists of things of one kind may be longer: the agents, the shortcuts, the ways to get help. */
const LISTS = ["ajanlar", "kisayollar"];
const MOST_CARDS = 7;
const MOST_ROWS = 9;
const MOST_ON_A_PAGE = 18;

test("a page holds no more than a person takes in", () => {
  const full = [];
  for (const page of PAGES) {
    const cards = SEARCH_INDEX.filter((c) => c.tab === page);
    if (cards.length > MOST_CARDS && !LISTS.includes(page)) full.push(`${page} has ${cards.length} cards: fold what few need (ui.ts \`fold\`), or find it another place`);
    for (const c of cards) if ((c.rows?.length ?? 0) > MOST_ROWS && !LISTS.includes(page)) full.push(`${page}, ${c.title}: ${c.rows.length} rows on one card`);
    const rows = cards.reduce((n, c) => n + (c.rows?.length ?? 0), 0);
    if (rows > MOST_ON_A_PAGE) full.push(`${page} has ${rows} rows`);
  }
  assert.deepEqual(full, []);
});

test("a line under a card or a row is one line", () => {
  const long = [];
  everywhere((lang) => {
    for (const c of SEARCH_INDEX) {
      for (const key of [c.desc, ...(c.rows ?? []).map((r) => r.hint)].filter(Boolean)) {
        // What a Wayland desktop has to be told, and the names a sound file can have, are looked up, not read.
        if (key !== "hk.wayland" && key !== "sounds.ownHint" && t(key).length > 90) long.push(`${lang} ${key}: ${t(key).length} letters`);
      }
    }
  });
  assert.deepEqual([...new Set(long)], []);
});

// ── What leads there ──────────────────────────────────────────────────────────

test("an address is a page, or one thing on it", () => {
  assert.deepEqual([...TAB_IDS].sort(), [...PAGES].sort(), "tests/settings-pages.mjs knows every page");
  assert.deepEqual(placeOf("ada"), { tab: "ada" });
  assert.deepEqual(placeOf("kartlar/islandWeatherCity"), { tab: "kartlar", fk: "islandWeatherCity" });
  assert.deepEqual(placeOf("guvenlik/cat:ssh"), { tab: "guvenlik", fk: "cat:ssh" });
  for (const nowhere of [null, "", "nope", "constructor", "/ada", "hosgeldin"]) assert.equal(placeOf(nowhere), null, String(nowhere));
});

test("the pages of older versions lead to where their settings stand now", () => {
  // Every page 4.5 had: in the documents, on the web, in what a window remembers.
  const moved = { claude: "ajanlar/claude", chatgpt: "ajanlar/codex" };
  for (const was of ["genel", "maskot", "ada", "sesli", "claude", "chatgpt", "ajanlar", "prompts", "guvenlik", "kurallar", "gecmis", "bildirimler", "kisayollar", "hakkinda"]) {
    assert.deepEqual(placeOf(was), placeOf(moved[was] ?? was), was);
    assert.ok(placeOf(was), was);
  }
});

/** Whether a page draws something by this key (`data-fk`), or by one made from a list: `hk:${action}`. */
function standsOn(page, fk) {
  const [kind, name] = fk.split(":");
  if (kind === "fold") return new RegExp(`\\bfold\\(\\s*"${name}"`).test(source(page));
  return source(page).includes(`"${fk}"`) || (name != null && new RegExp(`fk"?: \`${kind}:\\$\\{`).test(source(page)));
}

test("every way into the settings leads somewhere", () => {
  const ways = [];
  for (const file of walk("src", ".ts")) for (const m of text(file).matchAll(/\b(?:openSettingsWindow|openSettings|go)\((?:"([^"]+)"|`([^`]+)`)/g)) ways.push([file, m[1] ?? m[2]]);
  for (const file of walk("src-tauri/src", ".rs")) for (const m of text(file).matchAll(/show_settings_window\([^)]*Some\("([^"]+)"\)/g)) ways.push([file, m[1]]);
  assert.ok(ways.length > 15, "they are found");
  const lost = [];
  for (const [file, address] of ways) {
    if (address === "hosgeldin") continue;
    const place = placeOf(address.replace(/\$\{[^}]*\}/, "codex"));
    if (!place) lost.push(`${file}: ${address}`);
    else if (place.fk && !address.includes("${") && !standsOn(place.tab, place.fk)) lost.push(`${file}: nothing on ${place.tab} is called ${place.fk}`);
  }
  assert.deepEqual(lost, []);
});

/** Other programs' settings: Windows', the ChatGPT app's. */
const NOT_OURS = ["speech.none", "agents.codexTrust"];

test("a page named in one of Nobi's texts is a page there is", () => {
  const wrong = [];
  const look = (what, words, lang) => {
    for (const [, page] of words.matchAll(lang === "tr" ? /(?<!Sistem )Ayarlar → ([^→.,;:()”"\\]+)/g : /(?<!System )Settings → ([^→.,;:()”"\\]+)/g)) {
      setLang(lang);
      // "Kurallar'da", "Kısayollar'a bak": the name is what stands at the beginning.
      if (!PAGES.some((id) => page.startsWith(titleOf(id)))) wrong.push(`${lang} ${what}: ${page.trim()}`);
    }
  };
  for (const { tr, en } of messageTables()) {
    for (const [key, words] of Object.entries(tr)) if (!NOT_OURS.includes(key.replace(/[@#].*$/, ""))) look(key, words, "tr");
    for (const [key, words] of Object.entries(en)) if (!NOT_OURS.includes(key.replace(/[@#].*$/, ""))) look(key, words, "en");
  }
  for (const file of walk("src-tauri/src", ".rs")) {
    const code = text(file).replace(/^\s*\/\/.*$/gm, "");
    look(file, code, "tr");
    look(file, code, "en");
  }
  assert.deepEqual(wrong, []);
});

/** What reads "Settings → …" in the documents and is another program's: Windows', the ChatGPT app's, GNOME's and GitHub's. */
const THEIRS = /^(Apps|Uygulamalar|Privacy & [Ss]ecurity|Gizlilik ve güvenlik|Hooks|Keyboard|Secrets and variables|Environments)\b/;
const DOCUMENTS = ["README.md", "README.tr.md", "PRIVACY.md", "SECURITY.md", "CONTRIBUTING.md", "NOTICE.md", "CODE_SIGNING_POLICY.md", "docs/install.md", "docs/kurulum.md", "docs/using.md", "docs/kullanim.md", "website/privacy.html", ".github/workflows/voice-model.yml"];

test("a path in the documents leads to a page, and each further step to a name there is", () => {
  const plain = (words) => words.replace(/\s+/g, " ").replace(/[….:,]+$/, "").trim().toLowerCase();
  const names = Object.fromEntries(LANGS.map((lang) => [lang, new Set(messageTables().flatMap((table) => Object.values(table[lang])).map(plain))]));
  const wrong = [];
  let paths = 0;
  for (const file of DOCUMENTS) {
    const words = text(file);
    // A path may go on in the next line; it ends with its bold letters, a bracket or a table's cell.
    for (const m of words.matchAll(/(?<!(?:System|Sistem)\s+)\b(Settings|Ayarlar)\s+→\s+([^*<\n()|;]+(?:\n\s*[^*<\n()|;]+)?)/g)) {
      const lang = m[1] === "Settings" ? "en" : "tr";
      const [page, ...steps] = m[2].replace(/\s+/g, " ").split(" → ");
      if (THEIRS.test(page)) continue;
      paths++;
      setLang(lang);
      const at = `${file}:${words.slice(0, m.index).split("\n").length}`;
      if (!PAGES.some((id) => page.startsWith(titleOf(id)))) wrong.push(`${at}: no page is called “${page.trim()}”`);
      for (const step of steps) {
        // What follows the name in its sentence isn't part of it: "Kısayollar'dan", "Agents, on Claude Code's card".
        const name = step.replace(/['’][a-zçğıöşü]{1,4}\b.*$/, "").split(/, |\. /)[0];
        if (!names[lang].has(plain(name))) wrong.push(`${at}: nothing in the app is called “${name.trim()}”`);
      }
    }
  }
  assert.ok(paths > 200, `${paths} paths are read`);
  assert.deepEqual(wrong, []);
});
