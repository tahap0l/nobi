// A press on the island while a window of an administrator is in front: does the click guard see it?
import { execFileSync, spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { end, exeOf, install, log, on, pid, see, sleep, start, sys, told, win, wins } from "./look.mjs";
install(process.argv[2]);
const medium = process.argv[3] !== "high";
if (medium) console.log(execFileSync("icacls", [exeOf(), "/setintegritylevel", "M"], { encoding: "utf8" }).trim());
await start({ buddy: false, inputGuard: true });
console.log("LOG at the start:\n" + log());
console.log("this script:", await sys("level", process.pid), "Nobi:", await sys("level", pid));
const hook = join(dirname(exeOf()), "nobi-hook.exe");
const ask = (id, command) => {
  const relay = spawn(hook, [], { stdio: ["pipe", "pipe", "inherit"] }); let said = "";
  relay.stdout.on("data", (d) => { said += d; }); relay.on("exit", (code) => console.log(`   relay of ${id} ended (${code}): ${said.trim() || "says nothing"}`));
  relay.stdin.end(JSON.stringify({ hook_event_name: "PermissionRequest", session_id: id, transcript_path: "", cwd: "C:\\work", permission_mode: "default", tool_name: "Bash", tool_input: { command } }));
  return relay;
};
const allow = () => on("index", `(() => { const b = [...document.querySelectorAll("button.btn-allow[data-decision=allow]")].find((b) => b.getBoundingClientRect().width > 20); if (!b) return null; const r = b.getBoundingClientRect(); return [b.textContent, r.left + r.width / 2, r.top + r.height / 2, devicePixelRatio]; })()`);
const card = () => on("index", `document.querySelector("#island")?.innerText.slice(0, 700)`);
async function round(name, front) {
  console.log(`\n######## ${name}`);
  const from = log().length;
  const relay = ask(name.split(" ")[0], "git push --force origin main"); await sleep(3500);
  const at = await allow(); console.log("   the button:", JSON.stringify(at)); if (!Array.isArray(at)) { console.log(await card()); relay.kill(); return; }
  const w = await win("Nobi"); const x = Math.round(w.rect[0] + at[1] * at[3]), y = Math.round(w.rect[1] + at[2] * at[3]);
  await front(); await sleep(700);
  const f = await sys("front"); console.log("   in front:", f, "level", await sys("level", f), f === pid ? "(Nobi)" : "");
  await sys("move", x, y); await sleep(300); await sys("press", "down"); await sleep(1800); await sys("press", "up"); await sleep(900);
  console.log("   LOG", log().slice(from).trim().split("\n").join("\n   LOG ")); console.log("   CARD", String(await card()).replace(/\n+/g, " | "));
  relay.kill(); await sleep(1500);
}
const pad = spawn("notepad.exe", [], { stdio: "ignore" }); await sleep(3000);
const clickPad = async () => { const all = await sys("list", pad.pid); const n = Array.isArray(all) && all.find((w) => w.visible && w.title); if (n) { await sys("move", n.rect[0] + 200, n.rect[1] + Math.round(n.rect[3] * 0.8)); await sys("click"); } else console.log("no notepad", JSON.stringify(all)); };
await round("A an administrator's window in front", clickPad);
await sleep(61000);
await round("B Nobi's own settings in front", async () => { await on("index", `window.__TAURI_INTERNALS__.invoke("open_settings_window", { tab: null }).catch((e) => String(e))`); await sleep(3000); const s = (await wins()).find((w) => /Ayarlar/.test(w.title) && w.visible); console.log("   settings:", told(s)); if (s) { await sys("move", s.rect[0] + s.rect[2] - 60, s.rect[1] + s.rect[3] - 30); await sys("click"); } });
end(0);
