// "Add … to a text" is work for whoever can write, and no note (`isForText` in src/core/wish.ts with the words of
// src/core/told-words.ts): "mesaja gülücük ekle", "add a chart to my report". But a report is noted like anything else:
// "add report by Friday", "sunuma hazırlan ekle".

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { TOLD_WORDS } = await import("../src/core/told-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Thursday, 24 December 2026, one o'clock. */
const NOW = new Date(2026, 11, 24, 13, 0);

/** Something goes into a text, a picture or the like. */
const TEXTS = {
  en: [
    "add an emoji to this message", "add a smiley to the message", "add a chart to my report", "add a joke to the speech", "add a signature to my email", "add a summary to the end of the letter",
    "add an example to the essay", "add a slide to my presentation", "add my last job to my CV", "add a verse to the poem", "add hashtags to the tweet", "add a caption to the photo", "add a happy ending to the story",
    "add a reply to this message", "add a line at the end of my cover letter", "add a photo to the newsletter", "add two examples to the introduction", "add my name to the email", "add subtitles to the video",
  ],
  tr: [
    "Bu mesaja emoji ekle", "Mesaja gülücük ekle", "Raporuma grafik ekle", "e-postama imza ekle", "maile selam ekle", "sunuma bir slayt ekle", "konuşmama bir espri ekle", "bu konuşmaya bir espri ekle",
    "mektubun sonuna teşekkür ekle", "metnin başına başlık ekle", "yazıya bir örnek ekle", "makaleme kaynakça ekle", "özgeçmişime son işimi ekle", "hikayeye mutlu son ekle", "tweete hashtag ekle",
    "şiire bir dörtlük ekle", "ödevime sonuç ekle", "özete tarih ekle", "raporumun sonuna özet ekle", "e-postalarıma imza ekle", "tezime kaynak ekle", "videoya altyazı ekle", "cevabına bir teşekkür ekle",
    "yazdığım maile bir selam ekle", "sunumumuza bir grafik ekle", "fotoğrafa filtre ekle",
  ],
  de: [
    "füge dieser Nachricht ein Emoji hinzu", "füge ein Diagramm zu meinem Bericht hinzu", "ergänze die E-Mail um eine Unterschrift",
  ],
  es: [
    "añade un emoji a este mensaje", "añade un emoji al mensaje", "añade un gráfico a mi informe", "añade un chiste al discurso", "añade una firma a mi correo", "añade un ejemplo al ensayo",
    "añade una diapositiva a la presentación", "añade una frase al final de la carta", "añade una foto al artículo", "añade mi nombre al correo", "añade ejemplos en la introducción",
  ],
  fr: [
    "ajoute un emoji à ce message", "ajoute un emoji au message", "ajoute un graphique à mon rapport", "ajoute un graphique dans le rapport", "ajoute une blague au discours", "ajoute une signature à mon e-mail",
    "ajoute un exemple à la dissertation", "ajoute une phrase à la fin de la lettre", "ajoute une photo à l'article", "ajoute mon nom au mail", "ajoute des exemples dans l'introduction",
  ],
  id: [
    "tambah emoji ke pesan ini", "tambah emoji ke pesan", "tambah grafik ke laporan saya", "tambah grafik di laporanku", "tambah lelucon ke pidato", "tambah tanda tangan ke email saya", "tambah contoh ke esai",
    "tambah kalimat di akhir surat", "tambah foto ke artikel", "tambah nama saya ke surel",
  ],
  it: [
    "aggiungi un'emoji a questo messaggio", "aggiungi un'emoji al messaggio", "aggiungi un grafico alla mia relazione", "aggiungi una battuta al discorso", "aggiungi una firma alla mia email",
    "aggiungi un esempio al tema", "aggiungi una slide alla presentazione", "aggiungi una frase alla fine della lettera", "aggiungi una foto all'articolo", "aggiungi il mio nome alla mail",
    "aggiungi esempi nell'introduzione",
  ],
  ja: [
    "このメッセージに絵文字を追加", "メッセージに絵文字を追加", "レポートにグラフを追加", "スピーチに冗談を追加", "メールに署名を追加", "作文に例を追加", "プレゼンにスライドを追加", "手紙の最後に一文を追加", "記事に写真を追加", "メールに名前を追加",
  ],
  ko: [
    "이 메시지에 이모지 추가", "메시지에 이모지 추가", "보고서에 그래프 추가", "연설에 농담 추가", "이메일에 서명 추가", "에세이에 예시 추가", "발표 자료에 슬라이드 추가", "편지 끝에 한 문장 추가", "기사에 사진 추가", "이메일에 내 이름 추가",
  ],
  nl: [
    "voeg een emoji toe aan dit bericht", "voeg een grafiek toe aan mijn verslag", "voeg een grap toe aan de toespraak",
  ],
  pl: [
    "dodaj emoji do tej wiadomości", "dodaj emoji do wiadomości", "dodaj wykres do mojego raportu", "dodaj żart do przemówienia", "dodaj podpis do maila", "dodaj przykład do wypracowania",
    "dodaj slajd do prezentacji", "dodaj zdanie na końcu listu", "dodaj zdjęcie do artykułu", "dodaj moje imię do maila", "dodaj zdanie do końca listu",
  ],
  "pt-BR": [
    "adiciona um emoji a esta mensagem", "adiciona um emoji nessa mensagem", "adiciona um emoji na mensagem", "adiciona um gráfico ao meu relatório", "adiciona um gráfico no relatório",
    "adiciona uma piada ao discurso", "adiciona uma assinatura no meu e-mail", "adiciona um exemplo na redação", "adiciona uma frase no final da carta", "adiciona uma foto ao artigo", "adiciona um emoji à mensagem",
    "adiciona exemplos na introdução",
  ],
  ru: [
    "добавь эмодзи в это сообщение", "добавь смайлик в сообщение", "добавь график в мой отчёт", "добавь шутку в речь", "добавь подпись к письму", "добавь пример в сочинение", "добавь слайд в презентацию",
    "добавь фразу в конец письма", "добавь фото в статью", "добавь моё имя в письмо", "добавь примеры в наше сочинение",
  ],
  uk: [
    "додай емодзі в це повідомлення", "додай смайлик до повідомлення", "додай графік до мого звіту", "додай жарт у промову", "додай підпис до листа", "додай приклад у твір", "додай слайд у презентацію",
    "додай речення в кінець листа", "додай фото у статтю", "додай моє ім'я до листа", "додай приклади до мого твору",
  ],
  vi: [
    "thêm emoji vào tin nhắn này", "thêm emoji vào tin nhắn", "thêm biểu đồ vào báo cáo của tôi", "thêm câu đùa vào bài phát biểu", "thêm chữ ký vào email của tôi", "thêm ví dụ vào bài luận",
    "thêm slide vào bài thuyết trình", "thêm một câu vào cuối thư", "thêm ảnh vào bài báo", "thêm tên tôi vào email",
  ],
  "zh-Hans": [
    "添加表情到这条消息", "添加表情到消息里", "添加图表到我的报告", "添加一个笑话到演讲里", "添加签名到邮件", "添加例子到作文里", "添加一张幻灯片到演示文稿", "添加一句话到信件末尾", "添加照片到文章里", "添加我的名字到邮件里",
  ],
  "zh-Hant": [
    "新增表情到這則訊息", "新增表情到訊息裡", "新增圖表到我的報告", "新增一個笑話到演講裡", "新增簽名到郵件", "新增例子到作文裡", "新增一張投影片到簡報", "新增一句話到信件末尾", "新增照片到文章裡", "新增我的名字到郵件裡",
  ],
};

/** A note, though it may name one. */
const NOTES = {
  en: [
    "add milk and bread", "add batteries to the shopping list", "add milk to the list", "add report by Friday", "add message to Sam", "add email to the bank", "add meeting tomorrow at 9", "add dentist to my calendar",
    "add finish the essay", "add milk to my notes", "add buy a book", "add bring the laptop to the presentation", "add reply to the email from Ada", "add prepare for the presentation",
    "add presentation tomorrow at 9", "add print the photos", "add essay due Monday", "add lunch in town with the book club", "add go to the doctor with the report", "note the mistake in the letter",
    "note reply in the morning", "add meeting at the office about the report",
  ],
  tr: [
    "süt ve ekmek ekle", "alışveriş listesine pil ekle", "listeye süt ekle", "raporu bitir ekle", "cuma rapor ekle", "yarın 9'da toplantı ekle", "Ada'ya mesaj at ekle", "takvime dişçi ekle", "notlarıma süt ekle",
    "yarına mektup ekle", "sunuma hazırlan ekle", "maile cevap ver ekle", "rapora bak ekle", "kitap al ekle", "makale oku ekle", "yarın sunum ekle", "kitapçıya git ekle", "sözlük al ekle", "girişe paspas ekle",
    "yazıcıya kağıt ekle", "mailleri sil ekle", "annemin mesajı ekle", "fotoğraf çektir ekle",
  ],
  de: [
    "notiere Bericht bis Freitag", "notiere Milch und Brot", "notiere Nachricht an Ada",
  ],
  es: [
    "añade leche y pan", "añade pilas a la lista de la compra", "añade informe para el viernes", "añade mensaje a Ana", "añade reunión mañana a las 9", "añade comprar un libro", "añade responder al mensaje de Ana",
    "añade revisar la presentación", "añade ir a la librería por un libro", "añade cena en casa con el libro",
  ],
  fr: [
    "ajoute du lait et du pain", "ajoute des piles à la liste de courses", "ajoute rapport pour vendredi", "ajoute message à Ana", "ajoute réunion demain à 9h", "ajoute acheter un livre",
    "ajoute répondre au message d'Ana", "ajoute relire la présentation", "ajoute aller à la librairie pour un livre",
  ],
  id: [
    "tambah susu dan roti", "tambah baterai ke daftar belanja", "tambah laporan untuk Jumat", "tambah pesan ke Ani", "tambah rapat besok jam 9", "tambah beli buku", "tambah balas pesan Ani", "tambah kirim surat",
    "tambah rapat di kantor",
  ],
  it: [
    "aggiungi latte e pane", "aggiungi le pile alla lista della spesa", "aggiungi relazione per venerdì", "aggiungi messaggio ad Anna", "aggiungi riunione domani alle 9", "aggiungi comprare un libro",
    "aggiungi rispondere al messaggio di Anna", "aggiungi rivedere la presentazione",
  ],
  ja: [
    "牛乳とパンを追加", "買い物リストに電池を追加", "金曜日にレポートを追加", "明日9時に会議を追加", "本を買うを追加", "メールに返信を追加", "資料に目を通すを追加", "買い物リストに牛乳を追加",
  ],
  ko: [
    "우유와 빵 추가", "장보기 목록에 건전지 추가", "금요일 보고서 추가", "내일 9시 회의 추가", "책 사기 추가", "메일에 답장하기 추가", "9시에 회의 추가",
  ],
  nl: [
    "noteer melk en brood", "noteer verslag voor vrijdag", "voeg toe: melk",
  ],
  pl: [
    "dodaj mleko i chleb", "dodaj baterie do listy zakupów", "dodaj raport na piątek", "dodaj wiadomość do Ani", "dodaj spotkanie jutro o 9", "dodaj kupić książkę", "dodaj odpisać na maila",
    "dodaj iść do sklepu po książkę", "dodaj baterie do listy", "dodaj przygotować się do prezentacji",
  ],
  "pt-BR": [
    "adiciona leite e pão", "adiciona pilhas na lista de compras", "adiciona relatório para sexta", "adiciona mensagem para Ana", "adiciona reunião amanhã às 9", "adiciona comprar um livro",
    "adiciona responder à mensagem da Ana", "adiciona revisar a apresentação", "adiciona enviar a carta",
  ],
  ru: [
    "добавь молоко и хлеб", "добавь батарейки в список покупок", "добавь отчёт на пятницу", "добавь письмо Ане", "добавь встречу завтра в 9", "добавь купить в магазине книгу", "добавь ответить на письмо",
    "добавь подготовиться к презентации", "добавь сходить в книжный",
  ],
  uk: [
    "додай молоко і хліб", "додай батарейки до списку покупок", "додай звіт на п'ятницю", "додай лист Анні", "додай зустріч завтра о 9", "додай купити в магазині книгу", "додай відповісти на лист",
    "додай підготуватися до презентації", "додай піти до магазину по книгу",
  ],
  vi: [
    "thêm sữa và bánh mì", "thêm pin vào danh sách mua sắm", "thêm báo cáo cho thứ Sáu", "thêm tin nhắn cho An", "thêm họp ngày mai lúc 9 giờ", "thêm mua sách", "thêm gửi thư", "thêm họp ở văn phòng",
  ],
  "zh-Hans": [
    "添加牛奶和面包", "添加电池到购物清单", "添加周五的报告", "添加给安娜的消息", "添加明天9点的会议", "添加买书", "添加回复安娜的消息", "添加周五到公司写报告", "添加去书店",
  ],
  "zh-Hant": [
    "新增牛奶和麵包", "新增電池到購物清單", "新增週五的報告", "新增給安娜的訊息", "新增明天9點的會議", "新增買書", "新增回覆安娜的訊息", "新增週五到公司寫報告", "新增去書店",
  ],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: what goes into a text is asked first`, () => {
    assert.deepEqual(TEXTS[lang].map((line) => [line, understand(line, NOW, lang)[0].do, plainWish(line, NOW, lang)]).filter(([, first, plain]) => first !== "ask" || plain), []);
  });
  test(`${lang}: what goes into the notes is one`, () => {
    assert.deepEqual(NOTES[lang].map((line) => [line, understand(line, NOW, lang)[0].do]).filter(([, first]) => first !== "note"), []);
  });
}

test("a language has its works with the words that lead into them", () => {
  for (const lang of Object.keys(LANGS)) {
    const { works, into } = TOLD_WORDS[lang];
    assert.equal(!works, !into, lang);
    for (const list of [works, into].filter(Boolean)) assert.equal(new Set(list.split("|")).size, list.split("|").length, `${lang}: ${list.split("|").filter((x, i, all) => all.indexOf(x) !== i)}`);
  }
});
