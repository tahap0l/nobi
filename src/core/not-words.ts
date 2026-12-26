// What says that a thing is NOT to be done: "don't set a timer for 5 minutes", "cancel the alarm at 7", "do nothing
// in 5 minutes". The time in such a line is no wish of ours, and a timer the worst answer to it: it is asked first
// (`forbids` in wish.ts). "Don't forget the meeting at 3" and "remind me not to eat at 5" are wishes all the same.
//
// Phrases stand side by side with "|"; a space is any space. In them "#" is one of the `things`, with its article or
// its number before it, "…" a few words or none, "^" the beginning of the line and "$" its end.

import type { Lang } from "../i18n/core";

export interface NotWords {
  /** What can be set, and taken back again. */
  things: string;
  /** Right before a verb, that it is not to be done: "*don't* set". Where the verb says so itself, the next two have it whole. */
  dont?: string;
  /**
   * Sets one of the `things`, and something else as often, so that it counts only where one of them is named or nothing
   * besides: "don't *set* a timer", "sayaç *kurma*". "Çadır kurma" is a day in a tent.
   */
  set: string;
  /** Reminds, wakes or notes, whatever it is about: "don't *remind* me at 5", "*bana* 5'te *hatırlatma*". */
  tell: string;
  /** There is to be none, or none any more: "*no* timer", "*cancel* the 5 minute timer", "sayacı *iptal et*". */
  off: string;
  /** Says it all by itself: "*do nothing*", "*stop reminding* me". */
  nothing: string;
  /** Asks for it after all: "*don't forget* to cancel the alarm". At either end of a note it says nothing that a note doesn't (`withoutForget` in not.ts). */
  forget: string;
  /** Where only the ending of the word before it says so: that word, and how both look in small letters without their marks: "annemi arama*yı hatırlatma*". */
  ends?: [string, RegExp];
  /** What makes a wish of it all the same, as it is typed: "erinnere mich um 8, *nicht zu rauchen*". */
  but?: RegExp;
}

