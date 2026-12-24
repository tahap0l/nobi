// The website's pages are plain HTML that carries the Turkish text; i18n.js has
// both languages and swaps text and pictures before the first paint. What the
// one says and the other shows must be the same thing.

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("../website/", import.meta.url));
const read = (name) => readFileSync(`${site}${name}`, "utf8");
const PAGES = ["index.html", "404.html", "privacy.html", "code-signing.html", "public/demo/index.html"];

/** The texts as the script holds them, without running the rest of it. */
const script = read("public/i18n.js");
const from = script.indexOf("  const COPY = {");
const COPY = new Function(`${script.slice(from, script.indexOf("\n  };\n", from) + 5)}; return COPY;`)();

/** `[attribute, key]` of everything on a page that the script translates. */
const keysOf = (html) => [...html.matchAll(/data-(i18n(?:-aria|-alt|-title)?)="(\w+)"/g)].map((m) => [m[1], m[2]]);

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
  }
});

test("no text is left that nothing shows", () => {
  const scripts = ["public/site.js", "public/mascots.js", "public/live-demo.js"].map(read).join("\n");
  const shown = new Set(PAGES.flatMap((page) => keysOf(read(page)).map(([, key]) => key)));
  const idle = Object.keys(COPY.tr).filter((key) => !/^(title|desc)_/.test(key) && !shown.has(key) && !scripts.includes(`"${key}"`));
  assert.deepEqual(idle, []);
});

test("every picture is there in both languages, by night and by day", () => {
  const asked = new Set(PAGES.flatMap((page) => [...read(page).matchAll(/data-shot="([\w-]+)"/g)].map((m) => m[1])));
  assert.ok(asked.size > 10);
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
  // A browser keeps the old styles and scripts as long as their address stays the same.
  for (const page of PAGES) {
    const kept = [...read(page).matchAll(/\?v=([\d.]+)/g)].map((m) => m[1]);
    assert.ok(kept.length > 2, page);
    assert.deepEqual([...new Set(kept)], [version], page);
  }
});
