// The relays for other machines (src-tauri/src/far.rs): one for each kind of processor, for Linux, with nothing in them that
// they would need there. Each is built on a computer of its own kind (the job `relays` in release.yml, and ci.yml), and
// goes into every package, for whichever system that is.
//
//   node scripts/far-relays.mjs build            builds the one for this computer's processor, and looks at it: target/far/
//   node scripts/far-relays.mjs take <folder>    takes both from there, for a build of the app that is to carry them: it
//                                                fails where one is missing, or is something else
//   node scripts/far-relays.mjs tauri <args…>    Tauri's own command, which packs those that were taken
//   node scripts/far-relays.mjs check <folder>   whether an unpacked package has both, and its program knows them
//
// The app is told their SHA-256 while it is built (NOBI_FAR_X86_64, NOBI_FAR_AARCH64; src-tauri/src/far/relays.rs) and puts
// nothing else on a machine. They are packed with gzip: to what makes a package, they are data and no programs of this
// system, which it would sign, strip or look into. Built without them, as on a developer's computer, Nobi has none to give.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const far = join(root, "target", "far");
const config = join(far, "tauri.json");

/** By the name its system has for the processor: the number an ELF file has for it, and where the app is told its sum. */
export const KINDS = {
  x86_64: { machine: 62, sum: "NOBI_FAR_X86_64" },
  aarch64: { machine: 183, sum: "NOBI_FAR_AARCH64" },
};
const nameOf = (arch) => `nobi-hook-${arch}`;

/** It goes over the line to each machine, and Claude Code starts it at every step: so large it may be. */
export const MOST = 2 << 20;

const sumOf = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** What is wrong with a relay for `arch`; null: it is one, and needs nothing that may not be there. */
export function wrongWith(bytes, arch) {
  if (bytes.length > MOST) return `has ${bytes.length} bytes, more than ${MOST}`;
  if (bytes.length < 64 || bytes.readUInt32BE(0) !== 0x7f454c46) return "is no program for Linux";
  if (bytes[4] !== 2 || bytes[5] !== 1) return "isn't of 64 bits, the lowest first";
  if (bytes.readUInt16LE(18) !== KINDS[arch].machine) return `isn't for ${arch}`;
  const [at, size, count] = [Number(bytes.readBigUInt64LE(32)), bytes.readUInt16LE(54), bytes.readUInt16LE(56)];
  for (let i = 0; i < count; i++) {
    const head = at + i * size;
    const kind = bytes.readUInt32LE(head);
    // PT_INTERP: the system's own loader is to start it.
    if (kind === 3) return "asks for the loader of the system it was built on";
    if (kind !== 2) continue;
    // PT_DYNAMIC: a static program may have one, but nothing in it that is NEEDED.
    const [from, length] = [Number(bytes.readBigUInt64LE(head + 8)), Number(bytes.readBigUInt64LE(head + 32))];
    for (let entry = from; entry + 16 <= from + length && entry + 16 <= bytes.length; entry += 16) {
      if (bytes.readBigUInt64LE(entry) === 1n) return "asks for a library of the system it was built on";
    }
  }
  return null;
}

/** Both relays in `folder`, or why not. */
export function bothIn(folder, unpack = (bytes) => bytes, end = "") {
  return Object.keys(KINDS).map((arch) => {
    const file = join(folder, nameOf(arch) + end);
    if (!existsSync(file)) throw new Error(`${nameOf(arch)}${end} isn't in ${folder}: a package without it can't connect such a machine.`);
    const bytes = unpack(readFileSync(file));
    const wrong = wrongWith(bytes, arch);
    if (wrong) throw new Error(`${file} ${wrong}.`);
    return { arch, bytes, sum: sumOf(bytes) };
  });
}

/** Lays both where Tauri packs them from, and says what the app is to be built with. */
export function take(from, to = far) {
  const both = bothIn(from);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  const resources = {};
  for (const { arch, bytes } of both) {
    writeFileSync(join(to, `${nameOf(arch)}.gz`), gzipSync(bytes, { level: 9 }));
    // As seen from src-tauri, where Tauri looks from.
    resources[`../target/far/${nameOf(arch)}.gz`] = `far/${nameOf(arch)}.gz`;
  }
  writeFileSync(join(to, "tauri.json"), `${JSON.stringify({ bundle: { resources } }, null, 2)}\n`);
  return Object.fromEntries(both.map(({ arch, sum }) => [KINDS[arch].sum, sum]));
}

const walk = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((it) => (it.isDirectory() ? walk(join(folder, it.name)) : it.isFile() ? [join(folder, it.name)] : []));

/** Whether the package unpacked in `folder` has both, and the program in it was built with their sums. */
export function check(folder) {
  const files = walk(folder);
  const its = files.find((file) => file.endsWith(`${nameOf("x86_64")}.gz`));
  if (!its) throw new Error(`There are no relays for other machines in ${folder}.`);
  const both = bothIn(dirname(its), gunzipSync, ".gz");
  const program = files.find((file) => /[\\/]nobi(\.exe)?$/.test(file));
  if (!program) throw new Error(`There is no Nobi in ${folder}.`);
  const bytes = readFileSync(program);
  for (const { arch, sum } of both) if (!bytes.includes(sum)) throw new Error(`${program} doesn't know the relay for ${arch} that lies beside it, and would put it nowhere.`);
  return both.map(({ arch, bytes, sum }) => ({ arch, bytes: bytes.length, sum }));
}

function build() {
  const arch = { x64: "x86_64", arm64: "aarch64" }[process.arch];
  if (process.platform !== "linux" || !arch) throw new Error("Each of them is built on a Linux of its own kind.");
  const target = `${arch}-unknown-linux-musl`;
  const into = join(root, "target");
  execFileSync("cargo", ["build", "--release", "--locked", "-p", "nobi-hook", "--features", "far", "--target", target, "--target-dir", into], { cwd: root, stdio: "inherit" });
  const made = join(into, target, "release", "nobi-hook");
  const bytes = readFileSync(made);
  const wrong = wrongWith(bytes, arch);
  if (wrong) throw new Error(`${made} ${wrong}.`);
  mkdirSync(far, { recursive: true });
  copyFileSync(made, join(far, nameOf(arch)));
  chmodSync(join(far, nameOf(arch)), 0o755);
  console.log(`${nameOf(arch)}: static, ${(bytes.length / 1024).toFixed(0)} KB, ${sumOf(bytes)}`);
}

function main([what, ...rest]) {
  if (what === "build") return build();
  if (what === "take") {
    const sums = Object.entries(take(resolve(rest[0]))).map(([name, sum]) => `${name}=${sum}\n`).join("");
    // The steps that build the app come after this one.
    if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, sums);
    return console.log(sums.trimEnd());
  }
  if (what === "check") return check(resolve(rest[0])).forEach((one) => console.log(`${nameOf(one.arch)}: ${one.bytes} bytes, ${one.sum}`));
  if (what === "tauri") {
    const along = existsSync(config) ? ["--config", config] : [];
    return execFileSync(process.execPath, [join(root, "node_modules", "@tauri-apps", "cli", "tauri.js"), ...rest, ...along], { cwd: root, stdio: "inherit" });
  }
  throw new Error("build, take <folder>, tauri <args…> or check <folder>");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
