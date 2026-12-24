// What Windows makes of the bubble when Nobi hangs: is that the box of the picture?
import { execFileSync } from "node:child_process";
import { end, install, log, pid, see, sleep, start, sys, told, win, wins } from "./look.mjs";
const dark = process.argv[3] === "dark";
if (dark) for (const v of ["AppsUseLightTheme", "SystemUsesLightTheme"]) execFileSync("reg", ["add", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", "/v", v, "/t", "REG_DWORD", "/d", "0", "/f"]);
install(process.argv[2]); await start({ buddyRoam: "still" });
const m = await win("Nobi maskotu"); const at = [m.rect[0] + 62, m.rect[1] + 95];
const report = async (name) => { console.log(`\n== ${name}`); for (const w of await wins()) if (w.visible && w.title && !/siw$/.test(w.title)) console.log(told(w)); const g = await sys("ghosts"); console.log("ghosts:", JSON.stringify(g)); const w = await win("Nobi dinliyor"); await see(w, 100); };
await sys("move", ...at); await sleep(2500); await sys("click"); await sleep(3000); await report("open");
await sys("hang", pid, "on"); await sleep(7000); await report("hangs for 7 s, untouched");
const w = await win("Nobi dinliyor"); await sys("move", w.rect[0] + 200, w.rect[1] + 60); await sys("click"); await sleep(4000); await report("clicked");
await sys("hang", pid, "off"); await sleep(3000); await report("goes on");
await sys("type", "{ESC}"); await sleep(1500);
// Hangs in the very moment it is shown for the first time after being away.
for (const wait of [5, 15, 30, 60, 100]) {
  await sys("move", ...at); await sleep(800); await sys("click"); await sleep(wait); await sys("hang", pid, "on"); await sleep(1500); await report(`hangs ${wait} ms after the click, at 1.5 s`); await sleep(6000); await report("at 7.5 s");
  await sys("hang", pid, "off"); await sleep(2500); if ((await win("Nobi dinliyor"))?.visible) { await sys("move", ...at); await sys("click"); await sleep(1200); }
}
console.log(log()); end(0);
