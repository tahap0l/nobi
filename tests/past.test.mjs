// "Where did we fix the login test?" (src/core/past.ts, past-words.ts): what is asked and what is looked for, in all 17
// languages; how what was found stands there (src/ui/found.ts), and that it goes to nobody by itself (src/talk/past.ts).

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
globalThis.getSelection ??= () => null;
window.addEventListener ??= () => {};
const { atOnce, orderIn } = await import("../src/core/aloud.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { isStrange, mayLookUp } = await import("../src/core/mind.ts");
const { pastIn, stemsOf, wordsIn } = await import("../src/core/past.ts");
const { PAST_WORDS } = await import("../src/core/past-words.ts");
const { State } = await import("../src/core/state.ts");
const { understand } = await import("../src/core/wish.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");
const { p } = await import("../src/i18n/past.ts");
const { foundNews, foundView, PAST_AGENTS } = await import("../src/ui/found.ts");
const { button, offerOf } = await import("../src/talk/does.ts");
const { Doer } = await import("../src/talk/live-does.ts");
const { pastHost, pastView, pretendPast } = await import("../src/talk/past.ts");

const NOW = new Date(2027, 0, 1, 12);
const settle = (ms = 5) => new Promise((done) => setTimeout(done, ms));
/** What is looked for, and whether the line can mean nothing else. */
const of = (line, lang) => {
  const [wish] = understand(line, NOW, lang);
  return wish.do === "past" ? [wish.sure, wish.words.map((word) => word.text).join("|")] : wish.do;
};

beforeEach(async () => {
  await setLang("en");
  State.settings = { ...State.settings, pastSessions: true };
});

// ── What is said ─────────────────────────────────────────────────────────────

/** In which session, where, and "search my sessions for …"; then what is something else. */
const SAID = {
  en: [["which session did we change the payment page in?", "payment|page"], ["where did we fix the login test?", "login|test"], ["search my sessions for redis timeout", "redis|timeout"],
    ["where do we fix the login test?", "which session is waiting?", "how do I fix the login test?", "where is the login test?", "how should we fix the cart?", "search for redis", "where did we go yesterday?"]],
  tr: [["hangi oturumda ödeme sayfasını değiştirmiştik?", "ödeme|sayfasını"], ["login testini nerede çözmüştük?", "login|testini"], ["geçmiş oturumlarda redis ara", "redis"],
    ["hangi oturum bekliyor?", "login testini düzelt", "bunu nerede çözmüştük", "ödeme sayfasını nasıl değiştiririm", "nerede kaldık"]],
  de: [["in welcher Sitzung haben wir die Zahlungsseite geändert?", "Zahlungsseite"], ["wo haben wir den Login-Test repariert?", "Login|Test"], ["durchsuche meine Sitzungen nach Redis", "Redis"], ["wie repariere ich den Login-Test?", "welche Sitzung wartet?"]],
  es: [["¿en qué sesión arreglamos el test de login?", "test|login"], ["¿dónde cambiamos los colores de los botones?", "colores|botones"], ["busca redis en mis sesiones", "redis"], ["¿cómo arreglo el test?", "¿dónde está el test de login?"]],
  fr: [["dans quelle session avons-nous corrigé le test de connexion ?", "test|connexion"], ["où a-t-on changé la page de paiement ?", "page|paiement"], ["cherche redis dans mes sessions", "redis"], ["comment corriger le test ?"]],
  it: [["in quale sessione abbiamo corretto il test del login?", "test|login"], ["dove abbiamo cambiato i colori dei pulsanti?", "colori|pulsanti"], ["cerca redis nelle sessioni", "redis"], ["come correggo il test?"]],
  nl: [["in welke sessie hebben we de login-test gerepareerd?", "login|test"], ["waar hebben we de betaalpagina veranderd?", "betaalpagina"], ["zoek in mijn sessies naar redis", "redis"], ["hoe repareer ik de login-test?"]],
  pl: [["w której sesji naprawiliśmy test logowania?", "test|logowania"], ["gdzie zmieniliśmy stronę płatności?", "stronę|płatności"], ["szukaj redis w sesjach", "redis"], ["jak naprawić test?"]],
  "pt-BR": [["em qual sessão corrigimos o teste de login?", "teste|login"], ["onde a gente arrumou a página de pagamento?", "página|pagamento"], ["procure redis nas sessões", "redis"], ["como corrijo o teste?"]],
  ru: [["в какой сессии мы исправили тест входа?", "тест|входа"], ["где мы поменяли страницу оплаты?", "страницу|оплаты"], ["найди redis в сессиях", "redis"], ["как исправить тест?"]],
  uk: [["у якій сесії ми виправили тест входу?", "тест|входу"], ["де ми змінили сторінку оплати?", "сторінку|оплати"], ["знайди redis у сесіях", "redis"], ["як виправити тест?"]],
  id: [["di sesi mana kita memperbaiki tes login?", "tes|login"], ["di mana kita mengubah halaman pembayaran?", "halaman|pembayaran"], ["cari redis di sesi", "redis"], ["di mana tes login?"]],
  vi: [["phiên nào chúng ta đã sửa kiểm thử đăng nhập?", "kiểm|thử|đăng|nhập"], ["chúng ta đã đổi màu nút thanh toán ở đâu?", "màu|nút|thanh|toán"], ["tìm redis trong các phiên", "redis"], ["nút thanh toán ở đâu?"]],
  ja: [["どのセッションでログインテストを直した？", "ログイン|テスト"], ["ログインテストはどこで直したっけ", "ログイン|テスト"], ["過去のセッションで支払いページを検索して", "支払い|ページ"], ["どのセッションが待ってる？", "ログインテストはどこ？"]],
  ko: [["어느 세션에서 로그인 테스트를 고쳤지?", "로그인|테스트를"], ["결제 페이지를 어디서 바꿨지?", "결제|페이지를"], ["지난 세션에서 redis 찾아줘", "redis"], ["로그인 테스트 어디에 있어?"]],
  "zh-Hans": [["我们在哪个会话里修复了登录测试？", "登录|测试"], ["登录测试是在哪里修好的", "登录|测试"], ["在历史会话中搜索 redis", "redis"], ["怎么修复登录测试？", "登录测试在哪里？"]],
  "zh-Hant": [["我們在哪個工作階段修好登入測試？", "登入|測試"], ["登入測試是在哪裡修好的", "登入|測試"], ["在過去的對話中搜尋 redis", "redis"], ["怎麼修復登入測試？"]],
};
for (const lang of Object.keys(LANGS)) {
  test(`${lang}: in which session, where, and searched for`, () => {
    const [session, where, search, others] = SAID[lang];
    assert.deepEqual(of(session[0], lang), [true, session[1]], session[0]);
    assert.deepEqual(of(where[0], lang), [false, where[1]], where[0]);
    assert.deepEqual(of(search[0], lang), [true, search[1]], search[0]);
    for (const line of others) assert.ok(!Array.isArray(of(line, lang)), line);
    // Whoever has somebody to ask can still ask them.
    assert.deepEqual(understand(where[0], NOW, lang).slice(0, 2).map((wish) => wish.do), ["past", "ask"]);
  });
}

test("as people type it", () => {
  for (const [line, lang, words] of [
    ["in which session did we fix the session cookie?", "en", "session|cookie"],
    ["which session was the login test fixed in", "en", "login|test"],
    ["find the session where we fixed the login test", "en", "login|test"],
    ["where did I change the colors of the header last week?", "en", "colors|header"],
    ["when did we last touch src/core/wish.ts", "en", "src/core/wish.ts"],
    ["where did we fix the login test 2 weeks ago", "en", "login|test"],
    ["LOGİN TESTİNİ NEREDE DÜZELTTİK", "tr", "LOGİN|TESTİNİ"],
    ["odeme sayfasini ne zaman degistirmistik", "tr", "odeme|sayfasini"],
    ["login testini düzelttiğimiz oturumu bul", "tr", "login|testini"],
    ["hangi oturumda sepet toplamı düzeltildi", "tr", "sepet|toplamı"],
    ["API'yi hangi oturumda yeniden adlandırmıştık", "tr", "API'yi"],
    // English is typed in every language.
    ["where did we fix the login test?", "tr", "login|test"],
  ]) assert.equal(of(line, lang)[1], words, line);
  for (const [line, lang] of [["how long have we been working on the cart", "en"], ["how much did we do today", "en"], ["wie lange haben wir am Test gearbeitet", "de"], ["hoe lang hebben we aan de test gewerkt", "nl"], ["quantas horas já trabalhamos", "pt-BR"]]) {
    assert.ok(!Array.isArray(of(line, lang)), line);
  }
  for (const line of ["where did we fix it?", "where did we do that", "hangi oturumda yaptık", "where did we ".repeat(40) + "fix the test"]) assert.ok(!Array.isArray(of(line, "en")), line);
});

test("a word is looked for without its ending", () => {
  const stems = (lang, line) => wordsIn(line, lang).map((word) => word.stems.join("/"));
  assert.deepEqual(stems("tr", "sayfasını testini butonları rengini kitabı API'yi login hata.ts"), ["sayfa", "test", "buton", "reng/renk", "kitab/kitap", "API", "login", "hata.ts"]);
  assert.deepEqual(stems("en", "tests pages queries status string cached pricing"), ["test", "page", "query/queries", "status", "string", "cach", "pric"]);
  // A name out of a program has no ending, and a short word is one without.
  assert.deepEqual(stems("en", "login.test.ts max_width loginPage boxes css"), ["login.test.ts", "max_width", "loginPage", "boxes", "css"]);
  assert.deepEqual(stems("de", "Seiten Buttons Redis Farben"), ["seite", "button", "Redis", "farbe"]);
  assert.deepEqual(stems("ko", "페이지를 테스트에서"), ["페이지", "테스트"]);
  assert.deepEqual(stems("fr", "l'écran pages niveaux"), ["écran", "page", "niveau"]);
  assert.deepEqual(stemsOf("pagina's", "nl"), ["pagina"]);
  // In Vietnamese each syllable is a word by itself.
  assert.ok(wordsIn("đăng nhập", "vi").every((word) => word.alone));
  // "Error" helps, and need not be there; by itself it is what is meant.
  assert.deepEqual(wordsIn("the CORS error", "en").map((word) => !!word.weak), [false, true]);
  assert.deepEqual(wordsIn("the error", "en").map((word) => !!word.weak), [false]);
  assert.equal(wordsIn(Array.from({ length: 30 }, (_, i) => `word${i}`).join(" "), "en").length, 8);
  assert.deepEqual(wordsIn("the in of", "en"), []);
});

test("the tables are whole, and written in one script each", () => {
  for (const [lang, words] of Object.entries(PAST_WORDS)) {
    for (const [name, list] of Object.entries(words)) {
      if (typeof list !== "string" || name === "ends") continue;
      const all = list.split("|");
      assert.equal(new Set(all).size, all.length, `${lang}.${name}: ${all.filter((word, i) => all.indexOf(word) !== i)}`);
      for (const word of all) {
        assert.ok(word && word === word.trim(), `${lang}.${name}: "${word}"`);
        // A letter of another alphabet that only looks the same is never typed.
        assert.ok(!(/[a-z]/i.test(word) && /\p{Script=Cyrillic}/u.test(word)), `${lang}.${name}: ${word}`);
      }
    }
  }
});

test("an older web view reads the patterns, too", async () => {
  // Safari 14 can't look back, and a module with one such pattern in it doesn't load at all.
  const { readFileSync } = await import("node:fs");
  for (const file of ["core/past.ts", "core/past-words.ts", "ui/found.ts", "talk/past.ts", "settings/past.ts"]) {
    assert.ok(!/\(\?<[!=]/.test(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")), file);
  }
});

// ── What was found ───────────────────────────────────────────────────────────

const one = (id, more = {}) => ({
  id, agent: "claude", project: "shop-web", at: NOW.getTime(), asked: [{ text: "fix the " }, { text: "login", hit: true }, { text: " test" }], place: [{ text: "Done." }], files: ["a.ts"], others: 2,
  line: `claude --resume ${id}`, opens: true, ...more,
});
/** The window's part: what it was asked for, in order. */
function hands(more = {}) {
  const did = [];
  return {
    did,
    hands: {
      search: async (words, run) => { did.push(["search", run]); return [one(1), one(2)]; },
      more: async (id) => { did.push(["more", id]); return [{ text: "all of it" }]; },
      open: async (id) => void did.push(["open", id]),
      copy: async (text) => { did.push(["copy", text]); return true; },
      button, ask: (name, text) => did.push(["ask", text]), ...more,
    },
  };
}
const find = (el, cls, found = []) => { for (const child of el.childNodes) { if (child.classList?.contains(cls)) found.push(child); find(child, cls, found); } return found; };
const texts = (el, cls) => find(el, cls).map((it) => it.textContent);
const press = (el, text) => fire(find(el, "act").find((it) => it.textContent === text), "click");
const open = (view) => find(view, "found-one").map((row) => row.classList.contains("open"));

test("the best is open, and a press opens another, shows more of it, and folds it", async () => {
  const { did, hands: its } = hands();
  const { el, done } = foundView([], its);
  await done;
  assert.deepEqual(open(el), [true, false]);
  assert.equal(find(el, "found-looks").length, 0, "nothing turns any more");
  const [, second] = find(el, "found-head");
  fire(second, "click");
  assert.deepEqual(open(el), [false, true]);
  fire(second, "click");
  await settle();
  assert.deepEqual(did.slice(1), [["more", 2]]);
  assert.equal(texts(el, "found-place")[1], "all of it");
  fire(second, "click");
  assert.deepEqual(open(el), [false, false]);
  // Opened anew it is short again.
  fire(second, "click");
  assert.equal(texts(el, "found-place")[1], "Done.");
});

test("it says what was asked, where and when, and what was changed", async () => {
  const { did, hands: its } = hands();
  const { el, done } = foundView([], its);
  await done;
  assert.equal(texts(el, "found-asked")[0], "fix the login test");
  assert.equal(texts(el, "found-where")[0], `shop-web · ${texts(el, "found-where")[0].split(" · ")[1]}`);
  assert.equal(texts(el, "found-files")[0], "a.ts, +2");
  for (const text of [p("p.open"), p("p.copy"), p("p.ask")]) press(el, text);
  await settle();
  assert.deepEqual(did.slice(1), [["open", 1], ["copy", "claude --resume 1"], ["ask", "fix the login test\n\nDone."]]);
});

test("what a stranger wrote is text, one element for each word that is marked", async () => {
  const evil = "<img src=x onerror=alert(1)> [x](https://evil.test) **b**";
  const { hands: its } = hands({ search: async () => [one(1, { asked: [{ text: evil }, { text: "login", hit: true }], place: [{ text: evil }], project: "<b>x</b>", files: [evil], agent: "<i>" })] });
  const { el, done } = foundView([], its);
  await done;
  const tags = (node, all = []) => { for (const child of node.childNodes) { if (child.nodeType === 1) all.push(child.tagName.toLowerCase()); tags(child, all); } return all; };
  assert.deepEqual([...new Set(tags(el))].sort(), ["button", "div", "li", "mark", "p", "path", "span", "svg", "ul"]);
  assert.equal(texts(el, "found-asked")[0], `${evil}login`);
});

test("what nobody has tried is only copied, and where nobody answers nobody is offered to be asked", async () => {
  const { hands: its } = hands({ search: async () => [one(1, { agent: "gemini", opens: false }), one(2, { line: "", opens: false })], ask: null });
  const { el, done } = foundView([], its);
  await done;
  assert.deepEqual(texts(el, "acts"), [p("p.copy"), ""]);
});

test("what there is so far comes at once, and what belongs to another search doesn't", async () => {
  let over;
  const { did, hands: its } = hands({ search: (_, run) => { did.push(run); return new Promise((done) => (over = done)); } });
  const { el, done } = foundView([], its);
  const [run] = did;
  foundNews({ run, found: [one(5)] });
  assert.equal(find(el, "found-one").length, 1);
  foundNews({ run: run + 7, found: [one(6), one(7)] });
  assert.equal(find(el, "found-one").length, 1);
  // The user has opened one that is there: it stays open, whatever comes before it.
  fire(find(el, "found-head")[0], "click");
  const row = find(el, "found-one")[0];
  const was = row.classList.contains("open");
  over([one(4), one(5)]);
  await done;
  assert.equal(find(el, "found-one")[1], row, "the same element");
  assert.deepEqual(open(el), [false, was]);
  foundNews({ run, found: [] });
  assert.equal(find(el, "found-one").length, 2, "it is over");
});

test("nothing moves under the hand, and the best is first again once it is gone", async () => {
  let over;
  const { did, hands: its } = hands({ search: (_, run) => { did.push(run); return new Promise((done) => (over = done)); } });
  const { el, done } = foundView([], its);
  const [run] = did;
  const list = find(el, "found")[0];
  const order = () => find(el, "found-head").map((head) => Number(head.getAttribute("data-fk").split(":")[1]));
  const moves = (...at) => at.forEach((screenX) => fire(list, "pointermove", { screenX, screenY: 9 }));
  foundNews({ run, found: [one(1), one(2)] });
  // A mouse that lies where the list came: the better one goes on top, and is the open one.
  moves(40, 40);
  foundNews({ run, found: [one(3), one(1), one(2)] });
  assert.deepEqual([order(), open(el)], [[3, 1, 2], [true, false, false]]);
  // Now it is used.
  moves(41);
  foundNews({ run, found: [one(4), one(3), one(1)] });
  assert.deepEqual([order(), open(el)], [[3, 1, 2, 4], [true, false, false, false]]);
  fire(list, "pointerleave");
  assert.deepEqual([order(), open(el)], [[4, 3, 1], [false, true, false]], "what was being read stays open");
  // What they have opened stays there, however many are better. And the others aren't touched for it.
  const moved = [];
  const { insertBefore } = list;
  list.insertBefore = (node, next) => { moved.push(node); return insertBefore.call(list, node, next); };
  foundNews({ run, found: [one(5), one(4)] });
  assert.deepEqual([order(), open(el), moved.length], [[5, 4, 3], [false, false, true], 1]);
  over([one(5), one(4)]);
  await done;
  assert.deepEqual(order(), [5, 4, 3]);
});

test("nothing is said as that, and what went wrong in Rust's words", async () => {
  const none = foundView([], hands({ search: async () => [] }).hands);
  await none.done;
  assert.deepEqual(texts(none.el, "found-none"), [p("p.none")]);
  const failed = foundView([], hands({ search: async () => { throw new Error("The sessions can't be read."); } }).hands);
  await failed.done;
  assert.deepEqual(texts(failed.el, "found-none"), ["The sessions can't be read."]);
});

test("whose sessions are read is known here by name", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../src-tauri/src/past/", import.meta.url);
  const agents = readdirSync(dir).map((file) => /READER: Reader = Reader \{\s*agent: "(\w+)"/.exec(readFileSync(new URL(file, dir), "utf8"))?.[1]).filter(Boolean);
  assert.deepEqual(agents.sort(), Object.keys(PAST_AGENTS).sort());
});

// ── Nobody else hears of it ──────────────────────────────────────────────────

const WISH = { do: "past", said: "login test", words: wordsIn("login test", "en"), sure: false };

test("switched off, it only leads to the switch", () => {
  State.settings = { ...State.settings, pastSessions: false };
  let went = 0;
  let asked = 0;
  pretendPast({ search: async () => { asked += 1; return []; }, more: async () => [], open: async () => {} });
  pastHost({ ask: () => null, drawn: (_, what) => what(), settings: () => { went += 1; } });
  const el = pastView(WISH);
  fire(find(el, "act")[0], "click");
  assert.deepEqual([went, asked], [1, 0]);
  assert.equal(offerOf(WISH).text, "Turn on searching past sessions");
});

test("out loud it takes a press, and the voice is told of nothing that was found", async () => {
  assert.equal(atOnce(WISH), false);
  assert.equal(orderIn("where did we fix the login test", NOW, "en").wish.do, "past");
  const secret = "the cart was off by a cent";
  pretendPast({ search: async () => [one(1, { asked: [{ text: secret }], place: [{ text: secret }] })], more: async () => [], open: async () => {} });
  const shown = [];
  const doer = new Doer({ show: (el) => shown.push(el), mute() {}, leave() {}, mind: () => null, settled() {}, vault: { hold: async (text) => text, held: async (turns) => turns, restore: (text) => text } });
  const told = await doer.does({ text: "where did we fix the login test", said: "", before: [] });
  assert.match(told, /A button for it lies ready in the bubble: “Search past sessions: login test”/);
  fire(find(shown[0], "act")[0], "click");
  await settle();
  assert.ok(shown[0].textContent.includes(secret), "it stands in the bubble");
  assert.ok(!told.includes("cent"));
});

test("a place that is laid beside a question is somebody else's text", () => {
  // As the bubble lays it there (`excerpt` in src/talk/given.ts).
  const along = { copied: "the cart was off by a cent" };
  assert.ok(isStrange([], along) && !mayLookUp([], along));
});
