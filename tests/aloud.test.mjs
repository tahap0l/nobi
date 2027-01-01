// What is asked for out loud, as it is read (src/core/aloud.ts), and what the mascots are like that one talks with.

import { test } from "node:test";
import assert from "node:assert/strict";

const { atOnce, LINES, orderIn } = await import("../src/core/aloud.ts");
const { characterOf, voiceOf } = await import("../src/core/character.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { question, readLines } = await import("../src/core/mind.ts");
const { LANGS } = await import("../src/i18n/core.ts");
const PHRASES = (await import("../src/core/own-phrases.json", { with: { type: "json" } })).default;

const NOW = new Date(2026, 11, 23, 19, 5);
const order = (line, ...langs) => orderIn(line, NOW, ...(langs.length ? langs : ["en"]));
/** "timer 10 tea": what is done for a line, in short. */
function short(line, ...langs) {
  const o = order(line, ...langs);
  if (o?.do !== "wish") return o?.do ?? null;
  const { do: does, ...rest } = o.wish;
  const some = { computer: () => `computer ${rest.what}`, deed: () => rest.deed, own: () => rest.what, timer: () => `timer ${rest.ms / 60_000} ${rest.text}`.trim(), level: () => `${rest.of} ${rest.to}`, open: () => `open ${rest.name}`, one: () => `one ${rest.said.text ?? rest.said.is}`, until: () => `until ${rest.what.of}`, note: () => `note ${[rest.when?.date, rest.when?.time, rest.text].filter(Boolean).join(" ")}` };
  return some[does]?.() ?? `${does}${rest.date ? ` ${rest.date}` : ""}`;
}

test("every line that the voice is told to hand on is understood, in whatever language is spoken", () => {
  const means = {
    "timer 10 minutes tea": "timer 10 tea", "remind me tomorrow at 15:00 to call Ada": "note 2026-12-24 15:00 call Ada",
    "remind me every Friday at 9:00 to water the plants": "note 2026-12-25 09:00 water the plants", "note: the key is under the mat": "note the key is under the mat",
    timers: "timers", time: "time", "what's on today": "day 2026-12-23", "what's on Friday": "day 2026-12-25", weather: "weather", "weather tomorrow": "weather 2026-12-24",
    "what's playing": "song", play: "play", pause: "pause", "next song": "next", "previous song": "previous", "volume 40": "volume 40", louder: "louder", quieter: "quieter", mute: "mute",
    "brightness 60": "brightness 60", "open Spotify": "open Spotify", "12% of 340": "sum", "100 usd in try": "sum", "30 miles in km": "sum", "stay awake for 2 hours": "awake",
    "dark mode": "dark", "light mode": "light", "take a screenshot": "shot", "lock the screen": "lock", "be quiet": "quiet", "come here": "come", "go away": "hide", "do a trick": "trick",
    "open the island": "open", "why is my computer slow": "computer slow", "how much space is left": "computer room", "how much battery is left": "computer battery", "wifi name": "computer network",
    "today: finish the offer": "one finish the offer", "what was I going to do today": "one asked",
    "tell me when the download is done": "until download", "tell me when port 3000 is free": "until port",
  };
  assert.deepEqual([...LINES].sort(), Object.keys(means).sort());
  for (const lang of Object.keys(LANGS)) for (const line of LINES) assert.equal(short(line, "en", lang), means[line], `${lang}: ${line}`);
});

test("a wish is understood as one says it, too", () => {
  for (const [line, means] of [
    ["Can you turn it down a little, please?", "quieter"], ["Okay, pause the music.", "pause"], ["Could you set a timer for 5 minutes for me?", "timer 5"], ["What's the weather tomorrow?", "weather 2026-12-24"],
  ]) assert.equal(short(line), means, line);
  for (const [line, means] of [
    ["10 dakikalık zamanlayıcı kurar mısın?", "timer 10"], ["Sesi biraz kısar mısın?", "quieter"], ["Lütfen müziği durdur.", "pause"], ["Hadi şarkıyı geçer misin", "next"],
    ["Ekranı kilitler misin?", "lock"], ["Bana 15:00'te annemi aramayı hatırlatır mısın?", "note 2026-12-24 15:00 annemi aramayı"], ["Yarın hava nasıl?", "weather 2026-12-24"], ["Spotify'ı açar mısın?", "open Spotify"],
  ]) assert.equal(short(line, "tr"), means, line);
});

test("what somebody has to think about is nothing for the computer", () => {
  for (const line of ["Who won the match yesterday?", "Write me a poem about rain at sea and the light on it.", "What did we decide on Monday at 3 about the budget?", "Tell the team that I'll be there at 3", ""]) {
    assert.equal(order(line), null, line);
  }
  assert.equal(order("Dün akşam maçı kim kazandı?", "tr"), null);
  // A time in it makes a note of what is typed, where one sees it first. Here nobody does.
  assert.equal(order("The dentist at 3 was nice"), null);
});

// Whoever writes down what is said may get stuck on a word and write it hundreds of times: the page stood still over it.
test("what goes on and on is no wish, and costs no time", () => {
  const begun = performance.now();
  assert.equal(orderIn("bugün".repeat(400), NOW, "en", "tr"), null);
  assert.equal(orderIn(`note: ${"the key is under the mat ".repeat(80)}`, NOW, "en", "tr"), null);
  assert.ok(performance.now() - begun < 2000);
});

test("an agent's request, Nobi's watch and messages are not to be had for a voice, in no language", () => {
  for (const lang of Object.keys(LANGS)) {
    for (const what of ["stop", "stopAll", "deny", "allow", "resume", "write"]) {
      for (const phrase of PHRASES[lang][what]) {
        const o = order(`${phrase}.`, lang);
        assert.ok(o === null || o.do === "click", `${lang} ${what}: ${phrase} is ${JSON.stringify(o)}`);
      }
    }
  }
  assert.deepEqual([order("Allow it."), order("onayla", "tr"), order("Bunu reddet", "tr"), order("stop everything", "tr")].map((o) => o.do), Array(4).fill("click"));
});

test("what leads out of here, or ends the talk, takes a press", () => {
  const now = (line) => atOnce(order(line).wish);
  assert.deepEqual(["example.com", "take a screenshot", "open the settings"].map(now), [false, false, false]);
  assert.deepEqual(["timer 5 minutes", "note: milk", "volume 20", "lock the screen", "open Spotify", "be quiet"].map(now), Array(6).fill(true));
});

test("whoever answers for the voice is told the same lines, and what it says in them is found", () => {
  const asked = question("Turn it down, love", [], NOW, "tr", {}, LINES);
  for (const line of LINES) assert.ok(asked.includes(`“${line}”`), line);
  assert.match(asked, /19:05/);
  assert.doesNotMatch(asked, /::do \{"open"/);
  assert.deepEqual(readLines('Hemen.\n::do {"line":"volume 20"}\n- `::do {"line":"timer 5 minutes"}`\n::do {"site":"https://a.b"}\n::do {"line":3}\n::do {broken'), {
    lines: ["volume 20", "timer 5 minutes"], rest: 'Hemen.\n::do {"site":"https://a.b"}\n::do {"line":3}\n::do {broken',
  });
  assert.equal(readLines(Array.from({ length: 9 }, (_, i) => `::do {"line":"volume ${i}"}`).join("\n")).lines.length, 4);
});

test("each mascot has a character and a voice, a low one or a high one as it reads out", () => {
  const themes = Object.keys(MASCOT_THEMES);
  assert.equal(new Set(themes.map(characterOf)).size, themes.length);
  for (const theme of themes) {
    for (const lang of Object.keys(LANGS)) assert.match(voiceOf(theme, lang), /^[a-z]+$/, `${theme} ${lang}`);
    assert.match(characterOf(theme), /^an? .+[.]$/);
  }
  assert.deepEqual([voiceOf("wolf", "tr"), voiceOf("canary", "tr"), voiceOf("owl", "tr")], ["orkun", "yaz", "orkun"]);
  assert.ok(new Set(themes.map((theme) => voiceOf(theme, "en"))).size >= 12, "in English there are many");
  assert.match(characterOf("dragon"), /a deep voice/);
  assert.match(characterOf("cactus"), /slowly/);
});