export const NOT_WORDS: Record<Lang, NotWords> = {
  en: {
    things: "timer|timers|alarm|alarms|reminder|reminders|countdown|countdowns|stopwatch|note|notes|notification|notifications|alert|alerts",
    dont: "don't|do not|dont|don't ever|do not ever|don't you|never|don't have to|do not have to|don't need to|do not need to|needn't|no need to|shouldn't|should not|mustn't|must not|can you not|could you not|please not",
    set: "set|set up|start|make|create|add|put|use|run|begin|launch|schedule|sound",
    tell: "remind|wake me|wake us|ping|notify|alert|note|write down|write this down|jot down|let me know|tell me|warn me",
    off: "no #|no more #|without #|not a #|don't want #|do not want #|don't need #|do not need #|cancel #|stop #|delete #|remove #|clear #|erase #|end #|kill #|dismiss #|pause #|abort #|halt #|discard #|scrap #|skip #|undo #|disable #|deactivate #|silence #|mute #|ignore #|forget #|forget about #|never mind #|nevermind #|turn off #|turn # off|switch off #|switch # off|shut off #|shut # off|get rid of #|enough #|enough with #|enough of #|# off",
    nothing: "do nothing|don't do anything|do not do anything|dont do anything|stop reminding|quit reminding|bother reminding|stop waking me|quit waking me|bother waking me|stop notifying|stop pinging",
    forget: "don't forget|do not forget|dont forget|don't let me forget|never forget|remember to",
  },
  tr: {
    things: "sayaç|zamanlayıcı|timer|alarm|hatırlatma|hatırlatıcı|anımsatıcı|kronometre|geri sayım|bildirim|not",
    set: "kurma|kurmayın|kurmayalım|kurmasana|kurmanı istemiyorum|kurmana gerek yok|başlatma|başlatmayın|başlatmasana|ekleme|eklemeyin|ayarlama|ayarlamayın|çalıştırma|çalıştırmayın|oluşturma",
    // "10 dk sonra hatırlatma" is a reminder; "aramayı hatırlatma" and "bana hatırlatma" ask for none.
    tell: "bana … hatırlatma|hatırlatma bana|artık … hatırlatma|sakın … hatırlatma|diye hatırlatma|hatırlatmayın|hatırlatmasana|hatırlatmana gerek yok|hatırlatmanı istemiyorum|beni … uyandırma|uyandırma beni|beni … uyarma|uyarma beni|haber verme|not alma|not etme|not almana gerek yok",
    off: "# iptal|# iptal et|# iptal eder misin|# iptal edin|# iptal edelim|iptal #|iptal et #|# durdur|# durdurur musun|durdur #|# kapat|# kapatır mısın|kapat #|# sil|# siler misin|sil #|# kaldır|# kaldırır mısın|kaldır #|# bitir|# sonlandır|# sustur|# istemiyorum|# istemem|# gerek yok|# lazım değil|# gerekmez|# olmasın|# yok|# çalmasın|# kurulmasın|# başlamasın|# yapma|# yapmayın|# koyma|# koymayın|# açma|# açmayın|# gönderme|# boşver|# boş ver|# unut|# atla|# geç|# yeter",
    nothing: "hiçbir şey yapma|hiç bir şey yapma|hiçbirşey yapma|bir şey yapma|birşey yapma|hiçbir şey yapmayın", forget: "unutma|unutmayın|unutmayalım",
    // "Aramayı", "toplantıyı", "doğum gününü"; but "toplantı hatırlatma" is a reminder of a meeting.
    ends: ["hatırlatma", /(?:[aeiou]y|[iu]n)[iu]\s+hatirlatma(?!\p{L})/u],
    // "Bana 5'te hatırlatma kur".
    but: /hat[ıi]rlatma\s+(?:kur|yap|ekle|oluştur|olustur|ayarla|koy|gönder|gonder|at|ver|iste(?!m))(?!\p{L}*m[ae])/iu,
  },
  de: {
    things: "timer|wecker|alarm|alarme|erinnerung|erinnerungen|countdown|stoppuhr|eieruhr|notiz|notizen|benachrichtigung|benachrichtigungen",
    set: "nicht stellen|nicht starten|nicht setzen|nicht anlegen|nicht erstellen|nicht hinzufügen|nicht einstellen|nicht eintragen|nicht anmachen|nicht einschalten|nicht aktivieren|stell … nicht|stelle … nicht|starte … nicht|setz … nicht|setze … nicht|erstelle … nicht|leg … nicht an|mach … nicht an",
    tell: "erinnere mich … nicht|erinner mich … nicht|mich … nicht erinnern|mich … nicht mehr erinnern|nicht daran erinnern|^nicht erinnern|^bitte nicht erinnern|weck mich … nicht|wecke mich … nicht|mich … nicht wecken|^nicht wecken|^bitte nicht wecken|notiere … nicht|notier … nicht|nicht notieren|schreib … nicht auf|nicht aufschreiben|brauchst mich … nicht|musst mich … nicht|sollst mich … nicht|sag mir … nicht bescheid",
    off: "kein #|keinen #|keine #|ohne #|lösch #|lösche #|# löschen|stopp #|stoppe #|stop #|# stoppen|# stopp|# stop|brich # ab|breche # ab|# abbrechen|beende #|# beenden|schalte # aus|schalt # aus|# ausschalten|mach # aus|mache # aus|# ausmachen|stell # aus|stelle # aus|stell # ab|stelle # ab|# abstellen|# aus|# weg|entferne #|# entfernen|storniere #|# stornieren|streiche #|# streichen|deaktiviere #|# deaktivieren|pausiere #|# pausieren|halte # an|# anhalten|lass #|vergiss #|genug #|schluss mit #|# nein$",
    nothing: "mach nichts|mache nichts|tu nichts|tue nichts|nichts tun|nichts machen", forget: "vergiss … nicht|vergiss nicht|nicht vergessen|denk daran|denk dran",
    // "Du brauchst mich nicht zu erinnern" says it to somebody.
    but: /^(?!.*(?:^|\s)(?:brauch|musst|sollst))(?:.*\s)?nicht(?:\s+[^\s,]+){0,5}\s+(?:zu\s+\p{Ll}+n|\p{Ll}+zu\p{Ll}+en)(?!\p{L})|(?:^|\s)dass\s/u,
  },
  es: {
    things: "temporizador|temporizadores|timer|alarma|alarmas|recordatorio|recordatorios|cronómetro|cuenta atrás|cuenta regresiva|despertador|nota|notas|aviso|avisos|notificación|notificaciones",
    dont: "no|no me|no nos|no lo|no me lo|nunca|nunca me|jamás|no hace falta que|no hace falta que me|no quiero que|no quiero que me|no tienes que|no necesitas", set: "pongas|ponga|poner|inicies|iniciar|empieces|empezar|crees|crear|programes|programar|actives|activar|añadas|añadir|agregues|agregar|arranques|configures|configurar|establezcas",
    tell: "recuerdes|recuerde|recordarme|recordar|avises|avise|avisarme|despiertes|despierte|despertarme|notifiques|apuntes|apunte|apuntar|anotes|anote|anotar",
    off: "sin #|ningún #|ninguna #|no quiero #|no necesito #|cancela #|cancelar #|cancele #|^para #|parar #|detén #|detener #|pausa #|borra #|borrar #|borre #|elimina #|eliminar #|elimine #|quita #|quitar #|apaga #|apagar #|apague #|anula #|anular #|desactiva #|desactivar #|desactive #|termina #|olvida #|ignora #|silencia #|basta de #|# no$",
    nothing: "no hagas nada|no hacer nada|deja de recordarme|deja de avisarme|deja de despertarme", forget: "no olvides|no te olvides|no olvidar|que no se te olvide|acuérdate de",
  },
  fr: {
    things: "minuteur|minuteurs|minuterie|alarme|alarmes|rappel|rappels|réveil|réveils|compte à rebours|chronomètre|chrono|timer|note|notes|alerte|alertes|notification|notifications",
    set: "mets pas|met pas|mettez pas|mets plus|ne pas mettre|lance pas|lancez pas|ne pas lancer|démarre pas|démarrez pas|ne pas démarrer|ajoute pas|ajoutez pas|ne pas ajouter|crée pas|créez pas|ne pas créer|règle pas|programme pas|active pas|ne pas activer|commence pas",
    tell: "me rappelle pas|me rappelez pas|me rappelle plus|me le rappelle pas|rappelle-moi pas|ne pas me rappeler|me réveille pas|me réveillez pas|me réveille plus|réveille-moi pas|ne pas me réveiller|me préviens pas|me prévenez pas|préviens-moi pas|ne pas me prévenir|m'avertis pas|me notifie pas|note pas|notez pas|ne pas noter|pas besoin de me rappeler|pas la peine de me rappeler|inutile de me rappeler",
    off: "pas de #|pas d'#|sans #|aucun #|aucune #|plus de #|plus d'#|annule #|annuler #|annulez #|arrête #|arrêter #|arrêtez #|stoppe #|stopper #|stop #|supprime #|supprimer #|supprimez #|efface #|effacer #|enlève #|enlever #|éteins #|éteindre #|coupe #|couper #|désactive #|désactiver #|désactivez #|retire #|retirer #|oublie #|ignore #|assez de #|stop aux #|# annulé|# annulée|# non$",
    nothing: "ne fais rien|fais rien|ne rien faire|ne faites rien|arrête de me rappeler|arrête de me prévenir|arrête de me réveiller", forget: "n'oublie pas|n'oubliez pas|oublie pas|oubliez pas|ne pas oublier|pense à",
    // "Rappelle-moi à 17h de ne pas noter …".
    but: /rappelle[sz]?[- ]moi\s(?:.*\s)?(?:de\s|d['’]|que\s)/iu,
  },
  id: {
    things: "timer|alarm|pengingat|reminder|hitung mundur|stopwatch|catatan|weker|notifikasi|pewaktu",
    dont: "jangan|jangan pernah|tidak usah|tak usah|nggak usah|gak usah|ga usah|enggak usah|tidak perlu|tak perlu|nggak perlu|gak perlu|ga perlu",
    set: "pasang|pasangkan|setel|set|atur|mulai|mulaikan|buat|buatkan|bikin|tambah|tambahkan|nyalakan|aktifkan|hidupkan|jalankan",
    tell: "ingatkan|mengingatkan|ingetin|ingatin|bangunkan aku|bangunkan saya|bangunin aku|bangunin saya|kabari|kabarin|beri tahu|beritahu|kasih tahu|catat",
    off: "tanpa #|batalkan #|batal #|batalin #|hentikan #|stop #|setop #|hapus #|matikan #|matiin #|nonaktifkan #|hilangkan #|akhiri #|jeda #|lupakan #|abaikan #|tidak butuh #|tidak mau #|nggak mau #|gak mau #|ga mau #|tidak ingin #|tidak perlu #|nggak perlu #|gak perlu #|tidak ada #|tidak usah ada #|gak usah ada #|nggak usah ada #|jangan ada #|cukup #|# batal|# mati",
    nothing: "jangan lakukan apa-apa|jangan lakukan apa pun|jangan lakukan apapun|jangan ngapa-ngapain|berhenti mengingatkan|stop mengingatkan|stop ingatkan", forget: "jangan lupa|jangan sampai lupa",
  },
  it: {
    things: "timer|sveglia|sveglie|allarme|allarmi|promemoria|conto alla rovescia|cronometro|nota|note|notifica|notifiche|avviso|avvisi",
    dont: "non|non devi|non c'è bisogno di|non serve|non occorre|non voglio|mai", set: "mettere|mettermi|metta|impostare|imposti|avviare|creare|aggiungere|attivare|far partire|programmare|iniziare|puntare",
    tell: "ricordarmi|ricordarmelo|mi ricordare|avvisarmi|mi avvisare|avvertirmi|svegliarmi|mi svegliare|notificarmi|annotare|annotarmi|segnare|segnarti|segnarmi",
    off: "senza #|nessun #|nessuna #|niente #|non voglio #|non mi serve #|annulla #|annullare #|ferma #|fermare #|blocca #|bloccare #|stoppa #|stop #|cancella #|cancellare #|elimina #|eliminare #|togli #|togliere #|spegni #|spegnere #|disattiva #|disattivare #|rimuovi #|rimuovere #|interrompi #|sospendi #|termina #|dimentica #|ignora #|basta #|basta con #|basta coi #|# no$",
    nothing: "non fare niente|non fare nulla|smetti di ricordarmi|smettila di ricordarmi|smetti di avvisarmi", forget: "non dimenticare|non dimenticarti|non dimenticarmi|ricordati di",
  },
  ja: {
    things: "タイマー|アラーム|リマインダー|リマインド|目覚まし|目覚し|カウントダウン|メモ|通知",
    set: "しないで|しなくていい|しなくて大丈夫|かけないで|かけなくていい|掛けないで|つけないで|つけなくていい|始めないで|作らないで|入れないで|鳴らさないで|鳴らさなくていい|いらない|いりません|要らない|要りません|不要|必要ない|するな",
    // Nobody says "me" there: what one does to somebody else stands by its verb.
    tell: "リマインドしないで|リマインドしなくて|リマインドするな|思い出させないで|知らせないで|知らせなくて|教えないで|教えなくて|起こさないで|起こさなくて|起こすな|通知しないで|メモしないで|邪魔しないで|邪魔するな|話しかけないで|連絡しないで|電話しないで",
    off: "#止めて|#止める|#止め|#停止|#ストップ|#消して|#消す|#キャンセル|#取り消|#取消|#削除|#解除|#中止|#終了|#オフ|#やめて|#切って|#外して|#なし|#無し",
    nothing: "何もしないで|何もするな|なにもしないで|何もしなくていい", forget: "忘れないで|忘れないでください|忘れずに|忘れず|忘れるな",
  },
  ko: {
    things: "타이머|알람|알림|리마인더|카운트다운|스톱워치|자명종|메모",
    set: "맞추지 마|맞추지 말|설정하지 마|설정하지 말|시작하지 마|켜지 마|걸지 마|울리지 마|추가하지 마|만들지 마|하지 마|하지 말|필요 없|안 해도",
    tell: "알려 주지 마|알려주지 마|알려 주지 말|알려주지 말|알리지 마|상기시키지 마|깨우지 마|깨우지 말|메모하지 마|알려 줄 필요 없|알려줄 필요 없|안 알려|안 깨워",
    off: "# 취소|# 꺼|# 끄|# 끈|# 멈|# 중지|# 정지|# 삭제|# 지워|# 지우|# 해제|# 제거|# 종료|# 없애|# 그만|# 없이",
    nothing: "아무것도 하지 마|아무 것도 하지 마|아무것도 하지 말", forget: "잊지 마|잊지 마세요|잊지 말고|잊지 말",
  },
  nl: {
    things: "timer|timers|wekker|wekkers|kookwekker|alarm|alarmen|herinnering|herinneringen|aftelling|stopwatch|notitie|notities|melding|meldingen",
    set: "niet zetten|niet starten|niet instellen|niet toevoegen|niet aanmaken|niet aanzetten|niet maken|zet … niet|start … niet|stel … niet in|maak … niet aan|voeg … niet toe",
    tell: "herinner me … niet|herinner mij … niet|me … niet herinneren|mij … niet herinneren|^niet herinneren|^aub niet herinneren|maak me … niet wakker|maak mij … niet wakker|me … niet wakker maken|^niet wakker maken|^niet wekken|waarschuw me … niet|noteer … niet|niet noteren|schrijf … niet op|hoeft me … niet|hoef je me … niet",
    off: "geen #|zonder #|annuleer #|# annuleren|stop #|# stoppen|# stopzetten|# stop|verwijder #|# verwijderen|wis #|# wissen|zet # uit|zet # af|zet # stop|# uitzetten|# afzetten|# uit|schakel # uit|# uitschakelen|breek # af|# afbreken|haal # weg|# weghalen|# weg|beëindig #|deactiveer #|pauzeer #|vergeet #|negeer #|genoeg #|# niet$|# nee$",
    nothing: "doe niets|doe niks|niets doen|niks doen|hou op met herinneren|stop met herinneren", forget: "vergeet … niet|vergeet niet|niet vergeten|denk eraan",
    but: /^(?!.*(?:^|\s)hoef)(?:.*\s)?niet(?:\s+[^\s,]+){0,5}\s+te\s+\p{Ll}+n(?!\p{L})|(?:^|\s)dat\s+(?!niet(?!\p{L}))/u,
  },
  pl: {
    // Their endings follow: "przypomnieni|e", "przypomnieni|a".
    things: "minutnik|budzik|alarm|przypomnieni|przypomnień|odliczani|stoper|timer|notatk|powiadomieni|powiadomień",
    dont: "nie|nigdy nie|nie musisz|nie musisz mi|nie musisz mnie|nie trzeba|nie trzeba mi|nie trzeba mnie", set: "ustawiaj|ustawiajcie|ustaw|ustawiać|włączaj|włączać|uruchamiaj|uruchamiać|dodawaj|dodawać|nastawiaj|nastawiać|twórz|tworzyć|startuj|rób|odpalaj",
    tell: "przypominaj|przypominajcie|przypominać|budź mnie|budzić|budzić mnie|notuj|notować|zapisuj|zapisywać|powiadamiaj|powiadamiać|dawaj znać|dawaj mi znać|informuj",
    off: "bez #|żadnego #|żadnych #|anuluj #|anulować #|zatrzymaj #|zatrzymać #|wstrzymaj #|stop #|# stop|wyłącz #|wyłączyć #|usuń #|usunąć #|skasuj #|skasować #|odwołaj #|odwołać #|przerwij #|zakończ #|dezaktywuj #|pomiń #|zapomnij o #|dość #|koniec z #|nie chcę #|nie potrzebuję #|# nie$",
    nothing: "nic nie rób|nie rób nic|nic nie robić|nie rób niczego|mnie nie budź|mnie nie budzić|przestań mi przypominać|przestań przypominać|przestań mnie budzić", forget: "nie zapomnij|nie zapomnieć|nie zapominaj|pamiętaj",
  },
  "pt-BR": {
    things: "timer|timers|temporizador|temporizadores|alarme|alarmes|lembrete|lembretes|despertador|contagem regressiva|cronômetro|nota|notas|anotação|aviso|avisos|notificação|notificações",
    dont: "não|não me|nunca|nunca me|jamais|não precisa|não precisa me|não é para|não é pra|não quero que|não quero que me|não deve", set: "coloque|coloca|colocar|ponha|põe|pôr|bota|botar|inicie|inicia|iniciar|comece|começa|crie|cria|criar|programe|programa|programar|adicione|adiciona|adicionar|ative|ativa|ativar|configure|configura|ligue|liga|ligar|marque|marca",
    tell: "lembre|lembra|lembrar|avise|avisa|avisar|acorde|acorda|acordar|notifique|anote|anota|anotar",
    off: "sem #|nenhum #|nenhuma #|não quero #|não preciso de #|cancela #|cancele #|cancelar #|^para #|pare #|parar #|pausa #|apaga #|apague #|apagar #|exclui #|exclua #|excluir #|deleta #|delete #|deletar #|remove #|remova #|remover #|tira #|tire #|tirar #|desliga #|desligue #|desligar #|desativa #|desative #|desativar #|encerra #|encerre #|interrompe #|esquece #|ignora #|chega de #|basta de #|# não$",
    nothing: "não faça nada|não faz nada|não fazer nada|para de me lembrar|pare de me lembrar|para de me avisar|pare de me avisar", forget: "não esqueça|não esquece|não se esqueça|não esquecer|lembre-se de",
  },
  ru: {
    things: "таймер|будильник|напоминани|отсчёт|секундомер|заметк|сигнал|уведомлени",
    dont: "не|не надо|не надо мне|не нужно|не нужно мне|не стоит|никогда не|больше не|можешь не", set: "ставь|ставьте|ставить|запускай|запускайте|запускать|включай|включайте|включать|заводи|заводить|создавай|создавать|добавляй|добавлять|начинай|начинать|устанавливай|устанавливать|делай|засекай",
    tell: "напоминай|напоминайте|напоминать|напомни|буди меня|будите меня|будить меня|меня будить|уведомляй|уведомлять|записывай|записывать|предупреждай",
    off: "без #|никаких #|никакого #|отмени #|отменить #|отмените #|# отмена|отмена #|останови #|остановить #|приостанови #|стоп #|# стоп|удали #|удалить #|выключи #|выключить #|убери #|убрать #|сбрось #|сбросить #|отключи #|отключить #|прерви #|заверши #|сними #|забудь про #|забудь о #|хватит #|# не нужен|# не нужно|# не нужны|# не надо|не нужен #|не нужно #|не надо #|не хочу #|# нет$",
    nothing: "ничего не делай|не делай ничего|ничего не делать|ничего не делайте|меня не буди|меня не будите|меня не надо будить|хватит напоминать|перестань напоминать|прекрати напоминать", forget: "не забудь|не забыть|не забудьте|не забывай|помни",
  },
  uk: {
    things: "таймер|будильник|нагадуванн|нагадувань|відлік|секундомір|нотатк|сигнал|сповіщенн|сповіщень",
    dont: "не|не треба|не треба мені|не потрібно|не варто|ніколи не|більше не|можеш не", set: "став|ставте|ставити|запускай|запускати|вмикай|вмикати|заводь|заводити|створюй|створювати|додавай|додавати|починай|починати|встановлюй|встановлювати|роби",
    tell: "нагадуй|нагадуйте|нагадувати|нагадай|буди мене|будіть мене|будити мене|мене будити|сповіщай|сповіщати|записуй|записувати|занотовуй|попереджай",
    off: "без #|жодних #|жодного #|скасуй #|скасувати #|зупини #|зупинити #|призупини #|стоп #|# стоп|видали #|видалити #|вимкни #|вимкнути #|прибери #|прибрати #|скинь #|відміни #|відмінити #|перерви #|заверши #|зніми #|забудь про #|досить #|годі #|# не потрібен|# не потрібно|# не потрібні|# не треба|не потрібен #|не потрібно #|не треба #|не хочу #|# ні$",
    nothing: "нічого не роби|не роби нічого|нічого не робити|мене не буди|мене не будіть|мене не треба будити|годі нагадувати|досить нагадувати|перестань нагадувати|припини нагадувати", forget: "не забудь|не забути|не забудьте|не забувай|пам'ятай",
  },
  vi: {
    things: "hẹn giờ|báo thức|lời nhắc|nhắc nhở|đếm ngược|ghi chú|bấm giờ|timer|chuông báo|thông báo",
    dont: "đừng|đừng có|không cần|không cần phải|không phải|khỏi|khỏi cần|chớ|không", set: "đặt|cài|cài đặt|hẹn|bật|bắt đầu|tạo|thêm|mở|chạy",
    tell: "nhắc|báo|đánh thức|gọi tôi dậy|gọi mình dậy|ghi|thông báo",
    off: "hủy #|huỷ #|hủy bỏ #|dừng #|ngừng #|tạm dừng #|tắt #|xóa #|xoá #|bỏ #|bỏ qua #|gỡ #|không cần #|không có #|không muốn #",
    nothing: "đừng làm gì|không làm gì|ngừng nhắc|thôi nhắc", forget: "đừng quên|chớ quên|không quên|nhớ",
  },
  "zh-Hans": {
    things: "计时器|倒计时|闹钟|提醒|定时器|备忘|备注|笔记|计时|秒表|通知",
    dont: "不要|别|不要再|别再|不用|不用再|不必|无需|甭|请勿|不需要", set: "设置|设定|设|定|开始|启动|开启|开|添加|加|创建|新建|弄",
    tell: "提醒|叫我|叫醒|通知|告诉我|记|喊我",
    off: "取消…#|停止…#|停掉…#|暂停…#|关掉…#|关闭…#|关了…#|删除…#|删掉…#|清除…#|结束…#|终止…#|忽略…#|#取消|#停止|#停掉|#停了|#暂停|#关掉|#关闭|#关了|#删除|#删掉|不要#|不需要#|无#",
    nothing: "什么都不要做|什么都别做|什么也不要做|什么也别做|什么都不做|什么也不做|别做任何事|不要做任何事", forget: "别忘|别忘了|别忘记|不要忘|不要忘了|不要忘记|勿忘|记得",
  },
  "zh-Hant": {
    things: "計時器|倒數|倒數計時|鬧鐘|提醒|定時器|備忘|備註|筆記|計時|碼錶|通知",
    dont: "不要|別|不要再|別再|不用|不用再|不必|無需|甭|請勿|不需要", set: "設置|設定|設|定|開始|啟動|開啟|開|新增|加|建立|弄",
    tell: "提醒|叫我|叫醒|通知|告訴我|記|喊我",
    off: "取消…#|停止…#|停掉…#|暫停…#|關掉…#|關閉…#|關了…#|刪除…#|刪掉…#|清除…#|結束…#|終止…#|忽略…#|#取消|#停止|#停掉|#停了|#暫停|#關掉|#關閉|#關了|#刪除|#刪掉|不要#|不需要#|無#",
    nothing: "什麼都不要做|什麼都別做|什麼也不要做|什麼也別做|什麼都不做|什麼也不做|別做任何事|不要做任何事", forget: "別忘|別忘了|別忘記|不要忘|不要忘了|不要忘記|勿忘|記得",
  },
};

/**
 * Not to be done to me: "don't call *me*", "*beni* arama", "ruf *mich* nicht an". Whoever says so talks to the one who
 * reads it, and wants no reminder of it; "don't call Sam at 5" is one for oneself. In small letters without their
 * marks, on the line without its time; "don't let me forget" asks for something, and is none of these. Japanese says
 * no "me" there: what one does to somebody else stands by its verb, among `tell`.
 */
export const NOT_ME: Partial<Record<Lang, RegExp>> = {
  // "Don't let me forget" and "don't make me late" ask for something.
  en: /(?:^|[^\p{L}])(?:don't|do not|dont|never|stop|quit)\s+(?!let\s|make\s|help\s)(?:\p{L}+\s+){1,2}?(?:me|us)(?!\p{L})|(?:^|[^\p{L}])(?:do not disturb|leave me alone|leave me be)(?!\p{L})/u,
  // "Beni arama", "aramayın beni"; "beni 5'te ara" asks for a call.
  tr: /(?:^|[^\p{L}])beni\s+(?:[^\s,]+\s+){0,3}\p{L}{2,}m[ae](?:yin|sana)?$|(?:^|[^\p{L}])\p{L}{2,}m[ae](?:yin|sana)?\s+beni$/u,
  // "Ruf mich nicht an"; "erinnere mich, nicht zu rauchen" is a reminder.
  de: /(?:^|[^\p{L}])(?:mich|mir)\s+(?:[^\s,]+\s+){0,3}nicht(?!\s+zu\s)(?:\s+\p{L}+)?$|(?:^|[^\p{L}])nicht\s+(?:mehr\s+)?storen(?!\p{L})/u,
  es: /(?:^|[^\p{L}])(?:no|nunca|jamas)\s+(?:me|nos)\s+(?!olvid|dej|hag)\p{L}+|(?:^|[^\p{L}])no molestar(?!\p{L})/u,
  fr: /(?:^|[^\p{L}])(?:ne\s+)?(?:me\s+|m')(?!laisse|fais)\p{L}+\s+(?:pas|plus)(?!\p{L})|(?:^|[^\p{L}])ne pas deranger(?!\p{L})/u,
  id: /(?:^|[^\p{L}])(?:jangan|tidak usah|tak usah|nggak usah|gak usah|ga usah)\s+(?!lupa|biarkan|sampai)(?:\p{L}+\s+){1,2}?(?:aku|saya|gue|gw)(?!\p{L})|(?:^|[^\p{L}])jangan ganggu(?!\p{L})/u,
  it: /(?:^|[^\p{L}])non\s+(?:mi\s+(?!dimentic|lasci|far)\p{L}+|(?!dimentic|lasci)\p{L}+[aei]rmi|disturbare)(?!\p{L})/u,
  ko: /(?:^|\s)(?:나를|날|나한테|나에게|저를|절|저한테|저에게)\s+(?:\S+\s+){0,3}\S*지\s*(?:마|말)\S*$|방해하지\s*(?:마|말)/u,
  nl: /(?:^|[^\p{L}])\p{L}+\s+(?:me|mij)\s+(?:[^\s,]+\s+){0,3}niet(?!\s+te\s)(?:\s+\p{L}+)?$|(?:^|[^\p{L}])niet\s+storen(?!\p{L})/u,
  pl: /(?:^|[^\p{L}])nie\s+(?!zapom|pozw|daj)\p{L}+\s+(?:do\s+)?(?:mi|mnie)(?!\p{L})|(?:^|[^\p{L}])(?:mi|mnie)\s+nie\s+(?!zapom)\p{L}+|(?:^|[^\p{L}])nie przeszkadzac(?!\p{L})/u,
  "pt-BR": /(?:^|[^\p{L}])(?:nao|nunca)\s+(?:me|nos)\s+(?!esque|deix|fac)\p{L}+|(?:^|[^\p{L}])nao perturbe(?!\p{L})/u,
  ru: /(?:^|[^\p{L}])не\s+(?!забу|забы|дай|давай)\p{L}+\s+(?:меня|мне)(?!\p{L})|(?:^|[^\p{L}])(?:меня|мне)\s+не\s+(?!забу|забы)\p{L}+|(?:^|[^\p{L}])не беспокоить(?!\p{L})/u,
  uk: /(?:^|[^\p{L}])не\s+(?!забу|дай|давай)\p{L}+\s+(?:мене|мені)(?!\p{L})|(?:^|[^\p{L}])(?:мене|мені)\s+не\s+(?!забу)\p{L}+|(?:^|[^\p{L}])не турбувати(?!\p{L})/u,
  vi: /(?:^|[^\p{L}])(?:đừng|chớ|dung|cho)\s+(?!quên|quen|để\s|de\s)(?:\p{L}+\s+){1,3}?(?:tôi|mình|toi|minh)(?!\p{L})|(?:^|[^\p{L}])(?:đừng|dung) (?:làm phiền|lam phien)(?!\p{L})/u,
  "zh-Hans": /(?:别|不要|不用|请勿|甭)(?!忘|让)[^，,。\s]{1,4}我(?![们的])|(?:别|不要|请勿)打扰/u,
  "zh-Hant": /(?:別|不要|不用|請勿|甭)(?!忘|讓)[^，,。\s]{1,4}我(?![們的])|(?:別|不要|請勿)打擾/u,
};
