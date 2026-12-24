// A number with a dot or a comma in it is one number: "alarm 7.15" rings at a quarter past seven, "5.5'te" is no time at all. A
// day may be written so in English, too ("26.12 at 10.30"). Whoever wants to be woken means the morning, and a note doesn't
// begin with "don't forget". (src/core/when.ts, src/core/wish.ts, src/core/not.ts)

import { test } from "node:test";
import assert from "node:assert/strict";

const { readWhen } = await import("../src/core/when.ts");
const { understand } = await import("../src/core/wish.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Thursday, 24 December 2026, half past four in the afternoon. */
const NOW = new Date(2026, 11, 24, 16, 30);

const read = (line, lang, now = NOW) => {
  const [w] = understand(line, now, lang);
  if (w.do === "timer") return `${w.ms / 60_000} min ${w.text}`.trim();
  return w.do === "note" ? `${w.when ? `${w.when.date.slice(5)} ${w.when.time ?? "-"} ` : ""}${w.text}`.trim() : w.do;
};
const right = (lines, lang, now) => assert.deepEqual(lines.map(([line]) => [line, read(line, lang, now)]), lines);

// ── One number ──

/** Beside what rings or wakes it is a time, before that word and behind it. */
const RINGS = {
  en: [["alarm 7.15", "12-25 07:15 alarm"], ["7.15 alarm", "12-25 07:15 alarm"], ["alarm at 7.15", "12-25 07:15 alarm"], ["set an alarm for 19.15", "12-24 19:15 set an alarm"], ["alarm 5.5", "ask"], ["at 5.5 meeting", "ask"], ["wake me up at 6.30", "12-25 06:30 wake me up"]],
  tr: [["alarm 7.15", "12-25 07:15 alarm"], ["7.15 alarm", "12-25 07:15 alarm"], ["5.5'te toplantı", "ask"], ["saat 5,5'te toplantı", "ask"], ["7.15'te uyandır", "12-25 07:15 uyandır"], ["2.5 lt süt 5'te", "12-24 17:00 2.5 lt süt"], ["3.45'te 2.5 kg elma", "12-25 15:45 2.5 kg elma"]],
  de: [["Wecker 7.15", "12-25 07:15 Wecker"], ["Wecker 6.30 Uhr", "12-25 06:30 Wecker"], ["Raum 3.14 um 9", "12-24 21:00 Raum 3.14"], ["um 5.5 Treffen", "ask"]],
  es: [["alarma 7.15", "12-25 07:15 alarma"], ["despertador 7.15", "12-25 07:15 despertador"], ["a las 5.5 reunión", "ask"]],
  fr: [["alarme 7.15", "12-25 07:15 alarme"], ["réveil 7.15", "12-25 07:15 réveil"], ["à 5.5 réunion", "ask"]],
  id: [["alarm 7.15", "12-25 07:15 alarm"], ["jam 5.5 rapat", "ask"]], it: [["sveglia 7.15", "12-25 07:15 sveglia"], ["alle 5.5 riunione", "ask"]],
  ja: [["アラーム 7.15", "12-25 07:15 アラーム"], ["目覚まし 7.15", "12-25 07:15 目覚まし"]], ko: [["알람 7.15", "12-25 07:15 알람"]], nl: [["wekker 7.15", "12-25 07:15 wekker"], ["om 5.5 overleg", "ask"]],
  pl: [["alarm 7.15", "12-25 07:15 alarm"], ["budzik 7.15", "12-25 07:15 budzik"], ["o 5.5 spotkanie", "ask"]], "pt-BR": [["alarme 7.15", "12-25 07:15 alarme"], ["às 5.5 reunião", "ask"]],
  ru: [["будильник 7.15", "12-25 07:15 будильник"], ["в 5.5 встреча", "ask"]], uk: [["будильник 7.15", "12-25 07:15 будильник"], ["о 5.5 зустріч", "ask"]], vi: [["báo thức 7.15", "12-25 07:15 báo thức"], ["lúc 5.5 họp", "ask"]],
  "zh-Hans": [["闹钟 7.15", "12-25 07:15 闹钟"]], "zh-Hant": [["鬧鐘 7.15", "12-25 07:15 鬧鐘"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a number with a dot is never cut in two`, () => right(RINGS[lang], lang));

test("a length keeps its whole number", () => {
  right([["timer 7.5 min", "7.5 min"], ["in 1.5 hours call", "90 min call"], ["buy 2.5 at 3", "12-25 15:00 buy 2.5"], ["ip 10.0.0.5 at 4", "12-25 16:00 ip 10.0.0.5"]], "en");
  right([["in 1,5 Stunden Ofen aus", "90 min Ofen aus"]], "de");
  right([["1,5 saat sonra ara", "90 min ara"]], "tr");
});

// ── A day with a dot ──

/** Where it can be no time, or behind the word that leads to a day; its day first. */
const DAYS = {
  en: [["meet at 10.30 on 26.12", "12-26 10:30 meet"], ["26.12 at 10.30 meet", "12-26 10:30 meet"], ["26.12 10.30 meet", "12-26 10:30 meet"], ["party 26.12", "12-26 - party"], ["dentist on 5.01", "01-05 - dentist"], ["on 5.01 at 10.30 dentist", "01-05 10:30 dentist"], ["26.12 party", "12-26 - party"], ["buy milk 26.12", "12-26 - buy milk"]],
  tr: [["26.12 saat 10.30 buluşma", "12-26 10:30 buluşma"], ["buluşma 26.12 10.30", "12-26 10:30 buluşma"], ["buluşma 26.12 akşam", "12-26 19:00 buluşma"], ["taksiye 26.12 ödedim", "ask"], ["Ubuntu 26.04 kur", "ask"]],
  de: [["26.12 um 10.30 Treffen", "12-26 10:30 Treffen"], ["Treffen 26.12 um 10.30", "12-26 10:30 Treffen"], ["Zahnarzt am 5.01", "01-05 - Zahnarzt"], ["Taxi 26.12 bezahlt", "ask"], ["Windows 26.12", "ask"]], pl: [["26.12 o 10.30 spotkanie", "12-26 10:30 spotkanie"], ["spotkanie 26.12 o 10.30", "12-26 10:30 spotkanie"], ["cena 26.12", "ask"]], ru: [["26.12 в 10.30 встреча", "12-26 10:30 встреча"]], uk: [["26.12 о 10.30 зустріч", "12-26 10:30 зустріч"]],
  es: [["reunión el 26.12 a las 10.30", "12-26 10:30 reunión"], ["el 5.01 dentista", "01-05 - dentista"]], fr: [["réunion le 26.12 à 10h30", "12-26 10:30 réunion"], ["le 5.01 dentiste", "01-05 - dentiste"]], id: [["26.12 jam 10.30 rapat", "12-26 10:30 rapat"], ["tanggal 5.01 dokter", "01-05 - dokter"]],
  it: [["riunione il 26.12 alle 10.30", "12-26 10:30 riunione"], ["il 5.01 dentista", "01-05 - dentista"]], nl: [["op 26.12 om 10.30 overleg", "12-26 10:30 overleg"], ["op 5.01 tandarts", "01-05 - tandarts"]], "pt-BR": [["dia 26.12 às 10.30 reunião", "12-26 10:30 reunião"], ["dia 5.01 dentista", "01-05 - dentista"]], vi: [["ngày 26.12 lúc 10.30 họp", "12-26 10:30 họp"]],
  // They write the month first.
  ja: [["12.26 10.30 会議", "12-26 10:30 会議"], ["12.26 15時 会議", "12-26 15:00 会議"], ["12.26 午後3時 会議", "12-26 15:00 会議"]], ko: [["12.26 10.30 회의", "12-26 10:30 회의"], ["12.26 저녁 9시 회의", "12-26 21:00 회의"]], "zh-Hans": [["12.26 10.30 开会", "12-26 10:30 开会"], ["12.26 晚上9点聚会", "12-26 21:00 聚会"], ["12.26 上午10.30 开会", "12-26 10:30 开会"]], "zh-Hant": [["12.26 10.30 開會", "12-26 10:30 開會"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a day with a dot beside a time`, () => right(DAYS[lang], lang));

test("and what only looks like one", () => right([
  ["room 3.14 at 9", "12-24 21:00 room 3.14"], ["section 4.7 at 3 pm", "12-25 15:00 section 4.7"], ["v1.12.5 tomorrow", "12-25 - v1.12.5"], ["pay 12.50 to Bob at 5", "12-24 17:00 pay 12.50 to Bob"], ["pay 26.10 to Bob at 5", "12-24 17:00 pay 26.10 to Bob"], ["€ 26.10 at 5", "12-24 17:00 € 26.10"], ["chapter 26.12 at 9", "12-24 21:00 chapter 26.12"], ["install ubuntu 26.04", "ask"], ["26.04 LTS", "ask"], ["paid 26.10 for the taxi", "ask"], ["run the tests on 3.12 tomorrow", "12-25 - run the tests on 3.12"],
], "en"));

// ── Waking ──

const WAKE = {
  en: [["wake me at 6", "12-25 06:00 wake me"], ["wake me at 5", "12-25 05:00 wake me"], ["wake me tomorrow at 5", "12-25 05:00 wake me"], ["wake me on Monday at half past five", "12-28 05:30 wake me"], ["wake me at 11", "12-25 11:00 wake me"], ["wake me at 12", "12-25 12:00 wake me"], ["wake me at 3 pm", "12-25 15:00 wake me"], ["wake me in 20 minutes", "20 min"], ["wake me at 6 in the evening", "12-24 18:00 wake me"], ["wake me today at 6", "12-24 18:00 wake me"], ["get up at 6", "12-25 06:00 get up"], ["call Ada at 6", "12-24 18:00 call Ada"]],
  tr: [["6'da uyandır", "12-25 06:00 uyandır"], ["beni 5'te uyandır", "12-25 05:00 beni uyandır"], ["yarın beşte uyandır", "12-25 05:00 uyandır"], ["akşam 6'da uyandır", "12-24 18:00 uyandır"], ["bugün 6'da uyandır", "12-24 18:00 uyandır"], ["6'da kalk", "12-25 06:00 kalk"], ["6'da ara", "12-24 18:00 ara"], ["otobüs 6'da kalkacak", "12-24 18:00 otobüs kalkacak"]],
  de: [["um 6 wecken", "12-25 06:00 wecken"], ["weck mich um 5", "12-25 05:00 weck mich"], ["Wecker um 6", "12-25 06:00 Wecker"], ["weck mich um 15 Uhr", "12-25 15:00 weck mich"], ["weck mich heute Abend um 6", "12-24 18:00 weck mich"]],
  es: [["despiértame a las 6", "12-25 06:00 despiértame"], ["despiértame a las 6 de la tarde", "12-24 18:00 despiértame"]], fr: [["réveil 7h15", "12-25 07:15 réveil"], ["réveille-moi à 5h", "12-25 05:00 réveille-moi"], ["réveille-moi à 17h", "12-24 17:00 réveille-moi"]],
  id: [["bangunkan aku jam 6", "12-25 06:00 bangunkan aku"], ["bangunkan aku jam 6 sore", "12-24 18:00 bangunkan aku"]], it: [["svegliami alle 6", "12-25 06:00 svegliami"], ["sveglia alle 5", "12-25 05:00 sveglia"]], ja: [["6時に起こして", "12-25 06:00 起こして"], ["午後6時に起こして", "12-24 18:00 起こして"]], ko: [["6시에 깨워 줘", "12-25 06:00 깨워 줘"], ["저녁 6시에 깨워 줘", "12-24 18:00 깨워 줘"]],
  nl: [["maak me om 6 uur wakker", "12-25 06:00 maak me wakker"], ["wekker om 5", "12-25 05:00 wekker"]], pl: [["obudź mnie o 6", "12-25 06:00 obudź mnie"], ["obudź mnie o 6 wieczorem", "12-24 18:00 obudź mnie"], ["budżet o 6", "12-24 18:00 budżet"]], "pt-BR": [["me acorda às 6", "12-25 06:00 me acorda"], ["acordo às 6", "12-24 18:00 acordo"]],
  ru: [["разбуди в 6", "12-25 06:00 разбуди"], ["разбуди меня в 6 вечера", "12-24 18:00 разбуди меня"]], uk: [["розбуди мене о 6", "12-25 06:00 розбуди мене"]], vi: [["đánh thức tôi lúc 6 giờ", "12-25 06:00 đánh thức tôi"], ["dạy học lúc 6 giờ", "12-24 18:00 dạy học"]], "zh-Hans": [["6点叫醒我", "12-25 06:00 叫醒我"]], "zh-Hant": [["6點叫醒我", "12-25 06:00 叫醒我"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: whoever wants to be woken means the morning`, () => right(WAKE[lang], lang));

test("the next morning may be today's", () => {
  right([["wake me at 6", "12-24 06:00 wake me"], ["wake me at 5", "12-24 05:00 wake me"]], "en", new Date(2026, 11, 24, 2, 0));
  right([["wake me at 6", "12-24 06:00 wake me"], ["wake me at 5", "12-25 05:00 wake me"]], "en", new Date(2026, 11, 24, 5, 30));
  assert.equal(readWhen("wake me every day at 5", NOW, "en").time, "05:00");
  assert.equal(readWhen("Thursday at 6 wake me", NOW, "en").date, "2026-12-31", "this Thursday's morning has gone by");
});

// ── "Don't forget" ──

const FORGET = {
  en: [["don't forget milk at 5", "12-24 17:00 milk"], ["don't forget to call mum at 5", "12-24 17:00 call mum"], ["tomorrow at 3 don't forget the meeting", "12-25 15:00 the meeting"], ["don't forget the oven in 10 min", "10 min the oven"]], tr: [["unutma 5'te toplantı", "12-24 17:00 toplantı"], ["5'te toplantıyı unutma", "12-24 17:00 toplantıyı"], ["yarın sütü sakın unutma", "12-25 - sütü"]],
  de: [["nicht vergessen: 17 Uhr Apotheke", "12-24 17:00 Apotheke"], ["vergiss das Treffen morgen um 3 nicht", "12-25 15:00 das Treffen"], ["vergiss nicht morgen um 9 Arzt", "12-25 09:00 Arzt"]], es: [["no te olvides de llamar a las 5", "12-24 17:00 llamar"]], fr: [["n'oublie pas d'appeler à 17h", "12-24 17:00 appeler"]], id: [["jangan lupa susu jam 5 sore", "12-24 17:00 susu"]],
  it: [["non dimenticare di chiamare alle 5", "12-24 17:00 chiamare"]], ja: [["5時に牛乳を忘れないで", "12-24 17:00 牛乳"]], ko: [["5시에 우유 잊지 마", "12-24 17:00 우유"]], nl: [["paspoort niet vergeten morgen om 9 uur", "12-25 09:00 paspoort"]], pl: [["nie zapomnij o spotkaniu jutro o 15", "12-25 15:00 spotkaniu"]], "pt-BR": [["não esqueça de ligar às 17h", "12-24 17:00 ligar"]],
  ru: [["не забудь про встречу завтра в 15", "12-25 15:00 встречу"]], uk: [["не забудь про зустріч завтра о 15", "12-25 15:00 зустріч"]], vi: [["đừng quên sữa lúc 17 giờ", "12-24 17:00 sữa"], ["mua nho lúc 17 giờ", "12-24 17:00 mua nho"]], "zh-Hans": [["明天9点别忘了护照", "12-25 09:00 护照"]], "zh-Hant": [["明天9點別忘了護照", "12-25 09:00 護照"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a note is about its thing, and not about forgetting it`, () => right(FORGET[lang], lang));
test("where nothing else is said the words stay", () => right([["yarın 9'da unutma", "12-25 09:00 unutma"]], "tr"));
