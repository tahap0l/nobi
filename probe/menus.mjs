// The island's own menu: the next click after it counts, the pill stays under it, and a drag off the shelf ends for the page as well.
import * as fs from "node:fs"; import { join } from "node:path"; import { homedir } from "node:os";
const MAC = process.platform === "darwin";
const { attach, end, install, log, on, see, sleep, start, sys, wins } = await import(MAC ? "./look-mac.mjs" : "./look.mjs");
const wrong = []; const say = (what, ok, more = "") => { if (!ok) wrong.push(what); console.log(`${ok ? "ok   " : "WRONG"} ${what}${more ? `: ${more}` : ""}`); };
const dir = MAC ? join(homedir(), "Library", "Application Support", "Nobi") : join(process.env.LOCALAPPDATA, "Nobi");
install(process.argv[2]);
const thing = join(homedir(), "carry me.txt"); fs.writeFileSync(thing, "x"); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(join(dir, "shelf.json"), JSON.stringify([{ id: "one", path: thing, folder: false }]));
await start({ language: "en", buddy: false, islandIdle: "edge", tone: "night", islandHidden: [], quietFullscreen: false }); await attach();
const [W, H] = await sys("screen"); console.log("screen", W, H);
const calm = async () => { await sys("move", Math.round(W * 0.15), Math.round(H * 0.7)); };
const page = async (js) => { const v = await on("index", `JSON.stringify((() => { ${js} })())`); try { const o = JSON.parse(v); return typeof o === "string" ? JSON.parse(o) : o; } catch { return v; } };
const rect = (sel) => page(`const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height, devicePixelRatio] : null;`);
const isle = async () => { const all = (await wins()).filter((w) => w.title === "Nobi" || (MAC && w.rect[2] > 100)); return all.sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3])[0]; };
const place = async (sel, dx = 0.5, dy = 0.5) => { const r = await rect(sel), w = await isle(); return r && w ? [w.rect[0] + (r[0] + r[2] * dx) * r[4], w.rect[1] + (r[1] + r[3] * dy) * r[4]].map(Math.round) : null; };
const isOpen = async () => (await rect("#island"))[3] > 80;
const go = async (p) => { await sys("move", p[0], p[1] + 4); await sleep(250); await sys("move", ...p); await sleep(700); };
await page(`window.heard = []; for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup"]) document.addEventListener(t, (e) => heard.push(t + e.button), true); return 1;`);
const here = async () => { if ((await rect("#island"))[3] > 20) return; await sys("move", Math.round(W / 2), 160); await sleep(300); const w = await isle(); for (const y of [40, 20, 8, 4, 1, 0]) { await sys("move", Math.round(W / 2), w.rect[1] + y); await sleep(120); } await sleep(1500); };
const heard = async () => String(await page(`return heard.splice(0);`));
const fold = async () => { if (!await isOpen()) return; for (let i = 0; i < 3 && await isOpen(); i++) { await page(`document.querySelector("#header .icon-btn[title=Close]")?.click(); return 1;`); await sleep(1500); } };
await calm(); await sleep(6000);
for (let i = 0; i < 2; i++) {
  await here(); await go(await place("#island")); await heard(); await sys("click"); await sleep(1500); say(`a click opens it`, await isOpen(), await heard()); await fold(); say("it folds", !await isOpen());
  await here(); await go(await place("#island")); await heard(); await sys("click", "right"); await sleep(1500); console.log("  windows:", JSON.stringify((await wins()).map((w) => [w.title, w.class, w.layer, w.rect]))); await see(MAC ? "the menu" : { rect: [Math.round(W * 0.3), 0, Math.round(W * 0.4), Math.round(H * 0.35)] }, ...(MAC ? [[W * 0.3 / 1, 0, W * 0.4, H * 0.35], 90] : [90]));
  console.log("  heard with the menu open:", await heard()); await sys("keys", "1B"); await sleep(1200); console.log("  and after it:", await heard());
  await sys("click"); await sleep(1500); say("the first click after the menu opens it", await isOpen(), await heard()); await fold();
}
console.log("\n== under its menu");
await calm(); let back = false; for (let i = 0; i < 80 && !back; i++) { await sleep(1000); back = (await isle())?.rect[2] < 700 || !((await rect("#island"))?.[2] > 100); }
console.log("behind the edge:", back, JSON.stringify((await wins()).map((w) => w.rect)), await rect("#island"));
const shown = async () => { const e = await page(`const e = document.querySelector("#island"), s = getComputedStyle(e), r = e.getBoundingClientRect(); return { w: r.width, h: r.height, o: s.opacity, v: s.visibility, t: s.transform, c: e.className, d: { ...e.dataset } };`); return e; };
console.log("  hidden:", JSON.stringify(await shown()));
await sys("move", Math.round(W / 2), 60); await sleep(300); for (const y of [20, 8, 2, 1, 0]) { await sys("move", Math.round(W / 2), y); await sleep(60); } if (MAC) { const w = await isle(); if (w) for (const y of [8, 4, 1]) { await sys("move", Math.round(W / 2), w.rect[1] + y); await sleep(120); } }
await sleep(1800); const there = await shown(); console.log("  called:", JSON.stringify(there), JSON.stringify((await isle())?.rect));
const p = await place("#island"); if (p) { await go(p); await sys("click", "right"); await sleep(1200); await sys("move", p[0] + 60, p[1] + 120); const seen = []; for (let i = 0; i < 8; i++) { await sleep(1000); const s = await shown(); seen.push(Math.round(s.h) + (s.o === "1" ? "" : `(${s.o})`)); }
  say("the pill stays for as long as its menu is open", (await isle())?.rect[2] === undefined || seen.every((h) => h === seen[0]), `${seen} ${JSON.stringify((await isle())?.rect)}`);
  const menus = async () => (await wins()).filter((w) => w.class === "#32768" && w.visible || w.layer === 101).length;
  console.log("  menus:", await menus()); await sys("keys", "1B"); await sleep(400); let left = await menus(); console.log("  menus after Escape:", left);
  if (left) { await sys("move", Math.round(W * 0.15), Math.round(H * 0.7)); await sys("click"); await sleep(400); left = await menus(); console.log("  and after a click beside it:", left); }
  await calm(); const t0 = Date.now(); let gone = 0; while (Date.now() - t0 < 12000 && !gone) { await sleep(300); if ((await shown()).h < 20) gone = Date.now() - t0; } say("once it is gone, the pill goes, too", gone > 0, `${gone} ms ${JSON.stringify(await shown())}`); }
