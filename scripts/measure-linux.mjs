// What Nobi costs: starts a packaged Nobi on the display it is given, in a home folder of its own, and measures the
// program with all its web processes as the system counts them (/proc). Nothing here is estimated: what can't be measured
// is left out.
//
//   xvfb-run -a -s "-screen 0 1920x1080x24" dbus-run-session -- node scripts/measure-linux.mjs PROGRAM [OUT.json]
//
//   up         ms from the start until its windows are up, by its own log
//   memory     MB, each page of memory shared with another process counted by its share (PSS)
//   cpu        ms of processor time a second: the folded island with its mascot awake (calm) and once it has fallen asleep
//              three minutes later (asleep), open, with six agents at work, and with the mascot on the desktop
//   sockets    connections to anywhere but this computer
//   disk       kB in its data folder
//   grows      MB after so many more turns than at first, to see whether anything is kept for good
//
// The numbers are this computer's, and without a graphics card WebKit draws with the processor: they are to be compared
// with another version's from the same computer, and with nothing else. HOOK=… names the relay, where it isn't beside it.

import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const program = resolve(process.argv[2] ?? "");
const out = process.argv[3];
const relay = process.env.HOOK ?? join(dirname(program), "nobi-hook");
if (process.platform !== "linux" || !process.argv[2] || !fs.existsSync(program) || !fs.existsSync(relay)) {
  console.error("usage (Linux only): node scripts/measure-linux.mjs PROGRAM [OUT.json], with nobi-hook beside it or in HOOK");
  process.exit(2);
}
const SECONDS = Number(process.env.SECONDS ?? 30);
const TURNS = Number(process.env.TURNS ?? 60);
/** Three calm minutes, and every mascot is asleep. */
const ASLEEP = Number(process.env.ASLEEP ?? 200_000);
const TICK = Number(spawnSync("getconf", ["CLK_TCK"], { encoding: "utf8" }).stdout) || 100;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const read = (path) => {
  try {
    return fs.readFileSync(path, "utf8");
  } catch {
    return "";
  }
};

/** The process and all that came of it. */
function family(pid) {
  const parents = new Map();
  for (const name of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    const stat = read(`/proc/${name}/stat`);
    if (stat) parents.set(Number(name), Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]));
  }
  const all = [pid];
  for (let i = 0; i < all.length; i += 1) for (const [child, parent] of parents) if (parent === all[i]) all.push(child);
  return all;
}
const memory = (pids) => pids.reduce((sum, pid) => sum + Number(/^Pss:\s+(\d+)/m.exec(read(`/proc/${pid}/smaps_rollup`))?.[1] ?? 0), 0) / 1024;
const used = (pids) =>
  pids.reduce((sum, pid) => {
    const stat = read(`/proc/${pid}/stat`);
    if (!stat) return sum;
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return sum + ((Number(fields[11]) + Number(fields[12])) * 1000) / TICK;
  }, 0);
const threads = (pids) => pids.reduce((sum, pid) => sum + Number(/^Threads:\s+(\d+)/m.exec(read(`/proc/${pid}/status`))?.[1] ?? 0), 0);
function sockets(pids) {
  const mine = new Set(pids.flatMap((pid) => {
    try {
      return fs.readdirSync(`/proc/${pid}/fd`).map((fd) => {
        try {
          return /^socket:\[(\d+)\]/.exec(fs.readlinkSync(`/proc/${pid}/fd/${fd}`))?.[1];
        } catch {
          return undefined;
        }
      });
    } catch {
      return [];
    }
  }).filter(Boolean));
  const lines = ["tcp", "tcp6", "udp", "udp6"].flatMap((kind) => read(`/proc/net/${kind}`).split("\n").slice(1).map((line) => line.trim().split(/\s+/)));
  return lines.filter((it) => mine.has(it[9]) && !/^(0100007F|0+):|^0+01000000:|^0{8}FFFF0{4}0100007F:/.test(it[2]) ).length;
}
const size = (folder) => {
  let sum = 0;
  for (const entry of fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true, recursive: true }) : []) {
    if (entry.isFile()) sum += fs.statSync(join(entry.parentPath ?? entry.path, entry.name)).size;
  }
  return sum / 1024;
};

const round = (n, to = 1) => Math.round(n * 10 ** to) / 10 ** to;

