// What people say to the mascot, besides the times (`when-words.ts`) and what they tell it about
// itself (`own-phrases.json`): the words that tell one wish from another.
//
// A wish that asks something (the weather, the day) is told by one of its words standing in a
// short line; one that does something only by the whole line, so that "play with the kids"
// stays a note. "…" marks where the rest goes: "open …", "… aç".

import type { Lang } from "../i18n/core";

export interface WishWords {
  weather: string;
  /** With "…": what's on, if nothing but a day is said besides ("what's on Friday", not "what's on my mind"). */
  day: string;
  /** Said and nothing else, it asks for the day. */
  hello: string;
  song: string;
  play: string;
  pause: string;
  next: string;
  previous: string;
  louder: string;
  quieter: string;
  mute: string;
  micOff: string;
  lock: string;
  shot: string;
  awake: string;
  dark: string;
  light: string;
  look: string;
  open: string;
  remind: string;
  /** Between a reminder and what it is about, where the time stood in between: "in 20 minutes *to* check the oven". */
  link: string;
  /** Said with a time and nothing else: "in 45 min *let me know*". */
  call: string;
  timer: string;
  note: string;
  /** To so many percent. */
  volume: string;
  brightness: string;
  /** Not to be disturbed for so long, the length where "…" stands: "be quiet for …", "beni … rahatsız etme". Without one it is a phrase of `own-phrases.json`. */
  quiet: string;
}

