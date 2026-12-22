// Does one-click update work? Builds this version and a higher one with the
// `update-test` feature (a key made here and thrown away, and a release server
// on this computer), installs the first, lets it update itself, and looks at
// what is installed afterwards. Before that, it offers two releases that must be
// refused: one signed with another key, one signed for another version.
//
//   Windows  the installer (setup.exe)
//   macOS    Nobi.app
//   Linux    the AppImage and the .deb (as root, or with a sudo that asks nothing)
//
// It installs Nobi for real, over the one that is there. So it runs in CI
// (.github/workflows/update-test.yml), or here only when told: --here.
//
//   node scripts/update-test.mjs --here [--no-build]
//
// --no-build uses what the last run built. Linux needs a display (xvfb-run).

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import * as fs from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (!process.env.CI && !process.argv.includes("--here")) {
  console.error("This installs a test build of Nobi over the one on this computer. If that is fine: --here");
  process.exit(2);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "target", "update-test");
const NEW = "99.0.0";
const PORT = 48231;
const FILES = `http://127.0.0.1:${PORT}/`;
const win = process.platform === "win32";
const mac = process.platform === "darwin";

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, stdio: "inherit", shell: win && cmd === "npx", ...opts });
const read = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sha = (path) => createHash("sha256").update(fs.readFileSync(path)).digest("hex");

// ── Building ────────────────────────────────────────────────────────────────

const conf = join(root, "src-tauri", "tauri.conf.json");
const cargo = join(root, "Cargo.toml");
const lock = join(root, "Cargo.lock");
const OLD = JSON.parse(fs.readFileSync(conf, "utf8")).version;

/** What each system's package is called here, as `latest.json` names it, and where Tauri puts it. */
const bundle = (...parts) => join(root, "target", "debug", "bundle", ...parts);
const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
const KINDS = win
  ? [{ kind: "setup", bundles: "nsis", target: "windows-x86_64", file: "Nobi-setup.exe", built: (v) => bundle("nsis", `Nobi_${v}_x64-setup.exe`) }]
  : mac
    ? [{ kind: "app", bundles: "app", target: `darwin-${arch}`, file: "Nobi.app.tar.gz", built: () => bundle("macos", "Nobi.app") }]
    : [
        { kind: "appimage", bundles: "appimage", target: "linux-x86_64-appimage", file: "Nobi.AppImage", built: (v) => bundle("appimage", `Nobi_${v}_amd64.AppImage`) },
        { kind: "deb", bundles: "deb", target: "linux-x86_64-deb", file: "Nobi.deb", built: (v) => bundle("deb", `Nobi_${v}_amd64.deb`) },
      ];

function makeKey(name) {
  const key = join(work, name);
  run("npx", ["tauri", "signer", "generate", "--ci", "-f", "-p", "test", "-w", key], { stdio: "ignore" });
  return { key, pub: fs.readFileSync(`${key}.pub`, "utf8").trim() };
}

function build(version, pub) {
  const kept = [conf, cargo, lock].map((path) => [path, fs.readFileSync(path)]);
  const overrides = join(work, "tauri.test.json");
  // The release server here speaks plain http, which only this build may accept.
  fs.writeFileSync(overrides, JSON.stringify({ version, plugins: { updater: { dangerousInsecureTransportProtocol: true } } }));
  try {
    fs.writeFileSync(cargo, String(kept[1][1]).replace(/^version = "[^"]+"/m, `version = "${version}"`));
    const args = ["--debug", "--bundles", KINDS.map((k) => k.bundles).join(","), "--features", "update-test", "--config", overrides];
    // As the release does, so that it cannot break a code signature.
    if (win) args.push("--no-binary-patching");
    run("npx", ["tauri", "build", ...args], { env: { ...process.env, NOBI_TEST_UPDATE_KEY: pub, NOBI_TEST_UPDATE_FILES: FILES } });
  } finally {
    for (const [path, bytes] of kept) fs.writeFileSync(path, bytes);
  }
  const out = join(work, version);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const k of KINDS) {
    // As the release packs it: the app itself, in a tar.
    if (k.kind === "app") run("tar", ["-czf", join(out, k.file), "-C", dirname(k.built(version)), "Nobi.app"], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
    else fs.copyFileSync(k.built(version), join(out, k.file));
  }
}

/** The signature the way latest.json carries it, for `file` as `version`. */
function sign(file, key, version) {
  run("npx", ["tauri", "signer", "sign", "-f", key.key, "-p", "test", "--app-version", version, file], { stdio: "ignore" });
  return fs.readFileSync(`${file}.sig`, "utf8").trim();
}

// ── The release server ──────────────────────────────────────────────────────

let list = {};
const server = createServer((req, res) => {
  const name = basename(req.url ?? "");
  if (name === "latest.json") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(list));
  const file = join(work, NEW, name);
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  const bytes = fs.readFileSync(file);
  res.writeHead(200, { "content-length": bytes.length }).end(bytes);
});

const offer = (k, signature) => {
  list = { version: NEW, platforms: { [k.target]: { signature, url: `${FILES}v${NEW}/${k.file}` } } };
};

// ── This computer ───────────────────────────────────────────────────────────

