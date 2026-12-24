// Timers of more than a day (src/core/wish.ts), how they are shown (src/core/timers.ts, src/ui/cards/timers.ts), and what
// is none: "24 hours in Paris" is a title, "alarm 7" rings at seven and not in seven minutes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { countdown } = await import("../src/core/timers.ts");
const { timerLine } = await import("../src/ui/cards/timers.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");

/** Thursday, 24 December 2026, one o'clock. */
const NOW = new Date(2026, 11, 24, 13, 0);
const HOUR = 3_600_000;

const read = (line, lang) => {
  const [w] = understand(line, NOW, lang);
  if (w.do === "timer") return `${w.ms / HOUR} h ${w.text}`.trim();
  return w.do === "note" && w.when ? `${w.when.date.slice(5)} ${w.when.time ?? "-"} ${w.text}`.trim() : w.do;
};
const right = (lines, lang) => assert.deepEqual(lines.map(([line]) => [line, read(line, lang)]), lines);

/** A timer of days, one of hours, and a title. */
const LONG = {
  en: [["timer 3 days", "72 h"], ["set a timer for 1 day and 2 hours", "26 h"], ["set a timer for 30 hours", "30 h"], ["in 25 hours drink water", "25 h drink water"], ["timer for 10 days", "ask"], ["24 hours in Paris", "ask"], ["48 hour sale", "ask"], ["24h Le Mans", "ask"], ["36 hours later call", "36 h call"], ["1 day 11 hours later call", "12-26 00:00 call"]],
  tr: [["3 günlük sayaç kur", "72 h"], ["sayaç 1 gün 2 saat", "26 h"], ["30 saatlik sayaç kur", "30 h"], ["25 saat sonra su iç", "25 h su iç"], ["10 günlük sayaç kur", "ask"], ["72 saat Berlin", "ask"], ["24 saat Berlin", "ask"], ["2 gün 11 saat sonra ara", "12-27 00:00 ara"], ["10 dakika say", `${10 / 60} h`], ["10'a kadar say", "ask"]],
  de: [["Timer 3 Tage", "72 h"], ["Timer für 30 Stunden", "30 h"], ["24 Stunden in Berlin", "ask"], ["48 Stunden in Berlin", "ask"]],
  es: [["temporizador de 3 días", "72 h"], ["temporizador de 30 horas", "30 h"], ["24 horas en Madrid", "ask"], ["48 horas en Madrid", "ask"]],
  fr: [["minuteur de 3 jours", "72 h"], ["minuteur de 30 heures", "30 h"], ["24 heures à Paris", "ask"], ["48 heures à Paris", "ask"], ["24h à Paris", "ask"]],
  id: [["timer 3 hari", "72 h"], ["timer 30 jam", "30 h"], ["24 jam di Jakarta", "ask"], ["48 jam di Jakarta", "ask"]],
  it: [["timer di 3 giorni", "72 h"], ["timer di 30 ore", "30 h"], ["24 ore a Roma", "ask"], ["48 ore a Roma", "ask"]],
  ja: [["3日タイマー", "72 h"], ["30時間タイマー", "30 h"], ["24時間営業", "ask"], ["48時間セール", "ask"], ["2日11時間後に電話", "12-27 00:00 電話"]],
  ko: [["3일 타이머", "72 h"], ["30시간 타이머", "30 h"], ["24시간 영업", "ask"], ["48시간 세일", "ask"], ["25시간 30분 뒤에 전화", "25.5 h 전화"]],
  nl: [["timer van 3 dagen", "72 h"], ["timer van 30 uur", "30 h"], ["24 uur in Parijs", "ask"], ["48 uur in Parijs", "ask"]],
  pl: [["minutnik na 3 dni", "72 h"], ["minutnik na 30 godzin", "30 h"], ["24 godziny w Paryżu", "ask"], ["48 godzin w Paryżu", "ask"]],
  "pt-BR": [["timer de 3 dias", "72 h"], ["timer de 30 horas", "30 h"], ["24 horas em Lisboa", "ask"], ["48 horas em Lisboa", "ask"]],
  ru: [["таймер на 3 дня", "72 h"], ["таймер на 30 часов", "30 h"], ["24 часа в Париже", "ask"], ["48 часов в Париже", "ask"]],
  uk: [["таймер на 3 дні", "72 h"], ["таймер на 30 годин", "30 h"], ["24 години в Парижі", "ask"], ["48 годин у Парижі", "ask"]],
  vi: [["hẹn giờ 3 ngày", "72 h"], ["hẹn giờ 30 tiếng", "30 h"], ["24 giờ ở Paris", "ask"], ["48 giờ ở Paris", "ask"]],
  "zh-Hans": [["倒计时3天", "72 h"], ["倒计时30小时", "30 h"], ["24小时营业", "ask"], ["48小时促销", "ask"]],
  "zh-Hant": [["倒數3天", "72 h"], ["倒數30小時", "30 h"], ["24小時營業", "ask"], ["48小時特賣", "ask"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a timer of days, and a title`, () => right(LONG[lang], lang));

/** What rings does so at an hour. */
const RINGS = {
  en: [["alarm 7", "12-24 19:00 alarm"], ["set an alarm for 7", "12-24 19:00 set an alarm"], ["set an alarm for 8 tomorrow", "12-25 08:00 set an alarm"], ["alarm 30", "0.5 h"], ["timer 7", `${7 / 60} h`]],
  tr: [["alarm 7", "12-24 19:00 alarm"], ["yarın 7 alarm", "12-25 07:00 alarm"], ["5 dk alarm", `${5 / 60} h`]],
  de: [["Wecker 7", "12-24 19:00 Wecker"]], es: [["alarma 7", "12-24 19:00 alarma"]], fr: [["alarme 7", "12-24 19:00 alarme"], ["alarme à 7h", "12-24 19:00 alarme"]], id: [["alarm 7", "12-24 19:00 alarm"]], it: [["sveglia 7", "12-24 19:00 sveglia"]],
  ja: [["アラーム7", "12-24 19:00 アラーム"]], ko: [["알람 7", "12-24 19:00 알람"]], nl: [["wekker 7", "12-24 19:00 wekker"]], pl: [["alarm 7", "12-24 19:00 alarm"]], "pt-BR": [["alarme 7", "12-24 19:00 alarme"]], ru: [["будильник на 7", "12-24 19:00 будильник"]], uk: [["будильник на 7", "12-24 19:00 будильник"]],
  vi: [["báo thức 7", "12-24 19:00 báo thức"], ["báo thức lúc 7 giờ", "12-24 19:00 báo thức"]], "zh-Hans": [["闹钟7", "12-24 19:00 闹钟"]], "zh-Hant": [["鬧鐘7", "12-24 19:00 鬧鐘"]],
};
test("an alarm rings at an hour, and a timer after so many minutes", () => { for (const lang of Object.keys(LANGS)) right(RINGS[lang], lang); });

test("the computer is kept awake as long as was offered", () => {
  const [, hours] = /^const LONGEST: f64 = (\d+)\.0 \* 60\.0;$/m.exec(readFileSync(new URL("../src-tauri/src/awake.rs", import.meta.url), "utf8"));
  assert.deepEqual(plainWish("stay awake for 48 hours", NOW, "en"), { do: "deed", deed: "awake", ms: Number(hours) * HOUR });
  assert.deepEqual(plainWish("2 saat uyanık tut", NOW, "tr"), { do: "deed", deed: "awake", ms: 2 * HOUR });
});

test("what is left of a long timer names its days", async () => {
  await setLang("en");
  assert.deepEqual([240_000, 90 * 60_000, 24 * HOUR - 1000, 24 * HOUR, 50 * HOUR - 1000, 168 * HOUR].map(countdown), ["4:00", "1:30:00", "23:59:59", "1 day 0:00:00", "2 days 1:59:59", "7 days 0:00:00"]);
  const line = (left) => timerLine({ id: "a", text: "", at: left, length: left }, 0);
  assert.deepEqual([240_000, HOUR, 90 * 60_000, 24 * HOUR, 25.5 * HOUR, 50 * HOUR - 1000, 168 * HOUR].map(line), ["4:00", "1:00:00", "1 hr 30 min", "1 day", "1 day 2 hr", "2 days 2 hr", "7 days"]);
  await setLang("tr");
  assert.equal(countdown(50 * HOUR - 1000), "2 gün 1:59:59");
  assert.equal(line(50 * HOUR - 1000), "2 gün 2 sa.");
  await setLang("en");
});
