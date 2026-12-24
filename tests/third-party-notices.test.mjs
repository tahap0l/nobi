// scripts/third-party-notices.mjs: which texts a package gets, and how the
// file is put together. Only the parts that need no cargo run here.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BSD_3, MIT, choices, dataEntries, licenceFiles, markEntries, normalise, render, standardText } from "../scripts/third-party-notices.mjs";

test("texts are evened out: BOM, line endings, trailing spaces, blank edges", () => {
  assert.equal(normalise("\uFEFF\r\n\r\nMIT License  \r\nline\r\n\r\n"), "MIT License\nline");
});

test("a licence expression offers its choices only when it is a plain choice", () => {
  assert.deepEqual(choices("MIT OR Apache-2.0"), ["MIT", "Apache-2.0"]);
  assert.deepEqual(choices("MIT/Apache-2.0"), ["MIT", "Apache-2.0"]);
  assert.deepEqual(choices("Zlib OR Apache-2.0 OR MIT"), ["Zlib", "Apache-2.0", "MIT"]);
  assert.deepEqual(choices("ISC AND (Apache-2.0 OR ISC)"), []);
  assert.deepEqual(choices("Apache-2.0 WITH LLVM-exception"), []);
  assert.deepEqual(choices(""), []);
});

test("a package without licence files gets a standard text it offers", () => {
  const shipped = new Map([["MPL-2.0", "Mozilla Public License Version 2.0"]]);
  const mit = standardText({ name: "objc2", license: "Zlib OR Apache-2.0 OR MIT", authors: ["Mads <m@example.org>"] }, shipped);
  assert.ok(mit.startsWith("MIT License\n\nCopyright (c) Mads <m@example.org>\n\n"));
  assert.ok(mit.endsWith(MIT));
  const bsd = standardText({ name: "alloc-stdlib", license: "BSD-3-Clause", authors: [] }, shipped);
  assert.ok(bsd.includes("Copyright (c) the alloc-stdlib authors") && bsd.endsWith(BSD_3));
  assert.equal(standardText({ name: "selectors", license: "MPL-2.0", authors: [] }, shipped), "Mozilla Public License Version 2.0");
  assert.equal(standardText({ name: "odd", license: "CDLA-Permissive-2.0", authors: [] }, shipped), null);
  assert.equal(standardText({ name: "both", license: "ISC AND MIT", authors: [] }, shipped), null);
});

test("licence files are read from the package's top folder, its license-file too", () => {
  const dir = mkdtempSync(join(tmpdir(), "nobi-notices-"));
  try {
    writeFileSync(join(dir, "LICENSE-MIT"), "MIT text\r\n");
    writeFileSync(join(dir, "COPYING"), "copying text");
    writeFileSync(join(dir, "README.md"), "not a licence");
    writeFileSync(join(dir, "license.rs"), "pub fn license() {}");
    mkdirSync(join(dir, "LICENSES"));
    mkdirSync(join(dir, "docs"));
    writeFileSync(join(dir, "docs", "TERMS.txt"), "terms");
    assert.deepEqual(licenceFiles(dir, "docs/TERMS.txt"), ["copying text", "MIT text", "terms"]);
    assert.deepEqual(licenceFiles(join(dir, "missing")), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Unicode's table of time zones comes with Unicode's licence", () => {
  const crates = [{ license: "MIT", texts: ["mit"] }, { license: "Unicode-3.0", texts: [] }, { license: "Unicode-3.0", texts: ["UNICODE LICENSE V3"] }];
  assert.deepEqual(dataEntries(crates)[0].texts, ["UNICODE LICENSE V3"]);
  assert.match(render(dataEntries(crates), "").text, /Unicode CLDR windowsZones \(a table\) — Unicode-3\.0 — https:\/\/cldr\.unicode\.org {2}\[\d\]/);
  assert.equal(render(dataEntries([]), "").missing.length, 1, "without it a release build stops");
});

test("the holidays come with the licence of the package that knows them", () => {
  const holidays = dataEntries([]).find((entry) => entry.name === "holidays");
  assert.ok(holidays.texts[0].startsWith("Copyright (c) Vacanza Team") && holidays.texts[0].endsWith(MIT));
});

test("the marks come with the licence of what each was taken out of, as their README names it", () => {
  const about = readFileSync(new URL("../src/assets/marks/README.md", import.meta.url), "utf8");
  for (const { name, version, texts: [text] } of markEntries()) {
    assert.ok(about.includes(name), name);
    const [number] = /^\d[\d.]+/.exec(version) ?? [""];
    assert.ok(about.includes(number), `${name} ${number}`);
    assert.match(text, /^(?:MIT License\n\n)?Copyright (?:\(c\) )?\S/);
    assert.ok(text.endsWith(MIT), name);
  }
});

test("each text is printed once, after every package it covers", () => {
  const entries = [
    { name: "zeta", version: "1.0.0", license: "MIT", source: "https://z", texts: ["shared"] },
    { name: "alpha", version: "2.0.0", license: "MIT OR Apache-2.0", source: "https://a", texts: ["shared", "apache"] },
    { name: "alpha", version: "10.0.0", license: "MIT", source: "https://a", texts: ["shared"] },
    { name: "bare", version: "0.1.0", license: "Custom", source: "https://b", texts: [] },
  ];
  const { text, missing } = render(entries, "Intro");
  assert.equal(text.split("\nshared\n").length, 2, "the shared text once");
  assert.match(text, /^\[1\] alpha 2\.0\.0, alpha 10\.0\.0, zeta 1\.0\.0$/m);
  assert.match(text, /^alpha 2\.0\.0 — MIT OR Apache-2\.0 — https:\/\/a {2}\[1\] \[2\]$/m);
  assert.match(text, /^bare 0\.1\.0 — Custom — https:\/\/b {2}\(no licence text in the package: see its source\)$/m);
  assert.deepEqual(missing.map((e) => e.name), ["bare"]);
  // Packages in name order, versions in numeric order.
  const order = [...text.matchAll(/^(\w+) ([\d.]+) — /gm)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(order, ["alpha 2.0.0", "alpha 10.0.0", "bare 0.1.0", "zeta 1.0.0"]);
  assert.ok(text.startsWith("Intro\n"));
});
