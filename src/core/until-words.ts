// What people say to be told of something once it is so (until.ts): "tell me when port 3000 opens", "şarj dolunca haber
// ver". `tell` is in the shape of `wish-words.ts`, without its commas: "…" marks where that something goes. In the others
// "~" at the end of a word is any ending.

import type { Lang } from "../i18n/core";

export interface UntilWords {
  tell: string;
  port: string;
  /** Said of a port that nobody stands at any more. */
  free: string;
  battery: string;
  /** Said of a battery that runs out. */
  low: string;
  download: string;
  agent: string;
  /** Behind the name of a program or a session, or before it: it is over. */
  done: string;
}

/** The programs people have their agents in, by the name they have everywhere. */
export const AGENTS = "claude|claude code|codex|gemini|gemini cli|opencode|copilot|amp";

export const UNTIL_WORDS: Record<Lang, UntilWords> = {
  en: {
    tell: "tell me when …|tell me once …|tell me as soon as …|let me know when …|let me know once …|let me know as soon as …|notify me when …|notify me once …|ping me when …|ping me once …|alert me when …|give me a shout when …|shout when …|say when …|when … tell me|when … let me know|once … let me know|once … tell me",
    port: "port", free: "free|closes|closed|stops|goes down|down|released|available|shuts down",
    battery: "battery|charged|charging|laptop is full", low: "low|almost empty|nearly empty|empty|runs out|running out|dies",
    download: "download|downloads|downloaded|downloading", agent: "agent|agents|session|sessions|everyone|somebody",
    done: "is done|are done|done|finishes|finish|finished|is finished|has finished|ends|has ended|is over|completes|is complete|completed|exits|has exited|quits|closes|is closed|stops|has stopped|is ready",
  },
  tr: {
    tell: "… haber ver|… bana haber ver|… haber verir misin|… bana haber verir misin|… haber et|… söyle|… bana söyle|… söyler misin|… uyar|… beni uyar|… bildir|… bana bildir|… seslen|… bana seslen|… haberim olsun",
    port: "port~", free: "boşal~|kapan~|boş~|serbest~|boşta~|sus~",
    battery: "şarj~|pil|pili|pilin|pilim|batarya~", low: "azal~|düş~|bit~|tüken~|az|kritik",
    download: "indirme~|indirilen~|download~|inince|indiğinde|inme~", agent: "ajan~|oturum~|biri",
    done: "bitince|bittiğinde|bitirince|bitirdiğinde|işi bitince|işi bittiğinde|işini bitirince|tamamlanınca|tamamlandığında|kapanınca|kapandığında|durunca|durduğunda|sonlanınca|hazır olunca",
  },
  de: {
    tell: "sag mir bescheid wenn …|sag bescheid wenn …|sag mir wenn …|sag mir bescheid sobald …|sag bescheid sobald …|sag mir sobald …|gib mir bescheid wenn …|gib bescheid wenn …|gib bescheid sobald …|melde dich wenn …|meld dich wenn …|benachrichtige mich wenn …|wenn … sag mir bescheid|wenn … sag bescheid|sobald … sag bescheid",
    port: "port", free: "frei|zu|geschlossen|schließt|beendet|runter", battery: "akku|batterie|geladen|aufgeladen", low: "leer|schwach|niedrig|alle",
    download: "download|downloads|heruntergeladen|runtergeladen|herunterladen", agent: "agent|agenten|sitzung|sitzungen|jemand",
    done: "fertig ist|fertig sind|fertig|beendet ist|beendet|durch ist|zu ist|geschlossen ist|geschlossen wird|aufhört|endet|stoppt|abgeschlossen ist",
  },
  es: {
    tell: "avísame cuando …|avísame en cuanto …|avisa cuando …|avisa en cuanto …|dime cuando …|dime en cuanto …|notifícame cuando …|hazme saber cuando …|cuando … avísame|en cuanto … avísame",
    port: "puerto|port", free: "libre|libere|cierre|cerrado", battery: "batería|cargada|cargado|cargue", low: "baja|bajo|poca|acabe|agote|agotada",
    download: "descarga|descargas|descargado|descargada|descargue", agent: "agente|agentes|sesión|sesiones|alguien",
    done: "termine|termina|haya terminado|acabe|acaba|haya acabado|esté listo|esté lista|se cierre|se pare|finalice",
  },
  fr: {
    tell: "préviens moi quand …|préviens moi dès que …|dis moi quand …|dis moi dès que …|avertis moi quand …|avertis moi dès que …|fais moi signe quand …|fais moi signe dès que …|quand … préviens moi|dès que … préviens moi",
    port: "port", free: "libre|libère|libéré|fermé|ferme", battery: "batterie|chargé|chargée|rechargée", low: "faible|vide|basse|déchargée",
    download: "téléchargement|téléchargements|téléchargé|téléchargée", agent: "agent|agents|session|sessions|quelqu'un",
    done: "est fini|est finie|a fini|est terminé|est terminée|a terminé|se termine|finit|termine|est fermé|est fermée|se ferme|s'arrête|est prêt|est prête",
  },
  it: {
    tell: "dimmi quando …|dimmi appena …|avvisami quando …|avvisami appena …|avvertimi quando …|fammi sapere quando …|fammi sapere appena …|quando … avvisami|appena … avvisami|quando … dimmelo",
    port: "porta|port", free: "libera|libero|chiude|chiusa", battery: "batteria|carica|caricata", low: "scarica|bassa|finisce|vuota",
    download: "download|scaricato|scaricata|scaricamento", agent: "agente|agenti|sessione|sessioni|qualcuno",
    done: "finisce|ha finito|hanno finito|finiscono|è finito|è finita|termina|è terminato|è terminata|ha terminato|si chiude|si ferma|è pronto|è pronta",
  },
  "pt-BR": {
    tell: "me avisa quando …|me avise quando …|me avisa assim que …|me avise assim que …|avisa quando …|me fala quando …|me diz quando …|me diga quando …|me notifica quando …|quando … me avisa|quando … me avise|assim que … me avisa",
    port: "porta|port", free: "livre|liberar|liberada|fechar|fechada", battery: "bateria|carregada|carregado|carregar", low: "baixa|acabando|fraca|descarregar|acabar",
    download: "download|downloads|baixar|baixado", agent: "agente|agentes|sessão|sessões|alguém",
    done: "terminar|terminarem|termina|acabar|acaba|estiver pronto|estiver pronta|fechar|parar|finalizar|concluir",
  },
  nl: {
    tell: "laat me weten als …|laat me weten wanneer …|laat me weten zodra …|laat het me weten als …|laat het me weten wanneer …|laat het me weten zodra …|laat het weten als …|zeg het me als …|zeg het als …|zeg het zodra …|waarschuw me als …|waarschuw me zodra …|geef een seintje als …|geef een seintje zodra …|als … laat het me weten|zodra … laat het me weten",
    port: "poort|port", free: "vrij|vrijkomt|dicht|gesloten|sluit", battery: "batterij|accu|opgeladen", low: "leeg|laag|bijna leeg",
    download: "download|downloads|gedownload", agent: "agent|agenten|agents|sessie|sessies|iemand",
    done: "klaar is|klaar zijn|klaar|af is|gestopt is|stopt|gesloten is|sluit|eindigt|afgelopen is",
  },
  pl: {
    tell: "daj znać jak …|daj znać kiedy …|daj znać gdy …|daj znać że …|daj mi znać jak …|daj mi znać kiedy …|daj mi znać gdy …|powiedz kiedy …|powiedz mi kiedy …|powiedz gdy …|powiadom mnie gdy …|powiadom mnie kiedy …|jak … daj znać|gdy … daj znać|kiedy … daj znać",
    port: "port|portu", free: "wolny|zwolni|zamknie", battery: "bateria|baterii|naładuje|naładowana|naładowany", low: "rozładuje|słaba|niska|pusta|padnie",
    download: "pobieranie|pobierze|pobrane|ściągnie", agent: "agent|agenci|agenta|sesja|sesje|ktoś",
    done: "skończy się|się skończy|skończy|skończą|zakończy się|się zakończy|zakończy|zamknie się|się zamknie|będzie gotowy|będzie gotowe|będzie gotowa|stanie",
  },
  ru: {
    tell: "скажи когда …|скажи мне когда …|скажи как только …|дай знать когда …|дай мне знать когда …|дай знать как только …|сообщи когда …|сообщи мне когда …|предупреди когда …|предупреди меня когда …|когда … скажи|когда … дай знать|как только … скажи|как только … дай знать",
    port: "порт|port", free: "освободится|свободен|закроется|закрыт", battery: "батарея|аккумулятор|зарядится|зарядка|заряжен|заряд", low: "сядет|разрядится|низкий|кончится|мало",
    download: "загрузка|загрузки|загрузится|скачается|скачивание", agent: "агент|агенты|сессия|сессии|кто-то",
    done: "закончит|закончится|закончат|завершится|завершит|закроется|остановится|будет готов|будет готова|будет готово|доделает",
  },
  uk: {
    tell: "скажи коли …|скажи мені коли …|скажи щойно …|дай знати коли …|дай мені знати коли …|дай знати щойно …|повідом коли …|повідом мене коли …|попередь коли …|попередь мене коли …|коли … скажи|коли … дай знати|щойно … скажи|щойно … дай знати",
    port: "порт|port", free: "звільниться|вільний|закриється|закритий", battery: "батарея|акумулятор|зарядиться|зарядка|заряджений|заряд", low: "сяде|розрядиться|низький|скінчиться|мало",
    download: "завантаження|завантажиться|скачається", agent: "агент|агенти|сесія|сесії|хтось",
    done: "закінчить|закінчиться|закінчать|завершиться|завершить|закриється|зупиниться|буде готовий|буде готова|буде готово",
  },
  vi: {
    tell: "báo mình khi …|báo cho mình khi …|báo tôi khi …|báo cho tôi khi …|báo mình biết khi …|nói mình biết khi …|cho mình biết khi …|cho tôi biết khi …|khi … báo mình|khi … thì báo mình|khi nào … thì báo mình|khi nào … báo mình",
    port: "cổng|port", free: "trống|rảnh|đóng|tắt", battery: "pin|sạc", low: "sắp hết|yếu|hết|thấp",
    download: "tải|tải xuống|tải về", agent: "agent|phiên|tác nhân|ai đó",
    done: "xong|làm xong|chạy xong|hoàn tất|hoàn thành|kết thúc|đóng|dừng|tắt",
  },
  id: {
    tell: "kasih tahu aku kalau …|kasih tahu kalau …|kasih tau aku kalau …|kasih tau kalau …|beri tahu aku kalau …|beri tahu saya kalau …|beri tahu aku saat …|beri tahu saya saat …|kabari aku kalau …|kabari kalau …|bilang kalau …|kalau … kabari aku|kalau … kasih tahu aku|kalau … kasih tahu",
    port: "port", free: "kosong|bebas|ditutup|tutup|lepas", battery: "baterai|batre|cas|terisi", low: "lemah|habis|hampir habis|mau habis",
    download: "unduhan|download|downloadan|unduh", agent: "agen|agent|sesi|seseorang",
    done: "sudah selesai|udah selesai|selesai|kelar|berakhir|ditutup|tutup|berhenti|siap",
  },
  ja: {
    tell: "…教えて|…教えてね|…教えてください|…知らせて|…知らせてね|…知らせてください|…言って|…呼んで|…通知して",
    port: "ポート|port", free: "空い|閉じ|解放", battery: "充電|バッテリー|電池", low: "少なく|切れ|減っ|なくなり|なくなっ",
    download: "ダウンロード", agent: "エージェント|セッション|誰か",
    done: "が終わったら|終わったら|が完了したら|完了したら|が閉じたら|閉じたら|が止まったら|止まったら|が終了したら|終了したら|ができたら|できたら",
  },
  ko: {
    tell: "… 알려 줘|… 알려줘|… 알려 주세요|… 알려주세요|… 말해 줘|… 말해줘|… 불러 줘|… 불러줘|… 알림 줘",
    port: "포트~|port", free: "비면|비었~|닫히~|비워지~", battery: "배터리~|충전~", low: "부족~|떨어지~|없으~|낮~|방전~",
    download: "다운로드~|다운~", agent: "에이전트~|세션~|누가",
    done: "끝나면|끝나거든|다 끝나면|완료되면|닫히면|멈추면|종료되면|다 되면",
  },
  "zh-Hans": {
    tell: "…告诉我|…告诉我一声|…通知我|…跟我说|…跟我说一声|…叫我|…叫我一声|…喊我|…说一声|…提醒我",
    port: "端口|port", free: "空|释放|关|闲", battery: "电池|充电|电量|充满", low: "没电|低|不足|快用完",
    download: "下载", agent: "代理|会话|谁",
    done: "完成了|完成后|完成|好了|结束了|结束后|结束|关了|关闭后|关闭|停了|做完了|做完|跑完了|跑完",
  },
  "zh-Hant": {
    tell: "…告訴我|…告訴我一聲|…通知我|…跟我說|…跟我說一聲|…叫我|…叫我一聲|…喊我|…說一聲|…提醒我",
    port: "連接埠|通訊埠|埠|port", free: "空|釋放|關|閒", battery: "電池|充電|電量|充滿|充飽", low: "沒電|低|不足|快用完",
    download: "下載", agent: "代理|工作階段|誰",
    done: "完成了|完成後|完成|好了|結束了|結束後|結束|關了|關閉後|關閉|停了|做完了|做完|跑完了|跑完",
  },
};
