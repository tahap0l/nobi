// Windows: a file dragged off the shelf. The island makes room, the pages go on, Escape calls it off, and a drop on the desktop takes it along.
import * as fs from "node:fs"; import { join } from "node:path"; import { homedir } from "node:os";
const { attach, end, install, log, on, see, sleep, start, sys, wins } = await import("./look.mjs");
const wrong = []; const say = (what, ok, more = "") => { if (!ok) wrong.push(what); console.log(`${ok ? "ok   " : "WRONG"} ${what}${more ? `: ${more}` : ""}`); };
const dir = join(process.env.LOCALAPPDATA, "Nobi"), desk = join(homedir(), "Desktop"), thing = join(homedir(), "carry me.txt");
install(process.argv[2]);
fs.writeFileSync(thing, "x"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(join(dir, "shelf.json"), JSON.stringify([{ id: "one", path: thing, folder: false }]));
await start({ language: "en", buddy: false, islandIdle: "edge", tone: "night", islandHidden: [], quietFullscreen: false }); await attach();
const [W, H] = await sys("screen"); console.log("screen", W, H, "desktop", desk, fs.existsSync(desk) && fs.readdirSync(desk).join(", "));
const page = async (js) => { const v = await on("index", `JSON.stringify((() => { ${js} })())`); try { const o = JSON.parse(v); return typeof o === "string" ? JSON.parse(o) : o; } catch { return v; } };
const rect = (sel) => page(`const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height, devicePixelRatio] : null;`);
const isle = async () => (await wins()).filter((w) => w.title === "Nobi").sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3])[0];
const place = async (sel) => { const r = await rect(sel), w = await isle(); return r && w ? [w.rect[0] + (r[0] + r[2] / 2) * r[4], w.rect[1] + (r[1] + r[3] / 2) * r[4]].map(Math.round) : null; };
const isOpen = async () => (await rect("#island"))[3] > 80;
const go = async (p) => { await sys("move", p[0], p[1] + 4); await sleep(250); await sys("move", ...p); await sleep(700); };
const opened = async () => {
  if ((await rect("#island"))[3] < 20) { await sys("move", W / 2, 160); await sleep(300); for (const y of [40, 20, 8, 4, 1, 0]) { await sys("move", W / 2, y); await sleep(120); } await sleep(1500); }
  if (!await isOpen()) { await go(await place("#island")); await sys("click"); await sleep(1500); }
  await page(`[...document.querySelectorAll(".dock button, .dock [data-card]")].find((b) => /shelf/i.test((b.dataset.card ?? "") + (b.dataset.key ?? "") + b.title))?.click(); return 1;`); await sleep(1200); return place(".shelf-thing");
};
const there = () => fs.readdirSync(desk).filter((f) => /carry me/.test(f)); const tiles = () => page(`return document.querySelectorAll(".shelf-thing").length;`); const left = () => JSON.parse(fs.readFileSync(join(dir, "shelf.json"), "utf8")).length;
await sleep(6000); await sys("keys", "5B", "44"); await sleep(1500);
await page(`window.ticks = 0; window.heard = []; return 1;`);
const to = [Math.round(W * 0.6), Math.round(H * 0.8)];
async function carry(end) {
  const q = await opened(); console.log("  the file is at", q, "open", await isOpen()); if (!q) return say("a file on the shelf", false);
  await go(q); await sys("press", "down"); await sleep(250);
  for (const f of [0.02, 0.06, 0.12, 0.3, 0.5, 0.7, 0.85, 1]) { await sys("move", Math.round(q[0] + (to[0] - q[0]) * f), Math.round(q[1] + (to[1] - q[1]) * f)); await sleep(150); }
  await sleep(1500); say("the island makes room while it is carried", !await isOpen(), JSON.stringify(await rect("#island")));
  await see({ rect: [to[0] - 90, to[1] - 100, 180, 160] }, 60);
  await end(); await sleep(1800);
}
console.log("\n== Escape"); await carry(async () => { await sys("keys", "1B"); await sleep(500); await sys("press", "up"); }); say("nothing was dropped", !there().length, there().join()); say("it is on the shelf still", left() === 1, String(left()));
if (left() !== 1 || there().length) { for (const f of there()) fs.rmSync(join(desk, f)); }
if (left() === 1) { console.log("\n== let go on the desktop"); await sys("move", W * 0.15, H * 0.6); await sleep(1500); await carry(() => sys("press", "up")); say("the desktop has it", there().length === 1, there().join() || fs.readdirSync(desk).join()); say("it has left the shelf", left() === 0, String(left())); }
console.log(log().split("\n").slice(-6).join("\n")); if (/panic|kept the main thread|main thread/.test(log())) console.log("  see the log above");
console.log(wrong.length ? `\n${wrong.length} WRONG:\n${wrong.join("\n")}` : "\nall ok"); end(wrong.length ? 1 : 0);
