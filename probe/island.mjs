// The island's place on a real Windows: put beside look.mjs and win.ps1 in probe/, with hand.ps1 and under.ps1, then
//   node probe/island.mjs SETUP.exe [STEPS OF SCALE: 0 = 100 %, 1 = the next one up …] [PARTS]
// Everything twice: with "Animation effects" on, and off. PARTS, to have only some: any of
//   places magnet throw back open request tabs small rule      (e.g. "places,tabs"; "on" or "off" for one of the two)
// Other programs' windows are minimised first (hand.ps1 `desk`): below the island they would have it step aside.
// Prints ok or WRONG for each thing, and at the end how many were wrong.
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import * as look from "./look.mjs";
const { attach, frames, install, log, on, said, sleep, stalls, sys, told, watch, win } = look;

const words = (process.argv[4] ?? "").split(",").filter(Boolean);
const passes = ["on", "off"].filter((p) => !words.some((w) => w === "on" || w === "off") || words.includes(p));
const parts = words.filter((w) => w !== "on" && w !== "off"); const wants = (part) => !parts.length || parts.includes(part);
const step = (text) => console.log(`\n===== ${new Date().toISOString().slice(14, 19)} ${text}`);
const wrong = [];
let pass = "";
const say = (what, ok, more = "") => { if (ok === false) wrong.push(`${pass}: ${what}${more ? `: ${more}` : ""}`); console.log(`${ok === false ? "WRONG" : ok ? "ok   " : "     "} ${what}${more ? `: ${more}` : ""}`); };

// ── What the rig has and look.mjs hasn't ──
const windows = !look.rehearses;
const hand = windows ? spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "probe/hand.ps1"], { stdio: ["pipe", "pipe", "inherit"] }) : null;
const waits = []; if (hand) createInterface({ input: hand.stdout }).on("line", (line) => waits.shift()?.(line.replace(/^\uFEFF/, "")));
/** A key held, the wheel, the animation effects: hand.ps1. */
const extra = (...ask) => hand ? new Promise((done) => { waits.push(done); hand.stdin.write(`${ask.join(" ")}\n`); }) : look.extra(...ask);
/** The system's switch; the page reads it as `prefers-reduced-motion`. */
const effects = (show) => extra("animations", show ? 1 : 0);
const settings = () => { try { return look.settings?.() ?? JSON.parse(fs.readFileSync(join(process.env.APPDATA, "Nobi", "settings.json"), "utf8")); } catch { return {}; } };
const spot = () => settings().islandSpot ?? null;
/** Nobi anew, with these settings. */
async function anew(more) {
  if (windows) { await new Promise((done) => spawn("taskkill", ["/F", "/IM", "nobi.exe", "/T"], { stdio: "ignore" }).on("exit", done)); await sleep(1500); fs.rmSync(look.LOG, { force: true }); }
  // Without the system card Nobi says nothing by itself: word of a full disk, three minutes after the start, would bring the pill out.
  await look.start({ language: "en", buddy: false, quietFullscreen: false, islandOver: "aside", islandHidden: ["system"], ...more }); await attach();
}
const hook = (event, json) => {
  const body = { session_id: "p", cwd: windows ? "C:\\shop" : "/root/shop", hook_event_name: event, ...json };
  if (!windows) return look.hook(event, body);
  const p = spawn(join(process.env.LOCALAPPDATA, "Nobi", "bin", "nobi-hook.exe"), [event], { stdio: ["pipe", "ignore", "ignore"] });
  p.on("error", (e) => console.log("hook:", e.message)); p.stdin.end(JSON.stringify(body)); return p;
};
/** Nothing of other programs below the island: what a runner has open there would have it step aside. */
const clears = async () => console.log(`      put away: ${await extra("desk", look.pid)}`);
const works = async () => { hook("SessionStart", { source: "startup" }); await sleep(900); hook("UserPromptSubmit", { prompt: "tidy up" }); await sleep(1200); };

