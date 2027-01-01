#!/usr/bin/env node
/**
 * The README's moving picture: twelve seconds of the real island, one file per language and tone, as animated WebP in
 * docs/media/<en|tr>/nobi[-day].webp.
 *
 *   npx vite --port 1420 &            # the front end, with its demo data (scene "film" in src/demo.ts)
 *   node scripts/film.mjs [en|tr] [night|day] [--keep DIR]
 *
 * The browser's clock is stepped by hand, a sixtieth of a second at a time, so every frame is there and every run is the
 * same, however slow the machine. Needs a headless Chromium (CHROMIUM=…) and img2webp, which comes with
 * libwebp's tools (the package `webp`).
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const keepAt = args.indexOf("--keep");
const keep = keepAt >= 0 ? args.splice(keepAt, 2)[1] : null;
const langs = args.filter((a) => a === "en" || a === "tr");
const tones = args.filter((a) => a === "night" || a === "day");
const PAGE = process.env.NOBI_PAGE ?? "http://localhost:1420";
const CHROMIUM = process.env.CHROMIUM ?? "/opt/pw-browsers/chromium_headless_shell";

/** What is filmed: the island's own size, twice as sharp as it is shown. */
const [W, H, SCALE] = [760, 500, 1.5];
const FRAME = 1000 / 60;
/** Every third frame is kept: 20 pictures a second. */
const EVERY = 3;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** As on a computer with a graphics card: without one the mascot would have fewer corners and no shadows. */
const AS_WITH_A_CARD = `(() => {
  const real = WebGLRenderingContext.prototype.getParameter;
  WebGLRenderingContext.prototype.getParameter = function (what) {
    return what === 0x9246 ? "a card" : what === this.ALIASED_LINE_WIDTH_RANGE ? new Float32Array([1, 1]) : real.call(this, what);
  };
})()`;

