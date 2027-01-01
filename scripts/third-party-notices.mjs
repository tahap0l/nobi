// Writes public/THIRD-PARTY-NOTICES.txt: the licences of the open-source
// packages Nobi is built from — the Rust crates of its two programs (nobi and
// the relay, nobi-hook) on Windows, macOS and Linux, and the npm packages
// bundled into its windows. Vite copies public/ into dist/, Tauri embeds dist/
// in the app on every platform, and Settings → About shows the file.
//
// Each crate's own licence files are copied as they are. A crate that ships
// none gets the standard text of a licence it offers (MIT or BSD-3-Clause with
// its authors' names, the MPL-2.0 text another crate ships); failing that, a
// release build stops rather than ship it without one. Identical texts are printed once,
// with every package they cover. Development-only crates are left out; build
// scripts and macros stay in, as their output is part of the programs.
//
//   node scripts/third-party-notices.mjs          (a release build: fails when it can't)
//   node scripts/third-party-notices.mjs --soft   (`npm run dev`: warns and writes a stub)

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The targets Nobi ships for. */
export const PLATFORMS = [
  "x86_64-pc-windows-msvc",
  "x86_64-apple-darwin",
  "aarch64-apple-darwin",
  "x86_64-unknown-linux-gnu",
];

/** A crate's or package's licence and notice files, in its top folder… */
const LICENCE_FILE = /^(?:licen[cs]e|copying|copyright|notice|unlicense)(?:[-._].*)?$/i;
/** …but not its code or data that happens to be named so (`license.rs`). */
const NOT_TEXT = /\.(?:rs|toml|py|sh|bat|ps1|[cm]?js|ts|json|ya?ml|c|h|cc|cpp|hpp|go|rb|pl|in|lock|html?|css|svg|png|jpe?g|gif|ico)$/i;

export const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export const BSD_3 = `Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

/** One text as it is printed: line endings, a BOM and trailing spaces evened out. */
export function normalise(text) {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
}

/** The licence files in `dir` (plus Cargo's `license-file`), sorted by name. */
export function licenceFiles(dir, extra) {
  let names = [];
  try {
    names = readdirSync(dir).filter((name) => LICENCE_FILE.test(name) && !NOT_TEXT.test(name));
  } catch {
    return [];
  }
  if (extra && !names.includes(extra)) names.push(extra);
  return names
    .filter((name) => {
      try {
        return statSync(join(dir, name)).isFile();
      } catch {
        return false;
      }
    })
    .sort()
    .map((name) => normalise(readFileSync(join(dir, name), "utf8")))
    .filter(Boolean);
}

/** The licences an SPDX expression lets one choose from, when it is a plain choice. */
export function choices(expression) {
  if (!expression || /\bAND\b|\bWITH\b|[()]/.test(expression)) return [];
  return expression
    .split(/\s+OR\s+|\s*\/\s*/)
    .map((id) => id.trim())
    .filter(Boolean);
}

/** The holders a standard text names: the crate's authors, or its name. */
function holders(entry) {
  const authors = (entry.authors ?? []).filter(Boolean);
  return authors.length ? authors.join(", ") : `the ${entry.name} authors`;
}

/**
 * The text for an entry that ships no licence file: a standard text it offers,
 * or null. `shipped` maps an SPDX id to a text other packages ship for it.
 */
export function standardText(entry, shipped) {
  const offered = choices(entry.license);
  if (offered.includes("MIT")) return `MIT License\n\nCopyright (c) ${holders(entry)}\n\n${MIT}`;
  if (offered.includes("BSD-3-Clause")) return `BSD 3-Clause License\n\nCopyright (c) ${holders(entry)}\n\n${BSD_3}`;
  for (const id of offered) if (shipped.has(id)) return shipped.get(id);
  return null;
}

/**
 * The whole file. `entries`: { name, version, license, source, texts[] }.
 * Returns { text, missing }: the packages that have no text at all.
 */
export function render(entries, intro) {
  const sorted = [...entries].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, "en", { numeric: true }));
  const texts = new Map();
  const missing = [];
  const lines = [];
  for (const entry of sorted) {
    const refs = entry.texts.map((text) => {
      if (!texts.has(text)) texts.set(text, { id: texts.size + 1, users: [] });
      const known = texts.get(text);
      known.users.push(`${entry.name} ${entry.version}`);
      return `[${known.id}]`;
    });
    if (!refs.length) missing.push(entry);
    const licence = entry.license || "licence not stated";
    lines.push(`${entry.name} ${entry.version} — ${licence} — ${entry.source}${refs.length ? `  ${refs.join(" ")}` : "  (no licence text in the package: see its source)"}`);
  }
  const out = [intro.trimEnd(), "", "PACKAGES", "--------", ...lines, "", "LICENCE TEXTS", "-------------"];
  for (const [text, { id, users }] of texts) {
    out.push("", `[${id}] ${users.join(", ")}`, "", text, "", "-".repeat(78));
  }
  return { text: `${out.join("\n")}\n`, missing };
}

/** Packages reachable from the workspace members, dev-only edges left out, on every platform. */
export function cargoEntries(root) {
  const byId = new Map();
  for (const platform of PLATFORMS) {
    const meta = JSON.parse(
      execFileSync(
        "cargo",
        ["metadata", "--format-version", "1", "--locked", "--filter-platform", platform],
        { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] },
      ),
    );
    const members = new Set(meta.workspace_members);
    const packages = new Map(meta.packages.map((p) => [p.id, p]));
    const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
    const queue = [...members];
    const seen = new Set(queue);
    while (queue.length) {
      const node = nodes.get(queue.pop());
      for (const dep of node?.deps ?? []) {
        if (dep.dep_kinds.every((k) => k.kind === "dev") || seen.has(dep.pkg)) continue;
        seen.add(dep.pkg);
        queue.push(dep.pkg);
      }
    }
    for (const id of seen) {
      if (members.has(id) || byId.has(id)) continue;
      byId.set(id, packages.get(id));
    }
  }
  return [...byId.values()].map((p) => ({
    name: p.name,
    version: p.version,
    license: p.license ?? "",
    authors: (p.authors ?? []).map((a) => a.trim()),
    source: p.repository || `https://crates.io/crates/${p.name}/${p.version}`,
    texts: licenceFiles(dirname(p.manifest_path), p.license_file),
  }));
}

