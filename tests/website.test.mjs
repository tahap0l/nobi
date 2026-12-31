// The website's pages are plain HTML that carries the Turkish text; i18n.js has
// both languages and swaps text and pictures before the first paint. What the
// one says and the other shows must be the same thing.

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LANGS } from "../src/i18n/core.ts";
import { MASCOT_THEMES } from "../src/core/mascot-theme.ts";
import { agents, fill, numbers } from "../scripts/website.mjs";
import { products, rows, sources } from "../website/data/compare.mjs";

const site = fileURLToPath(new URL("../website/", import.meta.url));
const read = (name) => readFileSync(`${site}${name}`, "utf8");
const PAGES = ["index.html", "compare.html", "404.html", "privacy.html", "public/demo/index.html"];
/** What runs on them, and what fills them as they are built. */
const SCRIPTS = ["public/site.js", "public/mascots.js", "public/live-demo.js", "lantern.ts", "hoard.ts", "playground.ts", "../scripts/website.mjs"];

/** The texts as the script holds them, without running the rest of it. */
const script = read("public/i18n.js");
const from = script.indexOf("  const COPY = {");
const COPY = new Function(`${script.slice(from, script.indexOf("\n  };\n", from) + 5)}; return COPY;`)();

/** `[attribute, key]` of everything on a page that the script translates; `data-name` is what the island at the top says of a part. */
const keysOf = (html) => [...html.matchAll(/data-(i18n(?:-aria|-alt|-title)?|name|frame)="(\w+)"/g)].map((m) => [m[1], m[2]]);

test("both languages say the same things", () => {
  assert.deepEqual(Object.keys(COPY.en), Object.keys(COPY.tr));
  for (const lang of ["tr", "en"]) {
    for (const [key, text] of Object.entries(COPY[lang])) assert.ok(text.trim(), `${lang}.${key} is empty`);
  }
});

test("a page's own text is the Turkish of its key", () => {
  for (const page of PAGES) {
    const html = read(page);
    for (const [, tag, key, text] of html.matchAll(/<(\w+)(?=[^>]*\sdata-i18n="(\w+)")[^>]*>(.*?)<\/\1>/gs)) {
      assert.ok(key in COPY.tr, `${page}: no text for ${key} (<${tag}>)`);
      assert.equal(text, COPY.tr[key], `${page}: ${key}`);
    }
    for (const [attribute, key] of keysOf(html)) assert.ok(key in COPY.tr, `${page}: no text for ${attribute} ${key}`);
    // What is only heard says the same as well.
    for (const [tag, attribute, key] of html.matchAll(/<[^>]*\sdata-i18n-(aria|alt|title)="(\w+)"[^>]*>/g)) {
      const name = attribute === "aria" ? "aria-label" : attribute;
      assert.equal(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1], COPY.tr[key], `${page}: ${key}`);
    }
  }
});

test("no text is left that nothing shows", () => {
  const scripts = [...SCRIPTS.map(read), script.slice(script.indexOf("\n  };\n", from))].join("\n");
  const shown = new Set(PAGES.flatMap((page) => keysOf(read(page)).map(([, key]) => key)));
  // What comes of each command once it is answered is asked for by the command's name (website/lantern.ts).
  for (const [, name] of read("index.html").matchAll(/data-case="(\w+)"/g)) shown.add(`why${name[0].toUpperCase()}${name.slice(1)}`);
  const idle = Object.keys(COPY.tr).filter((key) => !/^(title|desc)_/.test(key) && !shown.has(key) && !scripts.includes(`"${key}"`) && !scripts.includes(`dict.${key}`));
  assert.deepEqual(idle, []);
});

test("every picture is there in both languages, by night and by day", () => {
  const asked = new Set(PAGES.flatMap((page) => [...read(page).matchAll(/data-shot="([\w-]+)"/g)].map((m) => m[1])));
  assert.ok(asked.size > 0);
  for (const lang of ["tr", "en"]) {
    const files = new Set(readdirSync(`${site}public/shots/${lang}`));
    for (const name of asked) {
      for (const tone of ["", "-day"]) assert.ok(files.delete(`${name}${tone}.webp`), `${lang}/${name}${tone}.webp`);
    }
    // One nothing shows only makes the site heavier.
    assert.deepEqual([...files], [], `pictures no page shows (${lang})`);
  }
});

