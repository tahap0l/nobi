// Renders the pictures of the README and the guides from a running dev server
// with headless Microsoft Edge (or any Chromium-based browser), in English and
// Turkish, by night and by day, into docs/media/<lang>/<name>.webp and
// <name>-day.webp (one marked once goes into docs/media/ itself). What is marked
// site below is the website's, and is written into website/public/shots/<lang>/.
//
//   npm run dev                                   # terminal 1: the UI with demo data
//   node scripts/screenshots.mjs                  # terminal 2: every picture, both languages
//   node scripts/screenshots.mjs tr day critical  # only some: languages, tones and/or image names
//
// Images no document shows (marked onRequest below) are made only when named,
// so a full run never brings back files nothing uses. `social` is the website's link
// preview, website/public/social.jpg.
//
// Environment:
//   NOBI_URL    dev server to capture (default http://127.0.0.1:1420)
//   NOBI_EDGE   path to Edge, Chrome or Chromium (default: where it is usually
//                  installed; on Windows that is Edge's msedge.exe)
//   NOBI_SCALE  device scale factor (default: whatever makes the picture 1520 pixels
//                  wide, twice the 760 the README and the website show it at)
//   NOBI_OUT    output directory, relative to the repo root (default docs/media);
//                  with it nothing is written for the website
//
// Dependency-free on purpose: Node built-ins and the Edge that ships with Windows
// (browser.mjs drives it).
//
// An image is taken when the page is ready, not after a fixed time budget: the
// script waits for the load event, the fonts and two frames, lets every
// animation that comes to an end finish, and then captures until two captures
// in a row are the same picture. (A virtual-time budget used to decide when to
// shoot; the island's first frames had sometimes not run by then, so the same
// page came out differently from one run to the next.)
//
// So that a page comes out the same on every run, and on every day, the browser
// also gets a pinned clock — it shows a fixed moment (UTC) until the page has
// loaded, runs for a few seconds and stops, which holds countdowns, "3 s ago",
// the playing track, the date and the timeline's times — a seeded Math.random
// (the demo's system load), no blinking text caret, and reduced motion, so the
// small mascots' rings stop pulsing. The demos themselves run with ?still=1
// (src/demo.ts).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { NO_BROWSER, findBrowser, sleep, visit, withPage } from "./browser.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outRoot = resolve(root, process.env.NOBI_OUT || "docs/media");

