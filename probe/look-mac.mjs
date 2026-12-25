// look.mjs for macOS, with the words of the rehearsal's (island.mjs `rehearses`). The pages are asked through the door that ask.py builds in.
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
export const rehearses = true, mac = true;
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const DIR = join(homedir(), "Library", "Application Support", "Nobi"), BIN = "target/release";
export const LOG = join(DIR, "nobi.log");
export const log = () => { try { return fs.readFileSync(LOG, "utf8"); } catch { return ""; } };
export const said = [], stalls = [], frames = [];
export const settings = () => JSON.parse(fs.readFileSync(join(DIR, "settings.json"), "utf8"));
const hand = spawn("probe/hand", [], { stdio: ["pipe", "pipe", "inherit"] }), waits = [];
createInterface({ input: hand.stdout }).on("line", (l) => waits.shift()?.(JSON.parse(l)));
export const ask = (...words) => new Promise((done) => { waits.push(done); hand.stdin.write(words.join(" ") + "\n"); });
export const sys = async (...words) => words[0] === "scale" ? true : words[0] === "move" ? ask("move", words[1], words[2]) : ask(...words);
export const extra = async (...words) => {
  if (words[0] !== "animations") return ask(...words);
  try { execFileSync("defaults", ["write", "com.apple.universalaccess", "reduceMotion", "-bool", words[1] ? "false" : "true"]); } catch (e) { console.log("reduceMotion:", e.message.split("\n")[0]); }
  await sleep(500); return (await ask("less")) ? "off" : "on";
};
export function install() { fs.mkdirSync(DIR, { recursive: true }); }
export let pid = 0; let app = null;
export async function start(more) {
  if (app) { app.kill("SIGKILL"); await sleep(1500); }
  fs.rmSync(LOG, { force: true }); fs.writeFileSync(join(DIR, "settings.json"), JSON.stringify({ onboarded: true, soundEnabled: false, tone: "day", ...more }));
  app = spawn(`${BIN}/nobi`, [], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, NOBI_BUSY: "1" } }); pid = app.pid;
  createInterface({ input: app.stderr }).on("line", (line) => { if (/panick|error/i.test(line)) console.log("STDERR", line); stalls.push([Date.now(), line]); });
  app.on("exit", (code, signal) => { if (signal !== "SIGKILL") console.log(`!! Nobi ended (${code} ${signal})`); });
  for (let i = 0; i < 60 && !log().includes("started"); i++) await sleep(500);
  await sleep(6000);
}
export const on = (name, js) => new Promise((done) => {
  const s = net.connect(9333, "127.0.0.1"); let got = ""; const late = setTimeout(() => { s.destroy(); done("NO ANSWER in 8 s"); }, 8000);
  s.on("connect", () => s.write(JSON.stringify({ label: name === "index" ? "island" : name, js }) + "\n")); s.on("data", (d) => { got += d; });
  s.on("error", (e) => { clearTimeout(late); done(`no door: ${e.message}`); }); s.on("end", () => { clearTimeout(late); try { done(JSON.parse(got)); } catch { done(got); } });
});
export const attach = async () => ["index"];
export const wins = () => ask("list", pid);
export const win = async (title) => { const all = await wins(); return all.find((w) => w.title === title) ?? all.filter((w) => !w.title).sort((a, b) => b.rect[2] - a.rect[2])[0]; };
export const told = (w) => JSON.stringify(w);
export function watch() {}
export function hook(event, body) { const p = spawn(`${BIN}/nobi-hook`, [event], { stdio: ["pipe", "ignore", "ignore"] }); p.on("error", (e) => console.log("hook:", e.message)); p.stdin.end(JSON.stringify({ ...body, cwd: homedir() })); return p; }
export const program = "under";
export const under = () => spawn("probe/under", [], { stdio: "inherit" });
export async function see(what, [x, y, w, h], cols = 120) {
  try { execFileSync("screencapture", ["-x", "-R", [x, y, w, h].join(","), "/tmp/see.png"]); } catch (e) { return console.log("screencapture:", e.message.split("\n")[0]); }
  const rows = await ask("see", "/tmp/see.png", cols, Math.round(cols * h / w / 2)); console.log(`      ${what}`); for (const r of [rows].flat()) console.log("   |" + r + "|");
}
export function end(code) { app?.kill("SIGKILL"); hand.kill(); process.exit(code); }
