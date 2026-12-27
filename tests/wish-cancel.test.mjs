// "Yarın saat 3'teki toplantıyı iptal et" takes something off the agenda, and "5 dk sayacı iptal et" stops a timer: no
// reminder comes of it. What is meant is read here (src/core/cancel.ts with the words of cancel-words.ts) and looked up
// in what there is; the bubble offers exactly that, and nothing goes before its button is pressed. "Cancel the meeting
// tomorrow at 3" may as well be a reminder to call it off: it is one unless such a meeting stands there.

import { test } from "node:test";
import assert from "node:assert/strict";

const { cancelIn, plainWish, understand } = await import("../src/core/wish.ts");
const { meantBy } = await import("../src/core/cancel.ts");
const { CANCEL_WORDS } = await import("../src/core/cancel-words.ts");
const { NOT_WORDS } = await import("../src/core/not-words.ts");
const { orderIn } = await import("../src/core/aloud.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);
const TOMORROW = "2026-12-27";
const MIN5 = 300_000;

/** It can mean nothing else: [the line, what it is read as]. */
const SURE = {
  en: [
    ["cancel the 5 minute timer", { of: "timer", ms: MIN5 }], ["stop the tea timer", { of: "timer", about: ["tea"] }], ["cancel my alarm at 7", { of: "thing", time: "19:00" }],
    ["delete the reminder for tomorrow at 9", { of: "thing", date: TOMORROW, time: "09:00" }], ["cancel tomorrow's 3pm meeting", { of: "any", date: TOMORROW, time: "15:00", about: ["meeting"] }],
    ["cancel the 3pm meeting", { of: "any", time: "15:00", about: ["meeting"] }], ["delete today's standup", { of: "any", date: "2026-12-26", about: ["standup"] }],
    ["please cancel my 7 am alarm", { of: "thing", time: "07:00" }], ["stop the timer", { of: "timer", ms: null, about: [] }],
    ["cancel tonight's dinner", { of: "any", date: "2026-12-26", time: null, part: [17, 24], about: ["dinner"] }], ["cancel tomorrow morning's standup", { date: TOMORROW, part: [5, 12], about: ["standup"] }],
    ["cancel the reminder in 10 minutes", { of: "thing", ms: 600_000, fromNow: true }], ["call off friday's dinner", { of: "any", date: "2027-01-01", about: ["dinner"] }],
    ["delete the note about milk", { of: "thing", about: ["milk"] }], ["can you delete the 9am standup", { of: "any", time: "09:00", about: ["standup"] }], ["cancel all timers", { of: "timer", about: [] }],
    ["get rid of the tea timer", { of: "timer", about: ["tea"] }], ["cancel the dentist appointment reminder", { of: "thing", about: ["dentist", "appointment"] }],
  ],
  tr: [
    ["Yarın saat 3'teki toplantıyı iptal et", { of: "any", date: TOMORROW, time: "15:00", about: ["toplantiyi"] }], ["5 dk sayacı iptal et", { of: "timer", ms: MIN5 }],
    ["çay sayacını durdur", { of: "timer", about: ["cay"] }], ["yarınki toplantıyı iptal et", { of: "any", date: TOMORROW, time: null, about: ["toplantiyi"] }],
    ["yarın 9'daki hatırlatmayı sil", { of: "thing", date: TOMORROW, time: "09:00" }], ["bugünkü 5'teki randevuyu sil", { of: "any", date: "2026-12-26", time: "17:00", about: ["randevuyu"] }],
    ["7'deki alarmı kapat", { of: "thing", time: "19:00" }], ["sayacı durdur", { of: "timer", ms: null, about: [] }], ["Yarın 3'teki toplantıyı iptal eder misin?", { of: "any", date: TOMORROW, time: "15:00" }],
    ["pazartesi günkü dişçiyi iptal et", { of: "any", date: "2026-12-28", about: ["disciyi"] }], ["bu akşamki yemeği iptal et", { date: "2026-12-26", time: null, part: [17, 24], about: ["yemegi"] }],
    ["yarın sabahki toplantıyı iptal et", { date: TOMORROW, part: [5, 12], about: ["toplantiyi"] }], ["5 dk sonraki hatırlatmayı iptal et", { of: "thing", ms: MIN5, fromNow: true }],
    ["süt notunu sil", { of: "thing", about: ["sut"] }], ["lütfen yarınki toplantıyı iptal et", { date: TOMORROW, about: ["toplantiyi"] }], ["tüm sayaçları durdur", { of: "timer", about: [] }],
    ["4 Ocak'taki raporu sil", { date: "2027-01-04", about: ["raporu"] }], ["şu 5 dakikalık sayacı iptal et", { of: "timer", ms: MIN5, fromNow: false, about: [] }],
  ],
  de: [
    ["Timer für 5 Minuten abbrechen", { of: "timer", ms: MIN5 }], ["lösch den Wecker um 7", { of: "thing", time: "07:00" }], ["das Meeting von morgen absagen", { of: "any", date: TOMORROW, about: ["meeting"] }],
    ["sag das Meeting von morgen um 3 ab", { of: "any", date: TOMORROW, time: "15:00", about: ["meeting"] }], ["alle Timer stoppen", { of: "timer", about: [] }],
  ],
  es: [
    ["cancela el temporizador de 5 minutos", { of: "timer", ms: MIN5 }], ["cancela el recordatorio de mañana a las 9", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["cancela la reunión de mañana a las 3", { of: "any", date: TOMORROW, time: "15:00", about: ["reunion"] }],
    ["cancela la cita del lunes", { of: "any", date: "2026-12-28", about: ["cita"] }], ["elimina la nota de la leche", { of: "thing", about: ["leche"] }],
  ],
  fr: [
    ["annule le minuteur de 5 minutes", { of: "timer", ms: MIN5 }], ["supprime le rappel de demain à 9h", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["annule la réunion de demain à 15h", { of: "any", date: TOMORROW, time: "15:00", about: ["reunion"] }],
    ["annule le rendez-vous de lundi", { of: "any", date: "2026-12-28", about: ["rendez"] }], ["supprime la note sur le lait", { of: "thing", about: ["lait"] }],
  ],
  id: [["batalkan timer 5 menit", { of: "timer", ms: MIN5 }], ["hapus pengingat besok jam 9", { of: "thing", date: TOMORROW, time: "09:00" }], ["hapus catatan susu", { of: "thing", about: ["susu"] }]],
  it: [
    ["annulla il timer di 5 minuti", { of: "timer", ms: MIN5 }], ["cancella il promemoria di domani alle 9", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["annulla la riunione di domani alle 15", { of: "any", date: TOMORROW, time: "15:00", about: ["riunione"] }],
    ["annulla l'appuntamento di lunedì", { of: "any", date: "2026-12-28", about: ["appuntamento"] }], ["cancella la nota sul latte", { of: "thing", about: ["latte"] }],
  ],
  ja: [
    ["5分のタイマーを止めて", { of: "timer", ms: MIN5 }], ["明日9時のリマインダーを消して", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["明日3時の会議をキャンセルして", { of: "any", date: TOMORROW, time: "15:00", about: ["会議"] }],
    ["明日の会議をキャンセル", { of: "any", date: TOMORROW, time: null, about: ["会議"] }], ["牛乳のメモを削除して", { of: "thing", about: ["牛乳"] }],
  ],
  ko: [
    ["5분 타이머 취소해 줘", { of: "timer", ms: MIN5 }], ["내일 9시 알림을 삭제해 줘", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["내일 3시의 회의를 취소해", { of: "any", date: TOMORROW, time: "15:00", about: ["회의를"] }],
    ["내일의 회의 취소해 줘", { of: "any", date: TOMORROW, about: ["회의"] }], ["우유 메모 삭제해 줘", { of: "thing", about: ["우유"] }],
  ],
  nl: [
    ["annuleer de timer van 5 minuten", { of: "timer", ms: MIN5 }], ["verwijder de herinnering van morgen om 9 uur", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["annuleer de vergadering van morgen om 3 uur", { of: "any", date: TOMORROW, time: "15:00", about: ["vergadering"] }],
    ["zeg de afspraak van maandag af", { of: "any", date: "2026-12-28", about: ["afspraak"] }], ["verwijder de notitie over melk", { of: "thing", about: ["melk"] }],
  ],
  pl: [["anuluj minutnik na 5 minut", { of: "timer", ms: MIN5 }], ["usuń przypomnienie na jutro o 9", { of: "thing", date: TOMORROW, time: "09:00" }], ["usuń notatkę o mleku", { of: "thing", about: ["mleku"] }]],
  "pt-BR": [
    ["cancela o timer de 5 minutos", { of: "timer", ms: MIN5 }], ["apaga o lembrete de amanhã às 9", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["cancela a reunião de amanhã às 15h", { of: "any", date: TOMORROW, time: "15:00", about: ["reuniao"] }],
    ["cancela a consulta de segunda", { of: "any", date: "2026-12-28", about: ["consulta"] }], ["apaga a nota do leite", { of: "thing", about: ["leite"] }],
  ],
  ru: [["отмени таймер на 5 минут", { of: "timer", ms: MIN5 }], ["удали напоминание на завтра в 9", { of: "thing", date: TOMORROW, time: "09:00" }], ["удали заметку про молоко", { of: "thing", about: ["молоко"] }]],
  uk: [["скасуй таймер на 5 хвилин", { of: "timer", ms: MIN5 }], ["видали нагадування на завтра о 9", { of: "thing", date: TOMORROW, time: "09:00" }], ["видали нотатку про молоко", { of: "thing", about: ["молоко"] }]],
  vi: [["hủy hẹn giờ 5 phút", { of: "timer", ms: MIN5 }], ["xóa lời nhắc ngày mai lúc 9 giờ", { of: "thing", date: TOMORROW, time: "09:00" }], ["xóa ghi chú mua sữa", { of: "thing", about: ["mua", "sua"] }]],
  "zh-Hans": [
    ["取消5分钟的计时器", { of: "timer", ms: MIN5 }], ["删除明天9点的提醒", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["取消明天下午3点的会议", { of: "any", date: TOMORROW, time: "15:00", about: ["会议"] }],
    ["把明天的会议取消", { of: "any", date: TOMORROW, time: null, about: ["会议"] }], ["删除牛奶的笔记", { of: "thing", about: ["牛奶"] }], ["取消所有计时器", { of: "timer", about: [] }],
  ],
  "zh-Hant": [
    ["取消5分鐘的計時器", { of: "timer", ms: MIN5 }], ["刪除明天9點的提醒", { of: "thing", date: TOMORROW, time: "09:00" }],
    ["取消明天下午3點的會議", { of: "any", date: TOMORROW, time: "15:00", about: ["會議"] }],
    ["把明天的會議取消", { of: "any", date: TOMORROW, time: null, about: ["會議"] }], ["刪除牛奶的筆記", { of: "thing", about: ["牛奶"] }],
  ],
};

/** It may be a reminder to call something off: a note with that time, unless such a thing stands in the agenda. */
const MAYBE = {
  en: [
    ["cancel the meeting tomorrow at 3", { date: TOMORROW, time: "15:00", about: ["meeting"] }], ["delete the dentist appointment on monday", { date: "2026-12-28", about: ["dentist", "appointment"] }],
    // The day is the meeting's own, and the hour may be when to call it off.
    ["cancel tomorrow's meeting at 3", { date: TOMORROW, time: "15:00", about: ["meeting"] }], ["cancel the gym membership tomorrow at 9", { date: TOMORROW, time: "09:00", about: ["gym", "membership"] }],
    ["cancel my 3 o'clock meeting tomorrow", { date: TOMORROW, time: "15:00", about: ["meeting"] }],
  ],
  tr: [
    ["yarın 3'te toplantıyı iptal et", { date: TOMORROW, time: "15:00", about: ["toplantiyi"] }], ["pazartesi dişçiyi iptal et", { date: "2026-12-28", about: ["disciyi"] }],
    // Today's mails, deleted at five.
    ["bugünkü mailleri 5'te sil", { date: "2026-12-26", time: "17:00", about: ["mailleri"] }], ["yarın 9'da aboneliği iptal et", { date: TOMORROW, time: "09:00", about: ["aboneligi"] }],
    ["yarın 10'da eski dosyaları sil", { date: TOMORROW, time: "10:00", about: ["eski", "dosyalari"] }],
  ],
  de: [
    ["sag das Meeting morgen um 3 ab", { date: TOMORROW, time: "15:00", about: ["meeting"] }], ["lösche den Termin morgen um 15 Uhr", { date: TOMORROW, time: "15:00", about: ["termin"] }],
    ["den Termin am Montag absagen", { date: "2026-12-28", about: ["termin"] }], ["streich den Zahnarzt morgen", { date: TOMORROW, about: ["zahnarzt"] }],
  ],
  es: [["cancela la reunión mañana a las 3", { date: TOMORROW, time: "15:00", about: ["reunion"] }]],
  fr: [["annule la réunion demain à 15h", { date: TOMORROW, time: "15:00", about: ["reunion"] }]],
  id: [["batalkan rapat besok jam 3", { date: TOMORROW, time: "15:00", about: ["rapat"] }], ["batalkan rapat besok", { date: TOMORROW, about: ["rapat"] }]],
  it: [["annulla la riunione domani alle 15", { date: TOMORROW, time: "15:00", about: ["riunione"] }]],
  ja: [["明日3時に会議をキャンセルして", { date: TOMORROW, time: "15:00", about: ["会議"] }], ["明日の会議を3時にキャンセルして", { date: TOMORROW, time: "15:00", about: ["会議"] }]],
  ko: [["내일 3시 회의 취소해 줘", { date: TOMORROW, time: "15:00", about: ["회의"] }], ["내일 회의 취소", { date: TOMORROW, about: ["회의"] }]],
  nl: [["annuleer de vergadering morgen om 3 uur", { date: TOMORROW, time: "15:00", about: ["vergadering"] }]],
  pl: [["odwołaj spotkanie jutro o 15", { date: TOMORROW, time: "15:00", about: ["spotkanie"] }]],
  "pt-BR": [["cancela a reunião amanhã às 15h", { date: TOMORROW, time: "15:00", about: ["reuniao"] }], ["desmarca o dentista amanhã às 10", { date: TOMORROW, time: "10:00", about: ["dentista"] }]],
  ru: [["отмени встречу завтра в 3", { date: TOMORROW, time: "15:00", about: ["встречу"] }]],
  uk: [["скасуй зустріч завтра о 15", { date: TOMORROW, time: "15:00", about: ["зустріч"] }]],
  vi: [["hủy cuộc họp ngày mai lúc 3 giờ", { date: TOMORROW, time: "15:00", about: ["cuoc", "hop"] }], ["huy cuoc hop ngay mai luc 3 gio", { date: TOMORROW, time: "15:00", about: ["cuoc", "hop"] }]],
  "zh-Hans": [["明天3点取消会议", { date: TOMORROW, time: "15:00", about: ["会议"] }]],
  "zh-Hant": [["明天3點取消會議", { date: TOMORROW, time: "15:00", about: ["會議"] }]],
};

/** Nothing is taken off: a reminder to do so, not to do so, or nothing that says what. */
const NONE = {
  en: [
    "remind me to cancel the meeting at 3", "don't cancel the 3pm meeting", "note: cancel the gym tomorrow", "cancel", "how do I cancel the 3pm meeting", "never delete the 5 minute timer",
    "pause the music", "stop", "cancel that", "no timer for 5 minutes", "why was tomorrow's meeting cancelled",
  ],
  tr: [
    "yarın 3'te toplantıyı iptal etmeyi hatırlat", "yarın 3'teki toplantıyı iptal etme", "iptal et", "not: yarınki toplantıyı iptal et", "toplantı neden iptal edildi",
    "yarın saat 3'teki toplantıyı iptal etmeyi unutma", "müziği kapat", "ışığı kapat", "sil", "hepsini sil",
  ],
  de: ["erinnere mich morgen um 3 daran, das Meeting abzusagen", "sag das Meeting morgen um 3 nicht ab", "absagen"],
  es: ["recuérdame cancelar la reunión de mañana a las 3", "no canceles la reunión de mañana a las 3"],
  fr: ["rappelle-moi d'annuler la réunion de demain à 15h", "n'annule pas la réunion de demain à 15h", "efface tout"],
  id: ["ingatkan aku besok jam 3 untuk membatalkan rapat", "jangan batalkan rapat besok jam 3"],
  it: ["ricordami di annullare la riunione di domani alle 15", "non annullare la riunione di domani alle 15"],
  ja: ["明日3時に会議をキャンセルするようリマインドして", "明日3時の会議をキャンセルしないで"],
  ko: ["내일 3시에 회의 취소하라고 알려 줘", "내일 3시 회의 취소하지 마"],
  nl: ["herinner me morgen om 3 uur om de vergadering te annuleren", "annuleer de vergadering van morgen niet"],
  pl: ["przypomnij mi jutro o 15, żeby odwołać spotkanie", "nie odwołuj spotkania jutro o 15"],
  "pt-BR": ["me lembre de cancelar a reunião de amanhã às 15h", "não cancele a reunião de amanhã às 15h"],
  ru: ["напомни завтра в 3 отменить встречу", "не отменяй встречу завтра в 3"],
  uk: ["нагадай завтра о 15 скасувати зустріч", "не скасовуй зустріч завтра о 15"],
  vi: ["nhắc tôi ngày mai lúc 3 giờ hủy cuộc họp", "đừng hủy cuộc họp ngày mai lúc 3 giờ"],
  "zh-Hans": ["明天3点提醒我取消会议", "不要取消明天下午3点的会议"],
  "zh-Hant": ["明天3點提醒我取消會議", "不要取消明天下午3點的會議"],
};

const has = (cancel, want, line) => {
  for (const [key, value] of Object.entries(want)) assert.deepEqual(cancel[key], value, `${line}: ${key}`);
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: what can only be taken off is no reminder, typed or said`, () => {
    for (const [line, want] of SURE[lang]) {
      const cancel = cancelIn(line, NOW, lang);
      assert.ok(cancel?.sure, line);
      has(cancel, want, line);
      const ways = understand(line, NOW, lang);
      assert.deepEqual(ways.map((w) => w.do), ["ask", "note", "search"], line);
      assert.equal(ways[1].when, null, line);
      assert.equal(plainWish(line, NOW, lang), null, line);
      assert.equal(orderIn(line, NOW, lang), null, line);
    }
  });
  test(`${lang}: what may be a reminder to call it off stays one, and is known as either`, () => {
    for (const [line, want] of MAYBE[lang]) {
      const cancel = cancelIn(line, NOW, lang);
      assert.ok(cancel && !cancel.sure, line);
      has(cancel, want, line);
      const [first] = understand(line, NOW, lang);
      assert.deepEqual([first.do, first.when?.date], ["note", want.date], line);
    }
  });
  test(`${lang}: a reminder to take it off, and not to take it off, take nothing off`, () => {
    for (const line of NONE[lang]) assert.equal(cancelIn(line, NOW, lang), null, line);
  });
}

const note = (id, text, date, time, more = {}) => ({ id, text, date, time, done: false, ...more });
const AGENDA = [
  note("a", "Toplantı", TOMORROW, "15:00"),
  note("b", "Dişçi", "2026-12-28", "10:00"),
  note("c", "Ekip toplantısı", "2026-12-29", "09:30"),
  note("d", "Toplantı", TOMORROW, "15:00", { done: true }),
  note("e", "Spor", "2026-12-26", "19:00"),
  note("f", "Haftalık rapor", "2026-12-28", "09:00", { repeat: { every: "week", on: [1], since: "2026-11-02" } }),
  note("g", "Eski toplantı", "2026-12-20", "15:00"),
  note("h", "Gece nöbeti", TOMORROW, "03:00"),
];
const TIMERS = [
  { id: "t1", text: "çay", at: NOW.getTime() + 4 * 60_000, length: MIN5 },
  { id: "t2", text: "", at: NOW.getTime() + 20 * 60_000, length: 25 * 60_000 },
];
const meant = (line, lang = "tr", notes = AGENDA, timers = TIMERS) => {
  const { notes: n, timers: t } = meantBy(cancelIn(line, NOW, lang), notes, timers, NOW, lang);
  // A timer rings sooner than a note does.
  return [...t, ...n].map((x) => x.id);
};

test("exactly what matches is found: by its day, its hour, its length and its words", () => {
  assert.deepEqual(meant("Yarın saat 3'teki toplantıyı iptal et"), ["a"]);
  assert.deepEqual(meant("yarın 3'te toplantıyı iptal et"), ["a"]);
  assert.deepEqual(meant("5 dk sayacı iptal et"), ["t1"]);
  assert.deepEqual(meant("çay sayacını durdur"), ["t1"]);
  assert.deepEqual(meant("25 dakikalık sayacı durdur"), ["t2"]);
  assert.deepEqual(meant("pazartesi dişçiyi iptal et"), ["b"]);
  assert.deepEqual(meant("pazartesi günkü dişçiyi iptal et"), ["b"]);
  assert.deepEqual(meant("sonraki toplantıyı iptal et"), ["a", "c"]);
  assert.deepEqual(meant("süt notunu sil", "tr", [note("m", "Süt al", TOMORROW, null), note("n", "Ekmek al", TOMORROW, null)]), ["m"]);
  assert.deepEqual(meant("bugün 7'deki sporu iptal et"), ["e"]);
  assert.deepEqual(meant("cancel tomorrow's 3pm meeting", "en", [note("m", "Team meeting", TOMORROW, "15:00"), note("n", "Meeting", "2026-12-28", "15:00")]), ["m"]);
  assert.deepEqual(meant("delete the dentist appointment on monday", "en", [note("m", "Dentist appointment", "2026-12-28", "10:00")]), ["m"]);
  assert.deepEqual(meant("明日3時の会議をキャンセルして", "ja", [note("m", "定例会議", TOMORROW, "15:00"), note("n", "歯医者", TOMORROW, "15:00")]), ["m"]);
  assert.deepEqual(meant("取消明天下午3点的会议", "zh-Hans", [note("m", "周会议", TOMORROW, "15:00")]), ["m"]);
  assert.deepEqual(meant("내일 3시의 회의를 취소해", "ko", [note("m", "팀 회의", TOMORROW, "15:00")]), ["m"]);
  assert.deepEqual(meant("отмени встречу завтра в 3", "ru", [note("m", "Встреча с Аней", TOMORROW, "15:00")]), ["m"]);
});

test("several are all found, the next first, and what is done or of a day gone by is none of them", () => {
  assert.deepEqual(meant("toplantıyı iptal et"), ["a", "c"]);
  assert.deepEqual(meant("sayacı durdur"), ["t1", "t2"]);
  assert.deepEqual(meant("yarınki notları sil"), ["h", "a"]);
});

test("an hour that is said without its half of the day fits both, and one that comes again fits the day it falls on", () => {
  assert.deepEqual(meant("yarın saat 3'tekini iptal et"), ["h", "a"]);
  assert.deepEqual(meant("yarın saat 3'teki nöbeti iptal et"), ["h"]);
  assert.deepEqual(meant("pazartesi 9'daki raporu sil"), ["f"]);
  assert.deepEqual(meant("4 Ocak'taki raporu sil"), ["f"]);
});

test("a part of the day stands for all its hours", () => {
  const meals = [note("m", "Akşam yemeği", "2026-12-26", "20:30"), note("n", "Yemek", "2026-12-26", "12:30"), note("o", "Akşam yemeği", TOMORROW, "20:30")];
  assert.deepEqual(meant("bu akşamki yemeği iptal et", "tr", meals), ["m"]);
  assert.deepEqual(meant("akşam 8'deki yemeği iptal et", "tr", meals), []);
  assert.deepEqual(meant("cancel tonight's dinner", "en", [note("m", "Dinner with Sam", "2026-12-26", "19:30"), note("n", "Dinner", TOMORROW, "19:30")]), ["m"]);
  assert.deepEqual(meant("cancel tomorrow morning's standup", "en", [note("m", "Standup", TOMORROW, "09:30"), note("n", "Standup", TOMORROW, "16:00")]), ["m"]);
  assert.deepEqual(meant("今夜の飲み会をキャンセル", "ja", [note("m", "飲み会", "2026-12-26", "19:00"), note("n", "飲み会", TOMORROW, "19:00")]), ["m"]);
});

test("a length is how long a timer was set for, and counted from now it is when something rings", () => {
  const call = [note("m", "Call", "2026-12-26", "15:50"), note("n", "Call", "2026-12-26", "17:00")];
  assert.deepEqual(meant("cancel the reminder in 20 minutes", "en", call), ["t2", "m"]);
  assert.deepEqual(meant("cancel the 20 minute timer", "en", call), []);
  assert.deepEqual(meant("cancel the 25 minute timer", "en", call), ["t2"]);
  assert.deepEqual(meant("5 dakikalık alarmı iptal et", "tr"), ["t1"]);
  assert.deepEqual(meant("20 dk sonraki aramayı iptal et", "tr", [note("m", "Arama", "2026-12-26", "15:50")], []), ["m"]);
});

test("where nothing matches, nothing is found: no other day, no other hour, no other word", () => {
  assert.deepEqual(meant("yarın saat 4'teki toplantıyı iptal et"), []);
  assert.deepEqual(meant("bugünkü toplantıyı iptal et"), []);
  assert.deepEqual(meant("Yarın saat 3'teki yemeği iptal et"), []);
  assert.deepEqual(meant("10 dk sayacı iptal et"), []);
  assert.deepEqual(meant("5 dk sayacı iptal et", "tr", AGENDA, []), []);
  assert.deepEqual(meant("kahve sayacını durdur"), []);
});

test("a thing without a word of its own is a timer that runs, or a note that rings today", () => {
  assert.deepEqual(meant("alarmı kapat"), ["t1", "t2", "e"]);
  assert.deepEqual(meant("cancel the alarm", "en", [note("m", "Wake up", "2026-12-27", "07:00")], []), []);
});

test("the brief's lines", () => {
  for (const line of ["Yarın saat 3'teki toplantıyı iptal et", "5 dk sayacı iptal et"]) {
    assert.ok(cancelIn(line, NOW, "tr")?.sure, line);
    assert.ok(!understand(line, NOW, "tr").some((w) => w.do === "timer" || (w.do === "note" && w.when)), line);
  }
});

test("English is typed in every language, to take something off as well", () => {
  for (const lang of Object.keys(LANGS)) {
    assert.deepEqual(cancelIn("cancel the 5 minute timer", NOW, lang)?.of, "timer", lang);
    assert.ok(cancelIn("cancel tomorrow's 3pm meeting", NOW, lang)?.sure, lang);
  }
});

test("every language has its words for taking something off, each once, and none of them looks behind", () => {
  for (const lang of Object.keys(LANGS)) {
    const { drop, timers, small, no, its } = CANCEL_WORDS[lang];
    for (const [name, list] of Object.entries({ drop, timers, small, no })) {
      const all = list.split("|");
      assert.ok(all.every((x) => x.trim() === x && x), `${lang} ${name}`);
      assert.equal(new Set(all).size, all.length, `${lang} ${name}: ${all.filter((x, i) => all.indexOf(x) !== i)}`);
    }
    assert.ok(drop.split("|").every((x) => x.split("…").length === 2), lang);
    // What counts down is one of the things that are set and stopped.
    const things = NOT_WORDS[lang].things.split("|");
    assert.deepEqual(timers.split("|").filter((x) => !things.includes(x)), [], lang);
    assert.ok(!its?.own || !/\(\?<[=!]/.test(its.own.source), lang);
  }
});
