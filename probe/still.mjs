// What Nobi does while WebView2, or its own main thread, stands still.
import { execFileSync } from "node:child_process";
import { again, end, install, log, on, onStall, pid, see, sleep, start, sys, told, win, wins } from "./look.mjs";
const at0 = Date.now(), stamp = () => ((Date.now() - at0) / 1000).toFixed(1) + " s";
install(process.argv[2]); await start({ buddyRoam: "still" }); const begun = Date.now();
onStall((line) => { const ms = Number(/(\d+) ms/.exec(line)?.[1] ?? 0); if (ms > 400) console.log("   ", stamp(), line); });
const ps1 = (what) => execFileSync("powershell", ["-NoProfile", "-Command", what], { encoding: "utf8" }).trim();
const browserOf = (nobi) => Number(ps1(`(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe' and ParentProcessId=${nobi}" | Select-Object -First 1).ProcessId`));
const browser = browserOf(pid);
const press = () => sys("keys", "11", "12", "20"), open = async () => Boolean((await win("Nobi dinliyor"))?.visible);
const report = async (name) => { console.log(`== ${stamp()} ${name}`); for (const w of await wins()) if (w.visible && w.title && !/siw$/.test(w.title)) console.log("  ", told(w)); console.log("   ghosts:", JSON.stringify(await sys("ghosts"))); };
const told1 = () => log().split("\n").filter((l) => /stand still|go on after|WebView2|kept the windows/.test(l)).map((l) => "   LOG " + l).join("\n");
console.log("browser", browser);

console.log("######## 1 the shortcut opens the bubble while WebView2 stands still for 9 s");
await press(); await sleep(2500); console.log("it opens:", await open()); await sys("type", "{ESC}"); await sleep(1500);
await sys("hang", browser, "on"); await sleep(300); await press(); await sleep(8500); await report("while it stands still"); await sys("hang", browser, "off"); await sleep(4000); await report("it goes on"); console.log(told1());

console.log("######## 2 it closes while WebView2 stands still for 9 s");
if (!(await open())) { await press(); await sleep(2500); } console.log("open:", await open());
await sys("hang", browser, "on"); await sleep(300); await press(); await sleep(8500); await report("while it stands still"); await see(await win("Nobi dinliyor"), 80); await sys("hang", browser, "off"); await sleep(4000); await report("it goes on"); console.log(told1());

console.log("######## 3 Nobi itself stands still as the bubble opens, as in the user's picture");
await press(); await sleep(60); await sys("hang", pid, "on"); await sleep(8000); await report("while it stands still"); await see(await win("Nobi dinliyor"), 80); await sys("hang", pid, "off"); await sleep(4000); await report("it goes on"); console.log(told1());
if (await open()) { await sys("type", "{ESC}"); await sleep(1500); }

console.log("######## 4 the mascot's menu is open for 10 s: that is no standing still");
const before = told1().length, m = await win("Nobi maskotu"); await sys("move", m.rect[0] + 62, m.rect[1] + 95); await sleep(800); await sys("click", "right"); await sleep(10000);
console.log("   log says", told1().length === before ? "nothing: right" : "SOMETHING: WRONG\n" + told1()); await sys("type", "{ESC}"); await sleep(1500);

console.log("######## 5 WebView2 stands still for good, two minutes after the start");
while (Date.now() - begun < 125000) await sleep(1000);
await sys("hang", browser, "on"); await sleep(300); await press();
let fresh = 0; for (let i = 0; i < 60 && !fresh; i++) { await sleep(1000); const all = ps1("(Get-Process nobi -ErrorAction SilentlyContinue).Id").split(/\s+/).map(Number).filter(Boolean); fresh = all.find((id) => id !== pid) ?? 0; }
console.log(stamp(), "a new Nobi:", fresh); console.log(told1());
if (fresh) { again(fresh); await sleep(12000); await report("after the new start"); await press(); await sleep(3000); console.log("the bubble opens again:", await open()); await see(await win("Nobi dinliyor"), 80); }
console.log(log().split("\n").slice(-14).join("\n")); end(0);
