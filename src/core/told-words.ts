// What makes a line with a word of ours in it no wish: "how does rain form" has the rain in it, "the
// meeting was at 3 yesterday" a time, and "add error handling to this function" is work for the agent.

import type { Lang } from "../i18n/core";

export interface ToldWords {
  /**
   * What may stand beside a word for the weather or the day, and it still asks for that: "*will it* rain *on* Friday",
   * "*show me my* calendar". With any other word beside it, it is a question for somebody who can think.
   */
  beside: string;
  /**
   * A time in a line with one of these is told, and not meant: "*yesterday* at 3", "*was* 20 minutes *late*", "every day I
   * *love you* more". None that is something else as well without its marks: Spanish "tardé" is the afternoon, Dutch "was" the washing.
   */
  past: string;
  /** What one adds to a text or a program, and not to one's notes: "add error handling to *this function*". */
  text: string;
  /**
   * What one writes, draws or shows, with "~" for its endings. "Add report by Friday" is a note all the same: it is for the agent only where
   * something goes into it, by the words of `into` before it ("add a chart *to my report*") or behind it ("*メールに*署名を追加"), and in
   * Turkish by its ending ("*mesaja* gülücük ekle"). None where the words for a note don't say "add".
   */
  works?: string;
  into?: string;
  /** What is one's own to do with it: "add *reply* to the message", "*メールに返信*を追加". */
  mine?: string;
  /** How the verb of such a sentence looks, with its marks or without. */
  ends?: RegExp;
  /** Where one of the words of `past` is only wished not to be, in small letters without their marks: "*jangan terlambat*". */
  yet?: RegExp;
}

/**
 * Files, formats and the parts of a program, by the names they have in every language: "add a badge *to the README*",
 * "README'ye rozet ekle", "READMEにバッジを追加". What goes into one of them is work on it, like what goes into one of a
 * language's own `works`, and no note; "add README review tomorrow" is one.
 */
export const CODE_WORKS = "readme|changelog|licence|license|dockerfile|makefile|gitignore|html|css|scss|javascript|typescript|js|ts|json|yaml|yml|xml|sql|markdown|api|sdk|cli|ui|db|repo|repository|backend|frontend|endpoint|codebase|config|stylesheet|navbar|sidebar|header|footer|homepage|landing page";