if (MAC) {
  console.log("\n== off the shelf");
  await sys("move", Math.round(W / 2), 60); { const w = await isle(); if (w) for (const y of [20, 8, 4, 1]) { await sys("move", Math.round(W / 2), w.rect[1] + y); await sleep(120); } } await sleep(1500);
  await here(); await go(await place("#island")); await sys("click"); await sleep(1500); console.log("  open:", await isOpen(), await page(`return [...document.querySelectorAll(".dock button, .dock [data-card]")].map((b) => (b.dataset.card ?? b.dataset.key ?? b.title));`));
  await page(`[...document.querySelectorAll(".dock button, .dock [data-card]")].find((b) => /shelf/i.test((b.dataset.card ?? "") + (b.dataset.key ?? "") + b.title))?.click(); return 1;`); await sleep(1200);
  const q = await place(".shelf-thing"); console.log("  the file is at", q);
  if (q) { await go(q); await heard(); await sys("press", "down"); await sleep(200); for (const d of [3, 8, 16, 30, 60, 90]) { await sys("move", q[0] + d, q[1] + d); await sleep(120); } await sleep(700); console.log("  heard as it was carried:", await heard()); await sys("press", "up"); await sleep(1500); console.log("  and let go:", await heard());
    if (!await isOpen()) { await here(); await go(await place("#island")); await sys("click"); await sleep(1200); } else { await go(await place("#header", 0.4)); await sys("click"); await sleep(600); }
    const next = await heard(); say("the next press is one of its own", /pointerdown0/.test(next), next); }
}
if (/panic/.test(log())) say("no panic", false);
console.log(wrong.length ? `\n${wrong.length} WRONG:\n${wrong.join("\n")}` : "\nall ok"); end(wrong.length ? 1 : 0);