test("a page asks for no file that is not there", () => {
  // What vite.config.ts makes of the app's own files, and the built scripts.
  const made = /^(tones\.css|mascot-engine\.js|assets\/|island\/)/;
  for (const page of PAGES) {
    for (const [, name] of read(page).matchAll(/(?:href|src)="\/([^"#?]*)/g)) {
      if (!name || made.test(name)) continue;
      const file = name.endsWith("/") ? `${name}index.html` : name;
      assert.ok(existsSync(`${site}${file}`) || existsSync(`${site}public/${file}`), `${page}: /${name}`);
    }
  }
});

test("the download buttons ask for files every release has", () => {
  const release = readFileSync(`${site}../.github/workflows/release.yml`, "utf8");
  const asked = [...read("index.html").matchAll(/releases\/latest\/download\/([\w.-]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(asked).size, 4);
  for (const file of asked) assert.ok(release.includes(` out/${file}\n`), file);
});

test("the site tells of the version it is released with", () => {
  const { version } = JSON.parse(readFileSync(`${site}../package.json`, "utf8"));
  const changelog = readFileSync(`${site}../CHANGELOG.md`, "utf8");
  const index = read("index.html");
  const told = {
    "first in the news": /id="new"[\s\S]*?<h3>([^<]+)<\/h3>/,
    "at the top": /<a href="#new"><b>([^<]+)<\/b>/,
    "by the downloads": /class="download-latest">[\s\S]*?<b>([^<]+)<\/b>/,
  };
  // While the next version is being made, its news may stand here already, in all three places at once.
  const inWork = /^## \[Unreleased\]\s+(?!## \[)\S/m.test(changelog);
  const news = index.match(told["first in the news"])?.[1] ?? "";
  const isNext = inWork && news.localeCompare(version, "en", { numeric: true }) > 0;
  for (const [where, pattern] of Object.entries(told)) assert.equal(index.match(pattern)?.[1], isNext ? news : version, where);
  // Its day is the changelog's, once that has one.
  const day = changelog.match(new RegExp(`^## \\[${news.replaceAll(".", "\\.")}\\] - (\\S+)`, "m"))?.[1];
  for (const part of ['id="new"', 'class="download-latest"']) {
    const said = index.slice(index.indexOf(part)).match(/<time datetime="([^"]+)"/)?.[1];
    if (day) assert.equal(said, day, `the day of ${news}: ${part}`);
  }
  assert.match(fill(read("compare.html")), new RegExp(`Nobi<small>${version.replaceAll(".", "\\.")}</small>`), "the column of its own on the page beside the others");
  // A browser keeps the old styles and scripts as long as their address stays the same.
  for (const page of PAGES) {
    const kept = [...read(page).matchAll(/\?v=([\d.]+)/g)].map((m) => m[1]);
    assert.ok(kept.length > 2, page);
    assert.deepEqual([...new Set(kept)], [version], page);
  }
});

test("a page asks nobody else for anything", () => {
  for (const page of PAGES) {
    const html = read(page);
    for (const [tag] of html.matchAll(/<(?:script|img|iframe|source|video|audio|embed|object)\b[^>]*>/g)) assert.doesNotMatch(tag, /(?:src|data|srcset)="(?!\/)/, `${page}: ${tag}`);
    for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) assert.ok(tag.includes('rel="canonical"') || /href="\/(?!\/)/.test(tag), `${page}: ${tag}`);
    assert.match(html, /default-src 'self'/, page);
  }
  for (const name of SCRIPTS) assert.doesNotMatch(read(name).replace(/^\s*\/\/.*$/gm, ""), /fetch\(|XMLHttpRequest|sendBeacon|document\.cookie/, name);
});

test("every page has the same head and foot", () => {
  const part = (html, tag) => html.match(new RegExp(`<${tag} class="site-${tag}">[\\s\\S]*?</${tag}>`))[0]
    // On the first page the ways lead down the page, and somebody waits there.
    .replaceAll('href="/#', 'href="#').replace(/\n\s*<!--[\s\S]*?-->/g, "").replace(' data-level="critical"', "").replace(/(data-isle-says)[^<]*/, "$1");
  for (const tag of ["header", "footer"]) {
    for (const page of PAGES.slice(1)) assert.equal(part(read(page), tag), part(read("index.html"), tag), `${page}: ${tag}`);
  }
});

test("the name stands on every page as it is drawn, and is read out as a way home", () => {
  for (const name of PAGES) {
    const brands = [...read(name).matchAll(/<a class="brand"([^>]*)>(.*?)<\/a>/g)];
    assert.equal(brands.length, 2, `${name}: at the top and at the foot`);
    for (const [, about, inside] of brands) {
      assert.equal(inside, "{{logo}}", name);
      assert.match(about, /aria-label="[^"]+" data-i18n-aria="homeLabel"/, name);
    }
    assert.equal(fill(read(name)).match(/<svg class="logo"/g).length, 2, name);
  }
  // Without the stylesheet it has a size all the same.
  assert.match(read("data/logo.svg"), /^<svg [^>]*width="\d+" height="\d+"/);
});

test("no number is written by hand", () => {
  for (const name of [...PAGES, "public/i18n.js"]) assert.doesNotMatch(fill(read(name)), /\{\{/, name);
  for (const lang of ["tr", "en"]) {
    for (const [key, text] of Object.entries(COPY[lang])) assert.doesNotMatch(text, /\d[\d.,]* (?:test|maskot|mascot|ajan|agent|dil|language)/i, `${lang}.${key}`);
  }
  const counted = numbers();
  assert.equal(counted.mascots, Object.keys(MASCOT_THEMES).length);
  assert.equal(counted.languages, Object.keys(LANGS).length);
  // The test counts itself among them.
  assert.ok(counted.pageTests > 1000 && counted.rustTests > 1000 && counted.tests === counted.pageTests + counted.rustTests);
});

test("the agents on the page are those of the installation guide, and can do what it says", () => {
  const guide = readFileSync(`${site}../docs/install.md`, "utf8");
  const table = guide.slice(guide.indexOf("| Agent | Its permission requests"));
  const told = table.slice(0, table.indexOf("\n\n")).split("\n").slice(2).flatMap((row) => {
    const [names, requests, brake, tell] = row.split("|").slice(1).map((cell) => cell.trim());
    return names.split(", ").map((name) => ({ name, answers: /\bon the island/i.test(requests), brake: brake !== "—", tell: tell.startsWith("Yes") }));
  });
  assert.deepEqual(agents().map(({ id, ...agent }) => agent), told);
  // And those the relay has a row for.
  const relay = readFileSync(`${site}../hook/src/table.rs`, "utf8");
  const known = [...relay.split("pub const ROWS")[1].split("\n];")[0].matchAll(/\btag: "([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(agents().map(({ id }) => id).sort(), known.sort());
});

test("what the page says can be checked is held by a test of that name", () => {
  const check = read("index.html").match(/id="check"[\s\S]*?<\/section>/)[0];
  const proofs = [...check.matchAll(/href="https:\/\/github\.com\/tahap0l\/nobi\/blob\/main\/([^"]+)"[^>]*><code>([^<]+)<\/code>/g)];
  assert.equal(proofs.length, 6);
  for (const [, file, name] of proofs) {
    const source = readFileSync(`${site}../${file}`, "utf8");
    const at = Math.max(source.indexOf(`fn ${name}(`), source.indexOf(`test("${name}"`));
    assert.ok(at > 0, `${file}: ${name}`);
    if (file.endsWith(".rs")) assert.match(source.slice(at - 60, at), /#\[test\]\s*$/, `${name} is run`);
  }
});

test("every link into the guides leads to a heading that is there", () => {
  // GitHub's own way from a heading to its address.
  const slug = (heading) => heading.replace(/<[^>]+>/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
  const headings = {};
  const texts = [...PAGES.map(read), ...Object.values(COPY.tr), ...Object.values(COPY.en)].join("\n");
  const links = new Set([...texts.matchAll(/blob\/main\/(docs\/[\w-]+\.md)#([^"\\]+)/g)].map(([, file, at]) => `${file}#${at}`));
  assert.ok(links.size > 30);
  for (const link of links) {
    const [file, at] = link.split("#");
    headings[file] ??= new Set([...readFileSync(`${site}../${file}`, "utf8").matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => slug(heading)));
    assert.ok(headings[file].has(decodeURIComponent(at)), link);
  }
});

test("beside the others: an answer for everyone in every row, and where each was read", () => {
  const used = new Set();
  const ids = products.map(({ id }) => id);
  for (const row of rows) {
    if (row.group) continue;
    assert.deepEqual(Object.keys(row).sort(), ["what", ...ids].sort(), row.what.en);
    for (const id of ids) {
      const { says, from: source } = row[id];
      const where = `${row.what.en}: ${id}`;
      if (says) assert.ok(says.tr && says.en, where);
      // Of Nobi's own the code speaks; of the others what they write themselves.
      if (id === "nobi") assert.equal(source, null, where);
      else assert.ok(source in sources, where);
      if (source) used.add(source);
    }
  }
  assert.deepEqual(Object.keys(sources).filter((key) => !used.has(key)), [], "documents no answer was read in");
  for (const { url } of Object.values(sources)) assert.match(url, /^https:\/\//);
  // What they have and Nobi hasn't is there: without it nobody believes the rest.
  assert.ok(rows.filter((row) => row.nobi?.has === "no").length >= 3);
});