// ── What there is to see ──
/** The island on the screen, in its pixels: its window, and what the page draws in it. */
async function is() {
  const w = await win("Nobi"); if (!w) return null;
  const p = JSON.parse(await on("index", `JSON.stringify((() => { const e = document.getElementById("island"), r = e.getBoundingClientRect(), s = document.getElementById("wake-strip").dataset; return { k: devicePixelRatio, r: [r.x, r.y, r.width, r.height].map((v) => v * devicePixelRatio), mode: e.dataset.mode, cling: e.dataset.cling, small: e.hasAttribute("data-small"), held: e.hasAttribute("data-held"), form: s.form, news: s.news, less: matchMedia("(prefers-reduced-motion: reduce)").matches }; })())`) || "{}");
  const [x, y] = [w.rect[0] + w.client[0], w.rect[1] + w.client[1]];
  return { ...p, w: w.rect, at: p.r?.map((v, i) => Math.round(v + (i === 0 ? x : i === 1 ? y : 0))) };
}
const brief = (s) => s ? `at ${s.at} ${s.mode}${s.cling ? ` at the ${s.cling}` : ""}${s.small ? " small" : ""} form ${s.form}${s.news ? ` news ${s.news}` : ""}, window ${s.w}` : "no island";
async function show(what) { const s = await is(); console.log(`      ${what}: ${brief(s)}, kept ${JSON.stringify(spot())}`); return s; }
/** Until it is so, or for so long. */
async function until(what, so, ms = 6000) { const from = Date.now(); let s; do { s = await is(); if (s && so(s)) return s; await sleep(120); } while (Date.now() - from < ms); console.log(`      (${what}: not within ${ms} ms)`); return s; }
const pill = (s) => s.mode === "compact" && !s.held && s.at[3] >= 30 * s.k && s.at[3] < 90 * s.k;
const near = (a, b, by = 2) => Math.abs(a - b) <= by;
/** Where its middle is, and its upper edge: that stays, whether it is whole or small over somebody's window. */
const spotOf = (s) => [s.at[0] + s.at[2] / 2, s.at[1]];
/** Until it stands still: while a card folds, its middle is somewhere else at every look. */
async function still(ms = 4000) { const from = Date.now(); let was = await is(), same = 0; while (Date.now() - from < ms && same < 2) { await sleep(110); const s = await is(); same = s && was && s.mode === was.mode && String(s.at) === String(was.at) ? same + 1 : 0; was = s; } return was; }

// ── The hand ──
let W = 0, H = 0, WH = 0, K = 1;
/** Where the upper edge is for the island: below the menu bar, on a Mac. */
let T = 0;
const px = (v) => Math.round(v * K);
const middle = (s) => [s.at[0] + Math.round(s.at[2] / 2), s.at[1] + Math.round(s.at[3] / 2)];
async function goes(from, to, ms) { const n = Math.max(3, Math.round(ms / 16)), t0 = Date.now(); for (let i = 1; i <= n; i++) { await sys("move", Math.round(from[0] + (to[0] - from[0]) * i / n), Math.round(from[1] + (to[1] - from[1]) * i / n)); await sleep(Math.max(0, t0 + i * 16 - Date.now())); } }
/** Whether the pointer is on it at `[x, y]`. */
const on_it = (s, [x, y]) => x > s.at[0] + 2 && x < s.at[0] + s.at[2] - 2 && y > s.at[1] + 1 && y < s.at[1] + s.at[3] - 1;
/** The pill is out, whole, stands still, and the pointer is on its middle: where that is. */
async function ready() {
  let s = await still();
  for (let i = 0; i < 4; i++) {
    // Hidden, it is called where its line is.
    const at = pill(s) ? middle(s) : middle({ at: s.w }); await sys("move", ...at); await sleep(pill(s) ? 250 : 900); s = await still();
    if (pill(s) && !s.small && on_it(s, at)) { const to = middle(s); await sys("move", ...to); await sleep(200); return to; }
  }
  console.log(`      (no pill to take hold of: ${brief(s)})`); return middle(s);
}
/** A hand takes it at its middle and lets go of it with that at `to`. `rests`: so long it holds still before. */
async function carry(to, { ms = 600, rests = 220, then } = {}) {
  const from = await ready(); to = to.map(Math.round);
  // It is there: so short a way would be a click, and open it.
  if (Math.hypot(to[0] - from[0], to[1] - from[1]) < px(12)) return { during: null, now: await is() };
  const whose = await extra("at", ...from);
  await sys("press", "down"); await sleep(70); await goes(from, to, ms); if (rests) await sleep(rests);
  // Asked in between, the page would take the time in which a hand that throws lets go.
  const during = rests ? await is() : null; if (during && !during.held) say("the press took hold of it", false, `pressed at ${from}, on ${whose}; ${brief(during)}`);
  if (then) await then(during); await sys("press", "up"); await sleep(1200);
  return { during, now: await still() };
}
/** The pointer where nothing of the island is: the farthest of four places. */
async function away(ms = 1200) {
  const { at } = await is(), out = ([x, y]) => Math.max(at[0] - x, x - at[0] - at[2], at[1] - y, y - at[1] - at[3]);
  const [to] = [[0.1, 0.25], [0.9, 0.25], [0.1, 0.85], [0.9, 0.85]].map(([x, y]) => [Math.round(W * x), Math.round(WH * y)]).sort((a, b) => out(b) - out(a));
  await sys("move", ...to); await sleep(ms);
}
/** Folds the open card with its own button, as somebody would, and leaves it. */
async function folds() {
  const s = await still(); if (s.mode === "expanded") { await sys("move", s.at[0] + s.at[2] - px(28), s.at[1] + px(22)); await sleep(250); await sys("click"); }
  await away(300); const f = await until("it folds", (s) => s.mode !== "expanded", 22000); say("it folds", f.mode !== "expanded", brief(f)); return still();
}

