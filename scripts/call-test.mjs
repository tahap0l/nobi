// Does what it takes to talk with the mascot work on this system? Builds the app with the `call-test` feature, has it
// try two things (src-tauri/src/live/trial.rs), and prints what came of them:
// - It fetches OpenAI's Codex from npm's registry as for somebody who has none, checks and unpacks it, starts it, has
//   it begin a sign-in without opening its page, and takes it away again.
// - It holds a talk with a far end of its own in the system's web view: the microphone, the offer, the line, the sound
//   both ways.
// Nobody signs in and nobody is called.
//
// It fails when one of these doesn't work. A computer without a microphone is only a warning: then the page is given a
// tone, and the rest is tried with that. Linux' web view can't hold a call: there only the first half counts.
//
//   node scripts/call-test.mjs [--no-build]
//
// Nobi must not be running. Pictures of the screen and the answers are in target/call-test.
// .github/workflows/call-test.yml runs it on Windows and macOS.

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

// Chromium's microphone for tests: a beep every second. Whether the page may have it is asked all the same. WebView2
// takes this from the environment, but not of a program with an administrator's rights, as all of them are on a runner:
// there it has to stand in the registry.
const beeps = "--use-fake-device-for-media-stream";
// A user's Windows reads through 400 MB that have just come before it starts them. A runner's Defender is told not to:
// it is switched on, or the times below would say nothing.
let defender = "";
if (win && process.env.GITHUB_ACTIONS) {
  execFileSync("reg", ["add", "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments", "/v", "nobi.exe", "/t", "REG_SZ", "/d", beeps, "/f"], { stdio: "inherit" });
  const on = "Get-MpPreference | ForEach-Object ExclusionPath | ForEach-Object { Remove-MpPreference -ExclusionPath $_ }; "
    + "Set-MpPreference -DisableRealtimeMonitoring $false; Start-Sleep 5; "
    + "$now = Get-MpComputerStatus; '{0}, reads along: {1}' -f $now.AMRunningMode, $now.RealTimeProtectionEnabled";
  try {
    defender = execFileSync("powershell", ["-NoProfile", "-Command", on], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 120_000 }).trim();
  } catch (err) {
    defender = `it can't be switched on: ${err.message}`;
  }
}

// A home of its own, so that the user's Nobi and its settings are left alone, and their Codex and its sign-in, too.
fs.rmSync(work, { recursive: true, force: true });
const home = join(work, "home");
const settings = win || mac ? join(home, ...(mac ? ["Library", "Application Support"] : []), "Nobi") : join(home, "config", "nobi");
fs.mkdirSync(settings, { recursive: true });
const theirs = join(home, ".codex");
fs.mkdirSync(theirs);
fs.writeFileSync(join(settings, "settings.json"), JSON.stringify({ onboarded: true, language: "en", soundEnabled: false, buddy: true }));
const said = join(work, "said.jsonl");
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