const home = homedir();
const data = win ? join(process.env.LOCALAPPDATA, "Nobi") : mac ? join(home, "Library", "Application Support", "Nobi") : join(home, ".local", "share", "nobi");
const settings = win ? join(process.env.APPDATA, "Nobi", "settings.json") : mac ? join(data, "settings.json") : join(home, ".config", "nobi", "settings.json");
const log = join(data, "nobi.log");
const isRoot = !win && process.getuid() === 0;
const sudo = (...args) => (isRoot ? run(args[0], args.slice(1)) : run("sudo", args));

/** Installs the first version, and says what to start. */
const PLACE = {
  setup: () => {
    run(join(work, OLD, "Nobi-setup.exe"), ["/S"]);
    return join(data, "nobi.exe");
  },
  app: () => {
    fs.rmSync("/Applications/Nobi.app", { recursive: true, force: true });
    run("tar", ["-xzf", join(work, OLD, "Nobi.app.tar.gz"), "-C", "/Applications"]);
    return "/Applications/Nobi.app/Contents/MacOS/nobi";
  },
  appimage: () => {
    const image = join(work, "Nobi.AppImage");
    fs.copyFileSync(join(work, OLD, "Nobi.AppImage"), image);
    fs.chmodSync(image, 0o755);
    return image;
  },
  deb: () => {
    sudo("apt-get", "install", "-y", "--allow-downgrades", join(work, OLD, "Nobi.deb"));
    // Nobody is there to type a password: sudo stands in for the system's window.
    const bin = join(work, "bin");
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(join(bin, "pkexec"), `#!/bin/sh\nexec ${isRoot ? "" : "sudo "}"$@"\n`, { mode: 0o755 });
    process.env.PATH = `${bin}:${process.env.PATH}`;
    return "/usr/bin/nobi";
  },
};

/** The version that is installed now. */
const INSTALLED = {
  setup: () => read("powershell", ["-NoProfile", "-Command", `(Get-Item '${join(data, "nobi.exe")}').VersionInfo.ProductVersion`]),
  app: () => read("defaults", ["read", "/Applications/Nobi.app/Contents/Info.plist", "CFBundleShortVersionString"]),
  appimage: () => {
    const now = sha(join(work, "Nobi.AppImage"));
    return [OLD, NEW].find((v) => sha(join(work, v, "Nobi.AppImage")) === now) ?? "neither";
  },
  deb: () => read("dpkg-query", ["-W", "-f", "${Version}", "nobi"]),
};

function stop() {
  try {
    if (win) execFileSync("taskkill", ["/F", "/IM", "nobi.exe"], { stdio: "ignore" });
    else execFileSync("pkill", ["-x", "nobi"], { stdio: "ignore" });
  } catch {
    // Not running.
  }
}

/** Starts Nobi, waits for a line in its log, and stops it again. */
async function until(program, line, minutes) {
  fs.rmSync(log, { force: true });
  spawn(program, [], { stdio: "inherit", detached: !win, env: { ...process.env, NOBI_TEST_UPDATE_TO: NEW } }).unref();
  const text = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "");
  for (let i = 0; i < minutes * 60 && !text().includes(line); i++) await sleep(1000);
  const said = text();
  stop();
  await sleep(1500);
  return said;
}

let bad = 0;
function check(ok, what, said = "") {
  console.log(`${ok ? "ok" : "NOT OK"} - ${what}`);
  if (ok) return;
  bad++;
  console.log(said.split("\n").map((l) => `    ${l}`).join("\n"));
}

// ── The test ────────────────────────────────────────────────────────────────

fs.mkdirSync(work, { recursive: true });
const pubFile = join(work, "nobi.key.pub");
const key = process.argv.includes("--no-build") ? { key: join(work, "nobi.key"), pub: fs.readFileSync(pubFile, "utf8").trim() } : makeKey("nobi.key");
if (!process.argv.includes("--no-build")) for (const v of [OLD, NEW]) build(v, key.pub);
const other = makeKey("other.key");
await new Promise((done) => server.listen(PORT, "127.0.0.1", done));
// The app's requests to this server are not the proxy's business.
for (const name of ["NO_PROXY", "no_proxy"]) process.env[name] = `127.0.0.1,localhost,${process.env[name] ?? ""}`;

for (const k of KINDS) {
  console.log(`\n── ${k.kind}: ${OLD} → ${NEW}`);
  stop();
  const program = PLACE[k.kind]();
  fs.mkdirSync(dirname(settings), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify({ onboarded: true, holdMs: 1234 }));
  const file = join(work, NEW, k.file);

  offer(k, sign(file, other, NEW));
  let said = await until(program, "was not installed", 2);
  check(said.includes("was not installed") && INSTALLED[k.kind]() === OLD, "a release signed with another key is refused", said);

  offer(k, sign(file, key, "98.0.0"));
  said = await until(program, "was not installed", 2);
  check(said.includes("signed for version 98.0.0") && INSTALLED[k.kind]() === OLD, "a file signed for another version is refused", said);

  offer(k, sign(file, key, NEW));
  said = await until(program, `update: ${NEW} is installed`, 5);
  check(said.includes(`--- Nobi ${NEW} started ---`), "Nobi updated itself and started again", said);
  check(said.includes(`update: ${NEW} is installed`), "and says so at its first start", said);
  const now = INSTALLED[k.kind]();
  check(now === NEW, `the version installed is ${now}`);
  check(JSON.parse(fs.readFileSync(settings, "utf8")).holdMs === 1234, "the settings stayed");
}
server.close();
console.log(bad ? `\n${bad} not ok` : "\nall ok");
process.exit(bad ? 1 : 0);
