// What probe/moves.mjs needs of the computer, on Windows: look.mjs and win.ps1 for the app and its pages, stage.ps1 for the rest.
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import * as look from "./look.mjs";

export const { sleep, on, said, install, log, stalls } = look;
export const system = "windows";
let hands = null, eyes = null;
/** Windows to sit on, a hand for the mouse, and what the system says: one process, asked one thing after the other. */
function stage() {
  const p = spawn("powershell", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", "probe/stage.ps1"], { stdio: ["pipe", "pipe", "inherit"] });
  const waits = []; let last = Promise.resolve();
  createInterface({ input: p.stdout }).on("line", (l) => { l = l.replace(/^\uFEFF/, ""); let v; try { v = JSON.parse(l); } catch { v = l; } waits.shift()?.(v); });
  p.on("exit", (code) => { for (const w of waits.splice(0)) w(`the stage ended (${code})`); });
  const ask = (...words) => { const next = last.then(() => new Promise((done) => { waits.push(done); p.stdin.write(words.join(" ") + "\n"); })); last = next.catch(() => {}); return next; };
  return { ask, end: () => p.kill() };
}
/** Begun once the scale of the screen is what it is to be. */
export function ready() { hands ??= stage(); eyes ??= stage(); }
export async function start(settings) {
  await stop(); ready();
  await look.start({ language: "en", ...settings });
}
/** "Animation effects", and "Show window contents while dragging": what they are now. */
export async function switches(animations, contents, before) {
  ready(); const was = await hands.ask("facts"); before?.([was.animationEffects, was.windowsShownWhileDragged]); await hands.ask("animations", animations); await hands.ask("contents", contents); const f = await hands.ask("facts");
  return [f.animationEffects, f.windowsShownWhileDragged];
}
/** From its next start on Nobi has the rights of an ordinary program, and this script those of an administrator. WebView2 was refused its folder, in which an administrator's had been at work: it gets one of its own. */
export function humble() { process.env.WEBVIEW2_USER_DATA_FOLDER = join(process.env.TEMP, `nobi-humble-${Date.now()}`); return execFileSync("icacls", [look.exeOf(), "/setintegritylevel", "M"], { encoding: "utf8" }).trim().split("\n")[0]; }
/** 8192 ordinary, 12288 an administrator's: Nobi's, and those of the window in front. */
export const levels = async () => [await look.sys("level", look.pid), await look.sys("level", await look.sys("front"))];
export async function stop() {
  if (!look.pid) return;
  try { execFileSync("taskkill", ["/PID", String(look.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
  await sleep(2500);
}
export const hand = (...words) => hands.ask(...words);
export const at = (id) => eyes.ask("at", id);
export const track = (ms) => eyes.ask("track", ms);
const TITLES = { mascot: /^Nobi (mascot|maskotu)/, bubble: /^Nobi (listens|dinliyor)/, island: /^Nobi$/ };
export async function window(which) {
  const w = (await look.wins()).find((w) => TITLES[which].test(w.title));
  return w && { x: w.rect[0], y: w.rect[1], w: w.rect[2], h: w.rect[3], visible: !!w.visible, front: !!w.front, ex: w.ex };
}
/** A hook event through the real relay; for a request that waits, what ends the waiting. */
export function hook(event, json) {
  const exe = join(process.env.LOCALAPPDATA, "Nobi", "bin", "nobi-hook.exe");
  if (!fs.existsSync(exe)) { console.log(`   (no relay at ${exe})`); return () => {}; }
  const p = spawn(exe, [event], { stdio: ["pipe", "ignore", "ignore"] });
  p.on("error", (e) => console.log(`   (the relay: ${e.message})`)); p.stdin.on("error", () => {});
  p.stdin.end(JSON.stringify({ hook_event_name: event, ...json }));
  return () => p.kill();
}
/** Something plays, and says so to the system: the page of the helpers, in Edge. */
export function song() {
  const edge = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].find((f) => fs.existsSync(f));
  if (!edge || !fs.existsSync("probe/song.html")) return null;
  const p = spawn(edge, ["--no-first-run", "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${process.env.TEMP}\\edge-moves`, "--window-size=420,300", "--window-position=0,380", `file:///${resolve("probe/song.html").replaceAll("\\", "/")}`], { stdio: "ignore", detached: true });
  return () => { try { execFileSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} };
}
export async function scale(steps) { return look.sys("scale", steps); }
export async function end(code) { await stop(); hands?.end(); eyes?.end(); look.end(code); }
