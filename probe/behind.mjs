// Does Nobi hang when WebView2's own process does? Stops that one for some seconds and opens the bubble meanwhile.
import { execFileSync } from "node:child_process";
import { end, install, log, on, onStall, pid, see, sleep, start, sys, told, win, wins } from "./look.mjs";
install(process.argv[2]); await start({ buddyRoam: "still" });
onStall((line) => { const ms = Number(/(\d+) ms/.exec(line)?.[1] ?? 0); if (ms > 400) console.log("   ", new Date().toISOString().slice(17, 23), line); });
const list = () => JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json"], { encoding: "utf8" }));
const all = [list()].flat(); const browser = all.find((p) => p.ParentProcessId === pid)?.ProcessId;
const kind = (p) => /--type=(\S+)/.exec(p.CommandLine ?? "")?.[1] ?? "browser";
console.log("screen processes:", all.map((p) => `${p.ProcessId}<${p.ParentProcessId} ${kind(p)}${/utility-sub-type=(\S+)/.exec(p.CommandLine ?? "")?.[1] ?? ""}`).join(", "), "browser:", browser);
const m = await win("Nobi maskotu"); const at = [m.rect[0] + 62, m.rect[1] + 95];
const report = async (name) => { console.log(`== ${name}`); for (const w of await wins()) if (w.visible && w.title && !/siw$/.test(w.title)) console.log(told(w)); console.log("ghosts:", JSON.stringify(await sys("ghosts"))); };
await sys("move", ...at); await sleep(3000); await sys("click"); await sleep(3000); await sys("type", "{ESC}"); await sleep(1500);
const gpu = all.find((p) => kind(p) === "gpu-process")?.ProcessId, audio = all.find((p) => /audio/.test(p.CommandLine ?? ""))?.ProcessId;
for (const [name, target] of [["the browser process", browser], ["the GPU process", gpu], ["the audio process", audio]]) {
  if (!target) { console.log(`== no ${name}`); continue; }
  console.log(`\n######## ${name} stands still`);
  await sys("hang", target, "on"); await sleep(300);
  await sys("move", ...at); await sleep(400); await sys("click"); await sleep(1500); await report("1.5 s after the click");
  await sleep(6000); await report("7.5 s after the click"); await see(await win("Nobi dinliyor"), 80);
  await sys("hang", target, "off"); await sleep(3500); await report("it goes on");
  if ((await win("Nobi dinliyor"))?.visible) { await sys("type", "{ESC}"); await sleep(1500); }
}
console.log(log()); end(0);