/** A window over the whole display, as a browser is one: it writes down every press it hears. */
async function under() {
  for (const f of ["under.stop", "under.log"]) fs.rmSync(f, { force: true });
  if (windows) spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "probe/under.ps1"], { stdio: "inherit" }); else look.under();
  for (let i = 0; i < 120 && !fs.existsSync("under.log"); i++) await sleep(250);
  await sleep(2500);
  const there = [await extra("at", Math.round(W / 2), px(60)), await extra("at", Math.round(W * 0.3), 12)]; console.log(`      the window: ${fs.existsSync("under.log") ? fs.readFileSync("under.log", "utf8").split("\n")[0] : "never came"}; below the middle ${there[0]}, on its tabs ${there[1]}`);
  return { heard: () => (fs.readFileSync("under.log", "utf8").match(/^press/gm) ?? []).length, close: async () => { fs.writeFileSync("under.stop", ""); await sleep(3000); } };
}

// ── What is tried ──
const EIGHT = () => {
  const [l, c, r, t, m, b] = [px(100), W / 2, W - px(100), T + px(18), (T + WH) / 2, WH - px(18)], gap = 12;
  const left = (s) => near(s.at[0], px(gap)), right = (s) => near(s.at[0] + s.at[2], W - px(gap)), mid = (s) => near(s.at[0] + s.at[2] / 2, W / 2);
  const top = (s) => near(s.at[1], T), foot = (s) => near(s.at[1] + s.at[3], WH), half = (s) => near(s.at[1] + s.at[3] / 2, (T + WH) / 2);
  return [
    ["bottom-left", [l, b], "bottom", (s) => left(s) && foot(s)], ["left", [px(96), m], "left", (s) => near(s.at[0], 0) && half(s)], ["top-left", [l, t], "top", (s) => left(s) && top(s)],
    ["top-right", [r, t], "top", (s) => right(s) && top(s)], ["right", [W - px(96), m], "right", (s) => near(s.at[0] + s.at[2], W) && half(s)], ["bottom-right", [r, b], "bottom", (s) => right(s) && foot(s)],
    ["bottom-center", [c, b], "bottom", (s) => mid(s) && foot(s)], ["top-center", [c, t], "top", (s) => mid(s) && top(s)],
  ];
};
const TRIES = {
  async places() {
    step("carried to each of the eight places, a few pixels beside it");
    for (const [name, [x, y], cling, there] of EIGHT()) {
      const { during, now } = await carry([x + (x < W / 2 ? px(7) : -px(7)), y + (y < (T + WH) / 2 ? px(6) : -px(6))]);
      say(name, !!now && there(now) && now.cling === cling && during?.held === true, `${during?.held ? "" : "the page didn't see it carried; "}${brief(now)}`);
      const inside = now.w[0] >= -1 && now.w[1] >= -1 && now.w[0] + now.w[2] <= W + 1 && now.w[1] + now.w[3] <= H + 1;
      say(`   its window is wholly on the display`, inside, `${now.w}`);
    }
    const kept = spot(); say("the settings have it", kept?.cling === "top" && kept.x?.[0] === "center" && kept.y?.[0] === "start", JSON.stringify(kept));
  },
  async magnet() {
    step("the magnet: takes what comes near, leaves what doesn't, and nothing at all with Ctrl");
    const at = async (what, to, want, options) => { const { now } = await carry(to, options); say(what, want(now), brief(now)); };
    await ready(); const w = (await is()).at[2] / 2;
    await at("10 px from the left side it goes to it", [w + px(10), WH * 0.36], (s) => near(s.at[0], 0) && s.cling === "left");
    await at("45 px from it it stays free", [w + px(45), WH * 0.36], (s) => near(s.at[0], px(45), px(3)) && s.cling === "");
    await at("8 px beside the middle line it goes to that", [W / 2 + px(8), WH * 0.36], (s) => near(s.at[0] + s.at[2] / 2, W / 2));
    await at("40 px beside it it stays there", [W / 2 + px(40), WH * 0.36], (s) => near(s.at[0] + s.at[2] / 2, W / 2 + px(40), px(3)));
    await at("with Ctrl it stays 8 px beside the line", [W / 2 - px(8), WH * 0.36], (s) => near(s.at[0] + s.at[2] / 2, W / 2 - px(8), px(2)), { then: async () => { await extra("hold", "11", "down"); await sleep(400); } });
    await extra("hold", "11", "up");
  },
  async throw() {
    step("thrown, it goes on to the place that lies there");
    for (const [name, to, want] of [["right", [W * 0.62, WH * 0.4], (s) => s.cling === "right"], ["up", [W * 0.5, WH * 0.2], (s) => s.cling === "top"], ["down to the left", [W * 0.36, WH * 0.6], (s) => s.cling === "bottom"]]) {
      await carry([W / 2 - px(60), WH * 0.4]); const { now } = await carry(to, { ms: 110, rests: 0 }); say(`thrown ${name}`, want(now), brief(now));
      await sys("move", Math.round(to[0] - px(150)), Math.round(to[1] + px(120))); await sleep(500); const after = await is(); say("   and no hand has it any more: it stays when the pointer goes", near(after.at[0], now.at[0]) && near(after.at[1], now.at[1]), brief(after));
    }
  },
  async back() {
    step("Escape and the other button bring it back to where it was picked up");
    const was = (await carry([W * 0.4, WH * 0.5])).now;
    for (const [name, act] of [["Escape", () => sys("keys", "1B")], ["the other button", () => sys("click", "right")]]) {
      const { now } = await carry([W * 0.7, WH * 0.25], { then: async () => { await act(); await sleep(900); } }); say(name, near(spotOf(now)[0], spotOf(was)[0]) && near(spotOf(now)[1], spotOf(was)[1]), `${brief(now)}; picked up at ${was.at}`);
      await sleep(700); if (name !== "Escape") await sys("keys", "1B");
    }
  },
  async open() {
    step("a click opens it where it is, and it can be carried open by its heading");
    const whole = (o) => o.at[0] >= -1 && o.at[1] >= -1 && o.at[0] + o.at[2] <= W + 1 && o.at[1] + o.at[3] <= WH + 1;
    for (const [name, to, there] of [["in the open", [W * 0.42, WH * 0.35], (o) => o.cling === ""], ["at the right side", [W - px(96), WH * 0.5], (o) => o.cling === "right" && near(o.at[0] + o.at[2], W)], ["at the foot", [W * 0.5, WH - px(18)], (o) => o.cling === "bottom" && near(o.at[1] + o.at[3], WH)]]) {
      await carry(to); await sys("move", ...(await ready())); await sys("click"); await until("it opens", (s) => s.mode === "expanded" && s.at[2] > 600 * s.k && s.at[3] > 120 * s.k); let o = await still();
      say(`${name} the card opens there`, o.mode === "expanded" && there(o), brief(o)); say(`   and is wholly on the display`, whole(o), `${o.at}`);
      if (name === "in the open") {
        const from = [o.at[0] + px(250), o.at[1] + px(22)], to = [from[0] + px(70), from[1] + px(60)]; await sys("move", ...from); await sleep(250); await sys("press", "down"); await sleep(70); await goes(from, to, 500); await sleep(200); await sys("press", "up"); await sleep(1200);
        const n = await still(); say("carried by its heading", near(n.at[0] - o.at[0], px(70), px(26)) && near(n.at[1] - o.at[1], px(60), px(26)) && n.mode === "expanded", brief(n));
      }
      await folds();
    }
  },
  async request() {
    step("a request comes while the pill is in the hand");
    let asks; const { now } = await carry([W * 0.36, WH * 0.4], { then: async () => {
      asks = hook("PermissionRequest", { tool_name: "Bash", tool_use_id: "t1", tool_input: { command: "npm test" } }); await sleep(2500);
      const s = await is(); say("in the hand it stays a pill", s.at[3] < 90 * s.k && s.held, brief(s));
    } });
    await until("the card opens", (s) => s.at[3] > 180 * s.k); const s = await still(); say("let go of, its card opens there", s.at[3] > 180 * s.k && s.at[0] < W * 0.36 && s.at[0] + s.at[2] > W * 0.36, brief(s));
    asks?.kill(); await sleep(1500); hook("PostToolUse", { tool_name: "Bash", tool_use_id: "t1", tool_input: { command: "npm test" }, tool_response: "ok" }); await sleep(800); await folds();
  },
  async tabs() {
    step("at the top, over a maximised window: a line, and the tabs hear every click");
    const top = (await carry([W / 2, T + px(18)])).now; say("it is at the top, in the middle", top.cling === "top" && near(spotOf(top)[0], W / 2), brief(top)); await away();
    const u = await under(); let s = await show("over the tabs"); say("a line is left", s.form === "line" && s.w[3] < 20 * s.k, brief(s));
    for (const y of [0, 2, 5, 14, 30]) for (const wait of [0, 40, 120, 300]) {
      const n = u.heard(); await sys("move", W / 2, Math.round(WH / 2)); await sleep(450); await sys("move", Math.round(W / 2) + 9, T + y); await sleep(wait); await sys("click"); await sleep(400);
      const there = await extra("at", Math.round(W / 2) + 9, T + y);
      say(`pressed at y ${y}, ${wait} ms after arriving`, wait < 40 ? null : u.heard() > n, u.heard() > n ? "the window heard it" : `the window didn't hear it; there is ${there}`);
    }
    await away(600); await goes([W * 0.3, T + 2], [W * 0.7, T + 2], 700); await sleep(250); s = await is(); say("sliding along the tabs calls nothing", s.w[3] < 20 * s.k, brief(s));
    await away(700); await sys("move", Math.round(W / 2) + 5, T + 2); const t0 = Date.now(); s = await until("it comes", (s) => s.w[3] > 100 * s.k, 3000); const took = Date.now() - t0; say("half a second of rest calls it", s.w[3] > 100 * s.k && took > 380 && took < 1500, `${took} ms`);
    await away(2600); s = await is(); say("left alone it goes again", s.form === "line", brief(s));
    hook("Stop", {}); s = await until("the line lights up", (s) => s.news === "ok", 3000); say("the agent is done: the line lights up", s.news === "ok", brief(s)); await sleep(7000);
    hook("UserPromptSubmit", { prompt: "and now" }); await sleep(1500); const asks = hook("PermissionRequest", { tool_name: "Bash", tool_use_id: "t2", tool_input: { command: "npm test" } });
    s = await until("the card", (s) => s.at[3] > 180 * s.k); say("a request: its card is there", s.at[3] > 180 * s.k, brief(s));
    await sleep(500); s = await is(); await sys("move", s.at[0] + s.at[2] - px(28), s.at[1] + px(22)); await sleep(300); await sys("click"); await away(2600); s = await is(); say("folded by the user it stays in sight, small", s.small === true && s.form !== "line" && s.at[2] < 100 * s.k, brief(s));
    asks?.kill(); await sleep(800); hook("PostToolUse", { tool_name: "Bash", tool_use_id: "t2", tool_input: { command: "npm test" }, tool_response: "ok" }); await u.close(); s = await until("whole again", (s) => pill(s) && !s.small, 5000); say("the window closed, it is a whole pill again", pill(s) && !s.small, brief(s));
  },
  async small() {
    step("in the open, over a page: small, and whole under the pointer");
    await carry([W * 0.42, WH * 0.5]); await away(); const u = await under(); let s = await show("over the page"); say("small", s.small === true && near(s.at[2], px(64), px(6)), brief(s));
    await sys("move", ...middle(s)); s = await until("it grows", (s) => !s.small && s.at[2] > 150 * s.k, 2500); say("whole under the pointer", !s.small && s.at[2] > 150 * s.k, brief(s));
    await extra("wheel", "-120"); s = await until("it goes", (s) => s.form === "dot", 2500); say("the wheel turned over it: a dot is left", s.form === "dot", brief(s));
    const n = u.heard(); await sleep(400); await sys("click"); await sleep(400); say("and the page hears the next click", u.heard() > n);
    await away(900); await u.close();
  },
  async rule() {
    step("a rule for the program in front");
    const app = windows ? "powershell.exe" : look.program, how = async (word) => { await anew({ islandOver: "aside", islandApps: [{ app, name: "The program", how: word }] }); await clears(); await works(); await away(1500); };
    for (const [word, want] of [["stay", (s) => pill(s) && !s.small], ["small", (s) => s.form === "line" && s.mode === "hidden"], ["hide", (s) => s.mode === "hidden" && s.form === "none"]]) {
      await how(word); const u = await under(); let s = await until(word, want, 4000); say(`"${word}" over its tabs`, want(s), brief(s));
      if (word === "hide") { const asks = hook("PermissionRequest", { tool_name: "Bash", tool_use_id: "t3", tool_input: { command: "npm test" } }); s = await until("the request", (s) => s.small, 5000); say("hidden, a request is still in sight: small", s.small === true && s.mode === "compact", brief(s)); asks?.kill(); }
      await u.close(); s = await until("without it", pill, 6000); if (word !== "hide") say("without that program it is the pill", pill(s), brief(s));
    }
  },
};

