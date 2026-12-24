// The system card, small and large (src/ui/cards/system*.ts): who takes how much of the computer, what
// slows it down, and having a program end. And what the pill and the row under the sessions say of a
// battery or a disk that runs out (src/core/low.ts).

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fire } from "./fake-dom.mjs";

globalThis.window ??= globalThis;
mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000_000 });
const { Bridge } = await import("../src/core/bridge.ts");
const { Left, Programs } = await import("../src/core/machine.ts");
const { Lows } = await import("../src/core/low.ts");
const { State } = await import("../src/core/state.ts");
const { buildSystem } = await import("../src/ui/cards/system.ts");
const { lasts, memory, room, speed } = await import("../src/ui/cards/system-parts.ts");
const { colon, setLang, setPlatform } = await import("../src/i18n/core.ts");
await setLang("en");

const GB = 1024 ** 3;
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
const press = (el) => fire(el, "click");
const program = (id, name, cpu, more = {}) => ({ id, name, busiest: "", cpu, memory: GB / 2, show: true, quit: true, ...more });

let load, left, stats, asked, ends, shown;
beforeEach(() => {
  setPlatform("windows");
  mock.timers.tick(60_000);
  load = { seconds: 8, cores: 12, cpu: 30, memory: 16 * GB, programs: [program(1, "Chrome", 9, { memory: 3.1 * GB }), program(2, "Code", 7, { busiest: "rust-analyzer", quit: false }), program(3, "vite", 4), program(4, "Slack", 3)], agents: [], system: 3, short: false, hot: false, saving: false };
  left = { disks: [{ name: "", free: 84 * GB, total: 512 * GB }], fullIn: null, battery: { level: 62, plugged: false, minutes: 185 }, network: { name: "Ev 5G", wifi: true, online: true, down: 2_100_000, up: 96_000, air: "Ev 5G" } };
  stats = { cpu: 31, cores: 12, cpuName: "Ryzen", memUsed: 8 * GB, memTotal: 16 * GB, gpu: 12 };
  asked = [];
  ends = "gone";
  shown = [];
  Object.assign(Bridge, {
    programs: async () => load,
    machine: async () => left,
    islandStats: async () => stats,
    controls: async () => null,
    programShow: async (id) => (shown.push(id), true),
    programQuit: async (id) => (asked.push(id), ends),
  });
  Left.forget();
  Programs.forget();
  Programs.shown = null;
  State.sessions = [];
});

/** The card, drawn as the row under the sessions does it (dock.ts). */
async function open(card = buildSystem((id) => shown.push(id))) {
  const look = async () => {
    mock.timers.tick(2_100);
    card.want();
    await settle();
    card.draw(true);
  };
  await look();
  await look();
  return { ...card, look, rows: () => card.el.byClass("sys-agent").map(words) };
}
const large = async () => open((await open()).large());
const keys = (row) => row.byClass("sys-key").filter((key) => !key.hidden);
const rowOf = (card, name) => card.el.byClass("sys-program").find((row) => words(row).includes(name));

test("the three that take most stand beside the bars, agents and programs among each other", async () => {
  State.sessions = [{ id: "s1", name: "nobi", state: "working", accent: "", lastEventAt: Date.now() }];
  load.agents = [{ id: "s1", cpu: 21, memory: 1.4 * GB, busiest: "vitest" }, { id: "gone", cpu: 90, memory: GB, busiest: "" }];
  load.agents[1].cpu = 5;
  const card = await open();
  assert.deepEqual(card.rows().map((row) => row.replace(/ (Show|Quit)/g, "").replace(/ShowQuit$/, "")), ["nobivitest21%1.4 GB", "CChrome9%3.1 GB", "CCoderust-analyzer7%512 MB"]);
  press(card.el.byClass("sys-agent")[0]);
  assert.deepEqual(shown, ["s1"], "a press on an agent opens its session");
  assert.equal(card.el.byClass("sys-why")[0].hidden, true, "nothing slows it down: nothing is said");
  assert.deepEqual(card.el.byClass("sys-value").map(words), ["31%", "50%", "12%"]);
});

test("what slows it down takes a row's place", async () => {
  load.programs[0].cpu = 58;
  const card = await open();
  assert.equal(words(card.el.byClass("sys-why")[0]), "Chrome keeps the processor busy: 58%");
  assert.equal(card.rows().length, 2);
  load = { ...load, seconds: 1 };
  await card.look();
  assert.equal(card.el.byClass("sys-why")[0].hidden, true, "after a second nobody can say so yet");
  assert.equal(card.rows().length, 3);
  load = { ...load, seconds: 9, short: true };
  await card.look();
  assert.equal(words(card.el.byClass("sys-why")[0]), "Memory is short: mostly Chrome", "how much stands right below it");
});

