// A time that is taken back for another one: "not in 5 minutes, in 10", "5 dk sonra değil 10 dk sonra", "nicht um 3,
// sondern um 4" (src/core/rather.ts with the words of src/core/rather-words.ts). The line counts as it is meant. And
// beside it what looks alike and is none: "remind me not to eat at 5" is about not eating.

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { rather } = await import("../src/core/rather.ts");
const { RATHER_WORDS } = await import("../src/core/rather-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);

/** The likeliest reading, in short. */
function first(line, lang) {
  const [w] = understand(line, NOW, lang);
  if (w.do === "timer") return `timer ${w.ms / 60_000} ${w.text}`.trim();
  return w.do === "note" ? `note ${w.text}${w.when ? ` @${w.when.date.slice(5)}${w.when.time ? ` ${w.when.time}` : ""}` : ""}` : w.do;
}

/** [As it is typed, as it is meant]: both are read alike, and what is meant is a timer or a note. */
const RATHER = {
  en: [
    ["not in 5 minutes, in 10 minutes remind me", "in 10 minutes remind me"], ["remind me in 10 minutes, not 5", "remind me in 10 minutes"],
    ["remind me not at 3 but at 4 to call the bank", "remind me at 4 to call the bank"], ["not tomorrow but Friday dentist", "Friday dentist"],
    ["dentist tomorrow, no, Friday at 9", "dentist Friday at 9"], ["Friday instead of tomorrow dentist", "Friday dentist"], ["timer 5 minutes, I mean 3 minutes", "timer 3 minutes"],
    ["set a timer for 5 minutes, make that 10", "set a timer for 10 minutes"], ["call mum at 3, sorry, at 4", "call mum at 4"], ["tea in 5 min not 10 min", "tea in 5 min"],
    ["tomorrow at 9 not 8 stand-up", "tomorrow at 9 stand-up"],
  ],
  tr: [
    ["5 dk sonra değil 10 dk sonra hatırlat", "10 dk sonra hatırlat"], ["yarın değil öbür gün toplantı", "öbür gün toplantı"], ["saat 3 değil 4'te ara", "4'te ara"],
    ["5 dakika değil 3 dakika", "3 dakika"], ["3'te değil 4'te annemi ara", "4'te annemi ara"], ["cuma değil cumartesi dişçi", "cumartesi dişçi"],
    ["yarın 9'da değil 10'da toplantı", "yarın 10'da toplantı"], ["10 dk sonra hatırlat, 5 değil", "10 dk sonra hatırlat"], ["yarın yerine cuma dişçi", "cuma dişçi"],
    ["5 değil 10 dk sonra çay", "10 dk sonra çay"], ["bugün değil yarın 15'te bankayı ara", "yarın 15'te bankayı ara"],
  ],
  de: [
    ["erinnere mich nicht in 5 Minuten, sondern in 10 Minuten an den Ofen", "erinnere mich in 10 Minuten an den Ofen"], ["nicht morgen, sondern Freitag Zahnarzt", "Freitag Zahnarzt"],
    ["um 16 Uhr statt um 15 Uhr Zahnarzt", "um 16 Uhr Zahnarzt"], ["Timer 5 Minuten, nein, 3 Minuten", "Timer 3 Minuten"], ["nicht um 3, sondern um 4 Mama anrufen", "um 4 Mama anrufen"],
    ["in 10 Minuten Tee, nicht in 5", "in 10 Minuten Tee"],
  ],
  es: [
    ["no en 5 minutos sino en 10 minutos avísame", "en 10 minutos avísame"], ["no mañana sino el viernes dentista", "el viernes dentista"],
    ["a las 4 en vez de a las 3 llamar a mamá", "a las 4 llamar a mamá"], ["temporizador de 5 minutos, mejor dicho 3 minutos", "temporizador de 3 minutos"],
    ["mañana a las 9, no a las 8, dentista", "mañana a las 9, dentista"],
  ],
  fr: [
    ["pas dans 5 minutes mais dans 10 minutes préviens-moi", "dans 10 minutes préviens-moi"], ["pas demain mais vendredi dentiste", "vendredi dentiste"],
    ["à 16h au lieu de 15h dentiste", "à 16h dentiste"], ["minuteur 5 minutes, non, 3 minutes", "minuteur 3 minutes"], ["demain à 9h, pas à 8h, dentiste", "demain à 9h, dentiste"],
  ],
  id: [
    ["ingatkan saya bukan 5 menit lagi tapi 10 menit lagi untuk cek oven", "ingatkan saya 10 menit lagi untuk cek oven"], ["bukan besok tapi Jumat dokter gigi", "Jumat dokter gigi"],
    ["jam 4 bukan jam 3 telepon ibu", "jam 4 telepon ibu"], ["timer 5 menit, eh, 3 menit", "timer 3 menit"],
  ],
  it: [
    ["non tra 5 minuti ma tra 10 minuti avvisami", "tra 10 minuti avvisami"], ["non domani ma venerdì dentista", "venerdì dentista"], ["alle 16 invece che alle 15 dentista", "alle 16 dentista"],
    ["timer 5 minuti, anzi 3 minuti", "timer 3 minuti"],
  ],
  ja: [
    ["5分後じゃなくて10分後にオーブンを見る", "10分後にオーブンを見る"], ["明日ではなく金曜日に歯医者", "金曜日に歯医者"], ["15時じゃなくて16時に母に電話", "16時に母に電話"], ["5分ではなく3分タイマー", "3分タイマー"],
  ],
  ko: [
    ["5분 후 말고 10분 후에 알려 줘", "10분 후에 알려 줘"], ["내일 말고 금요일에 치과", "금요일에 치과"], ["3시가 아니라 4시에 엄마한테 전화", "4시에 엄마한테 전화"], ["5분 말고 3분 타이머", "3분 타이머"],
  ],
  nl: [
    ["niet over 5 minuten maar over 10 minuten thee", "over 10 minuten thee"], ["niet morgen maar vrijdag tandarts", "vrijdag tandarts"],
    ["om 4 uur in plaats van om 3 uur mama bellen", "om 4 uur mama bellen"], ["timer 5 minuten, nee, 3 minuten", "timer 3 minuten"],
  ],
  pl: [
    ["nie za 5 minut, tylko za 10 minut herbata", "za 10 minut herbata"], ["nie jutro, tylko w piątek dentysta", "w piątek dentysta"],
    ["o 16 zamiast o 15 zadzwonić do mamy", "o 16 zadzwonić do mamy"], ["minutnik 5 minut, nie, 3 minuty", "minutnik 3 minuty"],
  ],
  "pt-BR": [
    ["me avisa em 10 minutos, não em 5 minutos", "me avisa em 10 minutos"], ["não amanhã, mas sexta dentista", "sexta dentista"],
    ["às 16h em vez de às 15h ligar para a mãe", "às 16h ligar para a mãe"], ["timer 5 minutos, não, 3 minutos", "timer 3 minutos"],
  ],
  ru: [
    ["не через 5 минут, а через 10 минут чай", "через 10 минут чай"], ["не завтра, а в пятницу стоматолог", "в пятницу стоматолог"], ["в 16:00 вместо 15:00 позвонить маме", "в 16:00 позвонить маме"],
    ["таймер 5 минут, нет, 3 минуты", "таймер 3 минуты"],
  ],
  uk: [
    ["не через 5 хвилин, а через 10 хвилин чай", "через 10 хвилин чай"], ["не завтра, а в п'ятницю стоматолог", "в п'ятницю стоматолог"],
    ["о 16:00 замість 15:00 подзвонити мамі", "о 16:00 подзвонити мамі"], ["таймер 5 хвилин, ні, 3 хвилини", "таймер 3 хвилини"],
  ],
  vi: [
    ["không phải 5 phút nữa mà là 10 phút nữa uống trà", "10 phút nữa uống trà"], ["không phải ngày mai mà là thứ sáu nha sĩ", "thứ sáu nha sĩ"],
    ["lúc 4 giờ chiều chứ không phải 3 giờ chiều gọi mẹ", "lúc 4 giờ chiều gọi mẹ"], ["hẹn giờ 5 phút, à không, 3 phút", "hẹn giờ 3 phút"],
  ],
  "zh-Hans": [
    ["不是5分钟后，是10分钟后提醒我看烤箱", "10分钟后提醒我看烤箱"], ["不是明天而是周五看牙医", "周五看牙医"], ["下午4点而不是下午3点给妈妈打电话", "下午4点给妈妈打电话"], ["倒计时5分钟，不对，3分钟", "倒计时3分钟"],
  ],
  "zh-Hant": [
    ["不是5分鐘後，是10分鐘後提醒我看烤箱", "10分鐘後提醒我看烤箱"], ["不是明天而是週五看牙醫", "週五看牙醫"], ["下午4點而不是下午3點打電話給媽媽", "下午4點打電話給媽媽"], ["倒數5分鐘，不對，3分鐘", "倒數3分鐘"],
  ],
};

/** The time is taken back, and no other is said: nothing is set for it. */
const DENIED = {
  en: ["not tomorrow", "the meeting is not at 5", "remind me to call, not at 5"],
  tr: ["toplantı yarın değil", "saat 5'te değil", "toplantı 3'te değil mi"],
  de: ["nicht morgen", "das Treffen ist nicht um 5"],
  es: ["la reunión no es mañana", "no a las 5"],
  fr: ["pas demain", "la réunion n'est pas à 17h"],
  ja: ["会議は明日ではなく"],
  ru: ["встреча не завтра"],
  "zh-Hans": ["会议不是明天"],
};

/** What only looks like one: [the line, what it is]. */
const NONE = {
  en: [
    ["remind me not to eat at 5", "note not to eat @12-26 17:00"], ["no sugar tomorrow at 9", "note no sugar @12-27 09:00"], ["tomorrow at 9 no sugar", "note no sugar @12-27 09:00"],
    ["don't forget the meeting tomorrow at 3", "note the meeting @12-27 15:00"], ["buy the red pen, not the blue one, tomorrow", "note buy the red pen, not the blue one @12-27"],
    ["wait for Sam at 5", "note wait for Sam @12-26 17:00"], ["sorry, call mum at 5", "note sorry, call mum @12-26 17:00"],
  ],
  tr: [
    ["kırmızı değil mavi kalem al yarın", "note kırmızı değil mavi kalem al @12-27"], ["yarın 9'da geç kalma", "note geç kalma @12-27 09:00"], ["5'te şeker yeme", "note şeker yeme @12-26 17:00"],
    ["yarın toplantı yok 5'te ara", "note toplantı yok ara @12-27 17:00"], ["3'te dur 4'te kalk", "note dur 4'te kalk @12-27 03:00"],
  ],
  de: [["morgen um 9 nicht verschlafen", "note nicht verschlafen @12-27 09:00"], ["erinnere mich morgen um 8, nicht zu rauchen", "note nicht zu rauchen @12-27 08:00"]],
  es: [["mañana a las 9 no desayunar", "note no desayunar @12-27 09:00"], ["recuérdame no fumar a las 8", "note no fumar @12-26 20:00"]],
  fr: [["demain à 9h ne pas manger", "note ne pas manger @12-27 09:00"], ["rappelle-moi de ne pas fumer à 20h", "note ne pas fumer @12-26 20:00"]],
  it: [["domani alle 9 non fare colazione", "note non fare colazione @12-27 09:00"]],
  nl: [["morgen om 9 uur niet eten", "note niet eten @12-27 09:00"]],
  pl: [["jutro o 9 nie jeść", "note nie jeść @12-27 09:00"]],
  "pt-BR": [["amanhã às 9 não comer", "note não comer @12-27 09:00"]],
  ru: [["завтра в 9 не есть", "note не есть @12-27 09:00"]],
  uk: [["завтра о 9 не їсти", "note не їсти @12-27 09:00"]],
  id: [["besok jam 9 jangan makan", "note jangan makan @12-27 09:00"]],
  vi: [["ngày mai lúc 9 giờ không ăn sáng", "note không ăn sáng @12-27 09:00"]],
  ja: [["明日9時 朝食を食べない", "note 朝食を食べない @12-27 09:00"]],
  ko: [["내일 9시 아침 안 먹기", "note 안 먹기 @12-27 09:00"]],
  "zh-Hans": [["明天9点不吃早饭", "note 不吃早饭 @12-27 09:00"]],
  "zh-Hant": [["明天9點不吃早餐", "note 不吃早餐 @12-27 09:00"]],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: a time that is taken back for another counts as the other`, () => {
    const wrong = RATHER[lang].flatMap(([typed, meant]) => {
      const [got, want] = [first(typed, lang), first(meant, lang)];
      return got === want && /^(?:timer|note) /.test(`${want} `) ? [] : [`${typed}\n    want ${want}\n    got  ${got}`];
    });
    assert.equal(wrong.length, 0, `\n  ${wrong.join("\n  ")}`);
    // Said out loud it is the same wish.
    for (const [typed, meant] of RATHER[lang]) assert.deepEqual(plainWish(typed, NOW, lang), plainWish(meant, NOW, lang), typed);
  });
  test(`${lang}: what only looks like it stays as it is`, () => {
    assert.deepEqual((NONE[lang] ?? []).map(([line]) => [line, first(line, lang)]), NONE[lang] ?? []);
    for (const [line] of NONE[lang] ?? []) assert.equal(rather(line, NOW, lang), null, line);
  });
}

for (const [lang, lines] of Object.entries(DENIED)) {
  test(`${lang}: a time that is only taken back sets nothing`, () => {
    for (const line of lines) {
      const ways = understand(line, NOW, lang);
      assert.deepEqual(ways.map((w) => w.do), ["ask", "note", "search"], line);
      assert.deepEqual(ways[1], { do: "note", text: line, when: null }, line);
      assert.equal(plainWish(line, NOW, lang), null, line);
    }
  });
}

test("the brief's lines", () => {
  assert.deepEqual(understand("5 dk sonra değil 10 dk sonra hatırlat", NOW, "tr")[0], { do: "timer", ms: 600_000, text: "" });
  assert.deepEqual(understand("not in 5 minutes, in 10 minutes remind me", NOW, "en")[0], { do: "timer", ms: 600_000, text: "" });
  assert.deepEqual(understand("5 dakika değil 3 dakika", NOW, "tr")[0], { do: "timer", ms: 180_000, text: "" });
  assert.equal(first("yarın değil öbür gün toplantı", "tr"), "note toplantı @12-28");
  assert.equal(first("saat 3 değil 4'te ara", "tr"), "note ara @12-26 16:00");
});

test("English is typed in every language, with its corrections", () => {
  for (const lang of Object.keys(LANGS)) assert.deepEqual(understand("remind me in 10 minutes, not 5", NOW, lang)[0], { do: "timer", ms: 600_000, text: "" }, lang);
});

test("a number that stands alone takes the place of the one before", () => {
  assert.deepEqual(rather("set a timer for 5 minutes, make that 10", NOW, "en"), { line: "set a timer for 10 minutes" });
  assert.deepEqual(rather("saat 5 değil 6 toplantı", NOW, "tr"), { line: "saat 6 toplantı" });
  assert.deepEqual(rather("yarın 9'da değil 10'da toplantı", NOW, "tr"), { line: "yarın 10'da toplantı" });
});

test("every language has its words, each once, and says where the time stands", () => {
  for (const lang of Object.keys(LANGS)) {
    const { not, oops, but } = RATHER_WORDS[lang];
    for (const [name, list] of Object.entries({ not, oops, ...(but ? { but } : {}) })) {
      const all = list.split("|");
      assert.ok(all.every((x) => x.trim() === x && x), `${lang} ${name}`);
      assert.equal(new Set(all).size, all.length, `${lang} ${name}: ${all.filter((x, i) => all.indexOf(x) !== i)}`);
    }
    assert.ok(not.split("|").every((x) => /^…[^…]+$|^[^…]+…$/.test(x)), `${lang}: ${not}`);
    assert.ok(!`${oops}|${but ?? ""}`.includes("…"), lang);
  }
});