export const TOLD_WORDS: Record<Lang, ToldWords> = {
  en: {
    beside: "will|it|is|it's|be|going|to|gonna|what|what's|whats|the|how|how's|hows|like|do|does|i|need|an|a|my|take|bring|should|outside|there|any|now|still|check|show|tell|me|please|for|on|at|of|and|or|have|got|today's|tomorrow's|degrees|warm|cold|sunny|hot|currently|week|weekend|this|next|all|see|open|are|we|forecast|weather|chance",
    past: "yesterday|last night|ago|was|were|wasn't|slept|had|took|went|came|been|met|said|told|lasted|woke up|minutes late|min late|mins late|hour late|hours late|love you|more and more",
    text: "this|these|between|difference|function|code|error|errors|column|paragraph|class|button|website|site|app|page|project|file|document|slide|table|row|test|tests|feature|method|variable|comment|comments|logging|script",
    works: "message|reply|text|mail|email|e-mail|letter|report|essay|article|paper|thesis|presentation|slides|deck|speech|talk|toast|story|poem|song|lyrics|novel|book|chapter|script|cv|resume|résumé|post|tweet|caption|bio|draft|summary|conclusion|introduction|intro|spreadsheet|sheet|proposal|photo|picture|image|video|drawing|design|blog|newsletter|translation",
    into: "to|into|onto|in|to the end of|at the end of|to the beginning of|at the beginning of|to the top of|at the top of|to the bottom of|at the bottom of", mine: "reply|respond|answer|react|listen|go|come|get|drive|bring|take|carry|send|return|print|write|look|talk|speak|attend",
    // "I finished", "we waited".
    ends: /^(?:i|we|he|she|they|it) (?:just |only |already |never )?(?!need|feed|speed|proceed|succeed|bleed|breed)\p{L}{2,}ed(?!\p{L})/u,
  },
  tr: {
    beside: "var|mı|mi|mu|mü|nasıl|olacak|olur|kaç|derece|ne|kadar|dışarıda|dışarısı|bugün|şimdi|için|bana|göster|söyle|aç|benim|şu|an|almalı|almam|alayım|gerek|gerekir|gerekiyor|lazım|gerekli|mıyım|miyim|yağar|yağacak|yağıyor|soğuk|sıcak|güneşli|bu|hafta|sonu|sonunda|gün|boyu|bak|bakar|mısın|misin|lütfen|neler|durumu|tahmini|lazım|yanıma|alsam|acaba",
    past: "dün|dünkü|evvelsi gün|az önce|demin|daha çok seviyorum",
    text: "fonksiyon|kod|hata|sütun|paragraf|farkı|arasındaki|sınıf|düğme|metne|metin|tablo|buraya|site|sitem|uygulama|sayfa|proje|dosya|belge|satır|test|özellik|cümle|yorum|slayt",
    works: "mesaj|ileti|yanıt|cevab|metin|metn|yazı|e-posta|eposta|e-mail|email|mail|mektup|mektub|rapor|kompozisyon|deneme|makale|tez|ödev|sunum|slayt|konuşma|hikaye|hikâye|öykü|masal|şiir|şarkı|roman|kitap|kitab|bölüm|senaryo|cv|özgeçmiş|gönderi|paylaşım|tweet|tivit|taslak|taslağ|özet|çizelge|teklif|fotoğraf|resim|resm|görsel|video|çizim|tasarım|blog|bülten|çeviri",
    into: "sonuna|başına|içine|altına|üstüne|arasına|kenarına", mine: "cevap|yanıt|bak|göz at|başla|çalış|hazırlan|git|katıl|devam",
    // By their verbs, as "toplantı", "kahvaltı" and "eğitim" end like one.
    ends: /(?:^|[^\p{L}])(?:(?:uyudu|gitti|geldi|kalkti|yapti|icti|gordu|bekledi|calisti|kostu|gecikti|basladi|bitti|surdu|oldu|aradi|uyandi|bulustu|konustu|vardi|aldi|verdi|kacirdi|soyledi|(?!kome)\p{L}{2,}m[ae]di)(?:m|k|lar|ler)?|yedi[mk])$|\p{L}yd[iu][mk]?$/u,
  },
  de: {
    beside: "wie|wird|ist|das|der|die|den|es|was|brauche|ich|einen|ein|eine|heute|gerade|draußen|kommt|gibt|soll|mit|mein|meine|zeig|zeige|mir|bitte|noch|am|im|für|und|oder|grad|warm|kalt|sonnig|woche|wochenende|diese|nächste|aktuell|aktuelle|aktuellen|nehmen|mitnehmen|denn|hier|nötig|muss",
    past: "gestern|vorgestern|letzte nacht|vorhin|vor kurzem|war|waren|hatte|hatten|geschlafen|gewesen|gedauert|verspätung|liebe dich",
    text: "diese|dieser|diesem|diesen|unterschied|zwischen|funktion|code|fehler|spalte|absatz|klasse|website|app|seite|projekt|datei|dokument|tabelle|zeile|test|satz|kommentar|folie|selbst",
    // "Ich habe … gegessen", "ich bin … aufgewacht", but no "Geschäftsessen" and no "Gericht".
    ends: /^(?:ich|wir|er|sie|es|man|der|die|das) (?:.* )?(?:bin|habe|hab|haben|sind|ist|hat) (?:.* )?(?!\p{L}*(?:sessen|richt)$)(?:\p{L}*ge\p{L}{2,}(?:t|en)|\p{L}+(?:wacht|kommen))$/u,
  },
  es: {
    beside: "qué|que|hace|hará|va|a|el|la|los|las|hay|habrá|está|estará|cómo|como|necesito|un|una|hoy|ahora|fuera|afuera|mi|mis|muestra|muéstrame|dime|por|favor|para|de|del|en|y|o|grados|frío|calor|semana|fin|esta|este|llevo|llevar|ver|abre|debo",
    past: "ayer|anoche|anteayer|fue|fui|era|estuvo|estaba|dormí|tuve|tenía|durmió|te quiero más|te amo",
    text: "esta|este|diferencia|entre|función|código|error|errores|columna|párrafo|clase|botón|web|app|página|proyecto|archivo|documento|tabla|fila|prueba|frase|comentario|media",
    works: "mensaje|respuesta|texto|correo|mail|email|e-mail|carta|informe|reporte|ensayo|redacción|artículo|tesis|presentación|diapositivas|discurso|charla|brindis|historia|cuento|poema|canción|letra|novela|libro|capítulo|guion|cv|currículum|publicación|post|tuit|tweet|borrador|resumen|conclusión|introducción|hoja de cálculo|propuesta|foto|imagen|vídeo|dibujo|diseño|blog|traducción",
    into: "a|al|en|a la|dentro de|dentro del", mine: "responder|contestar|ir|llevar|traer|enviar|mandar|escuchar|asistir|volver|imprimir|entregar|escribir",
    // "Me desperté", but no "me levantaré". "Duró"; "llegaron", but no Sharon.
    ends: /(?:^|[^\p{L}])(?:me|nos) \p{L}*[^r\P{L}](?:é|í)(?!\p{L})|(?:^|[^\p{L}])(?!sharon)\p{L}{2,}(?:aron|ieron)(?!\p{L})|(?:^|[^\p{L}])(?!dominó)\p{L}{2,}ó(?!\p{L})/u,
  },
  fr: {
    beside: "quel|quelle|quels|est|est-ce|que|qu'il|la|le|les|il|va|fait|fera|y|a|t|a-t-il|aura|besoin|d'un|d'une|un|une|de|du|des|mon|ma|mes|montre|moi|montre-moi|dis|s'il|te|plaît|plait|pour|aujourd'hui|maintenant|dehors|comment|sera|ce|cette|semaine|week|end|week-end|et|ou|degrés|froid|chaud|actuelle|prendre|dois|je|en|ai|j'ai",
    past: "hier|avant-hier|était|étais|étaient|avait|avais|dormi|de retard|t'aime",
    text: "cette|ce|ces|différence|entre|fonction|code|erreur|erreurs|colonne|paragraphe|classe|bouton|synthèse|frais|service|site|appli|page|projet|fichier|document|tableau|ligne|test|phrase|commentaire",
    works: "message|réponse|texte|mail|email|e-mail|courriel|lettre|rapport|dissertation|rédaction|article|mémoire|thèse|présentation|diapo|diaporama|discours|exposé|toast|histoire|poème|chanson|paroles|roman|livre|chapitre|scénario|cv|post|publication|tweet|brouillon|résumé|conclusion|introduction|intro|feuille de calcul|proposition|photo|image|vidéo|dessin|blog|traduction",
    into: "à|au|aux|dans|en|sur|à la fin de|au début de", mine: "répondre|aller|apporter|emporter|prendre|envoyer|écouter|assister|imprimer|rendre|écrire|passer",
    // "Je me suis réveillé", "on a attendu", but no "j'ai ciné".
    ends: /(?:^|[^\p{L}])(?:j'ai|je suis|je me suis|tu as|il a|elle a|on a|on s'est|(?:le|la|les) \p{L}+ (?:a|ont|est|sont)|nous avons|vous avez|ils ont|elles ont) (?:pas |mal |bien |trop |juste )?(?!ciné|café|marché|karaté|congé)\p{L}{3,}(?:é|ée|és|ées|du|ni|mi|pris)(?!\p{L})/u,
  },
  id: {
    beside: "apakah|akan|bagaimana|gimana|hari|ini|sekarang|di|luar|perlu|bawa|berapa|derajat|saya|aku|tunjukkan|lihat|tolong|untuk|dan|atau|dingin|panas|minggu|akhir|pekan|nggak|gak|tidak|ada|ya|nanti|yang|turun",
    past: "kemarin|semalam|tadi|yang lalu|terlambat|telat|cuma tidur|makin|cinta", yet: /(?:^|\s)jangan (?:sampai )?(?:terlambat|telat)(?!\p{L})/u,
    text: "ini|perbedaan|antara|fungsi|kode|error|kolom|paragraf|kelas|tombol|situs|aplikasi|halaman|proyek|berkas|dokumen|tabel|baris|tes|kalimat|komentar",
    works: "pesan|balasan|teks|surel|email|e-mail|surat|laporan|esai|artikel|makalah|skripsi|tesis|presentasi|slide|pidato|cerita|puisi|lagu|lirik|novel|buku|bab|naskah|cv|postingan|tweet|draf|ringkasan|kesimpulan|pendahuluan|lembar kerja|proposal|foto|gambar|video|desain|blog|terjemahan|caption",
    into: "ke|ke dalam|ke awal|ke akhir|ke bagian akhir|di|di dalam|di awal|di akhir|pada", mine: "balas|pergi|bawa|kirim|dengar|dengarkan|hadir|cetak|tulis",
  },
  it: {
    beside: "che|com'è|com|è|il|la|lo|le|i|fa|farà|c'è|ci|sarà|un|una|oggi|adesso|ora|fuori|mi|mia|mie|miei|mostra|mostrami|dimmi|per|favore|di|del|in|e|o|gradi|freddo|caldo|settimana|fine|questa|questo|devo|prendere|portare|serve|quanti|previsioni|come|quale|qual|del|della|nel|weekend",
    past: "ieri|l'altro ieri|era|erano|aveva|avevo|dormito|durato|stato|stata|di ritardo|in ritardo|ti amo",
    text: "questa|questo|differenza|tra|fra|funzione|codice|errore|errori|colonna|paragrafo|classe|pulsante|sito|app|pagina|progetto|file|documento|tabella|riga|test|frase|commento|spese",
    works: "messaggio|risposta|testo|mail|email|e-mail|lettera|relazione|rapporto|report|tema|saggio|articolo|tesi|presentazione|slide|discorso|brindisi|storia|racconto|poesia|canzone|romanzo|libro|capitolo|copione|cv|curriculum|post|tweet|bozza|riassunto|conclusione|introduzione|foglio di calcolo|proposta|foto|immagine|video|disegno|blog|traduzione",
    into: "a|al|allo|alla|all'|ai|agli|alle|in|nel|nello|nella|nell'|nei|sul|sulla|sull'", mine: "rispondere|andare|portare|inviare|mandare|ascoltare|partecipare|stampare|consegnare|scrivere",
    // "Mi sono svegliato", "abbiamo aspettato", but no "ho visita".
    ends: /(?:^|[^\p{L}])(?:mi sono|ci siamo|ho|abbiamo|hanno|ha|hai) (?:solo |appena )?(?!mercato|visita|partita|gita|uscita|serata)\p{L}{2,}(?:ato|ata|ati|uto|uta|uti|ito|ita|iti)(?!\p{L})/u,
  },
  ja: {
    beside: "今日|明日|今週|週末|今|の|は|が|を|に|も|と|どうですか|どう|ですか|でしょうか|です|なの|ある|いる|必要|降りますか|降りそう|降る|降ってる|降り|見せて|教えて|私|外|何度|予報|かな|開いて|見る|よ|ね|か|さす|持っていく|要る|いりますか|傘|？",
    past: "昨日|昨夜|昨晩|一昨日|さっき|毎日が",
    text: "この|違い|関数|コード|エラー|列|段落|クラス|ボタン|サイト|アプリ|ページ|ファイル|表に|行を|テスト|コメント",
    works: "メッセージ|カバーレター|返信|文章|テキスト|メール|手紙|レポート|報告書|作文|エッセイ|記事|論文|プレゼン|資料|スライド|スピーチ|挨拶|物語|小説|詩|歌詞|本文|台本|脚本|履歴書|投稿|ツイート|下書き|要約|結論|序論|企画書|提案書|写真|画像|動画|ブログ|翻訳|キャプション",
    into: "に|へ|の最後に|の最初に|の中に|の末尾に|の冒頭に", mine: "返信|返事|目を通",
    // "目が覚めた", but "あした" is tomorrow.
    ends: /^(?!.*(?:あした|あさって|また)$).*(?:[っいしれえけきめべせてねげちりみび]た|んだ|てない|なかった)$/u,
  },
  ko: {
    beside: "오늘|내일|지금|어때|어때요|어떤가요|알려|보여|줘|주세요|와|와요|올까|오나|올까요|필요해|필요할까|챙겨야|해|내|나의|제|이번|주|주말|밖|좀|몇|도|야|예요|에요|이야|있어|있나요|뭐|확인|말해|예보|열어",
    past: "어제|그저께|어젯밤|방금|아까|더 사랑해",
    text: "이 |차이|함수|코드|오류|에러|열을|문단|클래스|버튼|사이트|앱에|페이지|파일|표에|행을|테스트|주석|댓글|열 |열을",
    works: "메시지|답장|글|텍스트|메일|이메일|편지|보고서|리포트|레포트|에세이|작문|기사|논문|발표|자료|프레젠테이션|슬라이드|연설|축사|이야기|소설|노래|가사|책|대본|이력서|자기소개서|자소서|게시물|게시글|트윗|초안|요약|결론|서론|스프레드시트|제안서|사진|이미지|그림|영상|동영상|블로그|번역|캡션",
    into: "에|에다|에다가|끝에|마지막에|처음에|앞에|안에", mine: "답장|회신|답변|답하|참석|가기|가져",
    // Every syllable that ends in the ㅆ of the past, but "있어" is there and "가겠어" will go.
    ends: new RegExp(`[${Array.from({ length: 399 }, (_, i) => String.fromCharCode(0xac00 + i * 28 + 20)).filter((x) => x !== "있" && x !== "겠").join("")}](?:어|다|어요|네|네요|지|습니다|는데|음)$`, "u"),
  },
  nl: {
    beside: "wat|is|het|de|een|hoe|wordt|gaat|er|heb|ik|nodig|vandaag|nu|buiten|mijn|laat|zien|toon|me|mij|alsjeblieft|voor|van|in|en|of|graden|koud|warm|zonnig|week|weekend|dit|deze|moet|meenemen|open|komt|op",
    past: "gisteren|eergisteren|gisteravond|geleden|waren|had|werd|werden|ging|kwam|duurde|hadden|geslapen|geweest|geduurd|vertraging|te laat|hou van|hou ik", yet: /^(?:kom|wees) (?:.* )?niet te laat(?!\p{L})|(?:^|\s)niet te laat (?:komen|zijn)(?!\p{L})/u,
    text: "deze|dit|verschil|tussen|functie|code|fout|fouten|kolom|alinea|klasse|knop|site|website|app|pagina|project|bestand|document|tabel|rij|test|zin|opmerking",
    // "Ik ben … opgestaan", "we hebben … gewacht".
    ends: /^(?:ik|we|wij|hij|zij|ze|het) (?:heb|hebben|ben|zijn|is|heeft) (?:.* )?(?!\p{L}*examen$)(?:op|aan|uit|af|mee|in|weg|na|terug)?ge\p{L}{2,}(?:d|t|en|aan)$/u,
  },
  pl: {
    beside: "jaka|jaki|jest|będzie|bedzie|czy|potrzebuję|potrzebny|potrzebna|wziąć|na|dworze|zewnątrz|teraz|dziś|dzisiaj|mój|moje|moja|pokaż|mi|proszę|dla|i|lub|stopni|ile|zimno|ciepło|tydzień|weekend|w|ten|tym|jak|się|co|mam|o|padać",
    past: "wczoraj|przedwczoraj|temu|był|była|było|były|miał|miała|spałem|spałam|spóźnił|spóźniłem|trwało|trwał|opóźnienia|kocham",
    text: "tej|tego|tym|różnicę|różnica|między|funkcji|funkcja|kod|kodu|błędów|błąd|kolumnę|akapit|klasę|przycisk|stronę|strony|aplikacji|projektu|pliku|dokumentu|tabeli|wiersz|test|zdanie|komentarz",
    works: "wiadomoś~|odpowiedzi|tekst~|mail~|email~|e-mail~|listu|raport~|sprawozdani~|wypracowani~|esej~|artykuł~|prezentacj~|slajd~|przemówieni~|toast~|histori~|opowiadani~|wiersz~|piosen~|powieś~|książ~|rozdział~|scenariusz~|cv|życiorys~|postu|posta|tweet~|szkic~|streszczeni~|podsumowani~|wstęp~|zakończeni~|arkusz~|propozycj~|zdję~|obraz~|film~|rysun~|blog~|tłumaczeni~",
    into: "do|w|we|na końcu|na początku", mine: "odpowiedzieć|odpowiedz|odpisać|odpisz|iść|pójść|wziąć|zabrać|wysłać|słuchać|przynieść|wydrukować|przygotować się",
    // "Obudziłem się", "czekaliśmy", but not "z Pawłem".
    ends: /\p{L}(?:liśmy|łyśmy)(?!\p{L})|^(?:nie |już |ja )?\p{L}+(?:łem|łam)(?!\p{L})|\p{L}(?:łem|łam) się(?!\p{L})/u,
  },
  "pt-BR": {
    beside: "como|está|vai|tá|o|a|os|as|qual|é|hoje|agora|lá|fora|fazer|faz|previsão|do|da|de|um|uma|preciso|levo|levar|meu|minha|minhas|mostra|mostre|me|diz|por|favor|pra|para|e|ou|graus|frio|calor|semana|fim|essa|esse|tem|vou|precisar|ver|abre",
    past: "ontem|anteontem|foi|era|estava|tinha|dormi|atrasou|chegou|durou|demorou|atrás|te amo",
    text: "nessa|nesse|nesta|neste|essa|diferença|entre|função|código|erro|erros|coluna|parágrafo|classe|botão|site|app|página|projeto|arquivo|documento|tabela|linha|teste|frase|comentário|fiscal",
    works: "mensagem|resposta|texto|mail|email|e-mail|carta|relatório|redação|ensaio|artigo|tese|tcc|apresentação|slide|discurso|palestra|história|conto|poema|música|letra|romance|livro|capítulo|roteiro|cv|currículo|post|publicação|tweet|rascunho|resumo|conclusão|introdução|planilha|proposta|foto|imagem|vídeo|desenho|blog|tradução|legenda",
    into: "ao|aos|em|no|na|nos|nas|num|numa|a esta|a este|a essa|a esse", mine: "responder|ir|levar|trazer|enviar|mandar|ouvir|assistir|imprimir|entregar|escrever",
    // "Acordei", but no "ligarei" and no "vôlei".
    ends: /(?:^|[^\p{L}])(?!v[oô]lei|h[oó]quei)\p{L}{2,}[^r\P{L}]ei(?!\p{L})/u,
  },
  ru: {
    beside: "какая|какой|будет|ли|есть|нужен|нужна|брать|взять|на|улице|сейчас|сегодня|мой|мои|моё|покажи|мне|пожалуйста|для|и|или|градусов|сколько|холодно|тепло|неделю|неделе|эту|этой|выходные|выходных|в|как|там|а|что|у|меня|прогноз|погоды",
    past: "вчера|позавчера|назад|был|была|было|были|спал|спала|шёл|шла|шло|лёг|легла|опоздал|опоздала|опоздали|длилось|длилась|люблю|прошёл|прошел",
    text: "эту|этот|этой|разницу|разница|между|функцию|функция|код|ошибок|ошибки|столбец|абзац|класс|кнопку|сайт|приложение|страницу|проект|файл|документ|таблицу|строку|тест|предложение|комментарий",
    works: "сообщени~|ответ~|текст~|письм~|имейл~|email|e-mail|отчёт~|доклад~|сочинени~|эссе|статью|статье|статьи|реферат~|диплом~|презентаци~|слайд~|речь|речи|выступлени~|тост~|истори~|рассказ~|стих~|стихотворени~|песн~|роман~|книг~|глав~|сценари~|резюме|пост|посту|поста|твит~|черновик~|заключени~|вступлени~|введени~|таблиц~|фото~|картин~|видео|рисун~|блог~|перевод~",
    into: "в|во|к|ко", mine: "ответить|подготовиться|сходить|пойти|идти|взять|отнести|принести|отправить|послушать|вернуться|распечатать",
    // "Я проснулся", "мы ждали".
    ends: /\p{L}{2,}(?:лся|лась|лись)(?!\p{L})|(?:^|[^\p{L}])(?:я|мы|он|она|они) (?:не |уже |только |ещё |еще |всего |сегодня )?(?!если|или)\p{L}{2,}(?:л|ла|ли)(?!\p{L})/u,
  },
  uk: {
    beside: "яка|який|буде|чи|є|потрібна|потрібен|брати|взяти|на|вулиці|зараз|сьогодні|мій|мої|моя|покажи|мені|будь|ласка|для|і|та|або|градусів|скільки|холодно|тепло|тиждень|тижні|цей|цьому|вихідні|вихідних|в|у|як|там|а|що|мене|прогноз|погоди",
    past: "вчора|позавчора|тому назад|був|була|було|були|спав|спала|ішов|йшов|ішла|ліг|лягла|запізнився|запізнилася|запізнилися|тривало|тривала|кохаю|люблю",
    text: "цю|цей|цієї|різницю|різниця|між|функцію|функція|код|помилок|помилки|стовпець|абзац|клас|кнопку|сайт|застосунок|сторінку|проєкт|файл|документ|таблицю|рядок|тест|речення|коментар",
    works: "повідомленн~|відповід~|текст~|листа|листі|лист|звіт~|доповід~|твір|твору|творі|есе|статт~|реферат~|диплом~|презентаці~|слайд~|промов~|виступ~|тост~|історі~|оповіданн~|вірш~|пісн~|роман~|книг~|книж~|розділ~|сценарі~|резюме|пост|посту|поста|твіт~|чернет~|висновк~|вступ~|таблиц~|фото~|картин~|відео|малюн~|блог~|переклад~|email|e-mail|імейл~",
    into: "в|у|до", mine: "відповісти|підготуватися|піти|сходити|взяти|віднести|принести|надіслати|послухати|повернутися|роздрукувати",
    // "Я прокинувся", "ми чекали".
    ends: /\p{L}{3,}(?:вся|лася|лися)(?!\p{L})|(?:^|[^\p{L}])(?:я|ми|він|вона|вони) (?:не |вже |лише |тільки |ще |сьогодні )?(?!коли)\p{L}{2,}(?:[аиоуюяі]в|ла|ли)(?!\p{L})/u,
  },
  vi: {
    beside: "hôm|nay|ngày|có|không|như|thế|nào|ra|sao|bao|nhiêu|độ|cần|mang|theo|ngoài|trời|bây|giờ|của|tôi|mình|cho|xem|mở|sẽ|thì|là|tuần|này|cuối|lạnh|nóng|nắng|dự|báo|đang|sắp|gì|vậy|hiện|tại",
    past: "hôm qua|đêm qua|tối qua|sáng qua|trưa qua|chiều qua|hôm kia|vừa rồi|lúc nãy|trễ|chỉ ngủ|nhiều hơn|yêu em|yêu anh",
    text: "này|khác nhau|giữa|hàm|mã|lỗi|cột|đoạn văn|lớp|nút|trang web|ứng dụng|dự án|tệp|tài liệu|bảng|dòng|câu|bình luận",
    works: "tin nhắn|câu trả lời|văn bản|email|e-mail|thư|báo cáo|bài luận|bài văn|bài viết|bài báo|luận văn|bài thuyết trình|slide|bài phát biểu|bài nói|câu chuyện|truyện|bài thơ|bài hát|tiểu thuyết|sách|chương|kịch bản|cv|sơ yếu lý lịch|bài đăng|tweet|bản nháp|bản tóm tắt|kết luận|mở bài|bảng tính|đề xuất|ảnh|hình|video|bản vẽ|blog|bản dịch",
    into: "vào|vào trong|vào đầu|vào cuối|trong|cuối", mine: "trả lời|đi|mang|gửi|nghe|in",
  },
  "zh-Hans": {
    beside: "今天|明天|后天|现在|怎么样|怎样|如何|会不会|会|吗|要不要|需要|要|带|的|没有|有什么|有|我的|我|看看|看|查一下|查|一下|告诉|周末|这周|下周|外面|多少|度|呢|啊|吧|是|什么|打开|显示|请|帮|冷|热|预报|还|在|下|不",
    past: "昨天|昨晚|昨夜|前天|刚才|刚刚|爱你|越来越",
    text: "这个|这段|区别|之间|函数|代码|错误|报错|列到|段落|按钮|网站|应用|页面|文件|文档|表格|一列|一行|一栏|测试|注释|评论|功能",
    works: "消息|短信|信息|回复|文本|文章|信件|求职信|推荐信|感谢信|邀请函|邮件|报告|作文|论文|演示文稿|幻灯片|演讲|故事|歌词|小说|章节|剧本|简历|帖子|微博|朋友圈|草稿|摘要|结论|引言|电子表格|方案|提案|照片|图片|视频|博客|翻译|文案",
    into: "到|进|入",
    ends: /了\s*[\d一二两三四五六七八九十半]+\s*个?(?:分钟|小时|钟头|天|秒)$|^我.*了$|有\s*[\d一二两三四五六七八九十半]+\s*个?(?:分钟|小时|钟头)$/u,
  },
  "zh-Hant": {
    beside: "今天|明天|後天|現在|怎麼樣|怎樣|如何|會不會|會|嗎|要不要|需要|要|帶|的|沒有|有什麼|有|我的|我|看看|看|查一下|查|一下|告訴|週末|這週|下週|外面|多少|度|呢|啊|吧|是|什麼|打開|顯示|請|幫|冷|熱|預報|還|在|下|不",
    past: "昨天|昨晚|昨夜|前天|剛才|剛剛|愛你|越來越",
    text: "這個|這段|區別|差別|之間|函式|函數|程式碼|錯誤|段落|按鈕|網站|應用|頁面|檔案|文件|表格|一列|一行|一欄|測試|註解|評論|功能",
    works: "訊息|簡訊|消息|回覆|文章|郵件|信件|求職信|推薦信|感謝信|邀請函|報告|作文|論文|簡報|投影片|演講|故事|歌詞|小說|章節|劇本|履歷|貼文|草稿|摘要|結論|引言|試算表|企劃|提案|照片|圖片|影片|部落格|翻譯|文案",
    into: "到|進|入",
    ends: /了\s*[\d一二兩三四五六七八九十半]+\s*個?(?:分鐘|小時|鐘頭|天|秒)$|^我.*了$|有\s*[\d一二兩三四五六七八九十半]+\s*個?(?:分鐘|小時|鐘頭)$/u,
  },
};
