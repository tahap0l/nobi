// Do videos play in the window to watch in (src-tauri/src/cinema.rs)? Builds the app with the `cinema-test`
// feature, lets it open a few public ones, and prints what the page's title said of each: the states it went
// through (1 is playing), where it came to, and the site's error number where it has one.
//
// It fails when YouTube says 152 or 153, which means that it wasn't told who frames its player, or when a page
// says nothing at all. Anything else is a warning: YouTube may ask a computer of a data centre to sign in, and a
// channel on Twitch is off the air most of the time.
//
//   node scripts/cinema-test.mjs [--no-build]
//
// Nobi must not be running. Linux needs a display (xvfb-run) and a session bus. Pictures of the screen and the
// answers are in target/cinema-test. .github/workflows/cinema-test.yml runs it on all three systems.

import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "target", "cinema-test");
const [win, mac] = [process.platform === "win32", process.platform === "darwin"];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const VIDEOS = [
  { name: "YouTube, its first video", video: { site: "youtube", id: "jNQXAC9IVRw" } },
  { name: "YouTube, a film from its second minute on", video: { site: "youtube", id: "aqz-KE-bpKQ", at: 60 } },
  { name: "Vimeo", video: { site: "vimeo", id: "76979871", key: "8272103f6e" } },
  { name: "Twitch, a channel", video: { site: "twitch", id: "twitch", channel: true } },
];

if (!process.argv.includes("--no-build")) {
  execFileSync("npx", ["tauri", "build", "--debug", "--no-bundle", "--features", "cinema-test"], { cwd: root, stdio: "inherit", shell: win });
}

// A home of its own, so that the user's Nobi and its settings are left alone.
fs.rmSync(work, { recursive: true, force: true });
const home = join(work, "home");
const settings = win || mac ? join(home, ...(mac ? ["Library", "Application Support"] : []), "Nobi") : join(home, "config", "nobi");
fs.mkdirSync(settings, { recursive: true });
fs.writeFileSync(join(settings, "settings.json"), JSON.stringify({ onboarded: true, language: "en", soundEnabled: false, buddy: false }));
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

const app = spawn(join(root, "target", "debug", win ? "nobi.exe" : "nobi"), [], {
  stdio: "inherit",
  env: { ...process.env, ...at, NOBI_CINEMA_TRY: JSON.stringify(VIDEOS.map((v) => v.video)), NOBI_CINEMA_SAID: said },
});
let over = false;
app.on("exit", () => { over = true; });
const answers = () => (fs.existsSync(said) ? fs.readFileSync(said, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const until = Date.now() + (VIDEOS.length * 70 + 60) * 1000;
for (let shot = 0; !over && Date.now() < until; await sleep(400)) {
  if (answers().length > shot) picture(join(work, `${++shot}.png`));
}
if (!over) app.kill();

// ── What came of it ─────────────────────────────────────────────────────────

let bad = 0;
const rows = VIDEOS.map(({ name }, i) => {
  const answer = answers()[i];
  const { plays = false, states = [], seconds = 0, last = {} } = answer ?? {};
  // -1 alone is what the page says before it has a player.
  const mute = !answer?.opened || (states.every((s) => s === -1) && !last.error);
  const unannounced = /^15[23]$/.test(last.error ?? "");
  const failed = unannounced || mute || /^(?:net|codec)$/.test(last.error ?? "");
  if (failed) bad++;
  const verdict = plays ? "plays" : unannounced ? `error ${last.error}: it wasn't told who frames its player` : last.error ? `error ${last.error}` : mute ? "said nothing" : "doesn't play";
  if (!plays) console.log(`::${failed ? "error" : "warning"}::${process.platform}: ${name}: ${verdict}`);
  return [name, verdict, states.join(" → "), `${last.at ?? 0} of ${last.long ?? 0} s`, last.name || "", `${seconds} s`];
});
const table = [["Video", "", "States", "Came to", "Its name", "After"], ["---", "---", "---", "---", "---", "---"], ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");
console.log(`\n${table}\n`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${process.platform}\n\n${table}\n`);
process.exit(bad ? 1 : 0);
