// The relays for other machines on their way into a package (scripts/far-relays.mjs): only static ones go, both or none, and
// the release can't go out without them (.github/workflows/release.yml).

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { KINDS, MOST, bothIn, check, take, wrongWith } from "../scripts/far-relays.mjs";
import { relayEntries } from "../scripts/third-party-notices.mjs";

const root = mkdtempSync(join(tmpdir(), "nobi-relays-"));
after(() => rmSync(root, { recursive: true, force: true }));
const folder = (name) => (mkdirSync(join(root, name), { recursive: true }), join(root, name));

/** As much of a program for 64-bit Linux as is looked at: `heads` are [kind, entries of the dynamic section]. */
function program(machine, heads = [[1, []]], tail = "") {
  const bytes = Buffer.alloc(64 + heads.length * 56 + 512);
  bytes.writeUInt32BE(0x7f454c46, 0);
  [bytes[4], bytes[5]] = [2, 1];
  bytes.writeUInt16LE(machine, 18);
  bytes.writeBigUInt64LE(64n, 32);
  bytes.writeUInt16LE(56, 54);
  bytes.writeUInt16LE(heads.length, 56);
  let at = 64 + heads.length * 56;
  heads.forEach(([kind, entries], i) => {
    const head = 64 + i * 56;
    bytes.writeUInt32LE(kind, head);
    bytes.writeBigUInt64LE(BigInt(at), head + 8);
    bytes.writeBigUInt64LE(BigInt(entries.length * 16), head + 32);
    for (const tag of entries) (bytes.writeBigUInt64LE(BigInt(tag), at), (at += 16));
  });
  return Buffer.concat([bytes, Buffer.from(tail)]);
}
const [LOAD, DYNAMIC, INTERP] = [1, 2, 3];
const X86 = KINDS.x86_64.machine;

test("only a program that needs nothing of the system it was built on is one", () => {
  assert.equal(wrongWith(program(X86), "x86_64"), null);
  // A static one that can lie anywhere in the memory has a dynamic section, too: with nothing NEEDED (1) in it.
  assert.equal(wrongWith(program(X86, [[LOAD, []], [DYNAMIC, [5, 6, 0]]]), "x86_64"), null);
  assert.match(wrongWith(program(X86, [[DYNAMIC, [5, 1, 0]]]), "x86_64"), /library/);
  assert.match(wrongWith(program(X86, [[LOAD, []], [INTERP, []]]), "x86_64"), /loader/);
  assert.match(wrongWith(program(X86), "aarch64"), /isn't for aarch64/);
  assert.match(wrongWith(Buffer.from("#!/bin/sh\nexit 0\n".repeat(9)), "x86_64"), /no program/);
  assert.match(wrongWith(Buffer.concat([program(X86), Buffer.alloc(MOST)]), "x86_64"), /more than/);
});

test("a package gets both or is not built, and the app is told what they are", () => {
  const from = folder("made");
  writeFileSync(join(from, "nobi-hook-x86_64"), program(X86, undefined, "one"));
  assert.throws(() => take(from, folder("to")), /nobi-hook-aarch64 isn't in/);
  writeFileSync(join(from, "nobi-hook-aarch64"), program(X86, undefined, "two"));
  assert.throws(() => take(from, folder("to")), /isn't for aarch64/);
  const other = program(KINDS.aarch64.machine, undefined, "two");
  writeFileSync(join(from, "nobi-hook-aarch64"), other);
  const sums = take(from, folder("to"));
  assert.equal(sums.NOBI_FAR_AARCH64, createHash("sha256").update(other).digest("hex"));
  assert.deepEqual(Object.keys(sums), ["NOBI_FAR_X86_64", "NOBI_FAR_AARCH64"]);
  assert.deepEqual(gunzipSync(readFileSync(join(root, "to", "nobi-hook-aarch64.gz"))), other);
  const { resources } = JSON.parse(readFileSync(join(root, "to", "tauri.json"), "utf8")).bundle;
  assert.equal(resources["../target/far/nobi-hook-x86_64.gz"], "far/nobi-hook-x86_64.gz");

  // In the package: the files where relays.rs looks for them, and a program that was told of these and no others.
  const rust = readFileSync(new URL("../src-tauri/src/far/relays.rs", import.meta.url), "utf8");
  for (const word of ["nobi-hook-x86_64", "nobi-hook-aarch64", "NOBI_FAR_X86_64", "NOBI_FAR_AARCH64", "far/{file}.gz"]) assert.ok(rust.includes(`"${word}"`), word);
  const app = folder("package/usr/lib/Nobi/far");
  for (const arch of Object.keys(KINDS)) writeFileSync(join(app, `nobi-hook-${arch}.gz`), readFileSync(join(root, "to", `nobi-hook-${arch}.gz`)));
  const nobi = join(folder("package/usr/bin"), "nobi");
  writeFileSync(nobi, `…${sums.NOBI_FAR_X86_64}…`);
  assert.throws(() => check(join(root, "package")), /doesn't know the relay for aarch64/);
  writeFileSync(nobi, `…${sums.NOBI_FAR_X86_64}…${sums.NOBI_FAR_AARCH64}…`);
  assert.deepEqual(check(join(root, "package")).map(({ arch }) => arch), ["x86_64", "aarch64"]);
  rmSync(join(app, "nobi-hook-aarch64.gz"));
  assert.throws(() => check(join(root, "package")), /aarch64\.gz isn't in/);
  assert.throws(() => check(folder("empty")), /no relays/);
  assert.equal(bothIn(from).length, 2);
});

test("no release goes out without them", () => {
  const flow = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
  const jobs = new Map(flow.split(/^ {2}(?=[\w-]+:\n {4})/m).slice(1).map((job) => [job.slice(0, job.indexOf(":")), job]));
  for (const name of ["build", "build-macos", "build-linux"]) {
    const job = jobs.get(name);
    assert.match(job, /^ {4}needs: relays$/m, name);
    assert.ok(job.indexOf("far-relays.mjs take relays") < job.search(/far-relays\.mjs tauri build|npm run pack/), `${name}: they are there before the app is built`);
    assert.match(job, /far-relays\.mjs check /, `${name}: somebody looks into the package`);
    assert.doesNotMatch(job, /npx tauri|npm run tauri/, `${name}: packed without them`);
  }
  for (const word of ["scripts/far-relays.mjs build", "scripts/far-test.sh", "sha256sum", "x86_64", "aarch64"]) assert.ok(jobs.get("relays").includes(word), word);
  const publish = jobs.get("publish");
  for (const arch of Object.keys(KINDS)) assert.ok(publish.includes(`"out/Nobi-\${VERSION}-relay-linux-${arch}"`), arch);
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  for (const name of ["pack", "pack:mac", "pack:linux"]) assert.match(scripts[name], /node scripts\/far-relays\.mjs tauri build/, name);
  assert.match(relayEntries()[0].texts[0], /Rich Felker[\s\S]*Permission is hereby granted/);
});