install(process.argv[2]);
if (look.mac) { console.log("trusted", await look.ask("trusted")); console.log("screen", await look.ask("screen")); console.log("there:", (await look.ask("everything")).join(" | ")); }
console.log("scale", await sys("scale", process.argv[3] ?? "0")); await sleep(3000);
[W, H, , WH, T = 0] = await sys("screen"); console.log("screen", W, H, "above the taskbar", WH);
watch();
for (pass of passes) {
  console.log(`\n################ animation effects ${pass}: ${await effects(pass === "on")}`);
  await anew(); await clears(); await works(); await sleep(6000);
  if (look.mac) { console.log("windows", JSON.stringify(await look.wins())); console.log("the page:", await on("index", "document.title + ' ' + devicePixelRatio")); await look.see("the top of the screen", [0, 0, W, 120]); }
  // What is new, told after an update, has been read.
  if (look.mac && (await is())?.mode === "expanded") { console.log("      seen:", await on("index", "localStorage.setItem('nobi.newsSeen', '4.6.5'), localStorage.getItem('nobi.newsSeen')")); await sleep(1000); await anew(); await clears(); await works(); await sleep(6000); }
  const s = await show("the pill"); K = s?.k ?? 1; say("the page has heard of the effects", s?.less === (pass === "off"), `less movement: ${s?.less}`);
  for (const [name, act] of Object.entries(TRIES)) if (wants(name)) { try { await act(); } catch (e) { say(name, false, `ended with ${e.stack?.split("\n").slice(0, 2).join(" ") ?? e}`); await sys("press", "up"); fs.writeFileSync("under.stop", ""); } }
  console.log(told(await win("Nobi")));
}
await effects(true);
step("at the end"); console.log(`${frames.length} times a frame was seen, ${stalls.length} words of a slow main thread`); console.log(stalls.slice(-12).map(([, line]) => line).join("\n"));
step("log"); console.log(log().split("\n").slice(-25).join("\n")); step("said by the pages"); console.log([...new Set(said)].join("\n").slice(0, 4000) || "nothing");
console.log(`\n${wrong.length ? `${wrong.length} WRONG\n  ${wrong.join("\n  ")}` : "all is well"}`);
hand?.kill(); look.end(wrong.length ? 1 : 0);