export const WISH_WORDS: Record<Lang, WishWords> = {
  en: {
    weather: "weather|forecast|umbrella|rain|temperature|raining|snow|snowing", day: "what's on …|whats on …|what do i have …|what do i have to do …|what have i got …|what's happening …|my day|agenda|calendar|schedule|to-do list|my tasks", hello: "good morning",
    song: "what's playing|whats playing|what song is this|which song", play: "play|play music|resume the music", pause: "pause|pause the music|stop the music",
    next: "next song|next track|skip|skip this song", previous: "previous song|previous track|last song", louder: "louder|volume up|turn it up", quieter: "quieter|volume down|turn it down",
    mute: "mute|sound off", micOff: "mute my microphone|microphone off|mic off", lock: "lock the screen|lock my computer|lock", shot: "screenshot|take a screenshot",
    awake: "keep awake|stay awake|don't sleep|keep the screen on", dark: "dark mode", light: "light mode",
    look: "look at my screen|what's on my screen|what is this|help me with this", open: "open the …|open my …|open …|launch …|start …|go to …", remind: "remind me to …|remind me about …|remind me that …|remind me …|reminder: …|reminder …", link: "to …|that …|about …", call: "wake me up|wake me|ping me|let me know|tell me|remind me|timer|set a timer|start a timer|set an alarm",
    timer: "set a timer for …|set a timer …|timer for …|timer …|… timer|set an alarm for …|alarm at …|alarm …|countdown …", note: "note: …|note …|add …|todo: …|to do: …",
    volume: "volume …|volume to …|sound …|set volume to …|set the volume to …", brightness: "brightness …|brightness to …|set brightness to …|set the brightness to …", quiet: "be quiet for …|be quiet …|quiet for …|do not disturb for …|do not disturb …|don't disturb me for …|don't disturb me …|do not disturb me for …|do not disturb me …|dont disturb me for …|dont disturb me …|leave me alone for …|… do not disturb|… don't disturb me",
  },
  tr: {
    weather: "hava|hava durumu|yağmur|şemsiye|sıcaklık|kaç derece|yağacak|yağıyor", day: "ne var …|neler var …|ne işim var …|ajandam|ajanda|takvim|programım|yapılacaklar|işlerim", hello: "günaydın",
    song: "ne çalıyor|bu şarkı ne|hangi şarkı", play: "oynat|çal|müzik çal|müziği başlat|müziği devam ettir", pause: "duraklat|müziği durdur|müziği duraklat",
    next: "sonraki şarkı|sonraki|şarkıyı geç|geç", previous: "önceki şarkı|önceki", louder: "sesi aç|sesi yükselt|sesi artır", quieter: "sesi kıs|sesi azalt",
    mute: "sesi kapat|sustur", micOff: "mikrofonu kapat|mikrofonumu kapat", lock: "ekranı kilitle|bilgisayarı kilitle|kilitle", shot: "ekran görüntüsü|ekran görüntüsü al",
    awake: "uyanık tut|uyuma|bilgisayar uyumasın|ekranı açık tut", dark: "koyu mod|karanlık mod", light: "açık mod|aydınlık mod",
    look: "ekranıma bak|ekrana bak|bu ne|bu nedir|burada ne yapmalıyım", open: "… aç|…'i aç|…'ı aç|…'u aç|…'ü aç|…'yi aç|…'yı aç|…'yu aç|…'yü aç|… uygulamasını aç|… başlat", remind: "… hatırlat|… hatırlatır mısın|bana … hatırlat|bana … hatırlatır mısın|hatırlat: …", link: "… diye|… için|bana …", call: "haber ver|bana haber ver|uyandır|beni uyandır|uyar|beni uyar|söyle|hatırlat|sayaç kur|sayacı kur|sayaç başlat|zamanlayıcı kur|alarm kur",
    timer: "… zamanlayıcı kur|… zamanlayıcı|zamanlayıcı …|… sayaç kur|… sayaç|sayaç …|… alarm kur|… alarm|alarm …|… say", note: "not: …|not al: …|not al …|… not al|ekle: …|… ekle",
    volume: "ses …|sesi …|sesi … yap|ses seviyesi …|ses düzeyi …", brightness: "parlaklık …|parlaklığı …|parlaklığı … yap|ekran parlaklığı …", quiet: "… boyunca beni rahatsız etme|… beni rahatsız etme|beni … boyunca rahatsız etme|beni … rahatsız etme|… boyunca rahatsız etme|… rahatsız etme|… sessiz ol|… sessiz kal|… sus",
  },
  de: {
    weather: "wetter|wettervorhersage|regen|regenschirm|temperatur|regnet|regnen|schnee|schneit", day: "was steht an …|was habe ich …|was habe ich vor …|mein tag|termine|kalender|aufgaben", hello: "guten morgen",
    song: "was läuft|welches lied|wie heißt das lied", play: "abspielen|musik abspielen|weiter mit der musik", pause: "musik pausieren|musik aus|musik stopp",
    next: "nächstes lied|nächster titel|überspringen", previous: "voriges lied|vorheriger titel", louder: "lauter", quieter: "leiser",
    mute: "ton aus|stumm|stummschalten", micOff: "mikrofon aus|mikrofon stumm", lock: "bildschirm sperren|computer sperren|sperren", shot: "screenshot|bildschirmfoto",
    awake: "wach bleiben|bleib wach|nicht schlafen", dark: "dunkelmodus|dunkler modus", light: "hellmodus|heller modus",
    look: "schau auf meinen bildschirm|was ist das|hilf mir hier", open: "öffne den …|öffne die …|öffne das …|öffne …|starte …|… öffnen|… starten", remind: "erinnere mich an …|erinnere mich daran, …|erinnere mich …|erinnerung: …", link: "daran, dass …|daran, …|an …|dass …", call: "sag mir bescheid|sag bescheid|gib mir bescheid|weck mich|wecke mich|erinnere mich|timer stellen|wecker stellen",
    timer: "timer für …|timer auf …|timer …|… timer|wecker um …|wecker …", note: "notiz: …|notiere …|notiz …|merken: …",
    volume: "lautstärke …|lautstärke auf …|ton …|ton auf …", brightness: "helligkeit …|helligkeit auf …", quiet: "nicht stören für …|… lang nicht stören|… nicht stören|stör mich … lang nicht|stör mich … nicht|störe mich … nicht|sei … still|ruhe für …",
  },
  es: {
    weather: "tiempo|pronóstico|lluvia|paraguas|temperatura|clima|llover|llueve|lloverá|nieve|nevar", day: "qué tengo …|qué tengo que hacer …|qué hay …|mi día|agenda|calendario|tareas|pendientes", hello: "buenos días",
    song: "qué suena|qué canción es esta|qué canción", play: "reproducir|pon música|pon la música", pause: "pausa|para la música|pausa la música",
    next: "siguiente canción|siguiente|salta esta canción", previous: "canción anterior|anterior", louder: "más alto|sube el volumen", quieter: "más bajo|baja el volumen",
    mute: "silencio|quita el sonido", micOff: "apaga el micrófono|silencia el micrófono", lock: "bloquea la pantalla|bloquear pantalla|bloquear", shot: "captura de pantalla|haz una captura",
    awake: "no te duermas|mantener despierto|mantén la pantalla encendida", dark: "modo oscuro", light: "modo claro",
    look: "mira mi pantalla|qué es esto|ayúdame con esto", open: "abre el …|abre la …|abre …|abrir …|inicia …", remind: "recuérdame que …|recuérdame …|recordatorio: …|recordatorio …", link: "que …|de …", call: "avísame|despiértame|recuérdame|pon un temporizador|pon una alarma",
    timer: "temporizador de …|temporizador …|pon un temporizador de …|alarma a …|alarma …", note: "nota: …|nota …|apunta …|añade …",
    volume: "volumen …|volumen al …|volumen a …|pon el volumen al …|pon el volumen a …", brightness: "brillo …|brillo al …|brillo a …|pon el brillo al …|pon el brillo a …", quiet: "no molestar durante …|no molestar por …|no molestar …|no me molestes durante …|no me molestes por …|no me molestes …|silencio durante …|silencio por …",
  },
  fr: {
    weather: "météo|temps qu'il fait|pluie|parapluie|température|pleuvoir|pleut|pleuvra|neige|neiger", day: "qu'est-ce que j'ai …|qu'ai-je …|j'ai quoi …|ma journée|agenda|calendrier|tâches", hello: "bonjour",
    song: "qu'est-ce qui passe|c'est quoi cette chanson|quelle chanson", play: "lecture|mets la musique|lance la musique", pause: "pause|mets en pause|arrête la musique",
    next: "chanson suivante|suivant|passe cette chanson", previous: "chanson précédente|précédent", louder: "plus fort|monte le son", quieter: "moins fort|baisse le son",
    mute: "coupe le son|muet", micOff: "coupe le micro|micro coupé", lock: "verrouille l'écran|verrouiller", shot: "capture d'écran|fais une capture",
    awake: "reste éveillé|ne pas mettre en veille|garde l'écran allumé", dark: "mode sombre", light: "mode clair",
    look: "regarde mon écran|c'est quoi ça|aide-moi avec ça", open: "ouvre le …|ouvre la …|ouvre l'…|ouvre …|ouvrir …|lance …", remind: "rappelle-moi de …|rappelle-moi d'…|rappelle-moi …|rappel : …|rappel …", link: "de …|d'…|que …", call: "préviens-moi|réveille-moi|rappelle-moi|mets un minuteur|mets une alarme",
    timer: "minuteur de …|minuteur …|mets un minuteur de …|alarme à …|alarme …", note: "note : …|note …|ajoute …",
    volume: "volume …|volume à …|son …|son à …|mets le volume à …|mets le son à …", brightness: "luminosité …|luminosité à …|mets la luminosité à …", quiet: "ne pas déranger pendant …|ne pas déranger …|ne me dérange pas pendant …|ne me dérange pas …|silence pendant …",
  },
  id: {
    weather: "cuaca|hujan|payung|suhu", day: "ada apa …|jadwalku|agenda|kalender|tugasku", hello: "selamat pagi",
    song: "lagu apa ini|lagu apa", play: "putar|putar musik", pause: "jeda|jeda musik|hentikan musik", next: "lagu berikutnya|berikutnya|lewati", previous: "lagu sebelumnya|sebelumnya",
    louder: "lebih keras|besarkan volume", quieter: "lebih pelan|kecilkan volume", mute: "bisukan|matikan suara", micOff: "matikan mikrofon", lock: "kunci layar|kunci komputer", shot: "tangkapan layar|screenshot",
    awake: "tetap menyala|jangan tidur", dark: "mode gelap", light: "mode terang", look: "lihat layarku|apa ini|bantu aku dengan ini", open: "buka …|jalankan …",
    remind: "ingatkan aku untuk …|ingatkan aku …|ingatkan saya …|pengingat: …", link: "untuk …|bahwa …|tentang …", call: "kabari aku|kabari saya|bangunkan aku|bangunkan saya|ingatkan aku|ingatkan saya|pasang timer|pasang alarm", timer: "timer …|pasang timer …|alarm jam …|alarm …", note: "catat: …|catat …|tambah …",
    volume: "volume …|volume ke …|suara …|atur volume ke …", brightness: "kecerahan …|kecerahan ke …|atur kecerahan ke …", quiet: "jangan ganggu aku selama …|jangan ganggu aku …|jangan ganggu saya selama …|jangan ganggu saya …|jangan ganggu selama …|jangan ganggu …|diam selama …",
  },
  it: {
    weather: "tempo|previsioni|meteo|pioggia|ombrello|temperatura|piove|piovere|pioverà|neve|nevica", day: "cosa ho …|cosa c'è …|la mia giornata|agenda|calendario|impegni", hello: "buongiorno",
    song: "cosa sta suonando|che canzone è|quale canzone", play: "riproduci|metti la musica", pause: "pausa|ferma la musica", next: "canzone successiva|prossima canzone|salta", previous: "canzone precedente",
    louder: "più forte|alza il volume", quieter: "più piano|abbassa il volume", mute: "muto|togli l'audio", micOff: "spegni il microfono", lock: "blocca lo schermo|blocca il computer", shot: "screenshot|cattura schermo",
    awake: "resta sveglio|non andare in sospensione", dark: "modalità scura|tema scuro", light: "modalità chiara|tema chiaro", look: "guarda il mio schermo|cos'è questo|aiutami con questo", open: "apri il …|apri la …|apri lo …|apri l'…|apri …|avvia …",
    remind: "ricordami di …|ricordami che …|ricordami …|promemoria: …", link: "di …|che …", call: "avvisami|svegliami|ricordamelo|metti un timer|metti una sveglia", timer: "timer di …|timer …|metti un timer di …|sveglia alle …|sveglia …", note: "nota: …|nota …|aggiungi …",
    volume: "volume …|volume al …|volume a …|metti il volume al …|metti il volume a …", brightness: "luminosità …|luminosità al …|luminosità a …|metti la luminosità al …", quiet: "non disturbare per …|non disturbare …|non disturbarmi per …|non disturbarmi …|silenzio per …",
  },
  ja: {
    weather: "天気|雨|傘|気温|雪", day: "予定|カレンダー|やること", hello: "おはよう", song: "この曲は何|何の曲", play: "再生|音楽をかけて|音楽を再生", pause: "一時停止|音楽を止めて",
    next: "次の曲|スキップ", previous: "前の曲", louder: "音量を上げて|音を大きく", quieter: "音量を下げて|音を小さく", mute: "ミュート|消音", micOff: "マイクをオフ|マイクを切って", lock: "画面をロック|ロック",
    shot: "スクリーンショット|スクショ", awake: "スリープしないで|画面をつけたまま", dark: "ダークモード", light: "ライトモード", look: "画面を見て|これは何|これを手伝って", open: "…を開いて|…を開く|…を起動",
    remind: "…ようにリマインドして|…をリマインドして|…を思い出させて|リマインド …", link: "…と|…って", call: "教えて|知らせて|起こして|リマインドして|タイマーをセット|タイマーをかけて", timer: "…タイマー|タイマー…|…のタイマー|アラーム…", note: "メモ：…|メモ …|…をメモ|…を追加",
    volume: "音量…|音量を…|音量を…に|音量を…にして", brightness: "明るさ…|明るさを…|明るさを…に|明るさを…にして", quiet: "…間邪魔しないで|…は邪魔しないで|…邪魔しないで|…間静かにして|…静かにして",
  },
  ko: {
    weather: "날씨|비 와|우산|기온|비 올까|비 오나|눈 와|눈 올까", day: "일정|캘린더|할 일", hello: "좋은 아침", song: "이 노래 뭐야|무슨 노래", play: "재생|음악 틀어 줘|음악 재생", pause: "일시정지|음악 멈춰",
    next: "다음 곡|다음 노래|건너뛰기", previous: "이전 곡|이전 노래", louder: "소리 키워|볼륨 올려", quieter: "소리 줄여|볼륨 내려", mute: "음소거|소리 꺼", micOff: "마이크 꺼|마이크 음소거", lock: "화면 잠금|화면 잠가|잠금",
    shot: "스크린샷|화면 캡처", awake: "잠들지 마|화면 켜 둬", dark: "다크 모드", light: "라이트 모드", look: "내 화면 봐 줘|이게 뭐야|이거 도와줘", open: "… 열어 줘|… 열어줘|… 열기|… 실행",
    remind: "… 알려 줘|… 알려줘|… 상기시켜 줘|알림: …", link: "…하라고|…라고", call: "알려 줘|알려줘|깨워 줘|깨워줘|타이머 맞춰 줘|타이머 맞춰줘|알람 맞춰 줘|알람 맞춰줘", timer: "… 타이머|타이머 …|알람 …|… 알람", note: "메모: …|메모 …|… 메모해 줘|… 추가",
    volume: "볼륨 …|음량 …|소리 …|볼륨 …로|볼륨 …으로", brightness: "밝기 …|화면 밝기 …|밝기 …로|밝기 …으로", quiet: "… 동안 방해하지 마|… 방해하지 마|… 동안 방해 금지|… 방해 금지|… 동안 조용히 해|… 조용히 해",
  },
  nl: {
    weather: "weer|weerbericht|regen|paraplu|temperatuur|regent|regenen|sneeuw|sneeuwt", day: "wat staat er op …|wat staat er …|wat heb ik …|mijn dag|agenda|kalender|taken", hello: "goedemorgen", song: "wat speelt er|welk nummer is dit",
    play: "afspelen|speel muziek", pause: "pauze|pauzeer de muziek|stop de muziek", next: "volgend nummer|volgende|overslaan", previous: "vorig nummer|vorige", louder: "harder|volume omhoog", quieter: "zachter|volume omlaag",
    mute: "geluid uit|dempen", micOff: "microfoon uit|demp mijn microfoon", lock: "vergrendel het scherm|vergrendel|scherm vergrendelen", shot: "schermafbeelding|screenshot", awake: "blijf wakker|niet slapen", dark: "donkere modus", light: "lichte modus",
    look: "kijk naar mijn scherm|wat is dit|help me hiermee", open: "open de …|open het …|open …|start …", remind: "herinner me aan …|herinner me eraan …|herinner me …|herinnering: …", link: "eraan dat …|eraan om …|eraan …|aan …|dat …|om …", call: "waarschuw me|laat het me weten|maak me wakker|herinner me|zet een timer|zet een wekker", timer: "timer van …|timer …|zet een timer van …|wekker om …|wekker …", note: "notitie: …|noteer …|voeg toe: …",
    volume: "volume …|volume op …|geluid …|geluid op …|zet het volume op …", brightness: "helderheid …|helderheid op …|zet de helderheid op …", quiet: "niet storen voor …|… lang niet storen|… niet storen|stoor me … lang niet|stoor me … niet|wees … stil",
  },
  pl: {
    weather: "pogoda|deszcz|parasol|temperatura|pada|śnieg", day: "co mam …|mój dzień|agenda|kalendarz|zadania", hello: "dzień dobry", song: "co teraz gra|jaka to piosenka", play: "odtwórz|włącz muzykę", pause: "pauza|zatrzymaj muzykę",
    next: "następna piosenka|następny utwór|pomiń", previous: "poprzednia piosenka|poprzedni utwór", louder: "głośniej", quieter: "ciszej", mute: "wycisz|wyłącz dźwięk", micOff: "wyłącz mikrofon", lock: "zablokuj ekran|zablokuj komputer",
    shot: "zrzut ekranu", awake: "nie zasypiaj|nie usypiaj komputera", dark: "tryb ciemny", light: "tryb jasny", look: "spójrz na mój ekran|co to jest|pomóż mi z tym", open: "otwórz …|uruchom …",
    remind: "przypomnij mi o …|przypomnij mi, żeby …|przypomnij mi …|przypomnienie: …", link: "o …|żeby …|, żeby …|aby …|że …", call: "daj znać|daj mi znać|obudź mnie|przypomnij mi|przypomnij|ustaw minutnik|ustaw budzik", timer: "minutnik na …|minutnik …|ustaw minutnik na …|alarm o …|alarm …", note: "notatka: …|zanotuj …|dodaj …",
    volume: "głośność …|głośność na …|ustaw głośność na …", brightness: "jasność …|jasność na …|ustaw jasność na …", quiet: "nie przeszkadzaj mi przez …|nie przeszkadzaj mi …|nie przeszkadzaj przez …|nie przeszkadzaj …|nie przeszkadzać przez …|nie przeszkadzać …|cisza przez …",
  },
  "pt-BR": {
    weather: "tempo|previsão|chuva|guarda-chuva|temperatura|clima|chover|chove", day: "o que tenho …|o que eu tenho …|meu dia|agenda|calendário|tarefas", hello: "bom dia", song: "o que está tocando|que música é essa", play: "tocar|toca música", pause: "pausar|pausa a música|para a música",
    next: "próxima música|próxima|pular", previous: "música anterior|anterior", louder: "mais alto|aumenta o volume", quieter: "mais baixo|abaixa o volume", mute: "mudo|tira o som", micOff: "desliga o microfone", lock: "bloquear a tela|bloqueia a tela|bloquear",
    shot: "captura de tela|print da tela", awake: "fica acordado|não deixar dormir", dark: "modo escuro", light: "modo claro", look: "olha a minha tela|o que é isso|me ajuda com isso", open: "abre o …|abre a …|abre …|abra o …|abra a …|abra …|abrir o …|abrir a …|abrir …|inicia …",
    remind: "me lembra de …|me lembre de …|me lembra …|me lembre …|lembrete: …", link: "de …|que …", call: "me avisa|me avise|me acorda|me acorde|me lembra|me lembre|coloca um timer|coloca um alarme", timer: "timer de …|timer …|temporizador de …|alarme às …|alarme …", note: "nota: …|anota …|adiciona …",
    volume: "volume …|volume em …|som …|som em …|coloca o volume em …", brightness: "brilho …|brilho em …|coloca o brilho em …", quiet: "não perturbe por …|não perturbe …|não me perturbe por …|não me perturbe …|não me incomode por …|não me incomode …|silêncio por …",
  },
  ru: {
    weather: "погода|дождь|зонт|температура|снег", day: "что у меня …|мой день|планы|календарь|задачи|мои дела|какие дела|дела на", hello: "доброе утро", song: "что играет|что за песня", play: "включи музыку|воспроизвести|играй", pause: "пауза|останови музыку",
    next: "следующая песня|следующий трек|пропустить", previous: "предыдущая песня|предыдущий трек", louder: "громче", quieter: "тише", mute: "выключи звук|без звука", micOff: "выключи микрофон", lock: "заблокируй экран|заблокируй компьютер",
    shot: "скриншот|снимок экрана", awake: "не засыпай|не давай компьютеру уснуть", dark: "тёмная тема|тёмный режим", light: "светлая тема|светлый режим", look: "посмотри на мой экран|что это|помоги с этим", open: "открой …|запусти …",
    remind: "напомни мне о …|напомни о …|напомни мне …|напомни …|напоминание: …", link: "о …|об …|про …|что …|чтобы …", call: "скажи|скажи мне|дай знать|разбуди меня|напомни|напомни мне|поставь таймер|поставь будильник", timer: "таймер на …|таймер …|поставь таймер на …|будильник на …|будильник …", note: "заметка: …|запиши …|добавь …",
    volume: "громкость …|громкость на …|звук …|звук на …|поставь громкость на …", brightness: "яркость …|яркость на …|поставь яркость на …", quiet: "не беспокоить …|не беспокой меня …|не мешай мне …|не мешай …|тишина на …|… не беспокоить",
  },
  uk: {
    weather: "погода|дощ|парасолька|температура|сніг", day: "що в мене …|мій день|плани|календар|завдання|мої справи|які справи|справи на", hello: "доброго ранку", song: "що грає|що за пісня", play: "увімкни музику|відтворити|грай", pause: "пауза|зупини музику",
    next: "наступна пісня|наступний трек|пропустити", previous: "попередня пісня|попередній трек", louder: "гучніше", quieter: "тихіше", mute: "вимкни звук|без звуку", micOff: "вимкни мікрофон", lock: "заблокуй екран|заблокуй комп'ютер",
    shot: "знімок екрана|скриншот", awake: "не засинай|не давай комп'ютеру заснути", dark: "темна тема|темний режим", light: "світла тема|світлий режим", look: "подивись на мій екран|що це|допоможи з цим", open: "відкрий …|запусти …",
    remind: "нагадай мені про …|нагадай про …|нагадай мені …|нагадай …|нагадування: …", link: "про …|що …|щоб …", call: "скажи|скажи мені|дай знати|розбуди мене|нагадай|нагадай мені|постав таймер|постав будильник", timer: "таймер на …|таймер …|постав таймер на …|будильник на …|будильник …", note: "нотатка: …|запиши …|додай …",
    volume: "гучність …|гучність на …|звук …|звук на …|постав гучність на …", brightness: "яскравість …|яскравість на …|постав яскравість на …", quiet: "не турбувати …|не турбуй мене …|не заважай мені …|не заважай …|тиша на …|… не турбувати",
  },
  vi: {
    weather: "thời tiết|mưa|ô dù|nhiệt độ", day: "có gì …|lịch của tôi|lịch|công việc", hello: "chào buổi sáng", song: "bài gì đang phát|bài hát gì", play: "phát|phát nhạc|bật nhạc", pause: "tạm dừng|dừng nhạc|tắt nhạc",
    next: "bài tiếp theo|bỏ qua", previous: "bài trước", louder: "to hơn|tăng âm lượng", quieter: "nhỏ hơn|giảm âm lượng", mute: "tắt tiếng", micOff: "tắt micrô|tắt mic", lock: "khóa màn hình|khóa máy", shot: "chụp màn hình",
    awake: "đừng ngủ|giữ màn hình sáng", dark: "chế độ tối", light: "chế độ sáng", look: "nhìn màn hình của tôi|cái này là gì|giúp tôi việc này", open: "mở …|khởi động …",
    remind: "nhắc tôi …|nhắc mình …|lời nhắc: …", link: "là …|rằng …|về …", call: "báo tôi|báo cho tôi|đánh thức tôi|gọi tôi dậy|nhắc tôi|đặt hẹn giờ|đặt báo thức", timer: "hẹn giờ …|đặt hẹn giờ …|báo thức lúc …|báo thức …", note: "ghi chú: …|ghi lại …|thêm …",
    volume: "âm lượng …|đặt âm lượng …|chỉnh âm lượng …|chỉnh âm lượng về …", brightness: "độ sáng …|đặt độ sáng …|chỉnh độ sáng …|chỉnh độ sáng về …", quiet: "đừng làm phiền tôi trong …|đừng làm phiền tôi …|đừng làm phiền trong …|đừng làm phiền …|không làm phiền trong …|im lặng trong …",
  },
  "zh-Hans": {
    weather: "天气|下雨|雨伞|气温|下雪|带伞", day: "有什么 …|有什么安排 …|安排|日程|日历|待办", hello: "早上好", song: "这是什么歌|在放什么", play: "播放|放音乐|播放音乐", pause: "暂停|暂停音乐|停止音乐", next: "下一首|跳过", previous: "上一首",
    louder: "大声点|调大音量", quieter: "小声点|调小音量", mute: "静音|关掉声音", micOff: "关闭麦克风|麦克风静音", lock: "锁屏|锁定屏幕|锁定电脑", shot: "截图|截屏", awake: "别睡|保持唤醒|保持亮屏", dark: "深色模式", light: "浅色模式",
    look: "看看我的屏幕|这是什么|帮我看看这个", open: "打开…|启动…", remind: "提醒我…|提醒：…|叫我…", link: "要…", call: "告诉我|叫我|叫醒我|叫我起床|提醒我|定个闹钟|定闹钟", timer: "计时…|倒计时…|…倒计时|闹钟…", note: "记一下…|备注：…|添加…",
    volume: "音量…|音量调到…|把音量调到…|声音…", brightness: "亮度…|亮度调到…|把亮度调到…", quiet: "…内别打扰我|…内不要打扰我|…别打扰我|…不要打扰我|…内勿扰|…勿扰|别打扰我…|不要打扰我…|勿扰…|安静…",
  },
  "zh-Hant": {
    weather: "天氣|下雨|雨傘|氣溫|下雪|帶傘", day: "有什麼 …|有什麼行程 …|行程|行事曆|待辦", hello: "早安", song: "這是什麼歌|在播什麼", play: "播放|放音樂|播放音樂", pause: "暫停|暫停音樂|停止音樂", next: "下一首|跳過", previous: "上一首",
    louder: "大聲點|調高音量", quieter: "小聲點|調低音量", mute: "靜音|關掉聲音", micOff: "關閉麥克風|麥克風靜音", lock: "鎖定螢幕|鎖定電腦|鎖定", shot: "螢幕截圖|截圖", awake: "別睡|保持喚醒|保持亮著", dark: "深色模式", light: "淺色模式",
    look: "看看我的螢幕|這是什麼|幫我看看這個", open: "打開…|開啟…|啟動…", remind: "提醒我…|提醒：…|叫我…", link: "要…", call: "告訴我|叫我|叫醒我|叫我起床|提醒我|設個鬧鐘|設鬧鐘", timer: "計時…|倒數…|…倒數|鬧鐘…", note: "記一下…|備註：…|新增…",
    volume: "音量…|音量調到…|把音量調到…|聲音…", brightness: "亮度…|亮度調到…|把亮度調到…", quiet: "…內別打擾我|…內不要打擾我|…別打擾我|…不要打擾我|…內勿擾|…勿擾|別打擾我…|不要打擾我…|勿擾…|安靜…",
  },
};
