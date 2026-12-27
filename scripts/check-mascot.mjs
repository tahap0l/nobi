// The mascot on the desktop, as somebody sees it who sits between its page and Rust: whether it moves when its user has
// said so and keeps still when nobody has, when it falls asleep, what keeps it from strolling, and what a hand on it does.
//
//   npm run check:mascot          # all of it, in a good minute
//   npm run check:mascot -- mouse # only what has that word in its name
//   NOBI_MASCOT=tea npm run check:mascot   # with another mascot than the owl
//
// Starts a dev server and a browser without a window of its own (browser.mjs; NOBI_EDGE names another browser). The page
// is the app's own; Rust is pretended (IN_PLACE_OF_RUST), and everything it is asked is written down. Nobody waits for
// two minutes here: the page's clock is put forward.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import { NO_BROWSER, findBrowser, sleep, visit, withPage } from "./browser.mjs";

const root = resolve(import.meta.dirname, "..");

const IN_PLACE_OF_RUST = `(() => {
  if (!location.pathname.endsWith("/buddy.html")) return;
  const clock = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
  let ahead = 0, frames = 0;
  performance.now = () => clock() + ahead;
  window.requestAnimationFrame = (then) => raf((t) => { frames++; then(t + ahead); });
  const heard = new Map(), calls = new Map(), asked = [];
  let next = 1;
  const emit = (event, payload) => (heard.get(event) ?? []).forEach((id) => calls.get(id)({ event, id: 0, payload }));
  const chosen = JSON.parse(new URL(location.href).searchParams.get("chosen") ?? "{}");
  const settings = import("/src/core/settings-model.ts").then((model) => ({ ...model.DEFAULT_SETTINGS, mascotOutfit: "none", soundEnabled: false, ...chosen }));
  const rust = (window.rust = {
    emit, asked, there: false,
    /** Where the mouse is from its face, and whether somebody types. */
    mouse: [9, 9, false],
    /** How long it takes to look at the button, once it carries it. */
    slow: 0,
    stroll: { side: 1, ms: 1200, flies: false },
    ahead: (ms) => void (ahead += ms),
    /** How often it has asked for this. */
    times: (cmd) => asked.filter((call) => call.cmd === cmd).length,
    choose: async (change) => emit("settings-changed", { ...(await settings), ...Object.assign(chosen, change) }),
    async frames(ms) {
      frames = 0;
      await new Promise((done) => setTimeout(done, ms));
      return frames;
    },
    carried: () => document.getElementById("mascot").classList.contains("dragging"),
  });
  const answers = {
    boot: async () => ({ settings: await settings, systemLang: "en", platform: "windows", carries: true }),
    buddy_ready: () => void setTimeout(() => (emit("buddy-come", null), (rust.there = true))),
    buddy_cursor: () => rust.mouse,
    buddy_stroll: () => rust.stroll,
    buddy_travel: () => ({ side: 1, ms: 500, flies: true }),
    buddy_lift: () => new Promise((done) => setTimeout(done, rust.slow, true)),
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "buddy" }, currentWebview: { label: "buddy", windowLabel: "buddy" } },
    transformCallback: (then) => (calls.set(next, then), next++),
    unregisterCallback() {},
    async invoke(cmd, args = {}) {
      if (cmd === "plugin:event|listen") return heard.set(args.event, [...(heard.get(args.event) ?? []), args.handler]), next++;
      asked.push({ cmd, args });
      return answers[cmd]?.(args) ?? null;
    },
  };
})();`;

/** The middle of its body in the page, which is as large as its window at 100 %. */
const BODY = [62, 95];

