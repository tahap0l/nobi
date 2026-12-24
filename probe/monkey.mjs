// Does what a user may do, in any order, for so many minutes, and tells when the bubble's window isn't as it should be.
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { resolve } from "node:path";
import { end, install, log, on, onStall, said, sleep, see, stalls, start, sys, told, update, win, wins } from "./look.mjs";

const [, , setup, how, scale, minutes, seed, old] = process.argv;
let r = Number(seed) * 7919 + 17;
const rnd = (n) => (r = (r * 48271) % 2147483647) % n;
const settings = { islandMedia: true, mascotTheme: "cloud", buddyRoam: "far" };
if (how.includes("update")) await update(old, setup, settings); else { install(setup); await start(settings); }
await sys("scale", scale); await sleep(2500);
if (how.includes("busy")) for (let i = 0; i < 3; i++) spawn(process.execPath, ["-e", `const t=Date.now();while(Date.now()-t<${minutes * 60000});`], { stdio: "ignore" });
const edge = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].find((f) => fs.existsSync(f));
const song = () => spawn(edge, ["--no-first-run", "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${process.env.TEMP}\\edge`, "--window-size=500,300", `--window-position=${rnd(300)},300`, `file:///${resolve("probe/song.html").replaceAll("\\", "/")}`], { stdio: "ignore", detached: true });

const BUBBLE = "Nobi dinliyor";
const most = new Map();
onStall((line) => {
  const ms = Number(/(\d+) ms/.exec(line)?.[1] ?? 0); if (ms < 150) return;
  const by = line.startsWith("BUSY") ? line.replace(/ \d+ ms/, "") : `STALL after ${done.at(-1)}`;
  const was = most.get(by) ?? { n: 0, ms: 0 }; most.set(by, { n: was.n + 1, ms: Math.max(was.ms, ms) });
  if (ms >= 700) console.log(`${stamp()} ${line}   after ${done.slice(-5).join(" | ")}`);
});
const done = []; const stamp = () => new Date().toISOString().slice(14, 23);
let bad = null, bads = 0, hung = 0;
async function check() {
  const all = await wins();
  if (all.some((w) => w.hung)) { if (!hung++) console.log(`${stamp()} HUNG after ${done.slice(-8).join(" | ")}`); } else if (hung) { console.log(`${stamp()} answers again after ${hung} looks`); hung = 0; }
  const w = all.find((x) => x.title.startsWith(BUBBLE));
  const small = w?.visible && w.rect[3] <= 72 * (w.rect[2] / 392) + 2;
  const wrong = w?.visible && (w.client[1] !== 0 || small);
  if (!wrong) { if (bad?.said) console.log(`${stamp()} right again: ${told(w)}`); bad = null; return; }
  bad ??= { since: Date.now() };
  if (!bad.said && (w.client[1] !== 0 || Date.now() - bad.since > 1200)) {
    bad.said = true;
    if (++bads > 12) return;
    console.log(`${stamp()} <<<<< WRONG after ${done.slice(-10).join(" | ")}\n      ${told(w)}`);
    await see(w, 70);
    console.log("      page:", await on("talk", `JSON.stringify({up: document.querySelector("#root")?.className, size: [innerWidth, innerHeight], hidden: document.hidden, bubble: document.querySelector(".bubble")?.offsetHeight, text: document.body.innerText.slice(0, 200)})`));
    console.log("      log:", log().split("\n").slice(-4).join(" // "));
  }
}
const mascot = async () => { const w = (await wins()).find((x) => x.title === "Nobi maskotu"); return w && [w.rect[0] + Math.round(w.rect[2] / 2), w.rect[1] + Math.round(w.rect[3] * 0.62)]; };
console.log("screen", await sys("screen")); const [W, H] = await sys("screen");
const lines = ["ne çalıyor", "duraklat", "çal", "sonraki", "5 dk sayaç", "hava nasıl", "yarın ne var", "15 kere 12", "edge aç", "notepad aç", "ses 20", "https://www.youtube.com/watch?v=aqz-KE-bpKQ", "https://vimeo.com/1084537", "https://vimeo.com/1084537", "bugün yorgunum", "dans et", "ayarlar"];
const deeds = {
  async click() { const at = await mascot(); if (!at) return; await sys("move", ...at); await sleep(rnd(500)); await sys("click"); },
  async hover() { const at = await mascot(); if (at) await sys("move", ...at); },
  async line() { const l = lines[rnd(lines.length)]; done.push(`“${l}”`); const w = await win(BUBBLE); if (!w?.visible || !w.front) { await deeds.click(); await sleep(400 + rnd(1500)); } if ((await win(BUBBLE))?.front) await sys("type", `${l.replace(/[+^%~(){}[\]]/g, "{$&}")}${rnd(6) ? "{ENTER}" : ""}`); },
  async escape() { if ((await win(BUBBLE))?.front) await sys("type", "{ESC}"); },
  async shortcut() { await sys("keys", "11", "12", "20"); },
  async margin() { const w = await win(BUBBLE); if (w?.visible) for (let i = 0; i < 6; i++) { await sys("move", w.rect[0] + 4 + i, w.rect[1] + 4 + rnd(w.rect[3])); await sleep(60); } },
  async elsewhere() { await sys("move", 20 + rnd(W - 40), 120 + rnd(H - 260)); await sys("click"); },
  async away() { await sys("move", 5, H - 80); },
  async drag() { const at = await mascot(); if (!at) return; await sys("move", ...at); await sys("press", "down"); const to = [80 + rnd(W - 160), 80 + rnd(H - 200)]; for (let i = 1; i <= 8; i++) { await sys("move", Math.round(at[0] + ((to[0] - at[0]) * i) / 8), Math.round(at[1] + ((to[1] - at[1]) * i) / 8)); await sleep(25); } await sys("press", "up"); },
  async song() { song(); },
  async stop() { try { execFileSync("taskkill", ["/F", "/IM", "msedge.exe"], { stdio: "ignore" }); } catch {} },
  async island() { await sys("keys", "11", "12", "4E"); },
};
const often = ["click", "click", "click", "line", "line", "line", "line", "escape", "shortcut", "shortcut", "hover", "margin", "elsewhere", "away", "drag", "drag", "song", "stop", "island"];
let watching = true;
void (async () => { while (watching) { await check(); await sleep(80); } })();
const until = Date.now() + Number(minutes) * 60_000;
for (let first = true; Date.now() < until; first = false) {
  const deed = first ? "song" : often[rnd(often.length)];
  done.push(deed); await deeds[deed](); await sleep([60, 300, 900, 2500][rnd(4)]);
}
watching = false; await sleep(500);
console.log(`\n${done.length} deeds, ${bads} times wrong; ${stalls.length} lines of stalls`);
console.log([...most].sort((a, b) => b[1].ms - a[1].ms).slice(0, 40).map(([by, { n, ms }]) => `${String(ms).padStart(6)} ms  ${String(n).padStart(3)} x  ${by}`).join("\n"));
for (const w of await wins()) if (w.title && w.visible) console.log(told(w));
console.log("log:\n" + log().slice(-6000)); console.log("pages said:\n" + ([...new Set(said)].join("\n").slice(0, 5000) || "nothing"));
end(0);
