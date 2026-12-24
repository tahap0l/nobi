// Does a program of ordinary rights hear raw mouse input while an administrator's window is in front?
import { execFileSync, spawn } from "node:child_process"; import * as fs from "node:fs";
import { end, sleep, sys } from "./look.mjs";
const csc = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
execFileSync(csc, ["/nologo", "/target:winexe", "/out:raw.exe", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll", "probe\\raw.cs"], { stdio: "inherit" });
fs.copyFileSync("raw.exe", "raw-medium.exe"); console.log(execFileSync("icacls", ["raw-medium.exe", "/setintegritylevel", "M"], { encoding: "utf8" }).trim());
const pad = spawn("notepad.exe", [], { stdio: "ignore" }); await sleep(3000);
for (const [name, exe, ...more] of [["ordinary rights", "raw-medium.exe"], ["ordinary rights, and takes the front when it is pressed", "raw-medium.exe", "takes"], ["the same rights as the window in front", "raw.exe"]]) {
  const file = `raw-${Date.now()}.txt`; const it = spawn(`.\\${exe}`, [file, ...more], { stdio: "ignore" }); await sleep(2500);
  console.log(`\n######## ${name}: level ${await sys("level", it.pid)}`);
  const all = await sys("list", pad.pid); const n = Array.isArray(all) && all.find((w) => w.visible && w.title); if (n) { await sys("move", n.rect[0] + 150, n.rect[1] + Math.round(n.rect[3] * 0.7)); await sys("click"); await sleep(500); }
  const f = await sys("front"); console.log(`in front: ${f}, notepad: ${f === pad.pid}, level ${await sys("level", f)}`);
  for (const round of [1, 2]) { await sys("move", 800, 120); await sleep(200); await sys("press", "down"); await sleep(700); await sys("press", "up"); await sleep(500); const g = await sys("front"); console.log(`press ${round}: in front then ${g === it.pid ? "the program itself" : g === pad.pid ? "notepad" : g}`); }
  try { it.kill(); } catch {} await sleep(500); try { console.log(fs.readFileSync(file, "utf8")); } catch (e) { console.log(String(e)); }
}
pad.kill(); end(0);