/** Each has a page of its own. \`p\` does what a user or Rust does; \`wants\` throws with what went wrong. */
const TRIALS = [
  ["the system asks for less movement, and nobody has said a word: it keeps still", async (p, wants) => {
    await p.system("less");
    await p.start();
    await p.rust("ahead(45000)");
    wants((await p.rust("frames(1200)")) === 0, "it draws all the same");
    wants((await p.rust("times('buddy_stroll')")) === 0, "it wants to stroll");
    wants((await p.rust("times('buddy_cursor')")) === 0, "it looks after the mouse");
  }],
  ["…but moves once its user has chosen that", async (p, wants) => {
    await p.system("less");
    await p.start({ buddyMotion: "on" });
    wants((await p.rust("frames(1200)")) > 6, "it doesn't breathe");
    wants((await p.rust("times('buddy_cursor')")) > 0, "it doesn't look after the mouse");
    await p.rust("ahead(45000)");
    await p.asks("buddy_stroll", "it doesn't stroll");
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 30, 0);
    const { args } = await p.asks("buddy_lift", "it isn't carried");
    wants(args.less === true, "Rust isn't told what the system asks for");
  }],
  ["chosen while it stands there, it shows that at once, and keeps still again when that is taken back", async (p, wants) => {
    await p.system("less");
    await p.start();
    await p.rust("choose({ buddyMotion: 'on' })");
    await p.asks("buddy_stroll", "it doesn't stroll soon");
    wants((await p.rust("frames(600)")) > 3, "nothing is drawn");
    await p.rust("choose({ buddyMotion: 'auto' })");
    await sleep(2500);
    wants((await p.rust("frames(1200)")) === 0, "it goes on moving");
  }],
  ["the system's switch counts as soon as it is pressed", async (p, wants) => {
    await p.start();
    wants((await p.rust("frames(1200)")) > 6, "it doesn't breathe");
    await p.system("less");
    await sleep(2500);
    wants((await p.rust("frames(1200)")) === 0, "it goes on moving");
    await p.system("");
    wants((await p.rust("frames(1200)")) > 6, "it doesn't begin again");
  }],
  ["after two calm minutes it sleeps, and draws nothing", async (p, wants) => {
    await p.start();
    await p.rust("ahead(100000)");
    await sleep(4500);
    wants((await p.rust("frames(1200)")) > 6, "it sleeps before they are over");
    await p.rust("ahead(30000)");
    await sleep(4500);
    wants((await p.rust("frames(1200)")) === 0, "it goes on drawing");
  }],
  ["they end while it walks: it gets there first, and then it sleeps", async (p, wants) => {
    await p.start();
    await p.rust("ahead(45000)");
    await p.asks("buddy_stroll", "it doesn't stroll");
    await sleep(300);
    await p.rust("ahead(121000)");
    await sleep(5000);
    wants((await p.rust("frames(1200)")) === 0, "it walks on in its sleep");
  }],
  ["a mouse that lies beside it keeps it from nothing", async (p, wants) => {
    await p.start();
    await p.rust("mouse.splice(0, 2, 0.8, -0.4)");
    await sleep(600);
    await p.rust("ahead(45000)");
    await p.asks("buddy_stroll", "it doesn't stroll");
    wants(true, "");
  }],
  ["…nor does one that lies on it", async (p) => {
    await p.start();
    await p.mouse("mouseMoved");
    await sleep(300);
    await p.rust("ahead(45000)");
    await p.asks("buddy_stroll", "it doesn't stroll");
  }],
  ["…nor does one that came to lie on it right after somebody had typed", async (p) => {
    await p.start();
    await p.rust("mouse[2] = true");
    await sleep(600);
    await p.mouse("mouseMoved");
    await sleep(300);
    await p.rust("mouse[2] = false");
    await sleep(600);
    await p.rust("ahead(45000)");
    await p.asks("buddy_stroll", "it still believes that somebody types");
  }],
  ["…but a mouse that moves there does", async (p, wants) => {
    await p.start();
    await p.run("setInterval(() => rust.mouse.splice(0, 2, 0.8 + 0.2 * Math.random(), -0.4), 60)");
    // In small steps: by its clock the mouse hasn't moved for as long as each of them is.
    for (let i = 0; i < 25; i++) {
      await p.rust("ahead(2000)");
      await sleep(250);
    }
    wants((await p.rust("times('buddy_stroll')")) === 0, "it walks away from under a hand");
  }],
  ["a stroll that is due in the middle of a trick comes after it", async (p, wants) => {
    await p.start();
    await p.rust("emit('buddy-do', 'trick')");
    await sleep(500);
    await p.rust("ahead(45000)");
    await sleep(1000);
    wants((await p.rust("times('buddy_stroll')")) === 0, "it leaves in the middle of it");
    await sleep(8000);
    wants((await p.rust("times('buddy_stroll')")) === 1, "it has forgotten about it");
  }],
  ["left alone it sets out in more ways than one, never the same way twice in a row, and each time it asks Rust", async (p, wants) => {
    await p.start({ buddyRoam: "far" });
    for (let i = 0; i < 14; i++) {
      await p.rust("ahead(30000)");
      await sleep(350);
      // Not asleep meanwhile: something has just happened.
      await p.rust("emit('buddy-emote', 'happy')");
      await sleep(2600);
    }
    const hows = await p.run("rust.asked.filter((call) => call.cmd === 'buddy_stroll').map((call) => call.args.how)");
    wants(hows.length >= 8, `it set out ${hows.length} times`);
    wants(new Set(hows).size >= 3, "it always goes the same way", hows.join(" "));
    wants(hows.every((how, i) => i === 0 || how !== hows[i - 1]), "the same way twice in a row", hows.join(" "));
    wants(hows.every((how) => ["walk", "run", "hop", "sneak", "peek"].includes(how)), "a way nobody knows", hows.join(" "));
  }],
  ["a mouse has hold of it where it was pressed, and carries it with its wings out", async (p, wants) => {
    await p.start();
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 3, 0);
    wants((await p.rust("times('buddy_lift')")) === 0, "a hand that shakes carries it off");
    await p.mouse("mouseMoved", 30, 10);
    const { args } = await p.asks("buddy_lift", "it isn't carried");
    const off = Math.hypot(args.grip[0] - BODY[0] / 124, args.grip[1] - BODY[1] / 156);
    wants(off < 0.01, "it is held somewhere else", JSON.stringify(args));
    await sleep(200);
    wants(await p.rust("carried()"), "its wings aren't out");
    await p.rust("emit('tauri://move', { x: 30, y: 10 })");
    await p.mouse("mouseMoved", 300, 10);
    await p.mouse("mouseReleased", 300, 10);
    await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    await sleep(300);
    wants(!(await p.rust("carried()")), "it isn't let go of");
    wants((await p.rust("times('talk_toggle')")) === 0, "the end of it counts as a click");
  }],
  ["a quick hand is out of its small window with the first move, and has it all the same", async (p, wants) => {
    await p.start();
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 40, -300);
    await p.asks("buddy_lift", "it stays where it is");
    await p.mouse("mouseReleased", 40, -300);
    await p.asks("buddy_let_go", "it isn't let go of");
    await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    await sleep(200);
    wants((await p.rust("times('talk_toggle')")) === 0, "the end of it counts as a click");
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "the click after it isn't heard");
  }],
  ["Rust can't always see that the button is up, and hears it from the page: also when it was up before Rust looked", async (p, wants) => {
    await p.start();
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 30, 0);
    await p.asks("buddy_lift", "it isn't carried");
    await sleep(200);
    wants((await p.rust("times('buddy_let_go')")) === 0, "it hears that while the button is down");
    await p.mouse("mouseReleased", 30, 0);
    const { args } = await p.asks("buddy_let_go", "it doesn't hear it");
    wants(args.speed?.length === 2 && args.speed.every(Number.isFinite), "it isn't told how fast that was", JSON.stringify(args));
    await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    await p.rust("slow = 600");
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 30, 0);
    await p.mouse("mouseReleased", 30, 0);
    await sleep(200);
    await p.run("(rust.asked.length = 0, 1)");
    await p.asks("buddy_let_go", "it isn't told again");
  }],
  ["two of these in a row are no double click, and the click after them is one", async (p, wants) => {
    await p.start();
    for (let i = 0; i < 2; i++) {
      await p.mouse("mousePressed", 0, 0, i + 1);
      await p.mouse("mouseMoved", 30, 0);
      await p.mouse("mouseMoved");
      await p.mouse("mouseReleased", 0, 0, i + 1);
      await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    }
    await sleep(200);
    wants((await p.rust("times('buddy_open_island')")) === 0, "the island opens");
    await p.mouse("mousePressed", 0, 0, 3);
    await p.mouse("mouseReleased", 0, 0, 3);
    await p.asks("talk_toggle", "the click isn't heard");
  }],
  ["a finger leaves it to the system to carry it", async (p, wants) => {
    await p.start();
    for (const [type, by] of [["touchStart", 0], ["touchMove", 12], ["touchMove", 30]]) {
      await p.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x: BODY[0] + by, y: BODY[1] }] });
    }
    const { args } = await p.asks("buddy_lift", "it isn't carried");
    wants(args.grip === null, "Nobi carries it", JSON.stringify(args));
  }],
  ["Settings says what is so, and is the way out of it", async (p, wants) => {
    await p.system("less");
    await p.open("/settings.html?tab=maskot&lang=en", "!!document.querySelector('[data-fk^=buddyLively]')", "there is no such choice");
    const is = async (how, why) => {
      await sleep(250);
      const on = await p.run("document.querySelector('[data-fk^=buddyLively][aria-checked=true]')?.dataset.fk.split(':')[1]");
      wants(on === how, `${why}: ${on}`);
    };
    const press = (how) => p.run(`document.querySelector('[data-fk="buddyLively:${how}"]').click()`);
    await is("calm", "it keeps still, and the choice says something else");
    await press("normal");
    await is("normal", "it is told to move, and the choice says something else");
    await p.system("");
    await is("normal", "the system asks for nothing any more");
    await p.system("less");
    await is("normal", "it was told to move whatever the system asks for");
    await press("calm");
    await is("calm", "it is told to be calm");
    await p.system("");
    await press("lively");
    await is("lively", "chosen while the system asks for nothing");
    await p.system("less");
    await is("calm", "that was no word against the system");
  }],
];

