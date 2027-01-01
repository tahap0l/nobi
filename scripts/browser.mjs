// A Chromium-based browser without a window, driven over the DevTools protocol through the pipe
// that --remote-debugging-pipe opens (file descriptors 3 and 4). For screenshots.mjs and
// check-card.mjs; Node's own modules only.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const INSTALLED = {
  win32: [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["/usr/bin/google-chrome", "/usr/bin/microsoft-edge", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
};

/** The browser: NOBI_EDGE, or where Edge, Chrome or Chromium is usually installed; undefined when there is none. */
export function findBrowser() {
  const path = process.env.NOBI_EDGE || (INSTALLED[process.platform] ?? []).find((p) => existsSync(p));
  return path && existsSync(path) ? path : undefined;
}

/** What to tell whoever has none. */
export const NO_BROWSER =
  process.platform === "win32"
    ? "Microsoft Edge not found. Set NOBI_EDGE to the full path of msedge.exe."
    : "No browser found. Set NOBI_EDGE to the full path of Edge, Chrome or Chromium.";

/**
 * A DevTools protocol connection over the pipe a Chromium browser opens with
 * --remote-debugging-pipe: it reads commands on file descriptor 3 and writes
 * replies and events on 4, each message JSON ended by a NUL byte.
 */
export class Devtools {
  #out;
  #next = 0;
  #calls = new Map();
  #waiters = new Set();
  #closed = null;

  constructor(child) {
    this.#out = child.stdio[3];
    const input = child.stdio[4];
    let parts = [];
    input.on("data", (chunk) => {
      let start = 0;
      for (let end = chunk.indexOf(0); end !== -1; end = chunk.indexOf(0, start)) {
        parts.push(chunk.subarray(start, end));
        this.#receive(Buffer.concat(parts).toString("utf8"));
        parts = [];
        start = end + 1;
      }
      if (start < chunk.length) parts.push(chunk.subarray(start));
    });
    input.on("close", () => this.#close(new Error("the browser closed the DevTools pipe")));
    input.on("error", (err) => this.#close(err));
    this.#out.on("error", (err) => this.#close(err));
  }

  #receive(text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    if (message.id !== undefined) {
      const call = this.#calls.get(message.id);
      if (!call) return;
      this.#calls.delete(message.id);
      if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
      else call.resolve(message.result);
      return;
    }
    for (const waiter of this.#waiters) {
      if (waiter.method === message.method && waiter.sessionId === message.sessionId) {
        this.#waiters.delete(waiter);
        waiter.resolve(message.params);
      }
    }
  }

  #close(err) {
    if (this.#closed) return;
    this.#closed = err;
    for (const call of this.#calls.values()) call.reject(err);
    for (const waiter of this.#waiters) waiter.reject(err);
    this.#calls.clear();
    this.#waiters.clear();
  }

  /** Sends a command (to the page when `sessionId` is given) and resolves with its result. */
  send(method, params = {}, sessionId) {
    if (this.#closed) return Promise.reject(this.#closed);
    const id = ++this.#next;
    return new Promise((resolve, reject) => {
      this.#calls.set(id, { method, resolve, reject });
      this.#out.write(`${JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })}\0`);
    });
  }

  /** The next `method` event of the page `sessionId`. Ask before causing it. */
  next(method, sessionId) {
    if (this.#closed) return Promise.reject(this.#closed);
    return new Promise((resolve, reject) => this.#waiters.add({ method, sessionId, resolve, reject }));
  }
}

/** Ends the browser and everything it started, if it is still there. */
export function kill(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    child.kill("SIGKILL");
  }
}

/**
 * Starts `browser` with a folder of its own (`profile`) and hands `use` a page of `size` × `dpr`:
 * its connection, and the session to name with every command. Ends the browser in any case, and
 * after `within` milliseconds whatever goes on.
 */
export async function withPage({ browser, profile, size, dpr = 1, args = [], within }, use) {
  const child = spawn(
    browser,
    [
      "--headless=new",
      // The mascots in the round, drawn by the processor: the same picture on every computer.
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--hide-scrollbars",
      `--user-data-dir=${profile}`,
      `--window-size=${size.width},${size.height}`,
      `--force-device-scale-factor=${dpr}`,
      // Chromium refuses to start its sandbox as root (containers, CI).
      ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
      // From an elevated shell Edge would relaunch itself de-elevated and exit
      // at once, taking the DevTools pipe with it.
      "--do-not-de-elevate",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--mute-audio",
      ...args,
      "--remote-debugging-pipe",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true },
  );
  const exited = new Promise((done) => child.once("exit", done));
  // Only a browser that cannot be started at all emits "error".
  const failedToStart = new Promise((_, reject) => child.once("error", reject));
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    kill(child);
  }, within);
  const devtools = new Devtools(child);
  const page = async () => {
    const { targetId } = await devtools.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await devtools.send("Target.attachToTarget", { targetId, flatten: true });
    await devtools.send("Page.enable", {}, sessionId);
    await devtools.send(
      "Emulation.setDeviceMetricsOverride",
      { width: size.width, height: size.height, deviceScaleFactor: dpr, mobile: false },
      sessionId,
    );
    return use(devtools, sessionId);
  };
  try {
    return await Promise.race([failedToStart, page()]);
  } catch (err) {
    throw timedOut ? new Error(`timed out after ${within / 1000} s`) : err;
  } finally {
    clearTimeout(timer);
    await Promise.race([devtools.send("Browser.close").catch(() => {}), sleep(3000)]);
    await Promise.race([exited, sleep(3000)]);
    kill(child);
  }
}

/** Opens `url` in the page and resolves once it has loaded. */
export async function visit(devtools, sessionId, url) {
  const loaded = devtools.next("Page.loadEventFired", sessionId);
  // Awaited below; this only keeps a failed navigation from leaving it unhandled.
  loaded.catch(() => {});
  const navigation = await devtools.send("Page.navigate", { url }, sessionId);
  if (navigation.errorText) throw new Error(`could not open the page (${navigation.errorText})`);
  await loaded;
}
