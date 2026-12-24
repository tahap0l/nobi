// Do videos play in the window to watch in (src-tauri/src/cinema.rs)? Builds the app with the `cinema-test`
// feature, lets it open a few public ones, and prints what the page's title said of each: the states it went
// through (1 is playing), where it came to, and the site's error number where it has one.
//
// It fails when YouTube says 152 or 153, which means that it wasn't told who frames its player, or when a page
// says nothing at all. Anything else is a warning: YouTube may ask a computer of a data centre to sign in. Whether
// it is that, or Nobi, is told by what stands beside it:
//   - all that the player says of its error; for Vimeo's, tried once more, what its <video> was given and what became
//     of that (cinema/trial/spy.js), also when the web view goes by another name,
//   - videos of our own in the same window, as a file and in pieces, with sound and without,
//   - the same video in a page as anybody would make one: in Nobi's window, and without Nobi in a browser of this
//     computer; for Vimeo in one with the engine of that window (Safari, WebKitGTK's own), which is driven from outside,
//   - and the words on the picture, where there is somebody to read them (tesseract).
//
//   node scripts/cinema-test.mjs [--no-build]
//
// Nobi must not be running. Linux needs a display (xvfb-run) and a session bus, and webkit2gtk-driver for the last but
// one; a Mac `sudo safaridriver --enable`. Pictures of the screen and the
// answers are in target/cinema-test. .github/workflows/cinema-test.yml runs it on all three systems.