/** A browser whose time goes by only when `step` is called. */
async function studio() {
  const port = 9900 + Math.floor(Math.random() * 90);
  const profile = mkdtempSync(join(tmpdir(), "nobi-film-"));
  const chrome = spawn(
    CHROMIUM,
    ["--no-sandbox", "--hide-scrollbars", "--no-first-run", "--force-color-profile=srgb", "--no-proxy-server", "--enable-begin-frame-control",
      "--run-all-compositor-stages-before-draw", "--disable-new-content-rendering-timeout", "--disable-threaded-animation", "--disable-threaded-scrolling",
      "--disable-checker-imaging", "--disable-image-animation-resync",
      // The mascot in the round, drawn by the processor.
      "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
      `--force-device-scale-factor=${SCALE}`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"],
    { stdio: "ignore", detached: true },
  );
  const end = () => {
    try {
      process.kill(-chrome.pid, "SIGKILL");
    } catch {
      // Gone already.
    }
  };
  process.once("exit", () => {
    end();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  let version;
  for (let i = 0; i < 150 && !version; i++) {
    await sleep(200);
    version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json(), () => undefined);
  }
  if (!version) throw new Error(`No browser at ${CHROMIUM}`);
  const socket = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((open) => (socket.onopen = open));
  let id = 0;
  let expired = null;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Emulation.virtualTimeBudgetExpired") expired?.();
    if (message.method === "Runtime.exceptionThrown") console.error(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    waiting.get(message.id)?.(message.result ?? message.error);
    waiting.delete(message.id);
  };
  const raw = (method, params = {}, sessionId) =>
    new Promise((done) => {
      waiting.set(++id, done);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await raw("Target.createTarget", { url: "about:blank", enableBeginFrameControl: true, width: W, height: H });
  const { sessionId } = await raw("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => raw(method, params, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: AS_WITH_A_CARD });
  const now = () => Number(process.hrtime.bigint()) / 1e6;
  let clock = 0;
  const frame = (shot) =>
    send("HeadlessExperimental.beginFrame", { frameTimeTicks: clock, interval: FRAME, ...(shot ? { screenshot: { format: "png" } } : {}) });
  return {
    send,
    js: async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result?.value;
    },
    /** Opens a page and lets it settle in real time; from then on the clock stands. */
    open: async (url, settle) => {
      await send("Page.navigate", { url });
      for (const until = Date.now() + settle; Date.now() < until; await sleep(12)) {
        clock = now();
        await frame(false);
      }
      await send("Emulation.setVirtualTimePolicy", { policy: "pause" });
      clock = now();
    },
    /** One sixtieth of a second: the timers first, then the picture. */
    step: async (file) => {
      const over = new Promise((done) => (expired = done));
      await send("Emulation.setVirtualTimePolicy", { policy: "advance", budget: FRAME });
      await Promise.race([over, sleep(1500)]);
      clock += FRAME;
      const { screenshotData } = (await frame(!!file)) ?? {};
      if (file && screenshotData) writeFileSync(file, Buffer.from(screenshotData, "base64"));
    },
    close: () => {
      socket.close();
      end();
    },
  };
}

/** A pointer to be seen, as a headless browser draws none. It takes no clicks. */
const POINTER = `(() => {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 26");
  svg.style.cssText = "position:fixed;left:0;top:0;width:20px;height:26px;z-index:99999;pointer-events:none;opacity:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))";
  const arrow = document.createElementNS(NS, "path");
  arrow.setAttribute("d", "M2 1.5v18.2l4.6-4.3 3.1 7.4 3.4-1.4-3.1-7.3 6.4-.4z");
  arrow.setAttribute("fill", "#fff");
  arrow.setAttribute("stroke", "#111");
  arrow.setAttribute("stroke-width", "1.4");
  arrow.setAttribute("stroke-linejoin", "round");
  svg.append(arrow);
  document.body.append(svg);
  window.nobiPointer = (x, y, seen, down) => {
    svg.style.opacity = seen;
    svg.style.transform = "translate(" + (x - 2) + "px," + (y - 1.5) + "px) scale(" + (down ? 0.88 : 1) + ")";
    svg.style.transformOrigin = "2px 1.5px";
  };
})()`;

/** Where the button with this class stands, a little below and right of its middle. */
const middleOf = (selector) => `(() => { const b = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return b && [b.x + b.width * 0.54, b.y + b.height * 0.6]; })()`;

async function film(lang, tone) {
  const s = await studio();
  const frames = keep ? join(resolve(keep), `${lang}-${tone}`) : mkdtempSync(join(tmpdir(), "nobi-frames-"));
  mkdirSync(frames, { recursive: true });
  await s.open(`${PAGE}/?demo=film&lang=${lang}&tone=${tone}&theme=owl`, 12000);
  await s.js(POINTER);

  let at = 0;
  let kept = 0;
  let pointer = [W * 0.78, H + 30];
  let shown = 0;
  let down = false;
  const step = async () => {
    await s.js(`nobiPointer(${pointer[0]}, ${pointer[1]}, ${shown}, ${down})`);
    await s.step(at % EVERY ? null : join(frames, `${String(kept++).padStart(4, "0")}.png`));
    at++;
  };
  const rest = async (ms) => {
    for (const until = at + Math.round(ms / FRAME); at < until; ) await step();
  };
  /** Told and not waited for: the page takes it with its next frame, and that comes with the next step. */
  const point = (type) => {
    const press = type === "mouseMoved" ? {} : { button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 };
    void s.send("Input.dispatchMouseEvent", { type, x: pointer[0], y: Math.min(H - 1, pointer[1]), ...press });
  };
  /** A hand's way there: quick to start, slow to arrive, and not quite straight. */
  const moveTo = async (to, ms) => {
    const from = pointer;
    const count = Math.round(ms / FRAME);
    for (let i = 1; i <= count; i++) {
      const t = 1 - (1 - i / count) ** 3;
      const bend = Math.sin(Math.PI * t) * -14;
      pointer = [from[0] + (to[0] - from[0]) * t + bend, from[1] + (to[1] - from[1]) * t];
      shown = Math.min(1, shown + 0.08);
      point("mouseMoved");
      await step();
    }
  };
  const click = async (selector, way) => {
    const to = await s.js(middleOf(selector));
    if (!to) throw new Error(`Nothing to press: ${selector}`);
    await moveTo(to, way);
    await rest(160);
    down = true;
    point("mousePressed");
    await rest(90);
    down = false;
    point("mouseReleased");
  };
  const leaves = async () => {
    const from = pointer;
    for (let i = 1; i <= 36; i++) {
      pointer = [from[0] + i * 1.2, from[1] + (i / 36) ** 2 * 120];
      shown = Math.max(0, 1 - i / 24);
      point("mouseMoved");
      await step();
    }
  };

  await rest(1300);
  await s.js("nobiFilm.critical()");
  await rest(3000);
  await click(".btn-deny", 750);
  await s.js("nobiFilm.denied()");
  await leaves();
  await rest(500);
  await s.js("nobiFilm.low()");
  await rest(1100);
  await click(".btn-allow", 600);
  await s.js("nobiFilm.allowed()");
  await leaves();
  await rest(300);
  await s.js("nobiFilm.fold()");
  await rest(700);
  await s.js("nobiFilm.done()");
  await rest(2200);
  s.close();

  const out = join(root, "docs/media", lang, `nobi${tone === "day" ? "-day" : ""}.webp`);
  // A whole picture every now and then: what lies between two is only what has changed, and leaves shades behind.
  const pictures = readdirSync(frames).sort().map((name) => join(frames, name));
  execFileSync("img2webp", ["-loop", "0", "-kmin", "9", "-kmax", "17", "-d", String((EVERY * FRAME).toFixed()), "-lossy", "-q", "82", "-m", "4", ...pictures, "-o", out], { stdio: "ignore" });
  console.log(`${lang} ${tone}: ${kept} pictures, ${(at * FRAME / 1000).toFixed(1)} s, ${(statSync(out).size / 1e6).toFixed(2)} MB  ${out}`);
  if (!keep) rmSync(frames, { recursive: true });
}

for (const lang of langs.length ? langs : ["en", "tr"]) for (const tone of tones.length ? tones : ["night", "day"]) await film(lang, tone);
process.exit(0);
