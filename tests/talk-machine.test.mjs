// What is asked of the mascot about the computer itself (src/core/computer-words.ts), and what it
// answers (src/talk/machine.ts).

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fire } from "./fake-dom.mjs";

globalThis.window ??= globalThis;
const { Bridge } = await import("../src/core/bridge.ts");
const { COMPUTER_ASKS, COMPUTER_WORDS } = await import("../src/core/computer-words.ts");
const { understand } = await import("../src/core/wish.ts");
const { setLang, setPlatform } = await import("../src/i18n/core.ts");
const { computerView } = await import("../src/talk/machine.ts");
const { offerOf } = await import("../src/talk/does.ts");

const NOW = new Date(2026, 11, 24, 10);
const first = (line, lang) => {
  const [wish] = understand(line, NOW, lang);
  return wish.do === "computer" ? wish.what : wish.do;
};

test("the four questions, as people put them", () => {
  const lines = {
    tr: {
      slow: ["bilgisayarım neden yavaş", "Bilgisayar niye bu kadar yavaş?", "neden bu kadar yavaş bu bilgisayar", "bilgisayarımı ne yavaşlatıyor", "laptopum neden kasıyor", "fan neden çalışıyor"],
      room: ["ne kadar yer kaldı", "diskte ne kadar yer kaldı?", "bilgisayarımda ne kadar yer var", "disk dolu mu", "kaç gb kaldı"],
      battery: ["pil ne kadar", "pilim ne kadar kaldı", "pil ne kadar dayanır", "laptopun pili ne kadar", "şarjım kaç", "pil"],
      network: ["wifi adım ne", "Wi-Fi'nin adı ne?", "hangi ağdayım", "internet var mı", "wifi"],
    },
    en: {
      slow: ["why is my computer slow", "why is my computer so slow today?", "my laptop is slow", "why is it so slow right now", "what's slowing down my computer", "what is using my memory"],
      room: ["how much space is left", "how much space do I have left on my disk?", "is my disk full?"],
      battery: ["how much battery do I have left", "battery", "how long will my battery last"],
      network: ["what's my wifi called", "wifi name", "which wifi am I on", "am I online?", "what is my wifi"],
    },
  };
  for (const [lang, asks] of Object.entries(lines)) {
    for (const [what, all] of Object.entries(asks)) for (const line of all) assert.equal(first(line, lang), what, `${lang}: ${line}`);
  }
  assert.equal(first("why is my computer slow", "de"), "slow", "English is understood in every language");
});

test("what only sounds like them is somebody else's question", () => {
  for (const line of ["internet neden yavaş", "bu program neden yavaş", "valizde ne kadar yer kaldı", "telefonun pili ne kadar", "wifi şifresi ne", "wifi nedir", "yavaş"]) assert.equal(first(line, "tr"), "ask", line);
  for (const line of ["why is my internet slow", "how much room is there between planets", "free up space", "what is a battery", "how is a battery made", "what is wifi", "what is my wifi password", "why is my code so slow"]) assert.equal(first(line, "en"), "ask", line);
  assert.equal(first("pil al yarın 15'te", "tr"), "note");
});

test("every phrase asks what it stands for, and no two of them the same", () => {
  for (const [lang, words] of Object.entries(COMPUTER_WORDS)) {
    for (const what of COMPUTER_ASKS) {
      const all = words[what].split("|");
      assert.equal(new Set(all).size, all.length, `${lang} ${what}`);
      for (const phrase of all) assert.equal(first(phrase.replace("…", words.beside.split("|")[lang === "en" ? 4 : 0]), lang), what, `${lang}: ${phrase}`);
    }
  }
});

test("before Enter it says what it is about to do", async () => {
  await setLang("tr");
  const offers = ["bilgisayarım neden yavaş", "ne kadar yer kaldı", "pil", "wifi adım ne"].map((line) => offerOf(understand(line, NOW, "tr")[0]).text);
  assert.deepEqual(offers, ["Bilgisayarı yavaşlatan ne", "Diskte kalan yer", "Pil durumu", "Hangi ağdayım"]);
  await setLang("en");
});

