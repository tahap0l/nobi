// Can one talk with the mascot in this system's web view? Builds the app with the `call-test` feature, lets it hold a
// talk with a far end of its own (src-tauri/src/live/trial.rs), and prints what came of it: whether the page could make
// an offer with sound, whether the two heard each other, whether the microphone closes and opens again.
//
// It fails when there was no offer with sound, no line, or nothing to be heard on it. A computer without a microphone is
// only a warning: then the page is given a tone, and the rest is tried with that.
//
//   node scripts/call-test.mjs [--no-build]
//
// Nobi must not be running. Pictures of the screen and the answers are in target/call-test. Linux' web view can't hold
// a call. .github/workflows/call-test.yml runs it on Windows and macOS.

import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "target", "call-test");
const [win, mac] = [process.platform === "win32", process.platform === "darwin"];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// On a Mac the app in its bundle: macOS looks there for why it wants the microphone, and ends a program that doesn't say.
if (!process.argv.includes("--no-build")) {
  execFileSync("npx", ["tauri", "build", "--debug", ...(mac ? ["--bundles", "app"] : ["--no-bundle"]), "--features", "call-test"], { cwd: root, stdio: "inherit", shell: win });
}
const built = join(root, "target", "debug");
const program = win ? join(built, "nobi.exe") : mac ? join(built, "bundle", "macos", "Nobi.app", "Contents", "MacOS", "nobi") : join(built, "nobi");

// Chromium's microphone for tests: a beep every second. Who is asked for it stays the same. A runner's account is an
// administrator's, and WebView2 takes that from the environment only from others: for them it has to stand in the registry.
const beeps = "--use-fake-device-for-media-stream";
if (win && process.env.GITHUB_ACTIONS) {
  execFileSync("reg", ["add", "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments", "/v", "nobi.exe", "/t", "REG_SZ", "/d", beeps, "/f"], { stdio: "inherit" });
}

// A home of its own, so that the user's Nobi and its settings are left alone.
fs.rmSync(work, { recursive: true, force: true });
const home = join(work, "home");
const settings = win || mac ? join(home, ...(mac ? ["Library", "Application Support"] : []), "Nobi") : join(home, "config", "nobi");
fs.mkdirSync(settings, { recursive: true });
fs.writeFileSync(join(settings, "settings.json"), JSON.stringify({ onboarded: true, language: "en", soundEnabled: false, buddy: true }));
const said = join(work, "said.json");
const at = win ? { APPDATA: home, LOCALAPPDATA: home } : mac ? { HOME: home } : { XDG_CONFIG_HOME: join(home, "config"), XDG_DATA_HOME: join(home, "data") };

/** The screen as it is now, where the system has a way to say so. */
function picture(file) {
  const frame = "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; "
    + "$i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); ";
  const [cmd, args] = win ? ["powershell", ["-NoProfile", "-Command", `${frame}$i.Save('${file}')`]] : mac ? ["screencapture", ["-x", file]] : ["import", ["-window", "root", file]];
  try {
    execFileSync(cmd, args, { stdio: "ignore", timeout: 20_000 });
  } catch (err) {
    console.log(`no picture: ${err.message}`);
  }
}

const app = spawn(program, [], { stdio: "inherit", env: { ...process.env, ...at, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: beeps, NOBI_CALL_SAID: said } });
let over = false;
app.on("exit", () => { over = true; });
const until = Date.now() + 240_000;
for (let shot = 0; !over && Date.now() < until; await sleep(1_000)) if (shot < 12 && Date.now() > until - 228_000 + shot * 4_000) picture(join(work, `${String(++shot).padStart(2, "0")}.png`));
if (!over) app.kill();

// ── What came of it ─────────────────────────────────────────────────────────

const tries = fs.existsSync(said) ? JSON.parse(fs.readFileSync(said, "utf8")) : [];
const [own = {}, pretended] = tries;
const last = pretended ?? own;
const { page = {}, offer = {}, loud = [0, 0] } = last;
const yes = (is) => (is ? "yes" : "no");
/** What it is, how it was, and whether it can't do without. */
const rows = [
  ["The web view can hold a call", yes(page.can), page.can],
  ["What it asked of Nobi, and was told", (own.asked ?? []).join("; ") || "nothing", null],
  ["A microphone", pretended ? `no (${own.page?.code}): a tone in its place` : yes(page.can), pretended ? "warning" : null],
  ["An offer with sound", `${yes(offer.sound)}, ${offer.bytes ?? 0} bytes, ${offer.ways ?? 0} ways to reach it`, offer.sound && offer.ways > 0],
  ["…and with a channel for messages", yes(offer.messages), offer.messages],
  ["A line", `${page.state || "none"}${page.code ? `: ${page.code}` : ""}${page.error ? `: ${page.error}` : ""}, after ${last.seconds ?? "?"} s`, page.state === "on"],
  ["What was said stands in the bubble", (page.said ?? []).join(" / "), (page.said ?? []).length >= 2],
  ["The far end hears the microphone", `${page.heard ?? 0} packets`, page.heard > 0],
  ["How loud the page has it, and the far end", loud.map((l) => l.toFixed(2)).join(", "), loud[0] > 0 && loud[1] > 0],
  ["Muted, and heard again", `${yes(last.muted)}, ${yes(last.again)}`, last.muted && last.again],
  ["Hung up, with a goodbye", `${yes(last.ended)}, ${(last.messages ?? []).join(" ")}`, last.ended && (last.messages ?? []).includes("session.close")],
];
let bad = 0;
for (const [what, how, fine] of rows) {
  if (fine === null || fine === true) continue;
  if (fine !== "warning") bad++;
  console.log(`::${fine === "warning" ? "warning" : "error"}::${process.platform}: ${what}: ${how}`);
}
if (!tries.length) console.log(`::error::${process.platform}: the app said nothing at all`);
const table = ["| | |", "| --- | --- |", ...rows.map(([what, how]) => `| ${what} | ${how} |`), `| | ${page.agent ?? ""} |`].join("\n");
console.log(`\n${table}\n`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${process.platform}\n\n${table}\n`);
process.exit(bad ? 1 : 0);
