// The mascot on the desktop, as somebody sees it who sits between its page and Rust: whether it moves when its user has
// said so and keeps still when nobody has, when it falls asleep, what keeps it from strolling, and what a hand on it does.
//
//   npm run check:mascot          # all of it, in some minutes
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
  // Each page begins about nothing, on a day on which nothing has happened yet, whatever the page before it left; "day" has it remember one.
  for (const key of ["nobi.aim", "nobi.aims", "nobi.joy", "nobi.dreams"]) localStorage.removeItem(key);
  // What it does when it is about nothing is tried of one that stays so: only where a check asks for it ("comes") does it
  // make up its mind soon after it has come up.
  if (!new URL(location.href).searchParams.has("comes")) import("/src/buddy/about.ts").then(({ About }) => { About.prototype.cameUp = () => {}; });
  // "calm": nothing has happened to it either, whatever hands the pages before had on it.
  if (new URL(location.href).searchParams.has("calm")) localStorage.removeItem("nobi.temper");
  const day = new URL(location.href).searchParams.get("day");
  if (day) localStorage.setItem("nobi.dreams", day);
  const kept = (key) => JSON.parse(localStorage.getItem(key) ?? "null");
  const rust = (window.rust = {
    emit, asked, there: false,
    /** Where the mouse is from its face, and whether somebody types. */
    mouse: [9, 9, false],
    /** How long it takes to look at the button, once it carries it. */
    slow: 0,
    stroll: { side: 1, ms: 1200, flies: false },
    travel: { side: 1, ms: 500, flies: true },
    /** Whether the window it knocks on comes up. */
    knocked: true,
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
    /** On which side the agents work, as Rust says when it is only asked to look: -1, 1, or 0 for nowhere. */
    work: -1,
    /** What it is about, as every window reads it (aim-link.ts); null: nothing. */
    aim() {
      const it = kept("nobi.aim");
      return it && it.until > Date.now() ? it : null;
    },
    /** Another window has it be about this from now on: a thought of its own, unless somebody else is named. */
    begins(aim, by = "thought", minutes = 20) {
      const from = Date.now();
      localStorage.setItem("nobi.aim", JSON.stringify({ v: 1, aim, minutes, act: "none", from, until: from + minutes * 60000, by, n: (kept("nobi.aim")?.n ?? 0) + 1 }));
      window.dispatchEvent(new StorageEvent("storage", { key: "nobi.aim" }));
    },
    /** Something came true, as another window says it (aim-link.ts). */
    joy(sign) {
      localStorage.setItem("nobi.joy", JSON.stringify([sign, Date.now(), (kept("nobi.joy")?.[2] ?? 0) + 1]));
      window.dispatchEvent(new StorageEvent("storage", { key: "nobi.joy" }));
    },
    /** How it set out and where it headed, each time it asked to; what it only asked to look at is left out. */
    ways: () => asked.filter((call) => call.cmd === "buddy_stroll" && !["look", "wake", "peek"].includes(call.args.how)).map((call) => [call.args.how, call.args.to ?? null]),
    /** How often this is among the last things that happened to it (temper-link.ts). */
    felt: (what) => (kept("nobi.temper")?.felt ?? []).filter((one) => one.what === what).length,
    /** On which sides of its window something of it is drawn in the outermost row of dots: what is there would go on outside, and is cut off. */
    edges() {
      const canvas = document.getElementById("mascot");
      const at = canvas.getBoundingClientRect();
      const fine = canvas.width / at.width;
      const [wide, tall] = [Math.round(innerWidth * fine), Math.round(innerHeight * fine)];
      const dots = canvas.getContext("2d").getImageData(Math.round(-at.left * fine), Math.round(-at.top * fine), wide, tall).data;
      const seen = (x, y) => dots[4 * (y * wide + x) + 3] > 32;
      const cut = [];
      for (let y = 0; y < tall; y++) {
        if (seen(0, y) && !cut.includes("left")) cut.push("left");
        if (seen(wide - 1, y) && !cut.includes("right")) cut.push("right");
      }
      for (let x = 0; x < wide; x++) {
        if (seen(x, 0) && !cut.includes("top")) cut.push("top");
        if (seen(x, tall - 1) && !cut.includes("bottom")) cut.push("bottom");
      }
      return cut.join(" ");
    },
    /** How many dots in the top of its window are of the colour its signs have (signs.ts). */
    async signed() {
      const [{ ownTint }, { CAST }, { standsOn }, { mascotTheme }] = await Promise.all([import("/src/baykus/signs.ts"), import("/src/baykus/cast.ts"), import("/src/baykus/ground.ts"), settings]);
      const tint = ownTint(CAST[mascotTheme].colors, standsOn());
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
      const canvas = document.getElementById("mascot");
      const at = canvas.getBoundingClientRect();
      const fine = canvas.width / at.width;
      const dots = canvas.getContext("2d").getImageData(Math.round(-at.left * fine), Math.round(-at.top * fine), Math.round(innerWidth * fine), Math.round(0.3 * innerHeight * fine)).data;
      let n = 0;
      for (let i = 0; i < dots.length; i += 4) if (dots[i + 3] > 200 && Math.abs(dots[i] - r) + Math.abs(dots[i + 1] - g) + Math.abs(dots[i + 2] - b) < 36) n++;
      return n;
    },
  });
  const answers = {
    boot: async () => ({ settings: await settings, systemLang: "en", platform: "windows", carries: true }),
    buddy_ready: () => void setTimeout(() => (emit("buddy-come", null), (rust.there = true))),
    buddy_cursor: () => rust.mouse,
    buddy_stroll: ({ how }) => (how === "look" ? (rust.work ? { side: rust.work, ms: 0, flies: false, pace: 0 } : null) : rust.stroll),
    buddy_travel: () => rust.travel,
    buddy_knocked: () => rust.knocked,
    buddy_letter: () => true,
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

/** The most dots of its signs' colour that stand over its head in so many looks, one every fifth of a second. */
async function overHead(p, times) {
  let most = 0;
  for (let i = 0; i < times; i++) {
    most = Math.max(most, await p.rust("signed()"));
    await sleep(200);
  }
  return most;
}

/** How far down in the page the top of what is drawn is, in its pixels: twice the looks there are in a breath, and the middle one. */
async function topOf(p) {
  const all = [];
  for (let i = 0; i < 5; i++) {
    all.push(await p.run(`(() => {
      const canvas = document.getElementById("mascot"), at = canvas.getBoundingClientRect(), fine = canvas.width / at.width;
      const [wide, tall] = [Math.round(innerWidth * fine), Math.round(innerHeight * fine)];
      const dots = canvas.getContext("2d").getImageData(Math.round(-at.left * fine), Math.round(-at.top * fine), wide, tall).data;
      for (let y = 0; y < tall; y++) for (let x = Math.round(wide * 0.35); x < wide * 0.65; x++) if (dots[4 * (y * wide + x) + 3] > 120) return y / fine;
      return tall / fine;
    })()`));
    await sleep(130);
  }
  return all.sort((a, b) => a - b)[2];
}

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
  ["held still over something it bends down to it and has no word of its own about that, and stands up again", async (p, wants) => {
    await p.start();
    await p.mouse("mousePressed");
    await p.mouse("mouseMoved", 30, 0);
    await p.asks("buddy_lift", "it isn't carried");
    await sleep(900);
    const hangs = await topOf(p);
    await p.rust("emit('buddy-stoops', true)");
    await sleep(1100);
    const stoops = await topOf(p);
    wants(stoops > hangs + 4, "it doesn't bend down", `its head is at ${hangs}, then at ${stoops}`);
    // What it says to the hand that lifts it is as ever: from here on it has somebody to listen to.
    await p.run("(rust.asked.length = 0, 1)");
    await p.mouse("mouseReleased", 30, 0);
    await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    await p.rust("emit('buddy-talks', 'open')");
    await sleep(900);
    // On the floor it is less tall than in a hand that has it by the head.
    const stands = await topOf(p);
    wants(stands > stoops, "it is up before its bubble is there", `its head was at ${stoops}, and is at ${stands}`);
    wants((await p.rust("times('chat_thought')")) === 0, "it says something into its bubble");
    await sleep(2800);
    // Once it is up it is about its own things again, and one of them may have its head low just now: so more than one look.
    const after = [];
    while (after.length < 8 && !(after.at(-1) < stands - 3)) {
      if (after.length) await sleep(900);
      after.push(await topOf(p));
    }
    wants(after.at(-1) < stands - 3, "it stays bent down", `its head was at ${stands}, and then at ${after.join(", ")}`);
  }],
  ["when it is time it holds a door open: a press on that goes in, and one on the mascot is what it always was", async (p, wants) => {
    await p.start();
    await p.rust("emit('buddy-day', { left: 3, next: Date.now() + 30000, quiet: false })");
    await sleep(2200);
    await p.mouse("mousePressed", 46, 7);
    await p.mouse("mouseReleased", 46, 7);
    await p.asks("buddy_door", "the press on the door isn't heard");
    wants((await p.rust("times('talk_toggle')")) === 0, "it opens its bubble as well");
    await sleep(1500);
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "a click on the mascot isn't heard any more");
    wants((await p.rust("times('buddy_door')")) === 1, "the door is still there");
    // With the switch in Settings there is none of it.
    await p.rust("choose({ buddySatchel: false })");
    await p.rust("emit('buddy-day', { left: 3, next: Date.now() + 20000, quiet: false })");
    await sleep(1500);
    await p.run("(rust.asked.length = 0, 1)");
    await p.mouse("mousePressed", 46, 7);
    await p.mouse("mouseReleased", 46, 7);
    await sleep(300);
    wants((await p.rust("times('buddy_door')")) === 0, "there is a door for who wants none");
  }],
  ["asleep beside its hourglass it draws only as often as the sand can be seen to go", async (p, wants) => {
    await p.start();
    const timer = "{ id: 'tea', text: '', at: Date.now() + 1800000, length: 1800000 }";
    await p.rust("emit('timers-changed', [])");
    await p.rust(`emit('timers-changed', [${timer}])`);
    await sleep(1500);
    await p.rust("ahead(130000)");
    await sleep(4500);
    const drawn = await p.rust("frames(3000)");
    wants(drawn <= 3, "the sand keeps it drawing", `${drawn} drawings in three seconds`);
    // It rings: up it gets, and nobody has to wait for that.
    await p.rust(`emit('timer-rings', ${timer})`);
    wants((await p.rust("frames(1000)")) > 6, "it sleeps through it");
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
  ["about nothing it strolls as it always did: heading nowhere", async (p, wants) => {
    await p.start({}, "&calm");
    wants((await p.rust("aim()")) === null, "it is about something before anything has happened");
    await p.rust("ahead(45000)");
    const { args } = await p.asks("buddy_stroll", "it doesn't stroll");
    wants(args.to == null, "its stroll heads somewhere", JSON.stringify(args));
    await sleep(2500);
    wants((await p.rust("aim()")) === null, "a stroll has it be about something");
  }],
  ["it comes up about nothing, looks round, and has soon made up its mind by the rules", async (p, wants) => {
    await p.start({}, "&comes=1");
    wants((await p.rust("aim()")) === null, "it is about something before anything has happened");
    await p.rust("ahead(45000)");
    await sleep(2500);
    const aim = await p.rust("aim()");
    wants(aim?.by === "rules", "it is about nothing", JSON.stringify(aim));
  }],
  ["up from a nap it makes up its mind, once and by the rules; told to keep to its place, it doesn't", async (p, wants) => {
    for (const roam of ["far", "still"]) {
      await p.start({ buddyRoam: roam });
      await p.rust("ahead(121000)");
      await sleep(4500);
      wants((await p.rust("frames(1200)")) === 0, "it doesn't sleep");
      // Something wakes it that is nobody's hand.
      await p.rust("emit('buddy-emote', 'happy')");
      await sleep(6500);
      const aim = await p.rust("aim()");
      if (roam === "still") {
        wants(aim === null, "told to keep to its place, it is given something to be about all the same", JSON.stringify(aim));
        continue;
      }
      wants(aim?.by === "rules", "it is about nothing", JSON.stringify(aim));
      const known = await p.run(`import("/src/baykus/aim.ts").then(({ AIMS, MINUTES }) => AIMS.includes("${aim.aim}") && ${aim.minutes} <= MINUTES["${aim.aim}"][1])`);
      wants(known, "nobody knows such an aim, or for so long", JSON.stringify(aim));
      await sleep(3000);
      wants((await p.rust("aim()"))?.n === aim.n, "it makes up its mind again at once");
    }
  }],
  ["a thought has it be about something: its sign stands over its head for a moment, and never while a request waits", async (p, wants) => {
    await p.start();
    const bare = await overHead(p, 4);
    await p.rust("begins('own')");
    // It listens for a moment whether somebody speaks there, and rises then.
    const signed = await overHead(p, 9);
    wants(signed > bare + 40, "no sign over its head", `${bare} dots of that colour there, then ${signed}`);
    await sleep(2200);
    const after = await overHead(p, 4);
    wants(after <= bare + 15, "its sign stays", `${bare} dots before it, ${after} long after`);
    // A request waits: nothing of its own stands there, and it goes nowhere.
    await p.rust("emit('buddy-mood', 'approval')");
    await sleep(1500);
    const asks = await overHead(p, 3);
    await p.run("(rust.asked.length = 0, 1)");
    await p.rust("begins('company')");
    const meanwhile = await overHead(p, 12);
    wants(meanwhile <= asks + 15, "a sign of its own stands over a request", `${asks} dots there, then ${meanwhile}`);
    wants((await p.rust("ways()")).length === 0, "it sets out while a request waits");
    wants((await p.rust("aim()"))?.aim === "company", "what the thought began is lost");
  }],
  ["a word stands where its sign would: the sign waits, rises once the word has gone, and a request lets go of it", async (p, wants) => {
    await p.start();
    const bare = await overHead(p, 3);
    // Something came true, and a moment later it says two or three words to the hand: as when it is put on a window.
    await p.rust("joy('window')");
    await sleep(300);
    await p.rust("emit('buddy-talks', 'open')");
    const under = await overHead(p, 12);
    wants(under <= bare + 15, "its sign stands where its words are", `${bare} dots of that colour there, then ${under}`);
    await p.rust("emit('buddy-talks', '')");
    const after = await overHead(p, 7);
    wants(after > bare + 40, "the words have gone, and its sign with them", `${bare} dots of that colour there, then ${after}`);
    await sleep(2600);
    // Again; but now a request comes while the words are up.
    await p.rust("joy('heart')");
    await sleep(300);
    await p.rust("emit('buddy-talks', 'open')");
    await sleep(600);
    await p.rust("emit('buddy-mood', 'approval')");
    await sleep(400);
    await p.rust("emit('buddy-talks', '')");
    await sleep(600);
    const asks = await overHead(p, 2);
    await p.rust("emit('buddy-mood', 'idle')");
    const later = await overHead(p, 10);
    wants(later <= Math.max(asks, bare) + 15, "a sign that a request has let go of comes back", `${later} dots of that colour`);
  }],
  ["the agents work and it is to look on: it asks where, goes there once, and stays", async (p, wants) => {
    await p.start({ buddyRoam: "far" });
    await p.rust("emit('buddy-mood', 'working')");
    await sleep(400);
    await p.rust("begins('watch', 'rules')");
    await p.asks("buddy_stroll", "it asks Rust nothing");
    await sleep(2600);
    const asked = await p.run("rust.asked.filter((call) => call.cmd === 'buddy_stroll').map((call) => [call.args.how, call.args.to ?? null])");
    wants(asked.some(([how, to]) => how === "look" && to === "work"), "it doesn't ask where they work", JSON.stringify(asked));
    const ways = await p.rust("ways()");
    wants(ways.length === 1 && ways[0][1] === "work" && ["walk", "run", "hop", "sneak"].includes(ways[0][0]), "it doesn't set out for the work, once", JSON.stringify(ways));
    // There it stays: no stroll is due while it looks on.
    await sleep(1500);
    await p.rust("ahead(60000)");
    await sleep(1500);
    wants((await p.rust("ways()")).length === 1, "it strolls off from the work", JSON.stringify(await p.rust("ways()")));
    wants((await p.rust("times('buddy_travel')")) === 0, "it travels, which may keep a place");
    wants((await p.rust("aim()"))?.aim === "watch", "it is about something else");
  }],
  ["a request that comes while it is on its way to the work stops it", async (p, wants) => {
    await p.start({ buddyRoam: "far" });
    await p.rust("stroll.ms = 6000");
    await p.rust("emit('buddy-mood', 'working')");
    await sleep(400);
    await p.rust("begins('watch', 'rules')");
    for (let i = 0; i < 100 && !(await p.rust("ways()")).length; i++) await sleep(50);
    wants((await p.rust("ways()")).length === 1, "it doesn't set out for the work");
    await sleep(300);
    wants((await p.rust("times('buddy_halt')")) === 0, "it stops by itself");
    await p.rust("emit('buddy-mood', 'approval')");
    await p.asks("buddy_halt", "it walks on while a request waits");
    await sleep(9000);
    wants((await p.rust("ways()")).length === 1, "it sets out again while the request waits", JSON.stringify(await p.rust("ways()")));
  }],
  ["an agent waits in another window: it goes there whatever else the island tells, knocks, and a press brings that window up", async (p, wants) => {
    await p.start({ buddyRoam: "far" });
    await p.rust("travel = { side: 1, ms: 2500, flies: true }");
    await p.rust("emit('buddy-do', 'knock')");
    wants((await p.asks("buddy_travel", "it doesn't ask for the way")).args.place === "knock", "it asks for another way");
    await sleep(300);
    await p.rust("emit('buddy-mood', 'working')");
    await sleep(500);
    wants((await p.rust("times('buddy_halt')")) === 0, "an agent begins to work, and it stays halfway");
    await sleep(2000);
    await p.rust("emit('buddy-knock', true)");
    await sleep(1200);
    // Without a graphics card it draws 24 of them a second when it moves, and half as many when it only stands.
    wants((await p.rust("frames(1200)")) > 20, "it stands there and doesn't knock");
    await p.rust("ahead(60000)");
    await sleep(2500);
    wants((await p.rust("ways()")).length === 0, "it strolls off from there", JSON.stringify(await p.rust("ways()")));
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("buddy_knocked", "a press there brings nothing up");
    await sleep(600);
    wants((await p.rust("times('talk_toggle')")) === 0, "its bubble opens as well");
    // That window has gone meanwhile: then there is its bubble.
    await p.rust("knocked = false");
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "nothing at all comes of a press");
    // It has its answer, and a press is for its bubble again.
    await p.rust("emit('buddy-knock', false)");
    await p.run("(rust.asked.length = 0, 1)");
    await sleep(700);
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "a press doesn't open its bubble any more");
    wants((await p.rust("times('buddy_knocked')")) === 0, "a press still looks for the window");
  }],
  ["a letter: it takes it, comes over to its user with it while the agents work, and a press gives it to them", async (p, wants) => {
    await p.start({ buddyRoam: "far" });
    await p.rust("stroll.ms = 2000");
    await p.rust("emit('buddy-mood', 'working')");
    await sleep(600);
    await p.rust("emit('buddy-letter', 'verified')");
    await p.asks("buddy_stroll", "it stays where it is");
    wants((await p.rust("ways()")).some(([, to]) => to === "you"), "it goes somewhere else with it", JSON.stringify(await p.rust("ways()")));
    await sleep(300);
    await p.rust("emit('buddy-mood', 'thinking')");
    await sleep(400);
    wants((await p.rust("times('buddy_halt')")) === 0, "what the agents do stops it halfway");
    await sleep(1800);
    // Another run ends: the same letter, with another seal.
    await p.rust("emit('buddy-letter', 'failed')");
    await sleep(500);
    wants((await p.rust("ways()")).filter(([, to]) => to === "you").length === 1, "it comes over a second time", JSON.stringify(await p.rust("ways()")));
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("buddy_letter", "a press doesn't open the letter");
    await sleep(600);
    wants((await p.rust("times('talk_toggle')")) === 0, "its bubble opens as well");
    await p.run("(rust.asked.length = 0, 1)");
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "its hand is empty, and a press is still for the letter");
  }],
  ["sent off for an agent it runs away with the note, is out of sight for a moment, and comes back without", async (p, wants) => {
    await p.start({ buddyRoam: "near" });
    await p.rust("stroll.ms = 900");
    await p.rust("emit('buddy-do', 'errand')");
    await p.asks("buddy_stroll", "it stays where it is");
    wants(JSON.stringify((await p.rust("ways()"))[0]) === '["run","away"]', "it goes about it in another way", JSON.stringify(await p.rust("ways()")));
    const seen = () => p.run("(() => { const c = document.getElementById('mascot'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; })()");
    const whole = await seen();
    await sleep(2600);
    const least = Math.min(...await p.run("(async () => { const all = []; for (let i = 0; i < 8; i++) { const c = document.getElementById('mascot'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 200) n++; all.push(n); await new Promise((r) => setTimeout(r, 200)); } return all; })()"));
    wants(least < 0.25 * whole, "it stands there all the while", `${least} of ${whole} dots`);
    await sleep(3500);
    wants((await seen()) > 0.6 * whole, "it doesn't come back");
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("talk_toggle", "a press is still for the note");
  }],
  ["told to keep to its place, or to sleep, it has the letter where it is", async (p, wants) => {
    await p.start({ buddyRoam: "still" });
    await p.rust("emit('buddy-letter', 'asks')");
    await sleep(1200);
    wants((await p.rust("ways()")).length === 0, "it walks where it is to stay", JSON.stringify(await p.rust("ways()")));
    await p.mouse("mousePressed");
    await p.mouse("mouseReleased");
    await p.asks("buddy_letter", "a press doesn't open the letter");
    await p.start();
    await p.rust("emit('buddy-do', 'nap')");
    await sleep(4000);
    await p.rust("emit('buddy-letter', 'verified')");
    await sleep(2500);
    wants((await p.rust("ways()")).length === 0, "sent to sleep, it gets up for a letter");
  }],
  ["at rest it nods off after forty calm seconds; whatever else it is about, two minutes stay two minutes", async (p, wants) => {
    await p.start();
    await p.rust("begins('rest', 'hand', 40)");
    // It goes home and yawns first.
    await sleep(4500);
    await p.rust("ahead(45000)");
    await sleep(4500);
    wants((await p.rust("frames(1200)")) === 0, "at rest it is still up after forty calm seconds");
    await p.start();
    await p.rust("begins('company')");
    await sleep(3000);
    await p.rust("ahead(100000)");
    await sleep(4500);
    wants((await p.rust("frames(1200)")) > 6, "it sleeps before two minutes are over");
    await p.rust("ahead(30000)");
    await sleep(4500);
    wants((await p.rust("frames(1200)")) === 0, "what it is about keeps it up past two calm minutes");
  }],
  ["asleep it dreams of its day for a few seconds, and then draws nothing; put to sleep by a pause, it doesn't dream", async (p, wants) => {
    await p.start();
    // A day with a kind hand in it (dreams.ts).
    const day = await p.run(`import("/src/baykus/dreams.ts").then(({ fresh }) => JSON.stringify({ ...fresh(Date.now() - 1000), seen: [4, 0, 0, 0, 0, 0] }))`);
    for (const paused of [false, true]) {
      await p.start({}, `&day=${encodeURIComponent(day)}`);
      // It dreams whenever it may: the dice are taken out of it.
      await p.run("(Math.random = () => 0.2, 1)");
      await p.rust(paused ? "emit('buddy-mood', 'sleeping')" : "ahead(121000)");
      await sleep(4200);
      const drawn = await p.rust("frames(1500)");
      if (paused) {
        wants(drawn === 0, "paused, something rises over it all the same", `${drawn} drawings`);
        continue;
      }
      wants(drawn >= 12 && drawn <= 70, "it has a day behind it and no dream, or its dream is drawn like a game", `${drawn} drawings in a second and a half`);
      await sleep(5500);
      wants((await p.rust("frames(1200)")) === 0, "it goes on drawing after its dream");
    }
  }],
  ["put on a window by a hand, that is something to it, once; let go of in the open, it is nothing of the kind", async (p, wants) => {
    await p.start();
    const before = await p.rust("felt('seat')");
    await p.rust("emit('buddy-dropped', { edge: '', past: 0 })");
    await sleep(600);
    wants((await p.rust("felt('seat')")) === before, "let go of in the open, it takes that for a seat");
    await p.rust("emit('buddy-dropped', { edge: '', past: 0, seat: true })");
    await p.rust("emit('buddy-dropped', { edge: '', past: 0, seat: true })");
    await sleep(1200);
    wants((await p.rust("felt('seat')")) === before + 1, "a seat is nothing to it, or two of them", `${before} before, ${await p.rust("felt('seat')")} after`);
  }],
  ["where it keeps still, whatever it is about draws nothing and goes nowhere; told to keep to its place, it only looks", async (p, wants) => {
    await p.system("less");
    await p.start();
    await p.rust("begins('explore')");
    await sleep(2500);
    await p.rust("ahead(45000)");
    await sleep(1500);
    wants((await p.rust("frames(1200)")) === 0, "it draws for what it is about");
    wants((await p.rust("times('buddy_stroll')")) === 0, "it wants to go somewhere");
    wants((await p.rust("times('buddy_cursor')")) === 0, "it looks after the mouse");
    await p.system("");
    await p.start({ buddyRoam: "still" });
    await p.rust("emit('buddy-mood', 'working')");
    await sleep(400);
    await p.rust("begins('watch')");
    await sleep(3000);
    await p.rust("ahead(45000)");
    await sleep(2500);
    wants((await p.rust("ways()")).length === 0, "told to keep to its place, it sets out for what it is about", JSON.stringify(await p.rust("ways()")));
    wants((await p.rust("aim()"))?.aim === "watch", "it isn't about it any more");
  }],
  ["nothing of it is cut off at its window's edge: an owl, long arms, wings and a tail, as they point at a request, do their trick and dance", async (p, wants) => {
    for (const mascotTheme of ["owl", "stork", "hawk", "fox"]) {
      await p.start({ mascotTheme });
      for (const [what, does, seconds] of [["points", "emit('buddy-shows', [1.2, 0.1, true])", 2], ["does its trick", "emit('buddy-do', 'trick')", 3.6], ["dances", "emit('buddy-do', 'dance')", 3.6]]) {
        await p.rust(does);
        for (let i = 0; i < seconds / 0.2; i++) {
          const cut = await p.rust("edges()");
          wants(cut === "", `the ${mascotTheme} is cut off as it ${what}`, `at its window's ${cut} side, ${(i * 0.2).toFixed(1)} s into it`);
          await sleep(200);
        }
        if (what === "points") await p.rust("emit('buddy-shows', null)");
        await sleep(300);
      }
    }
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
      async system(wish) {
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: wish === "less" ? "reduce" : "no-preference" }] });
        // A page hears of it with its next frame, and of two in one frame not at all.
        await run("new Promise((then) => requestAnimationFrame(() => requestAnimationFrame(() => then(true))))");
      },
      async open(page, ready, why) {
        await visit(devtools, session, address(page));
        await until(ready, why);
      },
      /** Its page is up, it has come, and it stands there. */
      async start(chosen = {}, more = "") {
        if (process.env.NOBI_MASCOT) chosen = { mascotTheme: process.env.NOBI_MASCOT, ...chosen };
        await p.open(`/buddy.html?chosen=${encodeURIComponent(JSON.stringify(chosen))}${more}`, "!!window.rust?.there", "the mascot doesn't come up");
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
