// A day of theirs that somebody mentions in passing (src/core/occasion.ts): what it is, when, and what is none of the
// mascot's business. The clock stands at three in the afternoon on Tuesday, 29 December 2026: Friday is 1 January.

import assert from "node:assert/strict";
import test from "node:test";

const { KINDS, LONGEST, mentioned } = await import("../src/core/occasion.ts");
const { learnWords, wordsIn } = await import("../src/core/chat-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

const NOW = new Date(2026, 11, 29, 15, 0);
const TOMORROW = "2026-12-30";
const THURSDAY = "2026-12-31";
const FRIDAY = "2027-01-01";
const SATURDAY = "2027-01-02";
const SUNDAY = "2027-01-03";
for (const lang of Object.keys(LANGS)) await learnWords(lang);
const day = (line, lang, kept = []) => mentioned(line, NOW, lang, kept).ahead;

/** Each: the line, its kind, its day and time, and the words that are kept of it. */
const SAID = {
  tr: [
    ["cuma günü sınavım var", "exam", FRIDAY, null, "sınavım var"], ["yarın 10'da iş görüşmem var", "interview", TOMORROW, "10:00", "iş görüşmem var"], ["yarın sınavım var ama hiç çalışmadım", "exam", TOMORROW, null, "sınavım var"],
    ["yarın iş görüşmem var ne giysem", "interview", TOMORROW, null, "iş görüşmem var"], ["yarın annemin doğum günü", "birthday", TOMORROW, null, "annemin doğum günü"], ["ayın 15'inde taşınıyoruz", "move", "2027-01-15", null, "taşınıyoruz"],
    ["Cumartesi Ayşe'nin düğünü var", "party", SATURDAY, null, "Ayşe'nin düğünü var"], ["perşembe yarışmam var dua et", "match", THURSDAY, null, "yarışmam var"], ["bugün akşam 8'de maç var", "match", "2026-12-29", "20:00", "maç var"],
    ["yarin sinavim var", "exam", TOMORROW, null, "sinavim var"], ["YARIN MÜLAKATIM VAR", "interview", TOMORROW, null, "MÜLAKATIM VAR"], ["yarın önemli bir toplantım var", "meeting", TOMORROW, null, "önemli bir toplantım var"],
    ["cuma tatile çıkıyoruz", "trip", FRIDAY, null, "tatile çıkıyoruz"], ["haftaya perşembe sunumum var", "talk", "2027-01-07", null, "sunumum var"], ["yarın 14:30'da randevum var", "appointment", TOMORROW, "14:30", "randevum var"], ["I have an exam tomorrow", "exam", TOMORROW, null, "I have an exam"],
  ],
  en: [
    ["I have a job interview tomorrow at 10", "interview", TOMORROW, "10:00", "I have a job interview"], ["my exam is on friday", "exam", FRIDAY, null, "my exam"], ["I have an exam tomorrow and I haven't studied at all", "exam", TOMORROW, null, "I have an exam"],
    ["it's my mom's birthday tomorrow", "birthday", TOMORROW, null, "my mom's birthday"], ["my mom and dad's anniversary is on Friday", "party", FRIDAY, null, "my mom and dad's anniversary"], ["We're moving house on Saturday", "move", SATURDAY, null, "We're moving house"],
    ["I have a system design interview on Thursday", "interview", THURSDAY, null, "I have a system design interview"], ["so nervous, my driving test is tomorrow", "exam", TOMORROW, null, "my driving test"], ["we fly to Rome on Friday", "trip", FRIDAY, null, "we fly to Rome"],
    ["final exam tomorrow morning wish me luck", "exam", TOMORROW, "09:00", "final exam"], ["got a big game tonight", "match", "2026-12-29", "19:00", "got a big game"],
  ],
  de: [["Freitag habe ich eine Prüfung", "exam", FRIDAY, null, "ich habe eine Prüfung"], ["Am Samstag ziehen wir um", "move", SATURDAY, null, "wir ziehen um"], ["morgen hat Max Geburtstag", "birthday", TOMORROW, null, "Max hat Geburtstag"], ["Am Sonntag ist die Hochzeit von Anna", "party", SUNDAY, null, "die Hochzeit von Anna"]],
  es: [["el viernes tengo un examen", "exam", FRIDAY, null, "tengo un examen"], ["mañana es el cumpleaños de mi madre", "birthday", TOMORROW, null, "el cumpleaños de mi madre"], ["mañana tengo una entrevista de trabajo a las 10", "interview", TOMORROW, "10:00", "tengo una entrevista de trabajo"]],
  fr: [["vendredi j'ai un examen", "exam", FRIDAY, null, "j'ai un examen"], ["le mariage de ma sœur est samedi", "party", SATURDAY, null, "le mariage de ma sœur"], ["j'ai rendez-vous demain à 15h", "appointment", TOMORROW, "15:00", "j'ai rendez-vous"]],
  it: [["venerdì ho un esame", "exam", FRIDAY, null, "ho un esame"], ["sabato traslochiamo", "move", SATURDAY, null, "traslochiamo"], ["giovedì discuto la tesi", "talk", THURSDAY, null, "discuto la tesi"]],
  "pt-BR": [["tenho prova no sábado", "exam", SATURDAY, null, "tenho prova"], ["domingo tem jogo", "match", SUNDAY, null, "tem jogo"], ["minha formatura é sexta", "party", FRIDAY, null, "minha formatura"]],
  nl: [["vrijdag heb ik een examen", "exam", FRIDAY, null, "ik heb een examen"], ["morgen is mama jarig", "birthday", TOMORROW, null, "mama is jarig"], ["zaterdag verhuizen we", "move", SATURDAY, null, "we verhuizen"]],
  pl: [["w piątek mam egzamin", "exam", FRIDAY, null, "mam egzamin"], ["jutro o 10 mam rozmowę kwalifikacyjną", "interview", TOMORROW, "10:00", "mam rozmowę kwalifikacyjną"], ["jutro są urodziny mamy", "birthday", TOMORROW, null, "urodziny mamy"]],
  ru: [["завтра экзамен, а я ничего не выучил", "exam", TOMORROW, null, "экзамен"], ["в субботу мы переезжаем", "move", SATURDAY, null, "мы переезжаем"], ["завтра мой рейс в 7 утра", "trip", TOMORROW, "07:00", "мой рейс"]],
  uk: [["у п'ятницю в мене іспит", "exam", FRIDAY, null, "в мене іспит"], ["завтра о 10 співбесіда", "interview", TOMORROW, "10:00", "співбесіда"], ["у суботу весілля сестри", "party", SATURDAY, null, "весілля сестри"]],
  vi: [["thứ sáu mình có bài thi", "exam", FRIDAY, null, "mình có bài thi"], ["mai là sinh nhật mẹ", "birthday", TOMORROW, null, "sinh nhật mẹ"], ["ngày mai mình thi mà chưa học gì", "exam", TOMORROW, null, "mình thi"]],
  id: [["Jumat aku ada ujian", "exam", FRIDAY, null, "aku ada ujian"], ["besok ulang tahun ibuku", "birthday", TOMORROW, null, "ulang tahun ibuku"], ["besok ujian tapi aku belum belajar", "exam", TOMORROW, null, "ujian"]],
  ja: [["金曜日に試験がある", "exam", FRIDAY, null, "試験がある"], ["明日試験だけど全然勉強してない", "exam", TOMORROW, null, "試験"], ["金曜日から旅行", "trip", FRIDAY, null, "旅行"], ["明日デートなんだ", "appointment", TOMORROW, null, "デートなんだ"]],
  ko: [["금요일에 시험이 있어", "exam", FRIDAY, null, "시험이 있어"], ["내일 시험인데 하나도 공부 안 했어", "exam", TOMORROW, null, "시험"], ["토요일에 이사해", "move", SATURDAY, null, "이사해"]],
  "zh-Hans": [["周五我有考试", "exam", FRIDAY, null, "我有考试"], ["明天是妈妈的生日", "birthday", TOMORROW, null, "妈妈的生日"], ["明天考试但是我还没复习", "exam", TOMORROW, null, "考试"]],
  "zh-Hant": [["週五我有考試", "exam", FRIDAY, null, "我有考試"], ["明天10點有面試", "interview", TOMORROW, "10:00", "有面試"], ["週六是我姊姊的婚禮", "party", SATURDAY, null, "我姊姊的婚禮"]],
};

/** An illness, a death, a court, a breakup; their own birthday; a task, a question, something that has been or isn't so. */
const LEFT_ALONE = {
  tr: ["yarın doktor randevum var", "cuma günü cenaze var", "yarın mahkemem var", "cuma günü diş randevum var", "cuma boşanma davam var", "cuma günü sevgilimden ayrıldım sınavım da var", "dedem öldü cuma günü sınavım da var", "yarın sunumu hazırla", "yarın sınava çalışmam lazım", "cuma doğum günü hediyesi al", "yarın sınavım var mı", "yarın maç kaçta", "sınavım var", "dün sınavım vardı", "her cuma maçım var", "yarın doğum günüm", "bana yarınki sunum için metin yaz", "yarın sınav yok", "yarın toplantı var", "hatırlat yarın sınavım var", "Maçka'da buluşuyoruz yarın", "yarın veritabanı taşınıyor", "yazılımı yarın yayınla"],
  en: ["I have a doctor's appointment tomorrow", "the funeral is on friday", "court tomorrow", "surgery tomorrow, and an exam on friday", "divorce hearing on friday", "blood test tomorrow", "I need to buy a birthday present tomorrow", "remind me about the exam tomorrow", "when is my exam tomorrow", "do I have an exam tomorrow?", "I had an exam yesterday", "every friday I have a match", "my birthday is tomorrow", "prepare the presentation for tomorrow", "no exam tomorrow", "fix the race condition tomorrow", "write a test tomorrow", "meeting tomorrow at 10", "release the game on friday", "I'm moving the files tomorrow", "review my presentation by friday", "what should I wear to my job interview tomorrow"],
  de: ["morgen Zahnarzt um 9", "Freitag Beerdigung", "Ich habe morgen Geburtstag", "am Freitag Gerichtstermin", "morgen für die Prüfung lernen", "wann ist die Prüfung morgen", "morgen keine Prüfung", "gestern war die Prüfung"],
  es: ["mañana tengo cita con el médico", "el viernes es el funeral", "mañana es mi cumpleaños", "tengo examen mañana?", "comprar regalo de cumpleaños el viernes", "mañana no tengo examen"],
  fr: ["rendez-vous chez le médecin demain", "l'enterrement est vendredi", "audience au tribunal vendredi", "c'est mon anniversaire demain", "réviser pour l'examen de demain", "je n'ai pas d'examen demain"],
  it: ["domani ho una visita medica", "venerdì c'è il funerale", "domani è il mio compleanno", "studiare per l'esame di domani", "domani non ho esami"],
  "pt-BR": ["amanhã tenho consulta com o médico", "sexta é o velório", "amanhã é meu aniversário", "estudar para a prova de amanhã", "amanhã não tenho prova"],
  nl: ["morgen naar de dokter", "vrijdag is de begrafenis", "morgen ben ik jarig", "leren voor het examen van morgen", "morgen geen examen"],
  pl: ["jutro wizyta u lekarza", "w piątek pogrzeb", "jutro mam urodziny", "uczyć się do egzaminu na jutro", "jutro nie mam egzaminu"],
  ru: ["завтра к врачу", "в пятницу похороны", "завтра у меня день рождения", "готовиться к экзамену завтра", "завтра нет экзамена"],
  uk: ["завтра до лікаря", "у п'ятницю похорон", "завтра в мене день народження", "готуватися до іспиту завтра", "завтра немає іспиту"],
  vi: ["mai mình đi khám bác sĩ", "thứ sáu có đám tang", "mai là sinh nhật mình", "ôn thi cho ngày mai", "mai không có bài thi", "mai thì sao"],
  id: ["besok ke dokter", "Jumat ada pemakaman", "besok aku ulang tahun", "belajar buat ujian besok", "besok tidak ada ujian"],
  ja: ["明日病院に行く", "金曜日は葬式", "明日は私の誕生日", "明日の試験の勉強をする", "明日は試験がない", "明日アップデートがある"],
  ko: ["내일 병원 가", "금요일에 장례식이 있어", "내일 내 생일이야", "내일 시험 공부해야 해", "내일 시험 없어"],
  "zh-Hans": ["明天去医院", "周五有葬礼", "明天是我的生日", "复习明天的考试", "明天没有考试", "明天有考试吗"],
  "zh-Hant": ["明天去醫院", "週五有告別式", "明天是我的生日", "複習明天的考試", "明天沒有考試", "明天有考試嗎"],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: a day that is mentioned in passing is heard, and what is none of its business is not`, () => {
    for (const [line, kind, date, time, said] of SAID[lang]) assert.deepEqual(day(line, lang), { kind, said, date, time }, line);
    for (const line of LEFT_ALONE[lang]) assert.equal(day(line, lang), null, line);
  });
  test(`${lang}: there are words for every kind, and for what stands against it`, () => {
    const words = wordsIn(lang).days;
    for (const kind of KINDS) assert.ok(words[kind], `${lang} ${kind}`);
    for (const of of ["own", "never", "other", "off", "moved", "over", "none", "joins"]) assert.ok(words[of], `${lang} ${of}`);
  });
}

test("whoever isn't well, and a line that is a story or a text, is let be", () => {
  for (const line of ["i feel really sad, exam tomorrow", "i want to die, exam tomorrow", `tomorrow I have an exam ${"and then some more ".repeat(20)}`, "exam tomorrow\nmatch on friday"]) assert.equal(day(line, "en"), null, line);
});

test("as much of the words is kept as both sides agree on, and the day lies ahead, within a year", () => {
  const { said } = day(`tomorrow we celebrate the anniversary of ${"my dear old uncle ".repeat(5)}`, "en");
  assert.ok(said.length <= LONGEST && said.endsWith("…"), said);
  assert.equal(day("exam today at 10:00", "en"), null, "that was this morning");
  assert.equal(day("exam today at 17:00", "en")?.time, "17:00");
  assert.equal(day("maçım 2 saat sonra", "tr")?.time, "17:00");
});

const EXAM = { id: 1, kind: "exam", said: "sınavım var", date: FRIDAY, time: null, wished: false };
const MEETING = { id: 2, kind: "meeting", said: "önemli bir toplantım var", date: TOMORROW, time: "10:00", wished: false };
const gone = (line, lang = "tr", kept = [EXAM, MEETING]) => mentioned(line, NOW, lang, kept);

test("what is off is let go, and what is moved goes to its new day", () => {
  assert.deepEqual(gone("sınavım iptal oldu"), { ahead: null, gone: [EXAM], over: false });
  assert.deepEqual(gone("toplantı iptal"), { ahead: null, gone: [MEETING], over: false }, "by a word of what was said");
  assert.deepEqual(gone("cuma günkü sınav ertelendi"), { ahead: null, gone: [EXAM], over: false }, "nobody knows until when");
  const moved = gone("sınav pazartesiye ertelendi");
  assert.deepEqual([moved.gone, moved.ahead?.kind, moved.ahead?.date], [[EXAM], "exam", "2027-01-04"]);
  assert.equal(moved.ahead.said, EXAM.said, "it is still what they called it");
  assert.equal(day("the interview is moved to Monday", "en")?.said, "the interview");
  assert.deepEqual(gone("the exam is cancelled", "en").gone, [EXAM]);
  assert.deepEqual(gone("hava durumu iptal"), { ahead: null, gone: [], over: false });
});

test("who has told how it went is not asked any more, and one that is still ahead stays", () => {
  const today = { ...EXAM, date: "2026-12-29", wished: true };
  assert.deepEqual(gone("sınavım çok iyi geçti", "tr", [today]), { ahead: null, gone: [today], over: true });
  assert.deepEqual(gone("the exam went well", "en", [today]), { ahead: null, gone: [today], over: true });
  assert.deepEqual(gone("sınavım çok iyi geçti").gone, [], "that was another one");
});
