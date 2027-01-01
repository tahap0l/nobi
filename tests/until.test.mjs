// "Tell me when …" (src/core/until.ts): what a line wants to be told of in all 17 languages, which session or program is
// meant, what the bubble says, and when the island says that an agent is done. Whether it is so is until.rs's to find out.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
window.addEventListener ??= () => {};
const { awaitedIn, FULL, LOW } = await import("../src/core/until.ts");
const { Untils } = await import("../src/core/untils.ts");
const { UNTIL_WORDS } = await import("../src/core/until-words.ts");
const { understand } = await import("../src/core/wish.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { isOver } = await import("../src/island/untils.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");
const { pretendFacts } = await import("../src/talk/chat.ts");
const { forgetPrograms, hasCome, meantBy, stopWaiting, untilRows, waitsFor } = await import("../src/talk/until.ts");

const NOW = new Date(2026, 11, 29, 15, 0);
const OPENS = { of: "port", port: 3000, opens: true };
const FREE = { of: "port", port: 3000, opens: false };
const AT = (level) => ({ of: "battery", level });
const LOADS = { of: "download" };
const SHOP = { of: "end", name: "shop-web" };
const ANY = { of: "agent", name: "" };

/** For each language: a port that is free, a download, a full battery, and a name. */
const SAID = {
  en: ["tell me when port 3000 is free", "tell me when the download is done", "let me know when the battery is full", "ping me when shop-web is done"],
  tr: ["3000 portu boşalınca haber ver", "İndirme bitince haber ver", "şarj dolunca haber ver", "shop-web bitince haber ver"],
  de: ["sag mir Bescheid, wenn Port 3000 frei ist", "sag Bescheid, wenn der Download fertig ist", "sag mir Bescheid, wenn der Akku voll ist", "sag Bescheid, wenn shop-web fertig ist"],
  es: ["avísame cuando el puerto 3000 esté libre", "avísame cuando termine la descarga", "avísame cuando la batería esté cargada", "avísame cuando termine shop-web"],
  fr: ["préviens-moi quand le port 3000 est libre", "préviens-moi quand le téléchargement est terminé", "préviens-moi quand la batterie est chargée", "préviens-moi quand shop-web a fini"],
  it: ["avvisami quando la porta 3000 è libera", "avvisami quando finisce il download", "avvisami quando la batteria è carica", "avvisami quando shop-web ha finito"],
  "pt-BR": ["me avisa quando a porta 3000 estiver livre", "me avisa quando o download terminar", "me avisa quando a bateria estiver carregada", "me avisa quando o shop-web terminar"],
  nl: ["laat het me weten als poort 3000 vrij is", "laat het me weten als de download klaar is", "laat het me weten als de batterij vol is", "laat het me weten als shop-web klaar is"],
  pl: ["daj znać, jak port 3000 będzie wolny", "daj znać, kiedy pobieranie się skończy", "daj znać, jak bateria się naładuje", "daj znać, jak shop-web skończy"],
  ru: ["скажи, когда порт 3000 освободится", "скажи, когда загрузка закончится", "скажи, когда батарея зарядится", "скажи, когда shop-web закончит"],
  uk: ["скажи, коли порт 3000 звільниться", "скажи, коли завантаження закінчиться", "скажи, коли батарея зарядиться", "скажи, коли shop-web закінчить"],
  vi: ["báo mình khi cổng 3000 trống", "báo mình khi tải xong", "báo mình khi pin đầy", "báo mình khi shop-web xong"],
  id: ["kabari aku kalau port 3000 kosong", "kabari aku kalau unduhan selesai", "kabari aku kalau baterai penuh", "kabari aku kalau shop-web selesai"],
  ja: ["ポート3000が空いたら教えて", "ダウンロードが終わったら教えて", "充電が終わったら教えて", "shop-webが終わったら教えて"],
  ko: ["포트 3000이 비면 알려 줘", "다운로드가 끝나면 알려 줘", "배터리가 다 차면 알려 줘", "shop-web이 끝나면 알려 줘"],
  "zh-Hans": ["端口3000空了告诉我", "下载完成后告诉我", "电池充满了告诉我", "shop-web完成了告诉我"],
  "zh-Hant": ["連接埠3000空了告訴我", "下載完成後告訴我", "電池充滿了告訴我", "shop-web完成了告訴我"],
};
for (const lang of Object.keys(LANGS)) {
  test(`${lang}: what is to be told is understood, and comes before a note or a question`, () => {
    for (const [i, what] of [FREE, LOADS, AT(FULL), SHOP].entries()) {
      assert.deepEqual(awaitedIn(SAID[lang][i], lang), what, SAID[lang][i]);
      assert.deepEqual(understand(SAID[lang][i], NOW, lang)[0], { do: "until", what }, SAID[lang][i]);
    }
    for (const shape of UNTIL_WORDS[lang].tell.split("|")) assert.deepEqual(awaitedIn(shape.replace("…", "localhost:3000"), lang), OPENS, shape);
  });
}

test("as people type it", () => {
  for (const [line, lang, what] of [
    ["localhost:3000 açılınca söyle", "tr", OPENS], ["pil %20'ye düşünce uyar", "tr", AT(20)], ["şarj %80 olunca haber ver", "tr", AT(80)], ["pil azalınca söyle", "tr", AT(LOW)], ["claude bitince haber ver", "tr", ANY], ["ajan bitince seslen", "tr", ANY],
    ["shop-web'in işi bitince haber ver", "tr", SHOP], ["tell me when port 3000 is free", "tr", FREE], ["let me know when localhost:3000 is up", "en", OPENS], ["tell me when battery is low", "en", AT(LOW)], ["when the build is done, let me know", "en", { of: "end", name: "build" }],
    ["tell me when the battery hits 80%", "en", AT(80)], ["tell me when the agent finishes", "en", ANY],
  ]) assert.deepEqual(awaitedIn(line, lang), what, line);
  for (const [line, lang] of [
    ["toplantı ne zaman söyle", "tr"], ["10 dakika sonra haber ver", "tr"], ["yarın 9'da haber ver", "tr"], ["tell me when the meeting is", "en"], ["tell me when it's raining", "en"], ["tell me when to leave", "en"], ["let me know when you and the people from the bank are done", "en"],
    ["tell me when port 99999 is free", "en"], ["tell me about port 3000", "en"],
  ]) assert.equal(awaitedIn(line, lang), null, line);
});

beforeEach(async () => {
  await setLang("en");
  for (const { id } of [...Untils.all()]) await stopWaiting(id);
  pretendFacts({ works: ["Shop-Web"] });
  forgetPrograms();
});
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
const buttons = (el) => el.byTag("button").map(words).filter(Boolean);

test("a name is a session at work, or a program that runs", async () => {
  assert.deepEqual(meantBy(SHOP), { of: "agent", name: "Shop-Web" });
  assert.equal(await new Promise((done) => { assert.equal(meantBy({ of: "end", name: "ffmpeg" }, () => done("asked")), undefined); }), "asked");
  assert.deepEqual(meantBy({ of: "end", name: "ffmpeg" }), { of: "program", name: "ffmpeg" });
});

test("it says what it has understood in one line, and its cross takes that back", async () => {
  const el = await waitsFor(FREE);
  assert.equal(words(el), "When port 3000 is free");
  assert.deepEqual(Untils.all().map((one) => one.what), [FREE]);
  assert.deepEqual(untilRows().map(words), ["When port 3000 is free"]);
  await waitsFor(FREE);
  assert.equal(Untils.all().length, 1, "said twice it is one");
  fire((await waitsFor(SHOP)).byTag("button")[0], "click");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(Untils.all().map((one) => one.what), [FREE]);
});

test("when it is so it says that, and what one does next is a press away", () => {
  const opened = [];
  Bridge.openSite = async (url) => void opened.push(url);
  Bridge.buddyOpenIsland = async () => void opened.push("island");
  const came = (what, how = "", name = "") => hasCome([{ what, how, name }], () => opened.push("closed"));
  const open = came(OPENS);
  assert.deepEqual([words(open.children[0]), buttons(open)], ["Port 3000 is open", ["localhost:3000", "Thanks"]]);
  fire(open.byTag("button")[0], "click");
  assert.deepEqual(opened.splice(0), ["closed", "http://localhost:3000"]);
  for (const [el, line, acts] of [
    [came(AT(99)), "The battery is full", ["Thanks"]], [came(AT(20)), "The battery is at 20%", ["Thanks"]], [came(LOADS, "", "film.mkv"), "film.mkv is downloaded", ["Thanks"]], [came(LOADS, "stopped"), "The download has stopped", ["Thanks"]],
    [came(ANY, "asks", "shop-web"), "shop-web asks something", ["Show", "Thanks"]], [came({ of: "program", name: "ffmpeg" }), "ffmpeg has ended", ["Thanks"]],
  ]) assert.deepEqual([words(el.children[0]), buttons(el)], [line, acts]);
});

test("what came while it was to be quiet is said all at once", () => {
  const el = hasCome([{ what: OPENS, how: "", name: "" }, { what: LOADS, how: "", name: "film.mkv" }, { what: ANY, how: "", name: "shop-web" }], () => {});
  assert.deepEqual(el.children.slice(0, 3).map(words), ["Port 3000 is open", "film.mkv is downloaded", "shop-web is done"]);
  assert.deepEqual(buttons(el), ["localhost:3000", "Show", "Thanks"]);
});

test("an agent is done when its turn is over, or it asks, or it has failed; what was so before doesn't count", () => {
  const one = (name) => ({ id: 1, what: { of: "agent", name }, since: 1_000 });
  const s = (name, state, stateSince) => ({ name, state, stateSince });
  assert.equal(isOver(one("shop"), [s("shop", "working", 2_000), s("docs", "finished", 2_000)]), undefined);
  assert.equal(isOver(one("shop"), [s("shop", "finished", 500)]), undefined);
  for (const state of ["finished", "question", "error"]) assert.equal(isOver(one("shop"), [s("shop", state, 2_000)])?.state, state);
  assert.equal(isOver(one(""), [s("a", "finished", 3_000), s("b", "error", 2_000), s("c", "approval", 1_500)])?.name, "b", "whichever was the first");
  assert.equal(isOver({ id: 1, what: FREE, since: 0 }, [s("shop", "finished", 2_000)]), undefined);
});