const app = spawn(program, [], {
  stdio: "inherit",
  env: { ...process.env, ...at, CODEX_HOME: theirs, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: beeps, NOBI_CALL_SAID: said },
});
let over = false;
app.on("exit", () => { over = true; });
const answers = () => (fs.existsSync(said) ? fs.readFileSync(said, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const until = Date.now() + 10 * 60_000;
// The talk comes after the Codex: that is what there is to see.
for (let shot = 0; !over && Date.now() < until; await sleep(2_000)) if (answers().length && shot < 15) picture(join(work, `${String(++shot).padStart(2, "0")}.png`));
if (!over) app.kill();

// ── What came of it ─────────────────────────────────────────────────────────

const codex = answers().find((one) => one.codex)?.codex ?? {};
const talks = answers().filter((one) => one.talk).map((one) => one.talk);
const [own = {}, pretended] = talks;
const last = pretended ?? own;
const { page = {}, offer = {}, loud = [0, 0] } = last;
const canCall = win || mac;
const kept = join(win || mac ? settings : join(home, "data", "nobi"), "codex-notes");
const notes = fs.existsSync(kept) ? fs.readdirSync(kept) : [];
const yes = (is) => (is ? "yes" : "no");
const list = (all) => (all ?? []).join(", ") || "nothing";
const exe = win ? "codex.exe" : "codex";
/** What is looked at, how it was, and whether that is as it should be; null: it is only said. */
const rows = [
  ["**OpenAI's Codex**", "", null],
  ...(win ? [["Windows Defender", defender || "it wasn't asked", null]] : []),
  ["Fetched, checked and unpacked", `${codex.size ?? 0} MB, ${codex.takes ?? 0} MB on the disk, ${codex.fetching ?? "?"} s${codex.why ? `: ${codex.why}` : ""}`, codex.takes > 100],
  ["What lies there", list(codex.holds), codex.holds?.join() === `LICENSE.txt,${exe}`],
  ["It starts, and says who it is", `${codex.version || "no"}, after ${codex.starting ?? "?"} s`, !!codex.version],
  ["Who is signed in", codex.account ?? "it didn't say", codex.account === "Nobody"],
  ["The page to sign in on, which was not opened", `${codex.page || "none"}, ${codex["called off"] ?? "not called off"}`, /^https:\/\/auth\.openai\.com\//.test(codex.page) && codex["called off"] === "browser"],
  ["Its databases, made ahead", `${list(codex.ahead?.files)}, after ${codex.ahead?.seconds ?? "?"} s; started and ended with them in ${codex.ahead?.starting ?? "?"} s`, (codex.ahead?.files ?? []).some((file) => file.startsWith("state")) && "starting" in codex.ahead],
  ["Deleted: what is left", `${list(codex.left)}, after ${codex.going ?? "?"} s`, codex.left?.length === 0],
  ["What it wrote down for itself: left once Nobi has ended", list(notes), notes.length === 0],
  ["**A talk in the web view**", page.agent ?? "", null],
  ["It can hold a call", yes(page.can), canCall ? page.can : null],
  ...(canCall
    ? [
        ["What it asked of Nobi, and was told", list(own.asked), null],
        ["Its microphone", own.page?.microphone || "it wasn't asked for", pretended ? "warning" : !!own.page?.microphone],
        ["An offer with sound", `${yes(offer.sound)}, ${offer.bytes ?? 0} bytes, ${offer.ways ?? 0} ways to reach it`, offer.sound && offer.ways > 0],
        ["…and with a channel for messages", yes(offer.messages), offer.messages],
        ["A line", `${page.state || "none"}${page.code ? `, ${page.code}` : ""}${page.error ? `, ${page.error}` : ""}, after ${last.seconds ?? "?"} s`, page.state === "on"],
        ["What was said stands in the bubble", (page.said ?? []).join(" / "), (page.said ?? []).length >= 2],
        ["What the far end has of the microphone", `${page.heard ?? 0} packets`, page.heard > 0],
        ["How loud the page has the two", loud.map((l) => l.toFixed(2)).join(", "), loud[0] > 0 && loud[1] > 0],
        ["Muted, and open again", `${yes(last.muted)}, ${yes(last.again)}`, last.muted && last.again],
        ["Hung up, with a goodbye", `${yes(last.ended)}, ${list(last.messages)}`, last.ended && (last.messages ?? []).includes("session.close")],
      ]
    : []),
];
let bad = 0;
for (const [what, how, fine] of rows) {
  if (fine === null || fine === true) continue;
  if (fine !== "warning") bad++;
  console.log(`::${fine === "warning" ? "warning" : "error"}::${process.platform}: ${what}: ${how}`);
}
const table = ["| | |", "| --- | --- |", ...rows.map(([what, how]) => `| ${what} | ${how} |`)].join("\n");
console.log(`\n${table}\n`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${process.platform}\n\n${table}\n`);
process.exit(bad ? 1 : 0);
