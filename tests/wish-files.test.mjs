// What goes into a file, a page or a program is work for whoever can write, and no note (`isForText` in
// src/core/wish.ts with `CODE_WORKS` of src/core/told-words.ts): "README dosyasına kurulum adımları ekle", "add a
// button to this HTML page". But a reminder about a file is a reminder, and milk goes on the shopping list.

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { CODE_WORKS, TOLD_WORDS } = await import("../src/core/told-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);

/** Work on a file, a page or a program, with a day in it or without. */
const WORK = {
  en: [
    "add installation steps to the README", "add a button to this HTML page", "add a transition effect to this CSS file", "add a dark mode toggle to settings.json",
    "add a section about setup to README.md today", "add tests to the repo", "add an endpoint to the API", "add logging to main.ts", "add a changelog entry to CHANGELOG",
    "add a build step to the Dockerfile", "add a link to the footer", "add the new field to the JSON tomorrow", "add a badge to the readme",
  ],
  tr: [
    "README dosyasına kurulum adımları ekle", "Bu HTML sayfasına bir buton ekle", "Bu CSS dosyasına geçiş efekti ekle", "README'ye bugün kurulum ekle", "package.json'a bir script ekle",
    "index.html'e başlık ekle", "repoya lisans dosyası ekle", "koda yorum ekle", "API'ye yeni bir uç ekle", "bu dosyaya yorum ekle", "sayfaya buton ekle", "projesine test ekle",
    "ana sayfasındaki menüye bağlantı ekle", "CHANGELOG'a yarın bir satır ekle", "sitemize iletişim formu ekle",
  ],
  de: ["füge die Installationsschritte zur README hinzu", "füge dieser HTML-Seite einen Button hinzu", "füge dieser CSS-Datei einen Übergang hinzu"],
  es: ["añade los pasos de instalación al README", "añade un botón a esta página HTML", "añade una transición a este archivo CSS", "añade un enlace al footer"],
  fr: ["ajoute les étapes d'installation au README", "ajoute un bouton à cette page HTML", "ajoute une transition à ce fichier CSS", "ajoute un lien dans le footer"],
  id: ["tambah langkah instalasi ke README", "tambah tombol ke halaman HTML ini", "tambah efek transisi ke file CSS ini", "tambah tautan ke footer"],
  it: ["aggiungi i passaggi di installazione al README", "aggiungi un pulsante a questa pagina HTML", "aggiungi una transizione a questo file CSS", "aggiungi un link al footer"],
  ja: ["READMEにインストール手順を追加", "このHTMLページにボタンを追加", "このCSSファイルにトランジションを追加", "APIにエンドポイントを追加"],
  ko: ["README에 설치 단계 추가", "이 HTML 페이지에 버튼 추가", "이 CSS 파일에 전환 효과 추가", "API에 엔드포인트 추가"],
  nl: ["voeg installatiestappen toe aan de README", "voeg een knop toe aan deze HTML-pagina", "voeg een overgang toe aan dit CSS-bestand"],
  pl: ["dodaj kroki instalacji do README", "dodaj przycisk do tej strony HTML", "dodaj przejście do tego pliku CSS", "dodaj link do footer"],
  "pt-BR": ["adiciona os passos de instalação ao README", "adiciona um botão nesta página HTML", "adiciona uma transição neste arquivo CSS", "adiciona um link no footer"],
  ru: ["добавь шаги установки в README", "добавь кнопку на эту HTML-страницу", "добавь переход в этот CSS-файл", "добавь эндпоинт в API"],
  uk: ["додай кроки встановлення в README", "додай кнопку на цю HTML-сторінку", "додай перехід у цей CSS-файл", "додай ендпоінт в API"],
  vi: ["thêm các bước cài đặt vào README", "thêm một nút vào trang HTML này", "thêm hiệu ứng chuyển tiếp vào tệp CSS này", "thêm endpoint vào API"],
  "zh-Hans": ["添加安装步骤到README", "添加一个按钮到这个HTML页面", "添加过渡效果到这个CSS文件", "添加接口到API"],
  "zh-Hant": ["新增安裝步驟到README", "新增一個按鈕到這個HTML頁面", "新增轉場效果到這個CSS檔案", "新增端點到API"],
};

/** A note, a reminder or a timer, though a file is named: [the line, what it is first]. */
const OWN = {
  en: [
    ["add milk to the shopping list", "note"], ["add meeting tomorrow at 9", "note"], ["add dentist to my calendar", "note"], ["remind me tomorrow at 9 to update the README", "note"], ["note: update the README", "note"],
    ["tomorrow update the README", "note"], ["add the README deadline to my calendar", "note"], ["add read me a story to the list", "note"], ["add API review tomorrow at 9", "note"], ["remind me in 20 minutes to push the repo", "timer"],
  ],
  tr: [
    ["alışveriş listesine süt ekle", "note"], ["yarına toplantı ekle", "note"], ["README'yi yarın 9'da gözden geçirmeyi hatırlat", "note"], ["not: README'yi güncelle", "note"], ["yarın README'yi güncelle", "note"],
    ["takvime dişçi ekle", "note"], ["listeye süt ekle", "note"], ["yarın 9'da API toplantısı ekle", "note"], ["20 dk sonra repoyu göndermeyi hatırlat", "timer"],
  ],
  de: [["notiere README bis Freitag", "note"], ["erinnere mich morgen um 9 an die README", "note"]],
  es: [["añade leche y pan", "note"], ["recuérdame mañana a las 9 actualizar el README", "note"], ["añade revisión del README mañana a las 9", "note"]],
  fr: [["ajoute du lait et du pain", "note"], ["rappelle-moi demain à 9h de mettre à jour le README", "note"]],
  id: [["tambah susu dan roti", "note"], ["ingatkan saya besok jam 9 untuk perbarui README", "note"]],
  it: [["aggiungi latte e pane", "note"], ["ricordami domani alle 9 di aggiornare il README", "note"]],
  ja: [["牛乳とパンを追加", "note"], ["明日9時にREADMEの更新をリマインドして", "note"]],
  ko: [["우유와 빵 추가", "note"], ["내일 9시에 README 업데이트 알려 줘", "note"]],
  nl: [["voeg toe: melk", "note"], ["herinner me morgen om 9 uur aan de README", "note"]],
  pl: [["dodaj mleko i chleb", "note"], ["przypomnij mi jutro o 9 o README", "note"]],
  "pt-BR": [["adiciona leite e pão", "note"], ["me lembre amanhã às 9 de atualizar o README", "note"]],
  ru: [["добавь молоко и хлеб", "note"], ["напомни завтра в 9 обновить README", "note"]],
  uk: [["додай молоко і хліб", "note"], ["нагадай завтра о 9 оновити README", "note"]],
  vi: [["thêm sữa và bánh mì", "note"], ["nhắc tôi ngày mai lúc 9 giờ cập nhật README", "note"]],
  "zh-Hans": [["添加牛奶和面包", "note"], ["明天9点提醒我更新README", "note"]],
  "zh-Hant": [["新增牛奶和麵包", "note"], ["明天9點提醒我更新README", "note"]],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: what goes into a file, a page or a program is asked first, and never a note by itself`, () => {
    const wrong = WORK[lang].map((line) => [line, understand(line, NOW, lang)[0].do, plainWish(line, NOW, lang)]).filter(([, first, plain]) => first !== "ask" || plain);
    assert.deepEqual(wrong, []);
  });
  test(`${lang}: a note, a reminder or a timer about a file stays one`, () => {
    assert.deepEqual(OWN[lang].map(([line]) => [line, understand(line, NOW, lang)[0].do]), OWN[lang]);
  });
}

test("the brief's lines", () => {
  for (const [line, lang] of [
    ["README dosyasına kurulum adımları ekle", "tr"], ["Bu HTML sayfasına bir buton ekle", "tr"], ["Bu CSS dosyasına geçiş efekti ekle", "tr"], ["README'ye bugün kurulum ekle", "tr"],
    ["add installation steps to the README", "en"],
  ]) {
    assert.equal(understand(line, NOW, lang)[0].do, "ask", line);
    assert.equal(plainWish(line, NOW, lang), null, line);
  }
  const [reminder] = understand("README'yi yarın 9'da gözden geçirmeyi hatırlat", NOW, "tr");
  assert.deepEqual([reminder.do, reminder.text, reminder.when.date, reminder.when.time], ["note", "README'yi gözden geçirmeyi", "2026-12-27", "09:00"]);
});

test("English is typed in every language: what goes into the README is work there, too", () => {
  for (const lang of Object.keys(LANGS)) assert.equal(understand("add installation steps to the README", NOW, lang)[0].do, "ask", lang);
});

test("the names of files and formats stand once, and beside no language's own works", () => {
  const all = CODE_WORKS.split("|");
  assert.equal(new Set(all).size, all.length, String(all.filter((x, i) => all.indexOf(x) !== i)));
  assert.ok(all.every((x) => x.trim() === x && x === x.toLowerCase() && x));
  for (const lang of Object.keys(LANGS)) {
    const own = TOLD_WORDS[lang].works?.split("|") ?? [];
    assert.deepEqual(all.filter((x) => own.includes(x)), [], lang);
  }
});