test("a first look says nothing yet: the numbers of before stay", async () => {
  const card = await open();
  load = { ...load, seconds: 0, programs: load.programs.map((p) => ({ ...p, cpu: 0 })) };
  await card.look();
  assert.match(card.rows()[0], /9%/);
});

test("where nobody can read the graphics, the battery has their place", async () => {
  stats.gpu = null;
  let card = await open();
  assert.deepEqual(card.el.byClass("sys-name").map(words), ["CPU", "RAM", "Battery"]);
  assert.equal(card.el.byClass("sys-battery")[0].title, "3 hr 5 min left");
  left = { ...left, battery: null };
  Left.forget();
  card = await open();
  assert.deepEqual(card.el.byClass("sys-name").map(words), ["CPU", "RAM", "GPU"]);
  assert.equal(words(card.el.byClass("sys-gpu")[0]), "GPU—");
});

test("a program ends only after a question, and says what came of it", async () => {
  const card = await open();
  const row = rowOf(card, "Chrome");
  assert.deepEqual(keys(row).map((key) => key.getAttribute("title")), ["Show: Chrome", "Quit: Chrome"]);
  press(keys(row)[0]);
  assert.deepEqual(shown, [1]);
  press(keys(row)[1]);
  assert.deepEqual([words(row), asked], ["Quit Chrome?QuitCancel", []], "asked first");
  press(keys(row)[1]);
  assert.match(words(row), /^CChrome/, "thought better of it");
  press(keys(row)[1]);
  press(keys(row)[0]);
  assert.equal(words(row), "Quitting Chrome…");
  await settle();
  assert.deepEqual([words(row), asked], ["Chrome has quit", [1]]);
  // It is gone from the list, and what came of it can still be read there.
  load = { ...load, programs: load.programs.slice(1) };
  await card.look();
  assert.equal(words(card.el.byClass("sys-agent")[0]), "Chrome has quit");
  mock.timers.tick(5_000);
  await card.look();
  assert.ok(card.rows().every((text) => !text.includes("Chrome")));
});

test("one that asks something itself, one that goes on in the background, one that can't be asked", async () => {
  for (const [end, says] of [["asks", "Chrome is still open. It may have a question for you."], ["stays", "Its window closed, and Chrome runs on in the background"], ["no", "Chrome couldn't be closed"], [null, "Chrome couldn't be closed"]]) {
    ends = end;
    const card = await open();
    const row = rowOf(card, "Chrome");
    press(keys(row)[1]);
    press(keys(row)[0]);
    await settle();
    assert.equal(words(row), says);
    mock.timers.tick(5_000);
    await card.look();
    assert.match(card.rows()[0], /^CChrome9%/, "then the row is as it was");
  }
});

test("Escape takes the question back, and is nobody else's business", async () => {
  const card = await open();
  const row = rowOf(card, "Chrome");
  press(keys(row)[1]);
  let stopped = 0;
  const escape = { key: "Escape", stopPropagation: () => stopped++ };
  fire(row, "keydown", escape);
  assert.match(words(row), /^CChrome/);
  fire(row, "keydown", escape);
  assert.equal(stopped, 1, "without a question it is the island's");
});

test("what can't be done about a program has no key", async () => {
  load.programs = [program(1, "Slack", 9, { show: false, quit: false }), program(2, "Code", 8, { quit: false })];
  const card = await open();
  assert.deepEqual([keys(rowOf(card, "Slack")).length, keys(rowOf(card, "Code")).map(words)], [0, ["Show"]]);
  assert.ok(rowOf(card, "Slack").classList.contains("plain") && !rowOf(card, "Code").classList.contains("plain"));
});

test("nothing changes places under a hand", async () => {
  const card = await open();
  const names = () => card.el.byClass("sys-who").map(words);
  assert.deepEqual(names(), ["Chrome", "Code", "vite"]);
  fire(card.el.byClass("sys-agents")[0], "pointerenter");
  load = { ...load, programs: [program(9, "Blender", 40), program(3, "vite", 20), ...load.programs.slice(0, 2)] };
  await card.look();
  assert.deepEqual(names(), ["Chrome", "Code", "vite"]);
  assert.match(card.rows()[2], /20%/, "the numbers go on");
  fire(card.el.byClass("sys-agents")[0], "pointerleave");
  await card.look();
  assert.deepEqual(names(), ["Blender", "vite", "Chrome"]);
});

test("large: the sentence, six rows, and what the computer has left", async () => {
  load.programs.push(...[5, 6, 7].map((id) => program(id, `p${id}`, 2)));
  const card = await large();
  assert.deepEqual([words(card.el.byClass("sys-why")[0]), words(card.el.byClass("sys-also")[0])], ["Nothing slows it down just now", "Over the last half minute"]);
  assert.equal(card.rows().length, 6);
  assert.deepEqual(card.el.byClass("sys-tile").map(words), ["Disk84 GB freeof 512 GB", "Battery62%3 hr 5 min left", "Wi-FiEv 5G↓ 2.1 MB/s ↑ 96 kB/s"]);
  Object.assign(load, { short: true, hot: true });
  await card.look();
  assert.deepEqual([words(card.el.byClass("sys-why")[0]), words(card.el.byClass("sys-also")[0])], ["Memory is short. Most of it: Chrome, 3.1 GB", "It is hot and slowed itself down"]);
});

