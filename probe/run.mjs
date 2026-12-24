import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { resolve } from "node:path";
import { attach, end, frames, install, log, look, on, said, sleep, start, sys, told, watch, win, wins } from "./look.mjs";

const step = (text) => console.log(`\n===== ${new Date().toISOString().slice(14, 19)} ${text}`);
install(process.argv[2]);
console.log("screen", await sys("screen"), "scale", await sys("scale", process.argv[3] ?? "0")); await sleep(3000); console.log("screen", await sys("screen"));
fs.rmSync("busy", { force: true });
if (process.argv[4] === "busy") for (let i = 0; i < 4; i++) spawn(process.execPath, ["-e", "const t=Date.now();while(Date.now()-t<240000);"], { stdio: "ignore" });
watch();
await start({ islandMedia: true });
await attach();
const BUBBLE = "Nobi dinliyor";
const mascot = () => win("Nobi maskotu");
const state = () => on("talk", `JSON.stringify({up: !!document.querySelector("#root.up"), root: document.getElementById("root").className, size: [innerWidth, innerHeight, devicePixelRatio], bubble: (b => b && [b.x, b.y, b.width, b.height].map(Math.round))(document.querySelector(".bubble")?.getBoundingClientRect()), hidden: document.hidden, text: document.body.innerText.slice(0, 160)})`);
async function bubble(name, picture = false) {
  step(name);
  const w = await win(BUBBLE); console.log(told(w)); if (picture) await look(BUBBLE);
  console.log("page:", await state());
}
const centre = (w) => [w.rect[0] + Math.round(w.rect[2] / 2), w.rect[1] + Math.round(w.rect[3] * 0.6)];
const click = async (wait = 3500) => { const w = await mascot(); await sys("move", ...centre(w)); await sleep(300); await sys("click"); await sleep(wait); };
const edge = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].find((f) => fs.existsSync(f));

step("a song in Edge");
spawn(edge, ["--no-first-run", "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${process.env.TEMP}\\edge`, "--window-size=500,300", "--window-position=0,300", `file:///${resolve("probe/song.html").replaceAll("\\", "/")}`], { stdio: "ignore", detached: true });
await sleep(15000);
console.log("island hears:", await on("index", `window.__TAURI_INTERNALS__.invoke("island_media", {includeArtwork: true, explicit: true}).then((m) => JSON.stringify({...m, artwork: !!m?.artwork, icon: !!m?.icon}), (e) => "refused " + e)`));
await click(); await bubble("the bubble while it plays, for the first time", true);
for (const [line, name] of [["ne çalıyor", "what plays"], ["duraklat", "pause"], ["çal", "play"], ["sonraki", "next"], ["edge aç", "open a program"]]) {
  if (!(await win(BUBBLE))?.visible) await click(2500);
  await sys("type", `${line}{ENTER}`); await sleep(4000); await bubble(`${name}: ${line}`);
}
step("away and back, quickly, ten times");
for (let i = 0; i < 10; i++) { await click(150 + 130 * i); }
await sleep(2500); await bubble("after that");
step("hidden by the ✕, then the pointer on the mascot"); await sys("type", "{ESC}"); await sleep(300); await sys("type", "{ESC}"); await sleep(1500);
await sys("move", ...centre(await mascot())); await sleep(1500); await sys("move", 30, 200); await sleep(1500); await bubble("nothing should be there");
step("a video of the user's: the window to watch in"); await click(); await sys("type", "https://www.youtube.com/watch?v=aqz-KE-bpKQ"); await sleep(1200); await sys("type", "{ENTER}"); await sleep(12000);
for (const w of await wins()) if (w.title && w.visible) console.log(told(w));
await click(); await bubble("the bubble beside the video", true);
await sys("type", "duraklat{ENTER}"); await sleep(3000); await bubble("pause");
step("at the end"); for (const w of await wins()) if (w.title) console.log(told(w));
console.log(`\n${frames.length} times a frame was seen`);
step("log"); console.log(log()); step("said by the pages"); console.log([...new Set(said)].join("\n").slice(0, 6000) || "nothing");
end(0);
