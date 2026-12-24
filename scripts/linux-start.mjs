// Does a packaged Nobi show itself on Linux? Starts it on the display it is given, in a home folder of its own,
// with WebKit drawing as it does for everybody, and reads its log: a page of its windows that crashed is a fault.
// 4.6.0 went out with an island whose page crashed at every start, and no test had seen it.
//
//   xvfb-run -a -s "-screen 0 1440x900x24" dbus-run-session -- node scripts/linux-start.mjs PROGRAM
//
// PROGRAM: AppRun of an unpacked AppImage, or an installed nobi. It needs a display that nobody uses; CI and the
// release run it (ci.yml, release.yml).

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const STARTS = 2;
const UP_WITHIN = 60_000;
const WATCHED = 12_000;

const program = resolve(process.argv[2] ?? "");
if (process.platform !== "linux" || !process.argv[2] || !fs.existsSync(program)) {
  console.error("usage (Linux only): node scripts/linux-start.mjs PROGRAM");
  process.exit(2);
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Starts it once and gives what is wrong, or nothing. */
async function start() {
  const home = fs.mkdtempSync(join(tmpdir(), "nobi-start-"));
  const settings = join(home, ".config", "nobi");
  fs.mkdirSync(settings, { recursive: true });
  // Past the welcome, with the mascot on the desktop: the windows most people have.
  fs.writeFileSync(join(settings, "settings.json"), JSON.stringify({ onboarded: true, soundEnabled: false, buddy: true }));
  fs.mkdirSync(join(home, "run"), { mode: 0o700 });
  // Whatever switches the graphics card off for WebKit would hide the very fault this looks for.
  const { WEBKIT_DISABLE_COMPOSITING_MODE: _c, WEBKIT_DISABLE_DMABUF_RENDERER: _d, XDG_DATA_HOME: _x, XDG_CONFIG_HOME: _y, ...env } = process.env;
  const app = spawn(program, [], { env: { ...env, HOME: home, XDG_RUNTIME_DIR: join(home, "run"), GDK_BACKEND: "x11" }, stdio: "ignore", detached: true });
  let ended = null;
  app.on("error", (err) => (ended = err.message));
  app.on("exit", (code, signal) => (ended = `ended by itself (${signal ?? code})`));
  const log = () => {
    try {
      return fs.readFileSync(join(home, ".local", "share", "nobi", "nobi.log"), "utf8");
    } catch {
      return "";
    }
  };
  for (const until = Date.now() + UP_WITHIN; !ended && !log().includes("input guard") && Date.now() < until; ) await sleep(500);
  const up = log().includes("input guard");
  if (up) await sleep(WATCHED);
  const crashed = log().split("\n").filter((line) => line.includes("its page went"));
  const wrong = ended ?? (up ? crashed.join("\n") : `not up after ${UP_WITHIN / 1000} s`);
  if (wrong) console.log(log());
  try {
    process.kill(-app.pid);
  } catch {
    // It has ended.
  }
  await sleep(1000);
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  return wrong;
}

for (let n = 1; n <= STARTS; n += 1) {
  const wrong = await start();
  if (wrong) {
    console.error(`Start ${n} of ${STARTS}: ${wrong}`);
    process.exit(1);
  }
  console.log(`Start ${n} of ${STARTS}: it is up, and none of its pages crashed.`);
}
