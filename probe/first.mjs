// The first press after a start: does the page hear it? What becomes of the window meanwhile?
import { execFileSync } from "node:child_process";
import { end, install, log, on, sleep, see, start, sys, told, win, wins } from "./look.mjs";
install(process.argv[2]);
const spy = `(() => { window.__heard = []; for (const t of ["pointerdown","mousedown","mouseup","click","pointermove","pointerenter","focus","blur","pointercancel"]) window.addEventListener(t, (e) => { if (t !== "pointermove" || window.__heard.at(-1)?.[1] !== t) window.__heard.push([Math.round(performance.now()), t, e.clientX, e.clientY]); }, true); return "spying"; })()`;
for (const round of [1, 2, 3]) {
  try { execFileSync("taskkill", ["/F", "/IM", "nobi.exe"], { stdio: "ignore" }); } catch {} await sleep(3000);
  await start({ buddyRoam: "still", mascotTheme: "cloud" }); await sleep(9000);
  console.log(`== round ${round}`); console.log(await on("index", spy));
  const island = (await wins()).find((w) => w.title === "Nobi"); console.log(told(island));
  const x = Math.round(island.rect[0] + island.rect[2] / 2), y = island.rect[1] + 16;
  await sys("move", x, y + 300); await sleep(500); await sys("move", x, y); await sleep(1500);
  for (const n of [1]) {
    await sys("click"); await sleep(1500); const soon = await on("index", `document.querySelector("#compact")?.offsetWidth`); await sleep(3500);
    console.log(`   open after 1.5 s: ${soon}, after 5 s: ${await on("index", `document.querySelector("#compact")?.offsetWidth`)}`);
    const all = await wins(); console.log(`press ${n}:`, await on("index", `JSON.stringify([document.querySelector("#island, .island")?.className, document.querySelector("#compact")?.offsetWidth, document.hasFocus(), window.__heard.splice(0)])`));
    for (const w of all) if (w.visible && /^Nobi/.test(w.title)) console.log("  ", told(w));
    await see(all.find((w) => w.title === "Nobi"), 60);
    await sleep(2500);
  }
  await on("index", `document.querySelector("#header button:last-of-type")?.id`);
}
console.log(log().slice(-1500)); end(0);
