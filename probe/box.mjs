// The empty box "Nobi listens": is there one where the bubble's hidden window is, once the mouse was over the mascot?
import { end, install, log, on, see, sleep, start, sys, told, win, wins } from "./look.mjs";
install(process.argv[2]);
await start({ buddyRoam: "still", mascotTheme: "cloud", notShared: false }); await sleep(4000);
console.log(log().split("\n")[0], "| Windows", (await import("node:os")).release());
const picture = async (r) => sys("see", ...r, 120, 40);
const away = async () => { await sys("move", 700, 20); await sleep(1500); };
const differ = (a, b) => a.reduce((n, line, i) => n + [...line].filter((c, j) => c !== b[i][j]).length, 0);
const region = [0, 0, 900, 560];
await away();
const before = await picture(region);
const m = await win("Nobi maskotu"); console.log(told(m));
const step = async (name) => {
  await sleep(2500); const now = await picture(region);
  const w = await win("Nobi dinliyor"); console.log(`\n== ${name}: ${differ(before, now)} of ${120 * 40} places look otherwise | ${told(w)}`);
  if (differ(before, now) > 60) for (const line of now) console.log("   |" + line + "|");
};
await step("before the mouse is there");
await sys("move", m.rect[0] + 62, m.rect[1] + 95); await sleep(3000); await away();
await step("after the mouse was over the mascot");
const save = (to) => on("settings", `(async () => { const t = window.__TAURI_INTERNALS__; const s = (await t.invoke("boot")).settings; s.notShared = ${to}; const r = await t.invoke("save_settings", { settings: s }); return JSON.stringify(r.notShared); })()`);
console.log("kept out:", await save(true)); await step("kept out of shared screens");
console.log("not any more:", await save(false)); await step("not any more, still hidden");
await sys("move", m.rect[0] + 62, m.rect[1] + 95); await sleep(900); await sys("click"); await sleep(2500);
console.log("\nopened:", told(await win("Nobi dinliyor"))); await see(await win("Nobi dinliyor"), 80);
await sys("type", "{ESC}"); await sleep(1500); await away();
await step("opened and closed");
for (const w of await wins()) if (w.title && /^Nobi/.test(w.title)) console.log(told(w));
console.log(log().slice(-1500)); end(0);