const GB = 1024 ** 3;
const program = (id, name, cpu, more = {}) => ({ id, name, busiest: "", cpu, memory: GB, show: true, quit: true, ...more });
let load, left;
beforeEach(() => {
  setPlatform("linux");
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date", "setTimeout"], now: 5_000_000 + Math.floor(performance.now()) * 1_000 });
  load = { seconds: 0, cores: 12, cpu: 80, memory: 16 * GB, programs: [program(1, "Chrome", 12, { memory: 9 * GB }), program(2, "Blender", 55)], agents: [{ id: "s", cpu: 60, memory: GB, busiest: "" }], system: 3, short: false, hot: false, saving: false };
  left = { disks: [{ name: "", free: 84e9, total: 512e9 }], fullIn: null, battery: { level: 62, plugged: false, minutes: 185 }, network: { name: "Kablolu 1", wifi: false, online: true, down: 1, up: 1, air: null } };
  Bridge.programs = async () => ({ ...load, seconds: load.seconds++ });
  Bridge.machine = async () => left;
});
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
/** The answer, once there is one. */
async function answer(what) {
  let el = null;
  void computerView(what).then((view) => (el = view));
  for (let i = 0; i < 200 && !el; i++) {
    await settle();
    mock.timers.tick(100);
  }
  return el;
}
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
const lines = (el) => (el.classList.contains("turn-body") ? el.children.filter((child) => !child.hidden).map(words) : [words(el)]);

test("why it is slow: looked at for a few seconds, then a sentence, and who it is", async () => {
  const el = await answer("slow");
  assert.equal(lines(el)[0], "Your agents are at work: 60% of the processor");
  assert.equal(lines(el)[1], "Blender keeps the processor busy: 55%");
  const rows = el.byClass("sys-agent").map(words);
  assert.deepEqual([rows.length, rows.map((row) => row.slice(0, 8))], [2, ["BBlender", "CChrome1"]], "the sessions have no names here: programs only");
  assert.ok(load.seconds >= 3, "it looked for long enough");
  assert.equal(el.byClass("sees-to").length, 0, "nobody quits an agent here");
});

test("the program it names stands first, with what can be done about it", async () => {
  Object.assign(load, { agents: [], short: true });
  const el = await answer("slow");
  assert.equal(lines(el)[0], "Memory is short. Most of it: Chrome, 9.0 GB");
  assert.equal(words(el.byClass("sys-agent")[0]).slice(0, 7), "CChrome", "though Blender takes more of the processor");
  assert.equal(el.byClass("sees-to").length, 1);
  Bridge.programQuit = async (id) => (id === 1 ? "gone" : "no");
  const [, quit] = el.byClass("sys-key");
  fire(quit, "click");
  assert.equal(words(el.byClass("sys-says")[0]), "Quit Chrome?");
  fire(el.byClass("says")[0].byClass("sys-key")[0], "click");
  await settle();
  assert.equal(words(el.byClass("sys-says")[0]), "Chrome has quit");
});

test("nothing slows it down: said as well", async () => {
  Object.assign(load, { agents: [], cpu: 20, programs: [program(1, "Chrome", 3)] });
  assert.equal(lines(await answer("slow"))[0], "Nothing slows it down just now");
});

test("room, on every disk", async () => {
  assert.deepEqual(lines(await answer("room")), ["84 GB free on your disk, of 512 GB."]);
  left = { ...left, disks: [...left.disks, { name: "Yedek", free: 1.2e12, total: 2e12 }], fullIn: 19 };
  assert.deepEqual(lines(await answer("room")), ["84 GB free on your disk, of 512 GB.", "Yedek: 1.2 TB free", "Going on like this, it is full in 19 days."]);
  left = { ...left, disks: [] };
  assert.deepEqual(lines(await answer("room")), ["I couldn't do that."]);
});

test("the battery, or none", async () => {
  assert.deepEqual(lines(await answer("battery")), ["62%", "3 hr 5 min left"]);
  left = { ...left, battery: { level: 40, plugged: true, minutes: null } };
  assert.deepEqual(lines(await answer("battery")), ["40%", "Charging"]);
  left = { ...left, battery: null };
  assert.deepEqual(lines(await answer("battery")), ["This computer has no battery."]);
});

test("the network by its name, or as much as the system tells", async () => {
  const net = async (more) => {
    left = { ...left, network: more && { ...left.network, ...more } };
    return lines(await answer("network")).join(" | ");
  };
  assert.equal(await net({}), "You're on a cable.");
  assert.equal(await net({ air: "Ev 5G" }), "You're on “Ev 5G”.", "the air as well, though most goes by the cable");
  assert.equal(await net({ air: null, name: null, wifi: true }), "You're on Wi-Fi, but the system doesn't tell me its name.");
  assert.equal(await net({ wifi: true, air: "Otel", online: false }), "You're on “Otel”. | No internet");
  assert.equal(await net({ air: null, name: null, wifi: null, online: null }), "You're connected, but I couldn't find out the network's name.");
  assert.equal(await net(null), "You aren't on any network just now.");
});
