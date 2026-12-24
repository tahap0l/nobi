// What a line typed to the mascot asks for (src/core/wish.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { understand, DEEDS } = await import("../src/core/wish.ts");
const { WISH_WORDS } = await import("../src/core/wish-words.ts");
const { TIME_WORDS } = await import("../src/core/when-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

const NOW = new Date(2026, 11, 23, 10, 0, 0);
/** The likeliest reading, in short. */
function first(line, lang) {
  const [w] = understand(line, NOW, lang);
  if (!w) return "";
  switch (w.do) {
    case "sum": return `sum ${w.worked.plain}`;
    case "timer": return `timer ${w.ms / 60_000} ${w.text}`.trim();
    case "note": return `note ${w.text}${w.when ? ` @${w.when.date.slice(5)}${w.when.time ? ` ${w.when.time}` : ""}` : ""}`;
    case "day": case "weather": return `${w.do}${w.date ? ` ${w.date.slice(5)}` : ""}`;
    case "deed": return w.ms ? `${w.deed} ${w.ms / 60_000}` : w.deed;
    case "level": return `${w.of} ${w.to}`;
    case "site": return `site ${w.url}`;
    case "open": return `open ${w.name}`;
    default: return w.do;
  }
}

const LINES = {
  en: [
    ["18% of 340", "sum 61.2"], ["10 km in miles", "sum 6.21"], ["github.com/tahap0l/nobi", "site https://github.com/tahap0l/nobi"], ["open youtube.com", "site https://youtube.com"],
    ["open Spotify", "open Spotify"], ["next song", "next"], ["Louder!", "louder"], ["what's playing?", "song"], ["look at my screen", "look"],
    ["remind me to call mum tomorrow at 3", "note call mum @12-24 15:00"], ["remind me in 10 minutes to check the oven", "timer 10 check the oven"], ["remind me to buy milk", "note buy milk"],
    ["set a timer for 5 minutes", "timer 5"], ["timer 10", "timer 10"], ["5 min tea timer", "timer 5 tea"], ["alarm at 7", "note alarm @12-23 19:00"], ["note: the code is 4711", "note the code is 4711"],
    ["weather tomorrow", "weather 12-24"], ["do I need an umbrella?", "weather"], ["what's on tomorrow?", "day 12-24"], ["my day", "day"], ["tomorrow", "day 12-24"],
    ["tea in 4 min", "timer 4 tea"], ["Friday 9:00 dentist", "note dentist @12-25 09:00"], ["what happened on 5 May 1945?", "ask"], ["why is the sky blue", "ask"], ["play with the kids", "ask"],
    ["openly discuss the plan", "ask"], ["main.ts", "ask"], ["", ""],
    ["volume 40", "volume 40"], ["Set the volume to 40%", "volume 40"], ["volume 400", "volume 100"], ["brightness 60", "brightness 60"], ["volume 2 of the book", "ask"], ["volume up", "louder"],
    ["keep awake for 2 hours", "awake 120"], ["stay awake for 45 minutes", "awake 45"], ["keep awake", "awake"], ["sleep for 2 hours", "timer 120 sleep"],
  ],
  tr: [
    ["%18 340", "sum 61,2"], ["10 km kaç mil", "sum 6,21"], ["spotify aç", "open spotify"], ["Chrome'u aç", "open Chrome"], ["sonraki şarkı", "next"], ["Sesi kıs", "quieter"], ["ne çalıyor?", "song"], ["ekranıma bak", "look"],
    ["yarın 15'te annemi aramayı hatırlat", "note annemi aramayı @12-24 15:00"], ["bana 10 dakika sonra çayı hatırlat", "timer 10 çayı"], ["10 dk zamanlayıcı", "timer 10"], ["10 dk say", "timer 10"], ["çay 4 dk", "timer 4 çay"],
    ["not al: kapı kodu 4711", "note kapı kodu 4711"], ["yarın hava nasıl?", "weather 12-24"], ["şemsiye lazım mı?", "weather"], ["bugün ne var", "day 12-23"], ["yarın ne var?", "day 12-24"], ["cuma 9:00 dişçi", "note dişçi @12-25 09:00"],
    ["gökyüzü neden mavi?", "ask"], ["ekranı kilitle", "lock"], ["pazarlama planını yaz", "ask"], ["günaydın", "day"],
    ["ses 40", "volume 40"], ["Sesi %40 yap", "volume 40"], ["sesi 25", "volume 25"], ["ses kaydı al", "ask"], ["parlaklık 60", "brightness 60"], ["sesi aç", "louder"],
    ["2 saat uyanık tut", "awake 120"], ["uyanık tut", "awake"], ["volume 40", "volume 40"], ["dark mode", "dark"], ["keep awake for 30 minutes", "awake 30"],
  ],
  de: [["öffne Spotify", "open Spotify"], ["erinnere mich an den Zahnarzt am Freitag um 9", "note den Zahnarzt @12-25 09:00"], ["Timer 5 Minuten", "timer 5"], ["Wetter morgen", "weather 12-24"], ["lauter", "louder"], ["Was steht an?", "day"]],
  es: [["abre Spotify", "open Spotify"], ["recuérdame llamar a mamá mañana a las 3", "note llamar a mamá @12-24 15:00"], ["sube el volumen", "louder"], ["temporizador de 5 minutos", "timer 5"]],
  fr: [["ouvre Spotify", "open Spotify"], ["rappelle-moi d'appeler maman demain à 15h", "note appeler maman @12-24 15:00"], ["météo demain", "weather 12-24"], ["minuteur de 5 minutes", "timer 5"]],
  ja: [["Spotifyを開いて", "open Spotify"], ["明日の天気", "weather 12-24"], ["次の曲", "next"], ["5分タイマー", "timer 5"]],
  ru: [["открой Spotify", "open Spotify"], ["напомни позвонить маме завтра в 15:00", "note позвонить маме @12-24 15:00"], ["погода завтра", "weather 12-24"], ["таймер на 5 минут", "timer 5"]],
  "zh-Hans": [["打开Spotify", "open Spotify"], ["提醒我明天15点开会", "note 开会 @12-24 15:00"], ["明天天气", "weather 12-24"], ["下一首", "next"]],
};

for (const [lang, lines] of Object.entries(LINES)) {
  test(`${lang}: the likeliest reading of a line`, () => {
    const wrong = lines.flatMap(([line, want]) => (first(line, lang) === want ? [] : [`${line}\n    want ${want}\n    got  ${first(line, lang)}`]));
    assert.equal(wrong.length, 0, `\n  ${wrong.join("\n  ")}`);
  });
}

test("a video's link is watched here first, in the browser second", () => {
  for (const [line, lang] of [
    ["https://www.youtube.com/watch?v=jNQXAC9IVRw&t=42s", "en"], ["youtu.be/jNQXAC9IVRw", "tr"], ["open youtube.com/watch?v=jNQXAC9IVRw", "en"],
    ["https://vimeo.com/76979871", "de"], ["https://www.twitch.tv/somebody", "ja"],
  ]) {
    const [here, there, ...rest] = understand(line, NOW, lang);
    assert.deepEqual([here.do, there.do], ["watch", "site"], line);
    assert.ok(there.url.startsWith("https://") && line.endsWith(there.url.slice(8)), there.url);
    assert.ok(!rest.some((w) => w.do === "watch" || w.do === "site"));
  }
  // A page of theirs without a video in it, and everybody else's.
  for (const line of ["youtube.com", "https://www.youtube.com/@somebody", "https://example.com/watch?v=jNQXAC9IVRw"]) {
    assert.equal(understand(line, NOW, "en")[0].do, "site", line);
  }
});

test("every line can also be asked, kept as a note or looked up", () => {
  for (const line of ["18% of 340", "open Spotify", "why is the sky blue", "tomorrow 3pm bank"]) {
    const ways = understand(line, NOW, "en").map((w) => w.do);
    assert.equal(new Set(ways).size, ways.length, `${line}: ${ways}`);
    assert.ok(ways.includes("ask") && ways.includes("note") && ways.includes("search"), `${line}: ${ways}`);
  }
});

test("a day alone asks what is on it; how often is something to be reminded of", () => {
  for (const [line, lang] of [["Friday", "en"], ["cuma", "tr"], ["金曜日", "ja"]]) assert.equal(first(line, lang), "day 12-25", line);
  for (const [line, lang] of [["every Friday", "en"], ["every other Friday", "en"], ["her cuma", "tr"], ["隔週金曜日", "ja"]]) assert.equal(first(line, lang), "note  @12-25", line);
});

test("every language has all the words, each only once in its place", () => {
  for (const lang of Object.keys(LANGS)) {
    const words = WISH_WORDS[lang];
    assert.deepEqual(Object.keys(words), Object.keys(WISH_WORDS.en), lang);
    assert.deepEqual(Object.keys(TIME_WORDS[lang]), Object.keys(TIME_WORDS.en), lang);
    for (const [name, list] of [...Object.entries(words), ...Object.entries(TIME_WORDS[lang])]) {
      const all = list.split("|");
      assert.ok(list && all.every((w) => w.trim()), `${lang} ${name}`);
      assert.equal(new Set(all).size, all.length, `${lang} ${name}: ${list}`);
    }
    // What is done by the whole line means one thing.
    const whole = [...DEEDS, "song", "look", "hello"].flatMap((name) => words[name].split("|"));
    assert.equal(new Set(whole).size, whole.length, `${lang}: ${whole.filter((w, i) => whole.indexOf(w) !== i)}`);
    for (const name of ["volume", "brightness"]) {
      for (const phrase of words[name].split("|")) for (const to of ["40", "40%", "%40"]) assert.equal(first(phrase.replace("…", to), lang), `${name} 40`, `${lang}: “${phrase}” ${to}`);
    }
    for (const name of ["open", "remind", "timer", "note"]) assert.ok(words[name].split("|").every((p) => p.split("…").length === 2 || p.split("…").length === 1), `${lang} ${name}`);
    for (const phrase of [...DEEDS, "song", "look"].flatMap((name) => words[name].split("|").map((p) => [name, p]))) {
      const got = first(phrase[1], lang);
      assert.equal(got, phrase[0], `${lang}: “${phrase[1]}”`);
    }
  }
});

test("Spanish has a mark in front as well, and whoever greets may shout", () => {
  const first = (line, lang) => understand(line, new Date("2026-12-24T10:00"), lang)[0];
  assert.deepEqual(first("¿Qué tengo mañana?", "es"), first("qué tengo mañana", "es"));
  assert.equal(first("¿Qué tengo mañana?", "es").do, "day");
  assert.equal(first("¿18 + 4?", "es").do, "sum");
  assert.equal(first("¿Qué suena?", "es").do, "song");
  assert.equal(first("¡Buenos días!", "es").do, "day");
  assert.equal(first("Günaydın!", "tr").do, "day");
});
