// Drives an installed Nobi on a real Windows and prints what there is to see.
import { spawn, execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const { LOCALAPPDATA, APPDATA, TEMP } = process.env;
export const LOG = join(LOCALAPPDATA, "Nobi", "nobi.log");
export const log = () => { try { return fs.readFileSync(LOG, "utf8"); } catch { return ""; } };

// ── The system ──
const ps = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "probe/win.ps1"], { stdio: ["pipe", "pipe", "inherit"] });
const waits = [];
createInterface({ input: ps.stdout }).on("line", (line) => { let v; try { v = JSON.parse(line); } catch { v = line; } waits.shift()?.(v); });
export const sys = (...words) => new Promise((done) => { waits.push(done); ps.stdin.write(words.join(" ") + "\n"); });

// ── The pages ──
let port = 9222;
const pages = new Map();
export const said = [];
export async function attach() {
  const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => []);
  for (const t of list) {
    if (t.type !== "page" || pages.has(t.id)) continue;
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }).catch(() => {});
    let n = 0; const open = new Map(); const name = t.url.replace(/.*\//, "").replace(/\?.*/, "") || "index";
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) return open.get(m.id)?.(m);
      if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; said.push(`${name}: THROWN ${d.exception?.description ?? d.text}`); console.log(said.at(-1).slice(0, 900)); }
      if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) { said.push(`${name}: ${m.params.type} ${m.params.args.map((a) => a.value ?? a.description).join(" ")}`); console.log(said.at(-1).slice(0, 900)); }
    };
    ws.onclose = () => pages.delete(t.id);
    const send = (method, params = {}) => new Promise((done) => { const id = ++n; open.set(id, done); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => done({ late: true }), 8000); });
    pages.set(t.id, { name, url: t.url, send });
    await send("Runtime.enable");
  }
  return [...pages.values()].map((p) => p.name);
}
export async function on(name, js) {
  await attach();
  const page = [...pages.values()].find((p) => p.name.startsWith(name));
  if (!page) return `no page ${name}`;
  const r = await page.send("Runtime.evaluate", { expression: js, returnByValue: true, awaitPromise: true });
  return r.late ? "NO ANSWER in 8 s" : r.result?.exceptionDetails ? `threw ${r.result.exceptionDetails.exception?.description}` : r.result?.result?.value;
}

// ── Nobi ──
export const stalls = [];
let heardStall = null;
export const onStall = (then) => { heardStall = then; };
export let pid = 0;
let exe = "";
export function install(setup) {
  execFileSync(setup, ["/S"], { stdio: "inherit" });
  const find = ["Nobi", "Programs\\Nobi"].map((d) => join(LOCALAPPDATA, d, "nobi.exe")).find((f) => fs.existsSync(f));
  if (!find) throw new Error("nobi.exe isn't there after the setup");
  exe = find;
  if (process.env.NOBI_EXE) fs.copyFileSync(process.env.NOBI_EXE, exe);
  for (const root of ["HKLM", "HKCU"]) execFileSync("reg", ["add", `${root}\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments`, "/v", "nobi.exe", "/t", "REG_SZ", "/d", `--remote-debugging-port=${port} --remote-allow-origins=*`, "/f"], { stdio: "ignore" });
}
/** As one press of "Update" does it: 4.5.0 is there and has run, and the new setup starts the app by itself. */
export async function update(old, setup, settings) {
  install(old);
  await start(settings);
  execFileSync("taskkill", ["/F", "/IM", "nobi.exe", "/T"], { stdio: "ignore" });
  await sleep(1500);
  fs.rmSync(LOG, { force: true });
  spawn(setup, ["/P", "/R", "/UPDATE"], { stdio: "inherit" });
  for (let i = 0; i < 120 && !log().includes("input guard") && !log().includes("4.6.0 started"); i++) await sleep(500);
  await sleep(4000);
  pid = Number(execFileSync("powershell", ["-NoProfile", "-Command", "(Get-Process nobi | Select-Object -First 1).Id"], { encoding: "utf8" }).trim());
  console.log("after the update:", pid, log().split("\n")[0]);
}
export async function start(settings) {
  const dir = join(APPDATA, "Nobi");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(join(dir, "settings.json"), JSON.stringify({ onboarded: true, language: "tr", soundEnabled: false, buddy: true, ...settings }));
  const app = spawn(exe, [], { stdio: ["ignore", "ignore", "pipe"], detached: true, env: { ...process.env, NOBI_BUSY: "1" } });
  createInterface({ input: app.stderr }).on("line", (line) => { if (/panick|error/i.test(line)) console.log("STDERR", line); stalls.push([Date.now(), line]) && heardStall?.(line); });
  pid = app.pid;
  app.on("exit", (code) => console.log(`${new Date().toISOString().slice(11, 23)} !! Nobi ended (${code})`));
  for (let i = 0; i < 60 && !log().includes("input guard"); i++) await sleep(500);
  await sleep(6000);
}
export const wins = async () => { const all = await sys("list", pid); return Array.isArray(all) ? all : (console.log("list:", all), []); };
export const win = async (title) => (await wins()).find((w) => w.title.startsWith(title));
export const told = (w) => w ? `${w.title} [${w.class}] visible=${w.visible} hung=${w.hung} front=${w.front} cloaked=${w.cloaked} kids=${w.kids} style=${w.style} ex=${w.ex} rect=${w.rect} client=${w.client}` : "no such window";
export async function see(w, cols = 98) {
  if (!w) return;
  const [x, y, wide, high] = w.rect;
  const rows = Math.max(4, Math.round((cols * high) / wide / 2));
  for (const line of await sys("see", x, y, wide, high, cols, rows)) console.log("   |" + line + "|");
}
export async function look(title, name = title) { const w = await win(title); console.log(`${name}: ${told(w)}`); if (w?.visible) await see(w); return w; }
/** Looks at all windows ten times a second and tells of every change, above all of a frame that shows. */
const last = new Map();
export const frames = [];
export function watch() {
  setInterval(async () => {
    if (waits.length > 2) return;
    for (const w of await wins()) {
      if (!w.title || /IME|siw$/.test(w.title) || w.title.includes("Ayarlar")) continue;
      const framed = w.visible && w.client[1] !== 0;
      const is = `visible=${w.visible} hung=${w.hung} front=${w.front} kids=${w.kids} style=${w.style} ex=${w.ex} size=${w.rect.slice(2)} client=${w.client}`;
      if (last.get(w.title) !== is && (w.title.includes("dinliyor") || w.hung || framed)) console.log(`   · ${new Date().toISOString().slice(17, 23)} ${w.title}: ${is}${framed ? "   <<<<< FRAME" : ""}`);
      last.set(w.title, is);
      if (framed && frames.push(w) < 4) await see(w, 60);
    }
  }, 100);
}
export const exeOf = () => exe;
export const again = (id) => { pid = id; };
export function end(code) { ps.kill(); process.exit(code); }
