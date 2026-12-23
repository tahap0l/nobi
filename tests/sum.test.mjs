// Sums, measures and money typed in one line (src/core/sum.ts, src/core/money.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const { workOut, readNumber } = await import("../src/core/sum.ts");
const { homeCurrency, moneyText, tradeIn } = await import("../src/core/money.ts");
const plain = (line, lang = "en") => workOut(line, lang)?.plain ?? null;
/** Without the spaces a language puts into its numbers. */
const text = (line, lang = "en") => workOut(line, lang)?.text.replace(/[\u00a0\u202f]/g, " ") ?? null;

test("a sum is worked out by the rules of arithmetic", () => {
  for (const [line, want] of [
    ["2+2", "4"], ["12*7+3", "87"], ["12 x 7", "84"], ["2+3*4", "14"], ["(2+3)*4", "20"], ["2^10", "1024"], ["2^3^2", "512"],
    ["10/4", "2.5"], ["10 ÷ 4", "2.5"], ["0.1+0.2", "0.3"], ["-5+3", "-2"], ["5 - -3", "8"], ["√81+1", "10"], ["12*7=", "84"], ["3/4", "0.75"],
    ["7*(3+", null], ["2+", null], ["hello", null], ["42", null], ["12:30", null], ["1/12/2026", null], ["24.12.2026", null], ["2 eggs", null],
  ]) assert.equal(plain(line), want, line);
  assert.equal(plain("10/0"), null, "no answer is no answer");
  assert.equal(plain(`${"(".repeat(300)}1`), null, "and nothing deep enough to fall into");
});

test("a share is of the number beside it", () => {
  for (const [line, lang, want] of [
    ["18% of 340", "en", "61.2"], ["%18 340", "tr", "61,2"], ["340'ın %18'i", "tr", "61,2"], ["18 % von 340", "de", "61,2"],
    ["what's 15% of 89.90", "en", "13.485"], ["How much is 15% of 89.90?", "en", "13.485"], ["89,90'ın yüzde 15'i", "tr", "13,485"], ["340'ın %18'i kaç eder", "tr", "61,2"], ["15 percent of 340", "de", "51"],
    ["15 Prozent von 340", "de", "51"], ["15 pour cent de 340", "fr", "51"], ["15 процентов от 340", "ru", "51"], ["340の15パーセント", "ja", "51"], ["340的百分之15", "zh-Hans", "51"],
    ["250 + 20 percent", "en", "300"], ["250 artı yüzde", "tr", null], ["15 percentage points", "en", null], ["is 20% of 500 people a lot", "en", null],
    ["250 + 20%", "en", "300"], ["250 - 20%", "en", "200"], ["20% 50", "en", "10"], ["100*5%", "en", "5"],
  ]) assert.equal(plain(line, lang), want, line);
});

test("numbers are read as the language writes them", () => {
  assert.deepEqual(["1.234,5", "1.234", "1,5", "1.5", "1.234.567"].map((n) => readNumber(n, "tr")), [1234.5, 1234, 1.5, 1.5, 1234567]);
  assert.deepEqual(["1,234.5", "1,234", "1,5", "1.234"].map((n) => readNumber(n, "en")), [1234.5, 1234, 1.5, 1.234]);
  assert.equal(text("1.500*3", "tr"), "4.500");
  assert.equal(text("1,500*3", "en"), "4,500");
  assert.equal(text("1 250,50 + 749,50", "fr"), "2 000", "a space between the thousands");
  assert.equal(plain("12 345 678 / 2", "ru"), "6172839");
  assert.equal(plain("1 25 + 3", "fr"), null, "but between any two numbers it is none");
});

test("a measure is turned into the other one, by name or by sign", () => {
  for (const [line, lang, want] of [
    ["10 km mi", "en", "6.21 miles"], ["10 km in miles", "en", "6.21 miles"], ["10 km", "en", "6.21 miles"], ["10 km kaç mil", "tr", "6,21 mil"],
    ["5 pounds kg", "en", "2.27 kilograms"], ["72 °F in °C", "en", "22.22°C"], ["-40 f c", "en", "-40°C"], ["20 °C °F", "en", "68°F"],
    ["100 km/h mph", "en", "62.14 mph"], ["10 Meilen in Kilometer", "de", "16,09 Kilometer"], ["5 футов в метрах", "ru", "1,52 метра"], ["2 GB MB", "en", "2,000 MB"],
    ["90 min h", "en", "1.5 hours"], ["10 km kg", "en", null], ["3 days", "en", null], ["10 km run with the dog tomorrow", "en", null],
  ]) assert.equal(text(line, lang), want, line);
});