const base = (process.env.NOBI_URL || "http://127.0.0.1:1420").replace(/\/*$/, "/");
const scale = process.env.NOBI_SCALE ? Number(process.env.NOBI_SCALE) : null;
const edge = findBrowser();

/** The island panel (PANEL_W × PANEL_H in src/island/layout.ts). */
const ISLAND = { width: 760, height: 500 };
/** The settings window's inner size (create_settings_window in src-tauri/src/lib.rs). */
const SETTINGS = { width: 1000, height: 740 };

const SHOTS = [
  { name: "critical", path: "?demo=critical", size: ISLAND },
  { name: "package", path: "?demo=package", size: ISLAND },
  { name: "mcp", path: "?demo=mcp", size: ISLAND },
  // A delete whose files are kept, and the page that puts them back.
  { name: "delete", path: "?demo=delete&theme=lion", size: ISLAND },
  { name: "restore", path: "?demo=session&deleted&turn&theme=lion", size: ISLAND },
  { name: "low", path: "?demo=low", size: ISLAND },
  { name: "overview", path: "?demo=overview", size: ISLAND },
  { name: "idle-island", path: "?demo=overview&theme=wolf&media=art", size: ISLAND },
  // Fixed scenes (a seeded engine, a fixed number of steps), drawn with motion
  // on: reduced motion would hold the reactions back.
  { name: "mascots", path: "?demo=mascots", size: { width: 760, height: 880 }, motion: true },
  { name: "activities", path: "?demo=activities", size: { width: 760, height: 222 }, motion: true },
  { name: "reactions", path: "?demo=reactions", size: { width: 760, height: 222 }, motion: true },
  { name: "session", path: "?demo=session&theme=vancat", size: ISLAND },
  // Done, with a server and more still running.
  { name: "left", path: "?demo=session&left&turn&theme=vancat", size: ISLAND },
  // Its work on the way to a merged pull request: what a commit would have, and a check that failed.
  { name: "finish", path: "?demo=session&turn&finish=commit&step=commit", size: ISLAND },
  { name: "checks", path: "?demo=session&turn&finish=failed&step=checks&theme=seal", size: ISLAND },
  // Written to while it works, and something it read gives it orders.
  { name: "told", path: "?demo=session&told&theme=fox", size: ISLAND },
  { name: "trap", path: "?demo=session&trap&theme=kangal", size: ISLAND },
  // Sessions on a server and in a container, and a request from there.
  { name: "far", path: "?demo=far", size: ISLAND },
  { name: "far-asks", path: "?demo=far&asks", size: ISLAND },
  // A question of an agent's own, and what scripts have said.
  { name: "ask", path: "?demo=ask&with=options&theme=panda", size: ISLAND },
  { name: "said", path: "?demo=said&theme=panda", size: ISLAND },
  // Four languages at once, two by night and two by day: one picture for every README.
  { name: "languages", path: "?demo=languages", size: { width: 1520, height: 920 }, once: true },
  { name: "question", path: "?demo=question&theme=fox", size: ISLAND },
  { name: "plan", path: "?demo=plan&theme=penguin", size: ISLAND },
  { name: "batch", path: "?demo=batch&theme=kangal", size: ISLAND },
  // An agent about to be started in a worktree of its own.
  { name: "launch", path: "?demo=launch&text&theme=hawk", size: ISLAND },
  // An AI asked, with the library of prompts open, and each card of the dashboard.
  { name: "assistant", path: "?demo=assistant&lib=1&text=", size: ISLAND },
  { name: "card-weather", path: "?demo=overview&media=art&weather=3&times&page=weather", size: ISLAND },
  { name: "card-weather-large", path: "?demo=overview&media=art&weather=3&times&places&air&page=weather&large", size: ISLAND },
  { name: "card-day", path: "?demo=overview&media=art&page=day&agenda=few", size: ISLAND },
  { name: "card-day-large", path: "?demo=overview&media=art&page=day&large&calendar=day", size: ISLAND },
  // A video that plays in Nobi's own window, and its buttons on the card.
  { name: "card-media-watch", path: "?demo=overview&media=watch&page=media", size: ISLAND },
  { name: "card-focus", path: "?demo=overview&media=art&page=focus", size: ISLAND },
  { name: "card-system", path: "?demo=overview&media=art&page=system&slow=program", size: ISLAND },
  { name: "shelf", path: "?demo=shelf", size: ISLAND },
  // Test yourself, on the page Safety: the first of its five made-up requests.
  { name: "drill", path: "?demo=drill", size: { width: 760, height: 400 } },
  // The mascot's bubble: what a letter wants, who should say so, and a message on the screen that somebody has marked. Of one shape.
  { name: "bubble", path: "talk.html?give=photo&press=1&under=owl&tail=230", size: { width: 460, height: 500 } },
  { name: "who", path: "talk.html?give=photo&first=some&press=1&under=owl&tail=230", size: { width: 460, height: 500 } },
  // Talked with, in the words of each language.
  { name: "chat", path: "talk.html?under=tea&theme=tea&tail=230", says: { en: "how are you|tell me a joke|thanks", tr: "nasılsın|bir şaka yap|sağ ol" }, size: { width: 460, height: 500 } },
  { name: "look", path: "talk.html?look=part&under=fox&tail=320", size: { width: 640, height: 696 } },
  // Made only when named: no document shows the compact pill.
  { name: "compact", path: "?demo=compact", size: ISLAND, onRequest: true },
  { name: "settings-mascot", path: "settings.html?tab=maskot", size: SETTINGS },
  { name: "settings-voice", path: "settings.html?tab=sesli&live=in&devices=two", size: SETTINGS },
  { name: "settings-rules", path: "settings.html?tab=kurallar", size: SETTINGS },
  { name: "settings-history", path: "settings.html?tab=gecmis", size: SETTINGS },
  { name: "settings-security", path: "settings.html?tab=guvenlik", size: SETTINGS },
  // The installation guide's: a newer version, offered on the island and in About.
  { name: "update", path: "?demo=overview&update=newer", size: ISLAND },
  { name: "settings-update", path: "settings.html?tab=hakkinda&updating=offer", size: SETTINGS },
  { name: "wizard", path: "settings.html?tab=hosgeldin", size: SETTINGS },
  // The website's: the island by itself, floating, with the sessions of several agents.
  { name: "agents", path: "?demo=overview&many=all&theme=octopus&spot=380,16&bg=none", size: { width: 760, height: 600 }, cut: "#island", site: true },
  // The website's link preview (src/baykus/social.ts), one for both languages. A JPEG: every app that
  // shows a preview reads it, and some skip one over 600 KB.
  { name: "social", path: "?demo=social&tone=night", size: { width: 1200, height: 630 }, onRequest: true, once: true, file: "website/public/social.jpg" },
];
/** How wide a picture is, in pixels: twice what the README and the website show it at. */
const WIDTH = 1520;
/** By file name: what the browser is asked for. */
const FORMATS = { jpg: { format: "jpeg", quality: 92 }, webp: { format: "webp", quality: 86 } };

/** ?tone= picks the tone, and what a file of it is called after its name. */
const TONES = { night: "", day: "-day" };

/** ?lang= picks the UI language; the browser locale backs it up. */
const LANGS = {
  en: { locale: "en-US", accept: "en-US,en" },
  tr: { locale: "tr-TR", accept: "tr-TR,tr" },
};

/** Per screenshot, from starting the browser to closing it. It normally takes about six seconds. */
const TIMEOUT_MS = 60_000;
/** The moment the page's clock shows (UTC): a Tuesday morning. */
const CLOCK_AT = Date.UTC(2026, 10, 24, 9, 41);
/**
 * How long the page's clock runs after the load event before it stops. By then
 * the demos' own timers (a tab switched, a menu opened, text typed: within
 * 400 ms) have run and the system card has read its load twice (every 2 s), and
 * nothing waits on the clock any more.
 */
const CLOCK_RUNS_MS = 3_500;
/** The first capture comes after the clock stopped and the island's one-second refresh ran on it. */
const FIRST_CAPTURE_MS = CLOCK_RUNS_MS + 1_100;
/** Between two captures that have to match. */
const QUIET_MS = 300;
/** How long a page may keep changing before the last capture is kept anyway. */
const STEADY_MS = 10_000;

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

/** `node screenshots.mjs [en|tr]… [night|day]… [name]…` — no names means every README image. */
function selection(args) {
  const langs = args.filter((a) => Object.hasOwn(LANGS, a));
  const tones = args.filter((a) => Object.hasOwn(TONES, a));
  const names = args.filter((a) => !langs.includes(a) && !tones.includes(a));
  const unknown = names.filter((n) => !SHOTS.some((s) => s.name === n));
  if (unknown.length) {
    fail(`Unknown image: ${unknown.join(", ")}. Choose from: ${SHOTS.map((s) => s.name).join(", ")}, a language (en, tr) or a tone (night, day).`);
  }
  return {
    langs: langs.length ? langs : Object.keys(LANGS),
    tones: tones.length ? tones : Object.keys(TONES),
    shots: names.length ? SHOTS.filter((s) => names.includes(s.name)) : SHOTS.filter((s) => !s.onRequest),
  };
}

async function serverUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Whether the file starts like the picture its name says it is. */
function isPicture(file) {
  const head = readFileSync(file).subarray(0, 12).toString("latin1");
  return file.endsWith(".jpg") ? head.startsWith("\xff\xd8\xff") : head.startsWith("RIFF") && head.endsWith("WEBP");
}

/**
 * Runs in the page before any of its own scripts: Date shows CLOCK_AT until the
 * load event, then runs for CLOCK_RUNS_MS and stops (animation frames keep
 * their real time), so the demo's data is made at the same moment however long
 * the page took to load; and Math.random is a seeded generator (mulberry32).
 */
const PINNED = `(() => {
  // As on a computer with a graphics card: this one has none, and its mascots would have fewer corners and no shadows.
  for (const gl of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const real = gl.prototype.getParameter;
    gl.prototype.getParameter = function (what) {
      return what === 0x9246 ? "a card" : what === gl.ALIASED_LINE_WIDTH_RANGE ? new Float32Array([1, 1]) : real.call(this, what);
    };
  }
  const Real = Date;
  let loaded = Infinity;
  addEventListener("load", () => { loaded = performance.now(); }, { once: true });
  const at = () => ${CLOCK_AT} + Math.min(Math.max(performance.now() - loaded, 0), ${CLOCK_RUNS_MS});
  function Pinned(...args) {
    if (!new.target) return new Real(at()).toString();
    return args.length ? new Real(...args) : new Real(at());
  }
  Pinned.prototype = Real.prototype;
  Pinned.now = () => Math.floor(at());
  Pinned.parse = Real.parse;
  Pinned.UTC = Real.UTC;
  globalThis.Date = Pinned;
  let seed = 0x2f6b1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})()`;

/**
 * Runs in the page once it has loaded: hides the text caret (it blinks), then
 * waits for the fonts, two frames (a demo lays the island out, then snaps it
 * into place), every animation that ends — a still demo jumps its animations
 * to their end — and two more frames. Anything that keeps moving is left to
 * the capture loop.
 */
const READY = `(async () => {
  const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
  const caret = document.createElement("style");
  caret.textContent = "*, *::before, *::after { caret-color: transparent !important; }";
  document.head.append(caret);
  await document.fonts.ready;
  await frame();
  await frame();
  const until = performance.now() + 5000;
  for (;;) {
    const ending = document.getAnimations().filter(
      (a) => a.playState === "running" && a.effect && a.effect.getComputedTiming().endTime !== Infinity,
    );
    if (!ending.length || performance.now() > until) break;
    await Promise.race([Promise.allSettled(ending.map((a) => a.finished)), new Promise((done) => setTimeout(done, 250))]);
  }
  // The mascots are cast beside the page, and drawn again when that is done.
  await (await import("/src/clay/index.ts")).settled();
  // And so they are in the pages that stand in this one (the languages).
  for (const { contentWindow: page } of document.querySelectorAll("iframe")) {
    while (!page.document.querySelector(".view canvas, #root canvas, canvas")) await new Promise((done) => setTimeout(done, 200));
    await (await new page.Function('return import("/src/clay/index.ts")')()).settled();
  }
  await frame();
  await frame();
  return true;
})()`;

/**
 * Opens `url` in a fresh headless browser at `size` × `dpr` and writes the
 * picture to every one of `files` (by its name a PNG, JPEG or WebP) once the
 * page is ready and has stopped changing. Resolves with whether it settled;
 * throws when there is no picture.
 */
async function capture({ url, size, dpr, reducedMotion, profile, locale, files, cut }) {
  const args = [
    ...(reducedMotion ? ["--force-prefers-reduced-motion"] : []),
    `--lang=${locale.locale}`,
    `--accept-lang=${locale.accept}`,
  ];
  return withPage({ browser: edge, profile, size, dpr, args, within: TIMEOUT_MS }, (devtools, sessionId) =>
    shoot(devtools, sessionId, { url, reducedMotion, files, cut }),
  );
}

async function shoot(devtools, sessionId, { url, reducedMotion, files, cut }) {
  if (reducedMotion) {
    await devtools.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
  }
  await devtools.send("Emulation.setTimezoneOverride", { timezoneId: "UTC" }, sessionId);
  await devtools.send("Page.addScriptToEvaluateOnNewDocument", { source: PINNED }, sessionId);
  await visit(devtools, sessionId, url);
  const loadedAt = Date.now();
  const ready = await devtools.send("Runtime.evaluate", { expression: READY, awaitPromise: true, returnByValue: true }, sessionId);
  if (ready.exceptionDetails) throw new Error(`the page failed to settle: ${ready.exceptionDetails.text}`);
  // Until the page's clock has stopped and the page has drawn with it.
  await sleep(Math.max(0, FIRST_CAPTURE_MS - (Date.now() - loadedAt)));

  // One part of the page, as it stands there with nothing behind it.
  let clip;
  if (cut) {
    await devtools.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } }, sessionId);
    // Without its shadow, which would end in straight edges.
    const box = `((el) => { el.style.boxShadow = "none"; const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height, scale: 1 }; })(document.querySelector(${JSON.stringify(cut)}))`;
    clip = (await devtools.send("Runtime.evaluate", { expression: box, returnByValue: true }, sessionId)).result.value;
  }

  // Captures until two in a row are the same picture. A page that keeps
  // changing (a clock, a spinner) gets its last capture after STEADY_MS.
  const take = async (file) =>
    (await devtools.send("Page.captureScreenshot", { ...FORMATS[extname(file).slice(1)], ...(clip && { clip }) }, sessionId)).data;
  const until = Date.now() + STEADY_MS;
  let previous = null;
  let data;
  let settled = false;
  for (;;) {
    data = await take(files[0]);
    if (data === previous) {
      settled = true;
      break;
    }
    if (Date.now() >= until) break;
    previous = data;
    await sleep(QUIET_MS);
  }
  writeFileSync(files[0], Buffer.from(data, "base64"));
  // Any other file is the same picture, not another one of the same page.
  for (const file of files.slice(1)) writeFileSync(file, Buffer.from(extname(file) === extname(files[0]) ? data : await take(file), "base64"));
  return settled;
}

