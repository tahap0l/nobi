import { spawn } from "node:child_process";
import { attach, end, install, log, look, on, pid, said, sleep, start, sys, told, win, wins } from "./look.mjs";

const step = (text) => console.log(`\n===== ${text}`);
install(process.argv[2]);
console.log("screen", await sys("screen"));
await start({});
step("started"); console.log(await attach()); for (const w of await wins()) if (w.title) console.log(told(w));
const BUBBLE = "Nobi dinliyor";
const mascot = async () => (await wins()).find((w) => w.visible && w.rect[2] < 400 && w.rect[3] > 90 && !w.title.startsWith(BUBBLE) && /mask|mascot|Nobi/i.test(w.title) && w.rect[3] > w.rect[2]);
const state = () => on("talk", `JSON.stringify({up: !!document.querySelector("#root.up"), root: document.getElementById("root").className, body: getComputedStyle(document.body).backgroundColor, html: getComputedStyle(document.documentElement).backgroundColor, size: [innerWidth, innerHeight], bubble: (b => b && [b.x, b.y, b.width, b.height].map(Math.round))(document.querySelector(".bubble")?.getBoundingClientRect()), hidden: document.hidden, text: document.body.innerText.slice(0, 200)})`);
async function bubble(name) {
  step(name);
  const w = await look(BUBBLE);
  console.log("page:", await state());
  return w;
}
const m = await mascot(); console.log("mascot", told(m)); await look(m?.title ?? "", "mascot");
const centre = (w) => [w.rect[0] + Math.round(w.rect[2] / 2), w.rect[1] + Math.round(w.rect[3] * 0.6)];
const click = async () => { const w = await mascot(); await sys("move", ...centre(w)); await sleep(1500); await sys("click"); await sleep(3500); };
await click(); await bubble("a click on the mascot: the bubble, for the first time");
await sys("type", "5 dk sayaç"); await sleep(800); await bubble("something typed");
await sys("type", "{ESC}"); await sleep(400); await sys("type", "{ESC}"); await sleep(1500); await bubble("escaped");
step("something plays"); const player = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "probe/play.ps1"], { stdio: "inherit" }); await sleep(20000);
await click(); await bubble("the bubble while it plays");
await sys("type", "ne çalıyor{ENTER}"); await sleep(3000); await bubble("what plays");
await sys("move", 20, 700); await sys("click"); await sleep(1500); await bubble("clicked elsewhere");
await sys("type", "{ESC}"); await sleep(800); await click(); await sleep(500); await bubble("once more by the mascot");
step("windows at the end"); for (const w of await wins()) if (w.title) console.log(told(w));
step("log"); console.log(log()); step("said by the pages"); console.log(said.join("\n").slice(0, 6000) || "nothing");
player.kill(); end(0);