test("two amounts of one kind are one, and never half of it", () => {
  for (const [line, lang, want] of [
    ["5 ft 11 in cm", "en", "180.3 centimeters"], ["5'11\"", "en", "180.3 centimeters"], ["1 h 20 min in min", "en", "80 minutes"],
    ["5 h 5 min", "de", null], ["5 kg 3 km", "en", null],
  ]) assert.equal(text(line, lang), want, line);
});

// The same four questions as people put them in each language: how far, how warm, how much of it, how much in the other money.
const ASKED = {
  en: ["5 miles in km", "72 fahrenheit in celsius", "18% of 240", "100 dollars in euro"],
  tr: ["5 mil kaç km", "72 fahrenhayt kaç derece", "240'ın %18'i", "100 dolar kaç euro"],
  de: ["5 Meilen in km", "72 Grad Fahrenheit in Celsius", "18 % von 240", "100 Dollar in Euro"],
  es: ["5 millas en km", "72 grados fahrenheit a celsius", "18% de 240", "100 dólares en euros"],
  fr: ["5 miles en km", "72 degrés fahrenheit en celsius", "18 % de 240", "100 dollars en euros"],
  id: ["5 mil berapa km", "72 fahrenheit ke celsius", "18% dari 240", "100 dolar ke euro"],
  it: ["5 miglia in km", "72 gradi fahrenheit in celsius", "18% di 240", "100 dollari in euro"],
  ja: ["5マイルは何km", "華氏72度は何度", "240の18%", "100ドルは何ユーロ"],
  ko: ["5마일은 몇 km", "화씨 72도", "240의 18%", "100달러는 몇 유로"],
  nl: ["5 mijl in km", "72 graden fahrenheit in celsius", "18% van 240", "100 dollar in euro"],
  pl: ["5 mil ile to km", "72 stopnie fahrenheita", "18% z 240", "100 dolarów na euro"],
  "pt-BR": ["5 milhas em km", "72 graus fahrenheit em celsius", "18% de 240", "100 dólares em euros"],
  ru: ["5 миль в км", "72 градуса фаренгейта", "18% от 240", "100 долларов в евро"],
  uk: ["5 миль у км", "72 градуси фаренгейта", "18% від 240", "100 доларів у євро"],
  vi: ["5 dặm bằng bao nhiêu km", "72°F sang °C", "18% của 240", "100 đô la sang euro"],
  "zh-Hans": ["5英里等于多少公里", "72华氏度是多少摄氏度", "240的18%", "100美元等于多少欧元"],
  "zh-Hant": ["5英里是多少公里", "華氏72度", "240的18%", "100美元是多少歐元"],
};

test("it is asked for in every language's own words", () => {
  for (const [lang, [far, warm, share, money]] of Object.entries(ASKED)) {
    const n = (line) => readNumber(plain(line, lang) ?? "", lang);
    assert.ok(Math.abs(n(far) - 8.05) < 0.02, `${lang}: ${far} → ${plain(far, lang)}`);
    assert.ok(Math.abs(n(warm) - 22.22) < 0.02, `${lang}: ${warm} → ${plain(warm, lang)}`);
    assert.ok(Math.abs(n(share) - 43.2) < 0.02, `${lang}: ${share} → ${plain(share, lang)}`);
    assert.deepEqual(workOut(money, lang)?.trade, { n: 100, from: "USD", to: "EUR" }, `${lang}: ${money}`);
  }
});

test("a sum of money stays money", () => {
  for (const [line, lang, want] of [
    ["$240 + 18%", "en", "$283.20"], ["18% of $240", "en", "$43.20"], ["$12 + $15", "en", "$27.00"], ["3 x 19,90 €", "de", "59,70 €"],
    ["1.500 TL + %20", "tr", "₺1.800,00"], ["240 TL'nin %18'i", "tr", "₺43,20"],
  ]) assert.equal(text(line, lang), want, line);
  assert.equal(plain("$240 + 18%"), "283.20");
});