/** The npm packages bundled into the windows: package.json's dependencies, and Vite's own preload helper. */
export function npmEntries(root) {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const entries = [];
  for (const name of [...Object.keys(pkg.dependencies ?? {}), "vite"]) {
    const dir = join(root, "node_modules", name);
    const meta = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    let texts = licenceFiles(dir).filter((text) => !/^SPDX-License-Identifier:/m.test(text) || text.length > 200);
    // Vite's file goes on to the licences of what it bundles into itself, which
    // is not what it puts in Nobi's pages (only its small preload helper).
    if (name === "vite") texts = texts.map((text) => text.split(/^# Licenses of bundled dependencies/m)[0].trimEnd());
    const repo = typeof meta.repository === "string" ? meta.repository : meta.repository?.url;
    entries.push({
      name: name === "vite" ? "vite (its preload helper)" : name,
      version: meta.version,
      license: meta.license ?? "",
      authors: [],
      source: (repo ?? `https://www.npmjs.com/package/${name}`).replace(/^git\+/, "").replace(/\.git$/, ""),
      texts,
    });
  }
  return entries;
}

const HOLIDAYS = `Copyright (c) Vacanza Team and individual contributors (see CONTRIBUTORS file)
Copyright (c) dr-prodigy <dr.prodigy.github@gmail.com>, 2017-2023
Copyright (c) ryanss <ryanssdev@icloud.com>, 2014-2017

All rights reserved.

${MIT}`;

/**
 * What was taken over as data and is no package of the app: Unicode's table of what Windows calls the time zones
 * (src-tauri/src/agenda/calendars/zones.rs), whose licence is the one the crates made of the same data ship, and
 * the public holidays (holidays.txt beside it, scripts/holiday-table.py).
 */
export function dataEntries(crates) {
  const texts = crates.find((entry) => entry.license === "Unicode-3.0" && entry.texts.length)?.texts ?? [];
  return [
    { name: "Unicode CLDR windowsZones", version: "(a table)", license: "Unicode-3.0", source: "https://cldr.unicode.org", texts },
    { name: "holidays", version: "0.111 (a table)", license: "MIT", source: "https://github.com/vacanza/holidays", texts: [HOLIDAYS] },
  ];
}

/** Where the marks of AIs and agents were taken from (src/assets/marks/README.md): a file or two out of each. */
export function markEntries() {
  const one = (name, version, source, owner) => ({ name, version, license: "MIT", source, texts: [`${owner}\n\n${MIT}`] });
  return [
    one("@openai/apps-sdk-ui", "0.2.2 (a mark)", "https://www.npmjs.com/package/@openai/apps-sdk-ui", "Copyright 2025 OpenAI"),
    one("@thesvg/icons", "4.1.8 (a mark)", "https://github.com/glincker/thesvg", "MIT License\n\nCopyright (c) 2025 thesvg.org"),
  ];
}

/** What is built from sources that stand in Nobi's own: the framework that tells what plays on a Mac. */
export function sourceEntries(root) {
  const dir = join(root, "src-tauri", "macos", "mediaremote");
  const version = /tag `v([\d.]+)`/.exec(readFileSync(join(dir, "ORIGIN.md"), "utf8"))?.[1] ?? "";
  return [{
    name: "mediaremote-adapter",
    version: `${version} (macOS)`,
    license: "BSD-3-Clause",
    source: "https://github.com/ungive/mediaremote-adapter",
    texts: licenceFiles(dir),
  }];
}

/** What the relays for other machines have in them that a program for one system finds there: a C library (scripts/far-relays.mjs). */
export function relayEntries() {
  const text = `Copyright © 2005-2020 Rich Felker, et al.\n\n${MIT}`;
  return [{ name: "musl", version: "1.2 (in the relays for other machines)", license: "MIT", source: "https://musl.libc.org", texts: [text] }];
}

export const INTRO = `Third-party software in Nobi
============================

Nobi is released under the MIT License (see LICENSE in its source,
https://github.com/tahap0l/nobi). It is built from the open-source packages
listed below: the Rust crates its two programs (nobi and the relay, nobi-hook)
are compiled from, for Windows, macOS and Linux, and the npm packages bundled
into its windows. Each is used under the licence named next to it. The texts
of those licences follow, each once, after the packages it covers.

Parts of Nobi's window, pipe and hook-install plumbing are adapted from
MIT-licensed code, (c) 2026 Louis Raillé; NOTICE.md in Nobi's source lists
them.
The Windows installer is built from a modified copy of Tauri's NSIS template
(https://github.com/tauri-apps/tauri, Apache-2.0 OR MIT, (c) 2017 - Present
Tauri Apps Contributors), under the same licences as the tauri crates below.
The Linux AppImage also carries system libraries from Ubuntu (GStreamer among
them, mostly under the LGPL); their licences and sources are those of the
Ubuntu packages they come from (https://packages.ubuntu.com).
The names and marks of the AIs and agents Nobi works with belong to their
owners, who have nothing to do with Nobi. A licence below for a file with such
a mark in it is one for the file.

Generated by scripts/third-party-notices.mjs from Cargo.lock and package.json.`;

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const out = join(root, "public", "THIRD-PARTY-NOTICES.txt");
  const soft = process.argv.includes("--soft");
  try {
    const cargo = cargoEntries(root);
    // Standard texts another package ships, for one that ships none.
    const shipped = new Map();
    for (const entry of cargo) {
      if (entry.license === "MPL-2.0" && entry.texts.length === 1 && !shipped.has("MPL-2.0")) {
        shipped.set("MPL-2.0", entry.texts[0]);
      }
    }
    for (const entry of cargo) {
      if (entry.texts.length) continue;
      const text = standardText(entry, shipped);
      if (text) entry.texts = [text];
    }
    const { text, missing } = render([...cargo, ...npmEntries(root), ...dataEntries(cargo), ...sourceEntries(root), ...relayEntries(), ...markEntries()], INTRO);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, text);
    console.log(`third-party-notices: ${cargo.length} crates, ${(text.length / 1024).toFixed(0)} KiB → public/THIRD-PARTY-NOTICES.txt`);
    if (missing.length) {
      // A copy that ships without the notice its licence asks for is the
      // problem this file exists to prevent: a build stops, `--soft` warns.
      const names = missing.map((entry) => `${entry.name} ${entry.version} (${entry.license})`);
      throw new Error(`no licence text found for ${names.join(", ")}: add one to standardText() or the package's entry`);
    }
  } catch (err) {
    if (!soft) throw err;
    if (!existsSync(out)) {
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${INTRO}\n\n(This is a development build: the list is made when Nobi is built.)\n`);
    }
    console.warn(`third-party-notices: skipped (${err.message.split("\n")[0]})`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
