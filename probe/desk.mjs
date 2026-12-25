// "Show desktop" and the folder dialog on a real Mac.   node probe/desk.mjs
import { execFileSync, spawn } from "node:child_process";
import { ask, end, install, log, on, see, sleep, start, wins } from "./look-mac.mjs";
const wrong = []; const say = (what, ok, more = "") => { if (!ok) wrong.push(what); console.log(`${ok ? "ok   " : "WRONG"} ${what}${more ? `: ${more}` : ""}`); };
const floats = spawn("probe/floats", [], { stdio: "inherit" });
install(); await start({ language: "en", buddy: true, buddyRoam: "off", islandIdle: "time", tone: "night", islandHidden: ["system"], quietFullscreen: false });
const [W, H] = await ask("screen"); console.log("screen", W, H);
const mine = async () => (await wins()).map((w) => `${w.title}@${w.layer} ${w.rect.map(Math.round)}`);
const every = async () => (await ask("everything")).filter((w) => /nobi|floats|Finder|panel/i.test(w));
const shows = () => { try { execFileSync("open", ["-a", "Mission Control", "--args", "1"]); } catch (e) { console.log("Mission Control:", e.message.split("\n")[0]); } };
const before = await mine(); console.log("before:", before, await every()); await see("the screen", [0, 0, W, H], 110);
shows(); await sleep(2500); const during = await mine(); console.log("the desktop shows:", during, await every()); await see("the desktop", [0, 0, W, H], 110);
say("nothing of Nobi's has moved", String(during) === String(before));
shows(); await sleep(2500); say("nor after it", String(await mine()) === String(before), String(await mine()));

console.log("\n== the folder dialog");
const front = async () => execFileSync("osascript", ["-e", 'tell application "System Events" to get name of first process whose frontmost is true'], { encoding: "utf8" }).trim();
execFileSync("open", ["-a", "TextEdit"]); await sleep(4000); let was = "?"; try { was = await front(); } catch (e) { console.log("front:", e.message.split("\n")[0]); }
await on("index", `void window.__TAURI_INTERNALS__.invoke("launch_pick_folder", { start: "/Users" }).then((v) => { window.picked = [v]; }, (e) => { window.picked = String(e); }); 1`);
await sleep(6000); const open = await mine(); console.log("  windows:", open, await every()); await see("the dialog", [0, 0, W, H], 110);
const dialog = (await wins()).filter((w) => w.rect[2] > 400 && w.rect[3] > 250 && w.layer >= 8); say("it is a window of its own, above what floats", dialog.length === 1, JSON.stringify(dialog));
let during2 = "?"; try { during2 = await front(); } catch {} console.log("  in front:", was, "→", during2);
await ask("keys", "1B"); await sleep(2500); let after = "?"; try { after = await front(); } catch {}
say("Escape closes it, and nothing was chosen", JSON.stringify(await on("index", "JSON.stringify(window.picked)")).includes("null"), JSON.stringify(await on("index", "JSON.stringify(window.picked)")));
say("the program that was in front is so again", was === after, `${was} → ${during2} → ${after}`);
say("and only what was there is left", (await wins()).length === before.length, String(await mine()));

console.log("\n== the title bar of the settings");
await on("index", `void window.__TAURI_INTERNALS__.invoke("open_settings_window", { tab: null }); 1`); await sleep(6000);
const set = (await wins()).sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3])[0]; console.log("  settings:", JSON.stringify(set)); if (set) await see("its upper edge", [set.rect[0], set.rect[1], set.rect[2], 90], 110);
if (/panic/.test(log())) say("no panic", false);
floats.kill(); console.log(wrong.length ? `\n${wrong.length} WRONG:\n${wrong.join("\n")}` : "\nall ok"); end(wrong.length ? 1 : 0);