function shown(file) {
  return relative(root, file).split(sep).join("/");
}

async function main() {
  const { langs, tones, shots } = selection(process.argv.slice(2));
  if (!edge) fail(NO_BROWSER);
  if (scale !== null && !(scale > 0 && Number.isFinite(scale))) fail(`NOBI_SCALE must be a positive number, got "${process.env.NOBI_SCALE}".`);
  if (!(await serverUp(base))) {
    fail(`No dev server at ${base} — start one with \`npm run dev\`, or point NOBI_URL at yours.`);
  }

  const profiles = mkdtempSync(join(tmpdir(), "nobi-shots-"));
  console.log(`\n  Capturing ${base} with ${edge}\n`);

  const failed = [];
  const unsettled = [];
  let wrote = 0;
  try {
    for (const [lang, tone] of langs.flatMap((l) => tones.map((t) => [l, t]))) {
      const outDir = join(outRoot, lang);
      for (const shot of shots) {
        if (shot.once && (lang !== langs[0] || tone !== tones[0])) continue;
        const url = new URL(shot.path, base);
        url.searchParams.set("lang", lang);
        if (!shot.once) url.searchParams.set("tone", tone);
        if (shot.says) url.searchParams.set("chat", shot.says[lang]);
        // Animations at their end, and a mascot that holds still (src/demo.ts).
        if (url.searchParams.has("demo")) url.searchParams.set("still", "1");
        // With reduced motion the settings window's tab is simply there instead
        // of fading in, and the island's small mascots keep their rings still.
        const reducedMotion = !shot.motion;
        const own = shot.file && !process.env.NOBI_OUT;
        const dpr = own ? 1 : (scale ?? WIDTH / shot.size.width);
        const name = `${shot.name}${shot.once ? "" : TONES[tone]}.webp`;
        const files = [own ? join(root, shot.file) : join(shot.once ? outRoot : outDir, name)];
        if (shot.site && !process.env.NOBI_OUT) files[0] = join(root, "website/public/shots", lang, name);
        for (const file of files) mkdirSync(dirname(file), { recursive: true });
        // A fresh profile per image: no storage or preference leaks between shots.
        const profile = mkdtempSync(join(profiles, "p-"));
        for (const file of files) rmSync(file, { force: true });

        let settled;
        try {
          settled = await capture({ url: url.href, size: shot.size, dpr, reducedMotion, profile, locale: LANGS[lang], files, cut: shot.cut });
        } catch (err) {
          failed.push(`${shown(files[0])} — ${err.message}`);
          console.log(`  ✗ ${shown(files[0])}  (${url.href})`);
          continue;
        }
        for (const file of files) {
          if (!existsSync(file) || !isPicture(file)) {
            failed.push(`${shown(file)} — the browser sent no picture`);
            console.log(`  ✗ ${shown(file)}  (${url.href})`);
            continue;
          }
          wrote++;
          if (!settled) unsettled.push(shown(file));
          const pixels = shot.cut ? "cut out" : `${Math.round(shot.size.width * dpr)}×${Math.round(shot.size.height * dpr)}`;
          const kb = Math.round(statSync(file).size / 1024);
          const note = settled ? "" : "   (still changing after 10 s: kept the last capture)";
          console.log(`  ✓ ${shown(file).padEnd(48)} ${pixels.padEnd(10)} ${String(kb).padStart(4)} KB   ${url.pathname}${url.search}${note}`);
        }
      }
    }
  } finally {
    // Edge's helper processes can hold the profile for a moment after it exits.
    // A leftover temp folder is not worth failing a run over.
    try {
      rmSync(profiles, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch (err) {
      console.warn(`  (could not remove the temporary Edge profiles in ${profiles}: ${err.code ?? err.message})`);
    }
  }

  console.log(`\n  Wrote ${wrote} image${wrote === 1 ? "" : "s"}.`);
  if (unsettled.length) console.log(`  Never stopped changing, check by eye: ${unsettled.join(", ")}`);
  if (failed.length) {
    console.error(`  ${failed.length} failed:\n${failed.map((f) => `    ${f}`).join("\n")}\n`);
    process.exit(1);
  }
  console.log("");
}

await main();