test("large: a full disk, a cable, no internet, no network", async () => {
  left = { ...left, disks: [{ name: "", free: 3 * GB, total: 512 * GB }, { name: "Veri (D:)", free: 1.5 * 1024 * GB, total: 2 * 1024 * GB }], fullIn: 1, battery: null, network: { name: "Ağ 2", wifi: false, online: false, down: null, up: null, air: null } };
  let card = await large();
  const tiles = () => card.el.byClass("sys-tile").map((tile) => `${words(tile)}${tile.classList.contains("hot") ? " !" : ""}`);
  assert.deepEqual(tiles(), ["Disk3 GB freeFull in 1 day !", "Veri (D:)1.5 TB freeof 2 TB", "CableNo internetAğ 2 !"]);
  assert.equal(words(card.el.byClass("sys-also")[0]), "", "a full disk is no news of the last half minute");
  left = { ...left, network: null };
  Left.forget();
  card = await large();
  assert.equal(tiles().at(-1), "NetworkNot connected !");
});

test("amounts and colons as each language writes them", async () => {
  const says = {};
  for (const lang of ["fr", "ru", "tr", "ja"]) {
    await setLang(lang);
    says[lang] = [memory(3.14 * GB), speed(2_140_000), `Nobi${colon()}2`];
  }
  await setLang("en");
  assert.match(says.fr.join(" "), /^3,1[\u00a0\u202f]Go 2,1[\u00a0\u202f]Mo\/s Nobi\u00a0: 2$/);
  assert.match(says.ru.join(" "), /^3,1\u00a0ГБ 2,1\u00a0МБ\/\S+ Nobi: 2$/);
  assert.deepEqual([says.tr[0], says.ja[2]], ["3,1\u00a0GB", "Nobi：2"]);
});

test("amounts as this system's own windows say them", () => {
  assert.deepEqual([memory(3.14 * GB), memory(0.42 * GB), memory(31.9 * GB)], ["3.1\u00a0GB", "430\u00a0MB", "32\u00a0GB"]);
  assert.deepEqual([room(84 * GB), room(500e6)], ["84\u00a0GB", "477\u00a0MB"]);
  assert.deepEqual([999, 1000, 1009].map((mb) => memory(mb * 1024 ** 2)), ["999\u00a0MB", "1.0\u00a0GB", "1.0\u00a0GB"], "not 1,009 MB");
  assert.equal(room(1009 * 1024 ** 2), "1\u00a0GB");
  setPlatform("macos");
  assert.deepEqual([room(84e9), room(1.2e12), room(3.1e9)], ["84\u00a0GB", "1.2\u00a0TB", "3.1\u00a0GB"]);
  assert.deepEqual([speed(2_140_000), speed(96_400), speed(0)], ["2.1\u00a0MB/s", "96\u00a0kB/s", "0\u00a0kB/s"]);
  const battery = (level, plugged, minutes) => lasts({ level, plugged, minutes });
  assert.deepEqual([battery(62, false, 185), battery(62, false, null), battery(62, true, 40), battery(62, true, null), battery(100, true, null)], ["3 hr 5 min left", "", "Full in 40 min", "Charging", ""]);
});

test("too little of something is told once, and stands in the row for as long as it is so", async () => {
  const told = [];
  Bridge.machineLow = async () => ({ battery: null, disk: null, news: null });
  await Lows.load(() => told.push(Lows.says(room, false)));
  setPlatform("macos");
  assert.deepEqual([told, Lows.says(room, true)], [[], ""]);
  Lows.heard({ battery: 14, disk: null, news: "battery" });
  Lows.heard({ battery: 12, disk: null, news: null });
  assert.deepEqual([told, Lows.says(room, true)], [["Battery 14%, and an agent is still at work"], "Battery 12%"]);
  Lows.heard({ battery: 12, disk: 4e9, news: null });
  assert.equal(Lows.says(room, true), "Battery 12%", "the battery can't wait");
  Lows.heard({ battery: null, disk: 4e9, news: "disk" });
  assert.deepEqual([told.at(-1), Lows.says(room, true)], ["Only 4\u00a0GB left on the disk", "Disk 4\u00a0GB"]);
  State.settings.islandHidden = ["system"];
  Lows.heard({ battery: null, disk: 3e9, news: "disk" });
  assert.equal(told.length, 2, "with the card put away nobody wants to know");
  State.settings.islandHidden = [];
  Lows.heard({ battery: null, disk: null, news: null });
  assert.equal(Lows.says(room, true), "");
});