const browser = findBrowser();
if (!browser) {
  console.error(`\n  ${NO_BROWSER}\n`);
  process.exit(1);
}
const only = process.argv.slice(2).join(" ").toLowerCase();
const trials = TRIALS.filter(([name]) => name.toLowerCase().includes(only));
const temp = mkdtempSync(join(tmpdir(), "nobi-mascot-"));
const server = await createServer({ root, cacheDir: join(temp, "vite"), logLevel: "error", server: { port: 0, strictPort: false, hmr: false, watch: null } });
let wrong = 0;
try {
  await server.listen();
  const address = (page) => new URL(page, server.resolvedUrls.local[0]).href;
  await withPage({ browser, profile: join(temp, "browser"), size: { width: 124, height: 156 }, within: 60_000 + trials.length * 30_000 }, async (devtools, session) => {
    const send = (method, params) => devtools.send(method, params, session);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: IN_PLACE_OF_RUST });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const run = async (expression) => {
      const said = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (said.exceptionDetails) throw new Error(said.exceptionDetails.exception?.description ?? said.exceptionDetails.text);
      return said.result.value;
    };
    const until = async (what, why) => {
      for (let i = 0; i < 100; i++) {
        if (await run(what)) return;
        await sleep(50);
      }
      throw new Error(why);
    };
    const p = {
      send, run,
      rust: (what) => run(`rust.${what}`),
      system: (wish) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: wish === "less" ? "reduce" : "no-preference" }] }),
      async open(page, ready, why) {
        await visit(devtools, session, address(page));
        await until(ready, why);
      },
      /** Its page is up, it has come, and it stands there. */
      async start(chosen = {}) {
        if (process.env.NOBI_MASCOT) chosen = { mascotTheme: process.env.NOBI_MASCOT, ...chosen };
        await p.open(`/buddy.html?chosen=${encodeURIComponent(JSON.stringify(chosen))}`, "!!window.rust?.there", "the mascot doesn't come up");
        await sleep(1800);
        await run("(rust.asked.length = 0, 1)");
      },
      async asks(cmd, why) {
        await until(`rust.times('${cmd}') > 0`, why);
        return run(`rust.asked.findLast((call) => call.cmd === '${cmd}')`);
      },
      async mouse(type, dx = 0, dy = 0, clickCount = 1) {
        const held = type !== "mouseMoved" || p.held;
        p.held = type === "mousePressed" || (type === "mouseMoved" && p.held);
        await send("Input.dispatchMouseEvent", { type, x: BODY[0] + dx, y: BODY[1] + dy, button: held ? "left" : "none", buttons: p.held ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : clickCount });
      },
    };
    for (const [name, act] of trials) {
      let said = "";
      try {
        p.held = false;
        await p.system("");
        await act(p, (ok, why, more = "") => {
          if (!ok) throw new Error(`${why}${more ? `\n      ${more}` : ""}`);
        });
      } catch (err) {
        said = err.message;
        wrong++;
      }
      console.log(`${said ? "  ✗" : "  ✓"} ${name}${said ? `\n      ${said}` : ""}`);
    }
  });
} finally {
  await server.close();
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(wrong ? `\n${wrong} of ${trials.length} went wrong` : `\nall ${trials.length} as they should be`);
process.exit(wrong ? 1 : 0);
