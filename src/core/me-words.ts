// What people say of themselves to the mascot: what to call them, when their birthday is, and "my
// mail", which is a program with some name of its own. "…" marks where the rest goes, as in
// `wish-words.ts`.

import type { Lang } from "../i18n/core";

export interface MeWords {
  name: string;
  /** Said behind "call me …" these are no name: "call me back", "call me later". */
  noName: string;
  birthday: string;
  /** Things everybody has a program for, and calls by what they are. Several words for one of them stand together, the plainest first. */
  things: string;
}

export const ME_WORDS: Record<Lang, MeWords> = {
  en: {
    name: "call me …|please call me …|you can call me …|my name is …|my name's …", noName: "back|later|again|when|if|a|an|the|now|soon|maybe|please|up|out|crazy",
    birthday: "my birthday is on …|my birthday is …|my birthday's …|i was born on …", things: "mail|mails|email|emails|e-mail|inbox; browser; music; calendar; messages; photos; files; terminal; editor",
  },
  tr: {
    name: "bana … de|bana … diyebilirsin|bana … diye seslen|benim adım …|adım …|ismim …", noName: "doğruyu|onu|bunu|şunu|bir|bir şey|ne|neden|bak",
    birthday: "doğum günüm …|… doğum günüm|… doğumluyum|ben … doğumluyum", things: "mail|mailler|e-posta|eposta|posta; tarayıcı; müzik; takvim; mesajlar|mesaj; fotoğraflar; dosyalar; terminal; editör",
  },
  de: {
    name: "nenn mich …|nenne mich …|du kannst mich … nennen|ich heiße …|mein name ist …", noName: "wie|nicht|bitte|später",
    birthday: "mein geburtstag ist am …|mein geburtstag ist der …|mein geburtstag ist …|ich habe am … geburtstag|ich bin am … geboren", things: "mail|mails|e-mail|e-mails|post; browser; musik; kalender; nachrichten; fotos; dateien; terminal; editor",
  },
  es: {
    name: "llámame …|puedes llamarme …|me llamo …|mi nombre es …", noName: "luego|después|cuando|si|a|más",
    birthday: "mi cumpleaños es el …|mi cumpleaños es …|cumplo años el …|nací el …", things: "correo|correos|email|e-mail; navegador; música; calendario; mensajes; fotos; archivos; terminal; editor",
  },
  fr: {
    name: "appelle-moi …|tu peux m'appeler …|je m'appelle …|mon nom est …|mon prénom est …", noName: "plus|quand|si|dans|demain|un|une",
    birthday: "mon anniversaire est le …|mon anniversaire, c'est le …|mon anniversaire c'est le …|mon anniversaire est …|je suis né le …|je suis née le …", things: "mail|mails|courrier|courriel; navigateur; musique; calendrier|agenda; messages; photos; fichiers; terminal; éditeur",
  },
  it: {
    name: "chiamami …|puoi chiamarmi …|mi chiamo …|il mio nome è …", noName: "dopo|quando|se|più|un|una",
    birthday: "il mio compleanno è il …|il mio compleanno è …|compio gli anni il …|sono nato il …|sono nata il …", things: "posta|mail|email|e-mail; browser; musica; calendario; messaggi; foto; file; terminale; editor",
  },
  "pt-BR": {
    name: "me chama de …|me chame de …|pode me chamar de …|eu me chamo …|me chamo …|meu nome é …", noName: "volta|depois|quando|se|um|uma",
    birthday: "meu aniversário é dia …|meu aniversário é em …|meu aniversário é no dia …|meu aniversário é …|faço aniversário em …|faço aniversário dia …|nasci em …|nasci no dia …", things: "email|e-mail|emails|correio; navegador; música; calendário|agenda; mensagens; fotos; arquivos; terminal; editor",
  },
  nl: {
    name: "noem me …|noem mij …|je mag me … noemen|ik heet …|mijn naam is …", noName: "maar|later|niet|een",
    birthday: "mijn verjaardag is op …|mijn verjaardag is …|ik ben jarig op …|ik ben geboren op …", things: "mail|mails|e-mail|post; browser; muziek; agenda|kalender; berichten; foto's; bestanden; terminal; editor",
  },
  pl: {
    name: "mów mi …|mów do mnie …|mam na imię …|nazywam się …|moje imię to …", noName: "to|że|jak|co",
    birthday: "moje urodziny są …|moje urodziny to …|mam urodziny …|urodziłem się …|urodziłam się …", things: "poczta|pocztę|mail|maile|e-mail; przeglądarka|przeglądarkę; muzyka|muzykę; kalendarz; wiadomości; zdjęcia; pliki; terminal; edytor",
  },
  ru: {
    name: "зови меня …|называй меня …|можешь звать меня …|меня зовут …|моё имя …", noName: "потом|позже|если|когда|как",
    birthday: "мой день рождения …|у меня день рождения …|день рождения у меня …|я родился …|я родилась …", things: "почта|почту; браузер; музыка|музыку; календарь; сообщения; фото; файлы; терминал; редактор",
  },
  uk: {
    name: "називай мене …|клич мене …|можеш звати мене …|мене звати …|моє ім'я …", noName: "потім|пізніше|якщо|коли|як",
    birthday: "мій день народження …|у мене день народження …|день народження в мене …|я народився …|я народилася …", things: "пошта|пошту; браузер; музика|музику; календар; повідомлення; фото; файли; термінал; редактор",
  },
  vi: {
    name: "gọi tôi là …|gọi mình là …|hãy gọi tôi là …|tên tôi là …|tôi tên là …|mình tên là …", noName: "gì|sau|khi|nếu",
    birthday: "sinh nhật của tôi là ngày …|sinh nhật tôi là ngày …|sinh nhật của tôi là …|sinh nhật tôi là …|sinh nhật mình là …|sinh nhật tôi …|tôi sinh ngày …|mình sinh ngày …", things: "thư|email|mail; trình duyệt; nhạc; lịch; tin nhắn; ảnh; tệp; terminal",
  },
  id: {
    name: "panggil aku …|panggil saya …|panggil saja …|namaku …|nama saya …|nama aku …", noName: "nanti|lagi|kalau|jika|besok",
    birthday: "ulang tahunku tanggal …|ulang tahun saya tanggal …|ulang tahunku …|ulang tahun saya …|aku lahir tanggal …|saya lahir tanggal …|aku lahir …|saya lahir …", things: "email|surel|surat; browser|peramban; musik; kalender; pesan; foto; berkas|file; terminal; editor",
  },
  ja: {
    name: "…って呼んで|…と呼んで|…と呼んでください|私の名前は…です|名前は…です|私の名前は…|名前は…", noName: "何|なに|後で|あとで",
    birthday: "私の誕生日は…です|誕生日は…です|私の誕生日は…|誕生日は…", things: "メール; ブラウザ|ブラウザー; 音楽; カレンダー; メッセージ; 写真; ファイル; ターミナル; エディタ",
  },
  ko: {
    name: "…라고 불러 줘|…라고 불러줘|…라고 불러|…이라고 불러 줘|…이라고 불러|내 이름은 …이야|내 이름은 …야|제 이름은 …입니다|내 이름은 …", noName: "나중에|다시|뭐",
    birthday: "내 생일은 …이야|내 생일은 …야|제 생일은 …입니다|제 생일은 …이에요|내 생일은 …|제 생일은 …|생일은 …", things: "메일|이메일; 브라우저; 음악; 캘린더|달력; 메시지; 사진; 파일; 터미널; 편집기",
  },
  "zh-Hans": {
    name: "叫我…吧|叫我…|我叫…|我的名字叫…|我的名字是…", noName: "什么|一下|起床|吃饭",
    birthday: "我的生日是…|我生日是…|我的生日在…|我生日在…|生日是…", things: "邮件|邮箱; 浏览器; 音乐; 日历; 消息; 照片; 文件; 终端; 编辑器",
  },
  "zh-Hant": {
    name: "叫我…吧|叫我…|我叫…|我的名字叫…|我的名字是…", noName: "什麼|一下|起床|吃飯",
    birthday: "我的生日是…|我生日是…|我的生日在…|我生日在…|生日是…", things: "郵件|信箱; 瀏覽器; 音樂; 日曆|行事曆; 訊息; 照片; 檔案; 終端機; 編輯器",
  },
};
