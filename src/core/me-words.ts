// What people say of themselves to the mascot: what to call them, when their birthday is, and "my
// mail", which is a program with some name of its own. "…" marks where the rest goes, as in
// `wish-words.ts`.

import type { Lang } from "../i18n/core";

export interface MeWords {
  /** Said for nothing but a name: "my name is …". */
  name: string;
  /** Said for something else as well: "call me …" a cab, and Turkish "adım …" is also a step: "adım adım anlat". */
  maybe: string;
  /** None of these is in a name: "call me back", "my name is on the list". Chinese, Japanese and Korean: nothing begins with them. */
  noName: string;
  birthday: string;
  /** Things everybody has a program for, and calls by what they are. Several words for one of them stand together, the plainest first. */
  things: string;
}

export const ME_WORDS: Record<Lang, MeWords> = {
  en: {
    name: "my name is …|my name's …|you can call me …", maybe: "call me …|please call me …",
    noName: "back|later|again|when|if|a|an|the|now|soon|maybe|please|up|out|crazy|on|in|at|not|no|wrong|right|spelled|misspelled|spelt|written|missing|here|there|too|so|very|really|hard|difficult|long|short|common|rare|important|unique|different|same|also|already|still|never|always|pronounced|mentioned|listed|used|taken|my|your|his|her|our|their|this|that|and|or|but|of|for|to|from|by|with|as|is|was|what|whatever|anything|something|names|old|stupid|lazy|anytime|asap|once|after|before|because|everyone|nobody|being|getting|called|everywhere|causing|known|cut|shown|displayed|changed|taxi|cab|uber|ambulance|over|new",
    birthday: "my birthday is on …|my birthday is …|my birthday's …|i was born on …", things: "mail|mails|email|emails|e-mail|inbox; browser; music; calendar; messages; photos; files; terminal; editor",
  },
  tr: {
    name: "bana … diyebilirsin|bana … diye seslen|benim adım …|ismim …|benim ismim …", maybe: "bana … de|adım …",
    noName: "doğruyu|onu|bunu|şunu|bir|şey|ne|neden|bak|günaydın|merhaba|selam|iyi|hoşça|görüşürüz|teşekkür|teşekkürler|tamam|evet|hayır|nasılsın|naber|sus|dur|git|gel|adım|listede|yanlış|doğru|yok|var|değil|nedir|kimin|anlat|sayacı|sayar|sayısı|sayım|motoru|planı|planla|plan|göster|yaz|yazılmış|yazıyor|geçiyor|hedefi|sesi|uzunluğu|başı|başına|kadar|attım|saymak|sayıyor|sayan|uygulaması|aralığı|taksi|çok|gerçek|gerçeği|sonra|şimdi|hep|artık|atma|atmak|at|hızı|ölçer|takibi|nasıl|olarak|gibi|diye|ve|ile|için|mı|mi|aynı|farklı|kolay|zor|uzun|kısa",
    birthday: "doğum günüm …|… doğum günüm|… doğumluyum|ben … doğumluyum", things: "mail|mailler|e-posta|eposta|posta; tarayıcı; müzik; takvim; mesajlar|mesaj; fotoğraflar; dosyalar; terminal; editör",
  },
  de: {
    name: "du kannst mich … nennen|ich heiße …|ich heisse …|mein name ist …|mein name lautet …", maybe: "nenn mich …|nenne mich …",
    noName: "wie|nicht|bitte|später|so|nie|immer|falsch|richtig|geschrieben|auf|in|im|an|am|aus|bei|mit|der|die|das|den|ein|eine|einen|euch|dich|sie|ihn|es|kein|keine|sehr|zu|schwer|lang|kurz|selten|häufig|programm|egal|anders|auch|schon|noch|weg|unbekannt|und|oder|aber|neu|willkommen|gut|was|wer|hier|dort",
    birthday: "mein geburtstag ist am …|mein geburtstag ist der …|mein geburtstag ist …|ich habe am … geburtstag|ich bin am … geboren", things: "mail|mails|e-mail|e-mails|post; browser; musik; kalender; nachrichten; fotos; dateien; terminal; editor",
  },
  es: {
    name: "puedes llamarme …|me llamo …|mi nombre es …", maybe: "llámame …",
    noName: "luego|después|cuando|si|a|más|un|una|el|la|los|las|mal|bien|muy|no|en|de|con|por|para|al|del|ahora|mañana|tarde|pronto|otra|otro|como|cómo|qué|común|raro|largo|corto|difícil|fácil|incorrecto|correcto|escrito|importante|diferente|igual|así|aquí|y|o|que|lo|loco|loca",
    birthday: "mi cumpleaños es el …|mi cumpleaños es …|cumplo años el …|nací el …", things: "correo|correos|email|e-mail; navegador; música; calendario; mensajes; fotos; archivos; terminal; editor",
  },
  fr: {
    name: "tu peux m'appeler …|je m'appelle …|mon nom est …|mon prénom est …", maybe: "appelle-moi …",
    noName: "plus|quand|si|dans|demain|un|une|le|la|les|mal|bien|très|pas|sur|en|à|au|aux|de|du|des|comment|mon|ma|écrit|écrite|faux|trop|long|rare|commun|important|différent|difficile|facile|aussi|ici|là|et|ou|ce|cette|ça|comme|encore|vite|après|avant|dès|quoi|pour|par|avec|autrement",
    birthday: "mon anniversaire est le …|mon anniversaire, c'est le …|mon anniversaire c'est le …|mon anniversaire est …|je suis né le …|je suis née le …", things: "mail|mails|courrier|courriel; navigateur; musique; calendrier|agenda; messages; photos; fichiers; terminal; éditeur",
  },
  it: {
    name: "puoi chiamarmi …|mi chiamo …|il mio nome è …", maybe: "chiamami …",
    noName: "dopo|quando|se|più|un|una|il|la|lo|i|gli|le|male|bene|molto|non|fuori|diversamente|altrimenti|in|nel|nella|sulla|sul|su|di|da|del|della|con|per|al|alla|scritto|sbagliato|giusto|comune|raro|lungo|corto|difficile|facile|importante|diverso|come|cosa|che|domani|ora|subito|anche|qui|e|o|appena",
    birthday: "il mio compleanno è il …|il mio compleanno è …|compio gli anni il …|sono nato il …|sono nata il …", things: "posta|mail|email|e-mail; browser; musica; calendario; messaggi; foto; file; terminale; editor",
  },
  "pt-BR": {
    name: "pode me chamar de …|eu me chamo …|me chamo …|meu nome é …", maybe: "me chama de …|me chame de …",
    noName: "volta|depois|quando|se|um|uma|o|a|os|as|mal|bem|muito|não|em|no|na|de|do|da|com|por|para|escrito|errado|certo|comum|raro|longo|curto|difícil|fácil|importante|diferente|qual|como|que|amanhã|agora|também|aqui|e|ou|louco|louca|assim",
    birthday: "meu aniversário é dia …|meu aniversário é em …|meu aniversário é no dia …|meu aniversário é …|faço aniversário em …|faço aniversário dia …|nasci em …|nasci no dia …", things: "email|e-mail|emails|correio; navegador; música; calendário|agenda; mensagens; fotos; arquivos; terminal; editor",
  },
  nl: {
    name: "je mag me … noemen|ik heet …|mijn naam is …", maybe: "noem me …|noem mij …",
    noName: "maar|later|niet|een|de|het|je|jou|u|jullie|verkeerd|fout|goed|gespeld|geschreven|op|in|van|met|voor|aan|bij|te|twee|drie|wat|hoe|wie|waar|belangrijk|lang|kort|moeilijk|makkelijk|anders|ook|al|nog|hier|daar|en|of|zo|gek|welkom|nooit|altijd",
    birthday: "mijn verjaardag is op …|mijn verjaardag is …|ik ben jarig op …|ik ben geboren op …", things: "mail|mails|e-mail|post; browser; muziek; agenda|kalender; berichten; foto's; bestanden; terminal; editor",
  },
  pl: {
    name: "mam na imię …|nazywam się …|moje imię to …", maybe: "mów mi …|mów do mnie …",
    noName: "to|że|jak|co|prawdę|po|na|w|z|do|o|od|dla|nie|tak|źle|dobrze|błędnie|inaczej|problem|trudne|łatwe|długie|krótkie|rzadkie|częste|ważne|też|tu|tutaj|tam|i|albo|lub|ale|kiedy|gdzie|kto|wszystko|coś|więcej|głośniej|ciszej|wolniej|szybciej",
    birthday: "moje urodziny są …|moje urodziny to …|mam urodziny …|urodziłem się …|urodziłam się …", things: "poczta|pocztę|mail|maile|e-mail; przeglądarka|przeglądarkę; muzyka|muzykę; kalendarz; wiadomości; zdjęcia; pliki; terminal; edytor",
  },
  ru: {
    name: "можешь звать меня …|меня зовут …", maybe: "моё имя …|мое имя …|зови меня …|называй меня …",
    noName: "потом|позже|если|когда|как|на|в|во|с|со|к|за|из|от|для|по|о|об|не|нет|есть|это|написано|неправильно|правильно|указано|стоит|хочешь|хотите|угодно|сложное|простое|длинное|короткое|редкое|важно|тоже|уже|ещё|тут|здесь|там|и|или|но|что|кто|где|домой|обедать|гулять",
    birthday: "мой день рождения …|у меня день рождения …|день рождения у меня …|я родился …|я родилась …", things: "почта|почту; браузер; музыка|музыку; календарь; сообщения; фото; файлы; терминал; редактор",
  },
  uk: {
    name: "можеш звати мене …|мене звати …", maybe: "моє ім'я …|називай мене …|клич мене …",
    noName: "потім|пізніше|якщо|коли|як|на|в|у|з|зі|до|за|із|від|для|по|про|не|немає|є|це|написано|неправильно|правильно|вказано|хочеш|завгодно|складне|просте|довге|коротке|рідкісне|важливо|теж|вже|ще|тут|там|і|та|або|але|що|хто|де|додому",
    birthday: "мій день народження …|у мене день народження …|день народження в мене …|я народився …|я народилася …", things: "пошта|пошту; браузер; музика|музику; календар; повідомлення; фото; файли; термінал; редактор",
  },
  vi: {
    name: "gọi tôi là …|gọi mình là …|hãy gọi tôi là …|tên tôi là …|tôi tên là …|mình tên là …", maybe: "",
    noName: "gì|sau|khi|nếu|bị|sai|viết|đúng|không|có|rất|phổ|biến|tên|cũng|được|ai|nào|sao|trong|ở|của|và|hay|dài|ngắn|khó|dễ|là|quan|trọng",
    birthday: "sinh nhật của tôi là ngày …|sinh nhật tôi là ngày …|sinh nhật của tôi là …|sinh nhật tôi là …|sinh nhật mình là …|sinh nhật tôi …|tôi sinh ngày …|mình sinh ngày …", things: "thư|email|mail; trình duyệt; nhạc; lịch; tin nhắn; ảnh; tệp; terminal",
  },
  id: {
    name: "namaku …|namaku adalah …|nama saya …|nama saya adalah …|nama aku …", maybe: "panggil aku …|panggil saya …|panggil saja …",
    noName: "nanti|lagi|kalau|jika|besok|apa|saja|siapa|salah|benar|tulis|ditulis|di|ke|dari|yang|susah|sulit|mudah|panjang|pendek|umum|langka|penting|tidak|bukan|belum|sudah|juga|diucapkan|disebut|dan|atau|untuk|dengan",
    birthday: "ulang tahunku tanggal …|ulang tahun saya tanggal …|ulang tahunku …|ulang tahun saya …|aku lahir tanggal …|saya lahir tanggal …|aku lahir …|saya lahir …", things: "email|surel|surat; browser|peramban; musik; kalender; pesan; foto; berkas|file; terminal; editor",
  },
  ja: {
    name: "…って呼んで|…と呼んで|…と呼んでください|私の名前は…です", maybe: "名前は…です|私の名前は…|名前は…",
    noName: "ちょっ|もっ|ずっ|きっ|やっ|そっ|何|なに|なん|誰|後で|あとで|大事|大切|必要|秘密|ひみつ|未定|不明|同じ|別|長い|短い|簡単|重要|自由|任意|まだ|もう|ない|決ま|変|忘れ|言え|教え|いい|どう|どれ|どこ",
    birthday: "私の誕生日は…です|誕生日は…です|私の誕生日は…|誕生日は…", things: "メール; ブラウザ|ブラウザー; 音楽; カレンダー; メッセージ; 写真; ファイル; ターミナル; エディタ",
  },
  ko: {
    name: "…라고 불러 줘|…라고 불러줘|…라고 불러|…이라고 불러 줘|…이라고 불러|내 이름은 …이야|내 이름은 …야|제 이름은 …입니다|제 이름은 …이에요|제 이름은 …예요", maybe: "내 이름은 …",
    noName: "나중에|다시|뭐|뭘|무엇|목록|없|있|중요|비밀|아직|잘못|모르|어떻게|누구|언제|왜",
    birthday: "내 생일은 …이야|내 생일은 …야|제 생일은 …입니다|제 생일은 …이에요|내 생일은 …|제 생일은 …|생일은 …", things: "메일|이메일; 브라우저; 음악; 캘린더|달력; 메시지; 사진; 파일; 터미널; 편집기",
  },
  "zh-Hans": {
    name: "我叫…|我的名字叫…|我的名字是…", maybe: "叫我…吧|叫我…",
    noName: "什么|啥|谁|怎|哪|一下|一声|起床|吃|喝|买|开|写|别|不|去|来|做|看|记|关|交|打|回|洗|睡|早点|晚点|加班|准备|拿|带|找|帮|给|送|接|换|收|发|背|练|读|听|付|还书|还钱|取|订|约|检查|倒|丢|扔|晒|遛|喂|浇|休息|站|走|跑|坐|停|擦|整理|提|查|问|说|讲|用|想|运动|出门|下班|上班|了|过|着|你|他|她|它|人|车|外卖|错|没|很|好|小心|小声|大声|大家|老是|马上|方便",
    birthday: "我的生日是…|我生日是…|我的生日在…|我生日在…|生日是…", things: "邮件|邮箱; 浏览器; 音乐; 日历; 消息; 照片; 文件; 终端; 编辑器",
  },
  "zh-Hant": {
    name: "我叫…|我的名字叫…|我的名字是…", maybe: "叫我…吧|叫我…",
    noName: "什麼|啥|誰|怎|哪|一下|一聲|起床|吃|喝|買|開|寫|別|不|去|來|做|看|記|關|交|打|回|洗|睡|早點|晚點|加班|準備|拿|帶|找|幫|給|送|接|換|收|發|背|練|讀|聽|付|還書|還錢|取|訂|約|檢查|倒|丟|扔|曬|遛|餵|澆|休息|站|走|跑|坐|停|擦|整理|提|查|問|說|講|用|想|運動|出門|下班|上班|了|過|著|你|他|她|它|人|車|外送|錯|沒|很|好|小心|小聲|大聲|大家|老是|馬上|方便",
    birthday: "我的生日是…|我生日是…|我的生日在…|我生日在…|生日是…", things: "郵件|信箱; 瀏覽器; 音樂; 日曆|行事曆; 訊息; 照片; 檔案; 終端機; 編輯器",
  },
};
