// The display takes another scale while Nobi runs: is everything where, and as large as, a Nobi that starts there has it?
// Then the folder dialog beside the open island, and the title bar of the settings.   node probe/scale.mjs SETUP.exe
import { execFileSync } from "node:child_process";
import { attach, end, install, log, on, sleep, start, sys, told, win, wins, see } from "./look.mjs";
const wrong = []; const say = (what, ok, more = "") => { if (!ok) wrong.push(what); console.log(`${ok ? "ok   " : "WRONG"} ${what}${more ? `: ${more}` : ""}`); };
const S = { language: "en", buddy: true, buddyRoam: "off", islandIdle: "time", tone: "night", islandHidden: ["system"], quietFullscreen: false };
const kill = async () => { try { execFileSync("taskkill", ["/F", "/IM", "nobi.exe", "/T"], { stdio: "ignore" }); } catch {} await sleep(1500); };
const page = async (name) => JSON.parse(await on(name, `JSON.stringify({ dpr: devicePixelRatio, w: innerWidth, h: innerHeight, root: getComputedStyle(document.documentElement).fontSize, zoom: document.documentElement.style.zoom || document.body.style.zoom || "", vars: document.documentElement.getAttribute("style") || "", it: (() => { const e = document.getElementById("island") ?? document.querySelector("canvas"); const r = e?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round) : null; })() })`) || "{}");
async function is() {
  const all = await wins(), pick = (t) => all.find((w) => w.title === t);
  const [i, m] = [pick("Nobi"), pick("Nobi mascot")];
  const p = await page("index"), q = await page("buddy");
  return { island: i?.rect, mascot: m?.rect, page: p, mascotPage: q };
}
const brief = (s) => `island ${s.island} page ${s.page.dpr} ${s.page.w}x${s.page.h} ${s.page.it} | mascot ${s.mascot} page ${s.mascotPage.dpr} ${s.mascotPage.w}x${s.mascotPage.h} | ${s.page.vars.slice(0, 160)}`;
const near = (a, b, by) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= by);
const calm = async () => { const [W, H] = await sys("screen"); await sys("move", Math.round(W * 0.1), Math.round(H * 0.6)); await sleep(1500); };
install(process.argv[2]);
try { console.log(execFileSync("powershell", ["-NoProfile", "-Command", "Set-DisplayResolution -Width 1920 -Height 1080 -Force"], { encoding: "utf8" })); } catch (e) { console.log("resolution:", e.message.split("\n")[0]); }
await sys("scale", 0); await sleep(2500);
await start(S); await attach(); await calm();
console.log("screen", await sys("screen"), "\nat first:", brief(await is()));
for (const [step, name] of [[1, "up"], [0, "down again"], [1, "up again"]]) {
  console.log(`\n== scale step ${step} (${name}): ${await sys("scale", step)}`);
  await sleep(4000); await calm(); const now = await is(); console.log("  running:", brief(now));
  // Pointed at, it can be clicked.
  const r = now.page.it, at = [now.island[0] + (r[0] + r[2] / 2) * now.page.dpr, now.island[1] + (r[1] + Math.min(20, r[3] / 2)) * now.page.dpr].map(Math.round);
  await sys("move", ...at); await sleep(900); await sys("click"); await sleep(1500);
  const open = await is(); say(`${name}: a click on the pill opens the island`, open.page.it[3] > 80, `clicked at ${at}, now ${open.page.it}`);
  await kill(); await start(S); await attach(); await calm(); const fresh = await is(); console.log("  anew:   ", brief(fresh));
  say(`${name}: the island's window is as a new one`, near(now.island, fresh.island, 2), `${now.island} / ${fresh.island}`);
  say(`${name}: so is what is in it`, near(now.page.it, fresh.page.it, 3) && Math.abs(now.page.dpr - fresh.page.dpr) < 0.01, `${now.page.it} / ${fresh.page.it}`);
  say(`${name}: so is the mascot`, near(now.mascot?.slice(2), fresh.mascot?.slice(2), 2), `${now.mascot} / ${fresh.mascot}`);
  const [W, H] = await sys("screen"); const [x, y, w, h] = now.mascot ?? [];
  say(`${name}: the mascot is on the screen`, x + w / 2 > 0 && x + w / 2 < W && y + h / 2 > 0 && y + h / 2 < H, `${now.mascot} of ${W}x${H}`);
}
await sys("scale", 0); await sleep(3000); await kill(); await start(S); await attach(); await calm();
console.log("\n== the folder dialog");
await sys("keys", "11", "12", "10", "20"); await sleep(2500);
let s = await is(); console.log("  launcher:", brief(s));
await on("index", `void window.__TAURI_INTERNALS__.invoke("launch_pick_folder", { start: null }).then((v) => { window.picked = [v]; }, (e) => { window.picked = String(e); }); 1`);
await sleep(5000);
const d = (await wins()).find((w) => w.class === "#32770" && w.visible); s = await is(); console.log("  dialog:", d ? told(d) : "none", "\n  screen", await sys("screen"));
if (d) {
  const k = s.page.dpr, [ix, iy, iw, ih] = [s.island[0] + s.page.it[0] * k, s.island[1] + s.page.it[1] * k, s.page.it[2] * k, s.page.it[3] * k];
  const [x, y, w, h] = d.rect; const over = x < ix + iw && ix < x + w && y < iy + ih && iy < y + h, top = (parseInt(d.ex, 16) & 8) !== 0;
  say("nothing of it is under the island", !over || top, `dialog ${d.rect}${top ? " on top" : ""}, island ${[ix, iy, iw, ih].map(Math.round)}`);
  const [W, H] = await sys("screen"); await see({ rect: [0, 0, W, H] }, 110);
  await sys("move", x + Math.round(w / 2), y + 12); await sys("click"); await sleep(400); await sys("keys", "1B"); await sleep(1500);
  say("Escape closes it, and nothing was chosen", JSON.stringify(await on("index", "JSON.stringify(window.picked)")).includes("null") && !(await wins()).some((w) => w.class === "#32770" && w.visible));
} else say("the dialog comes", false);
console.log("\n== the title bar of the settings");
await on("index", `void window.__TAURI_INTERNALS__.invoke("open_settings_window", { tab: null }); 1`); await sleep(6000);
const bar = async () => { const w = await win("Nobi — Settings"); if (!w) return null; const [x, y, wide] = w.rect; await see({ rect: [x, y, wide, 90] }, 100); const [row] = await sys("see", x + Math.round(wide * 0.4), y + 10, Math.round(wide * 0.2), 10, 20, 1); return row; };
const share = (row) => row ? [...row].filter((c) => c <= "3").length / row.length : -1;
const dark = await bar(); say("dark, as the page is", share(dark) > 0.6, dark);
await kill(); await start({ ...S, tone: "day" }); await attach();
await on("index", `void window.__TAURI_INTERNALS__.invoke("open_settings_window", { tab: null }); 1`); await sleep(6000);
const light = await bar(); say("and light with it", light && share(light) < 0.4, light);
if (log().match(/panic/)) say("no panic", false);
console.log(wrong.length ? `\n${wrong.length} WRONG:\n${wrong.join("\n")}` : "\nall ok"); await kill(); end(wrong.length ? 1 : 0);