test("money is wanted in the other one: the one beside the number is what there is", () => {
  const trade = (line, home = null, lang = "en") => {
    const t = tradeIn(line, home, (x) => readNumber(x, lang));
    return t && `${t.n} ${t.from} ${t.to}`;
  };
  for (const [line, want] of [
    ["100 $ in ₺", "100 USD TRY"], ["$100 in €", "100 USD EUR"], ["¥5000 in €", "5000 JPY EUR"], ["100 usd eur", "100 USD EUR"], ["100 usd to try", "100 USD TRY"],
    ["how many euros is 100 dollars", "100 USD EUR"], ["USD 100 in EUR", "100 USD EUR"], ["100 pounds in dollars", "100 GBP USD"], ["100 czk in euro", "100 CZK EUR"],
    ["0.5 € in $", "0.5 EUR USD"], ["1,234.50 € in $", "1234.5 EUR USD"],
    // Alone it is wanted in the money of the country, which nobody has named here.
    ["100 $", null], ["$5 and €6", null], ["a $5 coffee", null], ["I owe Tom 5 €", null], ["100 real users in the euro zone", null],
  ]) assert.equal(trade(line), want, line);
  assert.equal(trade("100 $", "TRY"), "100 USD TRY");
  assert.equal(trade("$100", "USD"), null, "in its own country a dollar is a dollar");
  for (const line of ["try 5", "5 won", "5 real"]) assert.equal(trade(line, "EUR"), null, `${line}: a word first of all`);
  assert.equal(trade("5 TRY", "EUR"), "5 TRY EUR");
  assert.deepEqual([homeCurrency("de", "de-CH"), homeCurrency("tr", "en-US"), homeCurrency("en", "en-GB"), homeCurrency("es", "es"), homeCurrency("en", "")], ["CHF", "TRY", "GBP", "EUR", "USD"]);
  assert.deepEqual(workOut("100元是多少美元", "zh-Hans").trade, { n: 100, from: "CNY", to: "USD" });
  assert.deepEqual(workOut("100元是多少美元", "zh-Hant").trade, { n: 100, from: "TWD", to: "USD" });
  assert.equal(moneyText(4912.5, "TRY", "tr"), "₺4.912,50");
  assert.equal(moneyText(0.00021, "USD", "en"), "$0.00021", "what is worth next to nothing is worth something");
});

test("what only looks like a sum has no answer", () => {
  for (const line of [
    "532-123-4567", "+90 532 123 45 67", "10:30-11:30", "192.168.1.1", "4.6.0", "2026-12-24", "3 eggs and 2 cups of flour", "call me in 5 min", "fix issue 42",
    "16:00 call the bank", "write 5 tests for cart.ts",
  ]) assert.equal(plain(line), null, line);
});

/**
 * Who types a sentence wants no sum. Everything Nobi says in 17 languages, and its documents, is a
 * pile of ordinary lines with numbers in them: hardly one of them may get an answer.
 */
test("an ordinary sentence gets no answer it didn't ask for", () => {
  const all = [];
  const texts = (v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(texts) : []);
  const dir = new URL("../src/i18n/locales/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const said = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    // But for the examples of a sum, which are there to be answered: "18% of 340".
    const ordinary = Object.entries(said).filter(([english]) => !workOut(english, "en")).map(([, line]) => line);
    for (const line of texts(ordinary).join("\n").split("\n")) {
      // "{name}：{what}" is no sentence, and with a 5 for each it would be a division.
      if (/\p{L}/u.test(line.replace(/\{\w+\}/g, ""))) all.push([line.replace(/\{\w+\}/g, "5"), file.replace(".json", "")]);
    }
  }
  for (const [file, lang] of [["CHANGELOG.md", "en"], ["README.md", "en"], ["CONTRIBUTING.md", "en"], ["README.tr.md", "tr"], ["docs/using.md", "en"], ["docs/kullanim.md", "tr"]]) {
    for (const line of readFileSync(new URL(`../${file}`, import.meta.url), "utf8").split("\n")) all.push([line, lang]);
  }
  assert.ok(all.length > 20_000, "a pile worth the name");
  const answered = all.filter(([line, lang]) => workOut(line, lang)).map(([line, lang]) => `${lang}: ${line} → ${workOut(line, lang).text}`);
  assert.ok(answered.length <= all.length / 10_000, answered.join("\n"));
});