async function start(settings, work) {
  const home = fs.mkdtempSync(join(tmpdir(), "nobi-measure-"));
  const config = join(home, ".config", "nobi");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(join(config, "settings.json"), JSON.stringify({ onboarded: true, language: "en", soundEnabled: false, updateNotify: false, ...settings }));
  fs.mkdirSync(join(home, "run"), { mode: 0o700 });
  const env = { ...process.env, HOME: home, XDG_RUNTIME_DIR: join(home, "run"), XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local", "share"), XDG_CACHE_HOME: join(home, ".cache"), GDK_BACKEND: "x11", GSETTINGS_BACKEND: "memory", NO_AT_BRIDGE: "1" };
  delete env.WAYLAND_DISPLAY;
  const from = performance.now();
  const app = spawn(program, [], { env, stdio: "ignore", detached: true });
  const data = join(home, ".local", "share", "nobi");
  const log = () => read(join(data, "nobi.log"));
  while (!log().includes("input guard") && performance.now() - from < 60_000) await sleep(20);
  const up = performance.now() - from;
  const say = (event, more = {}, session = "s-1") =>
    spawnSync(relay, [event], { env, input: JSON.stringify({ hook_event_name: event, session_id: session, cwd: home, transcript_path: "", ...more }), timeout: 20_000 });
  const cpu = async (seconds = SECONDS) => {
    const pids = family(app.pid);
    const [before, at] = [used(pids), performance.now()];
    await sleep(seconds * 1000);
    return round(((used(family(app.pid)) - before) / (performance.now() - at)) * 1000);
  };
  try {
    return await work({ up, cpu, say, env, home, data, pids: () => family(app.pid) });
  } finally {
    try {
      process.kill(-app.pid);
    } catch {
      /* it has ended */
    }
    await sleep(1000);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

/** A turn as the hooks tell of it: five calls. */
function turn(say, n, session = "s-1") {
  say("UserPromptSubmit", { prompt: `task ${n}`, prompt_id: `p${n}` }, session);
  for (let i = 0; i < 5; i += 1) {
    const call = { tool_name: "Bash", tool_input: { command: `echo ${n} ${i}` }, tool_use_id: `c${n}-${i}` };
    say("PreToolUse", call, session);
    say("PostToolUse", { ...call, tool_response: { stdout: `${n} ${i}\n`.repeat(20), stderr: "" } }, session);
  }
  say("Stop", { last_assistant_message: `Done with ${n}.` }, session);
}

const result = {};
const ups = [];
for (let i = 0; i < 3; i += 1) ups.push(await start({ buddy: false }, async ({ up }) => up));
result.up = { ms: ups.map((ms) => Math.round(ms)) };

await start({ buddy: false }, async ({ cpu, say, data, pids, env }) => {
  await sleep(20_000);
  result.calm = { memory: round(memory(pids())), processes: pids().length, threads: threads(pids()), cpu: await cpu(), sockets: sockets(pids()) };
  await sleep(ASLEEP);
  result.asleep = { memory: round(memory(pids())), cpu: await cpu() };
  const from = performance.now();
  for (let i = 0; i < 20; i += 1) say("PostToolUse", { tool_name: "Bash", tool_input: { command: "true" }, tool_use_id: `r${i}`, tool_response: {} });
  result.relay = { ms: round((performance.now() - from) / 20) };
  // Six agents at once, for as long as is measured.
  let working = true;
  const works = (async () => {
    for (let n = 0; working; n += 1) {
      turn(say, n, `a-${n % 6}`);
      await sleep(400);
    }
  })();
  await sleep(4_000);
  result.sixAgents = { cpu: await cpu(), memory: round(memory(pids())) };
  working = false;
  await works;
  spawnSync(program, ["toggle"], { env, timeout: 5_000 });
  await sleep(4_000);
  result.open = { cpu: await cpu(), memory: round(memory(pids())) };
  spawnSync(program, ["toggle"], { env, timeout: 5_000 });
  await sleep(5_000);
  const before = memory(pids());
  for (let n = 0; n < TURNS; n += 1) turn(say, 1000 + n);
  await sleep(8_000);
  const after = memory(pids());
  for (let n = 0; n < TURNS; n += 1) turn(say, 2000 + n);
  await sleep(8_000);
  result.grows = { turns: TURNS, first: round(after - before), then: round(memory(pids()) - after) };
  await sleep(ASLEEP);
  result.afterwards = { cpu: await cpu(), memory: round(memory(pids())), sockets: sockets(pids()) };
  result.disk = { kB: Math.round(size(data)) };
});

for (const motion of ["near", "far"]) {
  await start({ buddy: true, buddyRoam: motion, buddyMotion: "on" }, async ({ cpu, pids }) => {
    await sleep(6_000);
    const awake = await cpu(60);
    await sleep(ASLEEP - 60_000);
    result[`mascot:${motion}`] = { awake, asleep: await cpu(), memory: round(memory(pids())) };
  });
}

console.log(JSON.stringify(result, null, 2));
if (out) fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