import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findBrowser, kill } from "./browser.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "target", "cinema-test");
const [win, mac] = [process.platform === "win32", process.platform === "darwin"];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const VIDEOS = [
  { name: "YouTube, its first video", video: { site: "youtube", id: "jNQXAC9IVRw" } },
  { name: "YouTube, a film from its second minute on", video: { site: "youtube", id: "aqz-KE-bpKQ", at: 60 } },
  // Big Buck Bunny, and three that players' own manuals show; the first that anybody may see.
  { name: "Vimeo", video: ["1084537", "90509568", "169599296", "22439234"].map((id) => ({ site: "vimeo", id })) },
  // Its pieces are encrypted. Windows has the key; where a web view has none, the window has to say so.
  { name: "Vimeo, protected against copying", video: { site: "vimeo", id: "76979871", key: "8272103f6e" }, guarded: true },
  // On the air round the clock, all three; the first that really is.
  { name: "Twitch, a channel", video: ["mst3k", "rifftrax", "monstercat"].map((id) => ({ site: "twitch", id, channel: true })) },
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

// ── Pages as anybody would make them ────────────────────────────────────────

const HEAD = `<!doctype html><title>The same video, framed by a page of its own</title><script>
  /** Once, and to whoever asks: this script, or the window of Nobi's that it stands in. Then nothing plays on. */
  function say(says, more) {
    if (window.nobi) return;
    window.nobi = { more: { says, ...more } };
    fetch(location.pathname, { method: "POST", body: JSON.stringify(window.nobi.more) });
    setTimeout(() => document.body.replaceChildren(), 10_000);
  }
</script>`;
const PAGES = {
  youtube: ({ id, at }) => `${HEAD}<div id="player"></div><script src="https://www.youtube.com/iframe_api"></script><script>
    function onYouTubeIframeAPIReady() {
      const p = new YT.Player("player", { host: "https://www.youtube-nocookie.com", width: 640, height: 360, videoId: ${JSON.stringify(id)},
        playerVars: { autoplay: 1, playsinline: 1, origin: location.origin, start: ${at ?? 0} },
        events: { onError: (e) => say("error " + e.data, { more: p.getVideoData?.() }), onStateChange: (e) => { if (e.data === 1) say("plays"); } } });
    }</script>`,
  // Silent: a browser lets nothing else begin by itself. What becomes of it is asked of its <video>, not of the site.
  vimeo: ({ id, key }) => `${HEAD}<iframe width="640" height="360" frameborder="0" referrerpolicy="strict-origin-when-cross-origin"
      allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
      src="${process.env.NOBI_CINEMA_AT || "https://player.vimeo.com"}/video/${id}?autoplay=1&muted=1${key ? `&h=${key}` : ""}"></iframe>
    <script>setTimeout(() => say("looked at"), 20_000);</script>`,
};
/** What the page at a path shows, and who waits for what it has to say. */
const [shows, waits] = [new Map(), new Map()];
const server = createServer((req, res) => {
  if (req.method !== "POST") return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(shows.get(req.url) ?? "");
  let body = "";
  req.on("data", (some) => { body += some; }).on("end", () => { res.end(); waits.get(req.url)?.(JSON.parse(body)); });
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const address = (path) => `http://localhost:${server.address().port}${path}`;
shows.set("/vimeo", PAGES.vimeo(VIDEOS.find(({ name }) => name === "Vimeo").video[0]));

/** Other names for the same web view: without a word of Safari where it isn't (Linux) and with it where it is, and Chrome's. */
const system = mac ? "Macintosh; Intel Mac OS X 10_15_7" : "X11; Linux x86_64";
const AGENTS = win ? [] : [
  `Mozilla/5.0 (${system}) AppleWebKit/605.1.15 (KHTML, like Gecko)${mac ? " Version/26.0 Safari/605.1.15" : ""}`,
  `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36`,
];

const app = spawn(join(root, "target", "debug", win ? "nobi.exe" : "nobi"), [], {
  stdio: "inherit",
  env: {
    ...process.env, ...at, NOBI_CINEMA_SAID: said, NOBI_CINEMA_PLAIN: address("/vimeo"), NOBI_CINEMA_AGENTS: JSON.stringify(AGENTS),
    NOBI_CINEMA_TRY: JSON.stringify(VIDEOS.map(({ video, muted, guarded }) => ({ videos: [video].flat(), muted, guarded }))),
  },
});
let over = false;
app.on("exit", () => { over = true; });
/** What it has written so far, as far as the lines are whole. */
const answers = () => (fs.existsSync(said) ? fs.readFileSync(said, "utf8").split("\n").slice(0, -1).map((line) => JSON.parse(line)) : []);
const until = Date.now() + (VIDEOS.length * 90 + 420) * 1000;
for (let shot = 0; !over && Date.now() < until; await sleep(400)) {
  if (answers().length > shot) picture(join(work, `${++shot}.png`));
}
if (!over) app.kill();

// ── The same without Nobi ───────────────────────────────────────────────────

/** What stands on a picture; "" where nobody can read. */
function words(file) {
  if (win || !fs.existsSync(file)) return "";
  try {
    const large = file.replace(".png", "-large.png");
    execFileSync("convert", [file, "-resize", "250%", "-colorspace", "Gray", large], { stdio: "ignore" });
    const read = execFileSync("tesseract", [large, "-", "--psm", "11"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    fs.rmSync(large);
    return read.split("\n").map((line) => line.trim()).filter((line) => /[a-z]{3}/i.test(line)).join(" / ");
  } catch {
    return "";
  }
}

/** Does a video of YouTube's play in a page of its own, in the browser of this computer? */
async function without(video) {
  const [browser, path] = [findBrowser(), "/youtube"];
  if (!browser) return { says: "no browser here" };
  shows.set(path, PAGES.youtube(video));
  const heard = new Promise((done) => { waits.set(path, done); });
  const flags = [`--user-data-dir=${join(work, "browser")}`, "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--window-position=0,0", "--do-not-de-elevate", "--use-mock-keychain", "--password-store=basic"];
  if (process.getuid?.() === 0) flags.push("--no-sandbox");
  const child = spawn(browser, [...flags, address(path)], { stdio: "ignore" });
  const answer = await Promise.race([heard, sleep(45_000).then(() => ({ says: "nothing" }))]);
  await sleep(2_000);
  picture(join(work, "without.png"));
  kill(child);
  return answer;
}

/**
 * What becomes of the <video> in the frame of the page at `url`, in a browser with the engine that Nobi's window has, and
 * without Nobi: Safari or WebKitGTK's own, driven from outside (WebDriver). `failed` where there is none to be driven.
 */
async function driven(url) {
  const at = "http://127.0.0.1:4463/session";
  const triplet = `${process.arch === "arm64" ? "aarch64" : "x86_64"}-linux-gnu`;
  const binary = [`/usr/lib/${triplet}`, "/usr/libexec", "/usr/lib"].map((dir) => join(dir, "webkit2gtk-4.1", "MiniBrowser")).find((path) => fs.existsSync(path));
  const [program, args, wants] = mac ? ["safaridriver", ["-p", "4463"], { browserName: "safari" }]
    : [process.env.NOBI_WEBKIT_DRIVER || "WebKitWebDriver", ["--port=4463"], { "webkitgtk:browserOptions": { binary, args: ["--automation"] } }];
  const child = spawn(program, args, { stdio: "ignore" });
  let failed = "";
  child.on("error", (err) => { failed = err.message; });
  const ask = async (method, path, body) => {
    const { value } = await (await fetch(`${at}${path}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60_000) })).json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  let session = "";
  try {
    await sleep(2_000);
    const { sessionId, capabilities } = await ask("POST", "", { capabilities: { alwaysMatch: wants } });
    session = `/${sessionId}`;
    await ask("POST", `${session}/url`, { url });
    await sleep(15_000);
    picture(join(work, "driven.png"));
    await ask("POST", `${session}/frame`, { id: 0 });
    const script = `const v = document.querySelector("video"); return { at: v ? v.currentTime : -1, ready: v?.readyState, network: v?.networkState, paused: v?.paused,
      error: v?.error?.message, from: v?.currentSrc.slice(0, 60), words: document.body.innerText.slice(0, 200), agent: navigator.userAgent };`;
    return { browser: `${capabilities.browserName} ${capabilities.browserVersion}`, ...(await ask("POST", `${session}/execute/sync`, { script, args: [] })) };
  } catch (err) {
    return { browser: program, failed: failed || err.message };
  } finally {
    if (session) await ask("DELETE", session).catch(() => {});
    kill(child);
  }
}

// ── What came of it ─────────────────────────────────────────────────────────

const refused = VIDEOS.findIndex(({ video }, i) => video.site === "youtube" && answers()[i]?.last.error === "150");
if (refused >= 0) {
  const { more } = answers()[refused].page ?? {};
  console.log(`\nYouTube's 150, all that its player says of it: ${JSON.stringify(more, null, 1)}`);
  console.log(`What stands on the picture: ${words(join(work, `${refused + 1}.png`)) || "nobody could read it here"}`);
  const other = await without(VIDEOS[refused].video);
  const same = other.says === "error 150";
  console.log(`The same video in this computer's own browser, without Nobi: ${JSON.stringify(other, null, 1)}`);
  console.log(`What stands on that picture: ${words(join(work, "without.png")) || "nobody could read it here"}`);
  console.log(`::${same ? "notice" : "warning"}::${process.platform}: YouTube's 150 ${same ? "is for this computer: its browser gets the same without Nobi" : `doesn't come without Nobi (${other.says})`}`);
}

// Behind the videos: those of our own, and where one of Vimeo's didn't play, what was looked into for that.
const more = answers().slice(VIDEOS.length);
const own = more.find((line) => line.own)?.own;
/** What a <video> was asked for and given, and how it went on. */
const spied = (page) => page?.spied?.map((line) => `\n  ${line}`).join("") || " nothing was heard of it";
const moves = (page) => page?.spied?.some((line) => / now: at (?:[2-9]|\d\d)/.test(line)) ?? false;
const name = (agent) => (agent ? `as "${agent}"` : "as the web view calls itself");
for (const { again: came, agent, guarded } of more.filter((line) => line.again)) {
  console.log(`\n${came.address}${guarded ? ", protected against copying," : ""} once more, ${name(agent)}: ${came.plays ? "it plays" : came.last.error || "it never began"} (${came.states.join(" → ")}, ${came.last.at} s)\nwhat its <video> was given:${spied(came.page)}`);
}
for (const { besides: came } of more.filter((line) => line.besides)) console.log(`by that name ${came.address}: ${came.plays ? "plays" : came.last.error || "never began"}`);
const plain = more.find((line) => line.plain)?.plain;
if (plain) {
  console.log(`\nVimeo's in a page as anybody would make one, in Nobi's window: ${moves(plain) ? "it plays" : "it doesn't play"}\nwhat its <video> was given:${spied(plain)}`);
  const other = win ? { failed: "Windows needs none" } : await driven(address("/vimeo"));
  console.log(`\nThe same page in a browser with the same engine, without Nobi: ${JSON.stringify(other, null, 1)}`);
  const hit = more.find(({ again: came, guarded }) => came?.plays && !guarded);
  const verdict = hit ? (hit.agent ? `it is the name the web view goes by: ${name(hit.agent)} it plays` : "it isn't always so: the second time it played")
    : moves(plain) ? "it is our page: another one plays it in the same window"
      : other.failed ? `it isn't our page; whether it is the window nobody could tell (${other.failed})`
        : other.at > 2 ? `it is our window: ${other.browser} plays the same page` : `it is the engine of this computer: ${other.browser} doesn't play it either`;
  console.log(`::${hit || moves(plain) || other.at > 2 ? "warning" : "notice"}::${process.platform}: Vimeo's silence: ${verdict}`);
}
server.close();
server.closeAllConnections();

console.log(`\nIn the same window, and of our own: ${JSON.stringify(own?.more, null, 1)}`);
if (mac) console.log(execFileSync("system_profiler", ["SPAudioDataType"], { encoding: "utf8" }).trim() || "macOS names no sound device.");
const [loud, still] = ["in pieces, with sound", "in pieces, without sound"].map((name) => parseFloat(own?.more?.[name]) || 0);
const deaf = still > 1 && loud < 1;
if (deaf) console.log(`::notice::${process.platform}: what has sound stands still here and what has none moves, of our own videos too: it is this computer, which has no sound device`);

let bad = 0;
const rows = VIDEOS.map(({ name }, i) => {
  const answer = answers()[i];
  const { plays = false, pressed = false, off = false, states = [], seconds = 0, last = {}, page } = answer ?? {};
  if (!plays || pressed) {
    console.log(`\n${name}: the web view takes ${page?.takes?.join(", ") || "nothing"}`);
    if (page?.more) console.log(`its player complains: ${JSON.stringify(page.more, null, 1)}`);
    if (!last.error) console.log(`on the picture: ${words(join(work, `${i + 1}.png`)) || "nobody could read it here"}`);
  }
  // -1 alone is what the page says before it has a player.
  const mute = !answer?.opened || (states.every((s) => s === -1) && !last.error);
  const stood = states.includes(5) && !last.error;
  const still = states.includes(1) && !plays && !last.error;
  const unannounced = /^15[23]$/.test(last.error ?? "");
  const failed = unannounced || mute || /^(?:net|codec)$/.test(last.error ?? "");
  if (failed) bad++;
  const verdict = plays ? `plays${pressed ? ", but only once it was told to" : ""}` : unannounced ? `error ${last.error}: it wasn't told who frames its player` : last.error ? `error ${last.error}` : mute ? "said nothing" : off ? "off the air" : still ? "says that it plays, and stands still" : stood ? "there, but it never began" : "doesn't play";
  if (!plays) console.log(`::${failed ? "error" : "warning"}::${process.platform}: ${name}: ${verdict}`);
  return [name, verdict, states.join(" → "), `${last.at ?? 0} of ${last.long ?? 0} s`, last.name || "", `${seconds} s`];
});
const table = [["Video", "", "States", "Came to", "Its name", "After"], ["---", "---", "---", "---", "---", "---"], ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");
console.log(`\n${table}\n`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${process.platform}\n\n${table}\n`);
process.exit(bad ? 1 : 0);
