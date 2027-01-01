// How people ask where something was done before, in the seventeen languages, for past.ts: "where did we fix the login
// test?", "hangi oturumda ödeme sayfasını değiştirmiştik?", "search my sessions for redis".
//
// Each is a list of words or phrases with "|" between them, as they are written. "~" at the end is any ending; a word
// may be typed without its marks. What is left of a line without all of these is what is looked for.

import type { Lang } from "../i18n/core";

export interface PastWords {
  /** What people call a session with an agent. */
  session: string;
  /** Asks for one of them. */
  which: string;
  /** Tells to look for it: at the beginning of the line, or at its end. */
  find: string;
  /** Asks where, when or how. */
  where: string;
  /** Who did it, where the word for what was done doesn't say. */
  we?: string;
  /** In the place of that: it was done, and nobody says by whom. */
  was?: string;
  /** What was done. Of these one word goes: the first behind `we`, or the last of the line (`last`). */
  deeds: string;
  /** What these end with when it is over, as a pattern over folded letters. */
  ends?: string;
  last?: boolean;
  /** With one of these it is about now, or about what is to come. */
  never?: string;
  /** Says nothing of what is looked for. */
  small: string;
  /** Says little of it: it helps, and need not be there. */
  weak: string;
}

export const PAST_WORDS: Record<Lang, PastWords> = {
  en: {
    session: "session|sessions|conversation|conversations|chat|chats|transcript|transcripts",
    which: "which|what", find: "find|search|look|show|grep",
    where: "where|when|how|did we already|did we ever|did i already|did i ever",
    we: "did we|did i|have we|have i|had we|had i|we have|i have|we've|i've|we|i", was: "was|were|got",
    deeds: "fix|fixed|solve|solved|resolve|resolved|repair|repaired|change|changed|add|added|write|wrote|written|rename|renamed|remove|removed|delete|deleted|move|moved|refactor|refactored|implement|implemented|build|built|create|created|make|made|do|done|discuss|discussed|talk|talked|decide|decided|use|used|update|updated|replace|replaced|set up|set|configure|configured|install|installed|test|tested|try|tried|break|broke|broken|debug|debugged|see|saw|seen|mention|mentioned|deploy|deployed|migrate|migrated|convert|converted|split|merge|merged|revert|reverted|work on|worked on|look at|looked at|look into|looked into|touch|touched|tweak|tweaked|clean up|cleaned up|handle|handled|figure out|figured out|sort out|sorted out|investigate|investigated|find|found|run|ran|introduce|introduced|document|documented|style|styled|design|designed|bump|bumped|upgrade|upgraded|downgrade|downgraded|disable|disabled|enable|enabled|switch|switched|patch|patched|improve|improved|speed up|sped up|hit|have|had|about",
    never: "how long|how much|how many|how often|how far|do we|do i|does|can|can't|could we|could i|should|shall|will|would|how to|are we|am i",
    small: "the|a|an|our|my|your|that|this|these|those|it|its|them|in|on|at|of|for|to|with|by|from|and|or|so|again|last|time|before|earlier|ago|yesterday|today|recently|once|already|ever|just|all|some|any|please|about|into|up|out|through|where|when|we|i|me|us|you|was|were|been|be|being|is|are|had|have|has|did|done|one|there|then|which|what|past|old|older|previous|week|weeks|month|months|day|days|couple|few|monday|tuesday|wednesday|thursday|friday|saturday|sunday|can|could|get|got|exactly|back",
    weak: "problem|problems|issue|issues|bug|bugs|error|errors|thing|things|stuff|code|question|part|project|file|files",
  },
  tr: {
    session: "oturum~|sohbet~|konuşma~", which: "hangi|hangisi~", find: "bul|bulur musun|bulabilir misin|ara|arar mısın|arat|tara|göster|listele",
    where: "nerede|nerde|neredeydi|nerdeydi|nereden|ne zaman|nasıl|hangi projede|hangi projedeydi|hangi gün|daha önce|geçen sefer", last: true,
    deeds: "düzelt|çöz|değiştir|değiş|ekle|yaz|sil|kaldır|taşı|yap|kur|konuş|tartış|güncelle|oluştur|kullan|et|dene|ayarla|çevir|adlandır|birleştir|böl|hallet|onar|incele|araştır|uygula|yayınla|bağla|çalıştır|büyüt|küçült|düzenle|boz|geri al|karar ver|bak|gör|bul|uğraş|geçir|yükle|kapat|aç|temizle|yenile|sadeleştir|koy|gider|iyileştir|hızlandır|kodla",
    ends: "(?:il|ul|in|un|n|t|tir|dir|tur|dur)?(?:[dt][iu][km]?|m[iu]st[iu][km]?|m[iu]s(?=\\s+m[iu]yd)|[iu]?yord[iu][km]?|[dt][iu]g[iu]m(?:[iu]z)?)",
    never: "ne kadar|ne kadardır|kaç saat|kaç saattir",
    small: "bu|bunu|şu|şunu|o|onu|bir|bizim|benim|ve|ile|için|de|da|ki|mi|mı|mu|mü|en|son|sonra|önce|geçen|geçmiş|geçmişte|eski|önceki|dün|bugün|hafta|ay|gün|evvelsi|acaba|lütfen|bana|bize|biz|ben|hani|ya|şey|şeyi|miydik|mıydık|muyduk|müydük|miydim|mıydım|muydum|müydüm|daha|yine|yeniden|tekrar|içinde|ilgili|hakkında|olan|vardı|var|tam|olarak|test ettiğimiz|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar",
    weak: "sorun~|hata|hatayı|hatası|hatasını|problem~|kod|kodu|kodunu|iş|işi|dosya|dosyayı|dosyası|dosyasını|proje|projeyi|bug|bug'ı|konu|konuyu|kısım|kısmı|kısmını",
  },
  de: {
    session: "sitzung|sitzungen|session|sessions|unterhaltung|unterhaltungen|gespräch|gesprächen|gespräche|chat|chats", which: "welche|welcher|welchem|welchen",
    find: "finde|find|such|suche|durchsuche|zeig|zeige", where: "wo|wann|wie|in welchem projekt|schon mal|schon einmal", last: true, never: "wie lange|wie viel|wie viele|wie oft|wie lang",
    we: "haben wir|habe ich|hab ich|hatten wir|hatte ich|wir|ich|wurde|wurden|ist|sind",
    deeds: "repariert|gefixt|behoben|gelöst|geändert|verändert|hinzugefügt|eingebaut|ergänzt|geschrieben|umbenannt|entfernt|gelöscht|verschoben|refaktoriert|refactored|umgebaut|implementiert|gebaut|erstellt|angelegt|gemacht|besprochen|diskutiert|entschieden|benutzt|verwendet|aktualisiert|ersetzt|eingerichtet|konfiguriert|installiert|getestet|ausprobiert|probiert|kaputtgemacht|debuggt|gesehen|erwähnt|deployt|veröffentlicht|migriert|umgestellt|aufgeteilt|zusammengeführt|gemergt|zurückgesetzt|gearbeitet|angefasst|angepasst|aufgeräumt|gefunden|untersucht|korrigiert|verbessert|vergrößert|verkleinert|angeschaut|gehabt|gesetzt",
    small: "der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|unser|unsere|unseren|unserem|unserer|mein|meine|meinen|meinem|meiner|dieser|diese|dieses|diesen|diesem|in|im|an|am|auf|für|mit|von|vom|zu|zum|zur|und|oder|es|sie|ihn|letzte|letzten|letzter|letztes|zuletzt|gestern|heute|neulich|vorher|früher|schon|mal|einmal|woche|monat|tag|tagen|wochen|vor|damals|bitte|mir|uns|nach|aus|bei|beim|wo|als|wir|ich|haben|habe|hab|hatten|hatte|alten|alte|vergangenen|früheren|bisherigen|eigentlich|noch|genau|war|wurde|wurden|ist|sind",
    weak: "problem|probleme|fehler|bug|bugs|sache|ding|code|thema|projekt|datei|dateien",
  },
  es: {
    session: "sesión|sesiones|conversación|conversaciones|chat|chats", which: "qué|cuál|cuáles", find: "busca|buscar|búscame|encuentra|encuéntrame|muéstrame|muestra",
    where: "dónde|cuándo|cómo|en qué proyecto|ya hemos|no habíamos",
    deeds: "arreglamos|arreglé|arreglado|corregimos|corregí|corregido|solucionamos|solucioné|solucionado|resolvimos|resolví|resuelto|cambiamos|cambié|cambiado|modificamos|modifiqué|modificado|añadimos|añadí|añadido|agregamos|agregué|agregado|escribimos|escribí|escrito|renombramos|renombré|renombrado|quitamos|quité|quitado|eliminamos|eliminé|eliminado|borramos|borré|borrado|movimos|moví|movido|refactorizamos|refactoricé|refactorizado|implementamos|implementé|implementado|construimos|construí|creamos|creé|creado|hicimos|hice|hecho|hablamos|hablé|hablado|discutimos|decidimos|decidí|decidido|usamos|usé|usado|actualizamos|actualicé|actualizado|reemplazamos|reemplacé|reemplazado|configuramos|configuré|configurado|instalamos|instalé|instalado|probamos|probé|probado|rompimos|rompí|roto|depuramos|depuré|vimos|vi|visto|mencionamos|desplegamos|desplegué|migramos|migré|migrado|convertimos|dividimos|fusionamos|revertimos|trabajamos|trabajé|trabajado|tocamos|toqué|tocado|limpiamos|limpié|encontramos|encontré|encontrado|investigamos|investigué|revisamos|revisé|revisado|tuvimos|tuve|pusimos|puse|puesto|mejoramos|mejoré|mejorado|ajustamos|ajusté|ajustado",
    small: "el|la|los|las|un|una|unos|unas|lo|le|nuestro|nuestra|nuestros|nuestras|mi|mis|ese|esa|eso|este|esta|esto|de|del|en|a|al|con|para|por|y|o|que|se|hemos|he|habíamos|había|ha|han|fue|última|último|vez|ayer|hoy|antes|semana|mes|día|días|hace|pasada|pasado|pasadas|pasados|anteriores|anterior|viejas|antiguas|ya|favor|me|nos|sobre|donde|cuando|nosotros|yo|dentro|otra|aquel|aquella",
    weak: "problema|problemas|error|errores|fallo|fallos|bug|bugs|cosa|código|tema|proyecto|archivo|archivos",
  },
  fr: {
    session: "session|sessions|conversation|conversations|discussion|discussions|chat|chats", which: "quelle|quelles|quel", find: "cherche|cherchez|trouve|trouvez|recherche|retrouve|montre",
    where: "où|quand|comment|dans quel projet", we: "avons-nous|avons nous|a-t-on|a t on|ai-je|ai je|est-ce qu'on a|est-ce que j'ai|est ce qu'on a|est ce que j'ai|on a|on avait|nous avons|j'ai|j'avais|a été|ont été",
    deeds: "corrigé|corrigée|corrigés|réparé|réparée|résolu|résolue|réglé|réglée|changé|changée|changés|modifié|modifiée|modifiés|ajouté|ajoutée|ajoutés|écrit|écrite|renommé|renommée|retiré|retirée|enlevé|enlevée|supprimé|supprimée|effacé|déplacé|déplacée|refactorisé|refactoré|implémenté|implémentée|construit|construite|créé|créée|fait|faite|parlé|discuté|décidé|utilisé|utilisée|mis à jour|mise à jour|remplacé|remplacée|mis en place|mise en place|mis|mise|configuré|configurée|installé|installée|testé|testée|essayé|cassé|cassée|débogué|vu|vue|mentionné|déployé|déployée|migré|migrée|converti|divisé|fusionné|annulé|travaillé|touché|touchée|nettoyé|trouvé|trouvée|enquêté|regardé|revu|eu|amélioré|améliorée|agrandi|ajusté",
    small: "le|la|les|l|un|une|des|du|de|d|notre|nos|mon|ma|mes|ce|cet|cette|ces|ça|cela|dans|en|à|au|aux|sur|avec|pour|par|et|ou|que|qu|qui|se|s|on|nous|je|j|avons|avions|ai|avais|a|t|été|est|dernière|dernier|fois|hier|aujourd'hui|avant|semaine|mois|jour|jours|il|y|passée|passées|passés|anciennes|précédentes|déjà|svp|moi|là|laquelle|lequel|plaît|te",
    weak: "problème|problèmes|erreur|erreurs|bug|bugs|souci|chose|truc|code|sujet|projet|fichier|fichiers",
  },
  it: {
    session: "sessione|sessioni|conversazione|conversazioni|chat", which: "quale|quali|che", find: "cerca|cercami|trova|trovami|mostra|mostrami",
    where: "dove|quando|come|in quale progetto", we: "abbiamo|ho|avevamo|avevo|è stato|è stata|sono stati|sono state|era stato|era stata",
    deeds: "corretto|corretta|sistemato|sistemata|risolto|risolta|aggiustato|aggiustata|cambiato|cambiata|cambiati|modificato|modificata|aggiunto|aggiunta|scritto|scritta|rinominato|rinominata|tolto|tolta|rimosso|rimossa|eliminato|eliminata|cancellato|cancellata|spostato|spostata|rifattorizzato|refattorizzato|implementato|implementata|costruito|costruita|creato|creata|fatto|fatta|parlato|discusso|deciso|usato|usata|aggiornato|aggiornata|sostituito|sostituita|impostato|impostata|configurato|configurata|installato|installata|testato|testata|provato|provata|rotto|rotta|visto|vista|menzionato|distribuito|migrato|migrata|convertito|diviso|unito|annullato|lavorato|toccato|toccata|ripulito|trovato|trovata|indagato|guardato|rivisto|avuto|migliorato|migliorata|ingrandito|messo|messa",
    small: "il|lo|la|i|gli|le|l|un|uno|una|nostro|nostra|nostri|nostre|mio|mia|miei|mie|quel|quella|quello|quei|questo|questa|di|del|dello|della|dei|degli|delle|dell|in|nel|nello|nella|nei|nelle|nell|a|al|alla|allo|ai|con|per|da|su|sul|sulla|e|o|che|si|abbiamo|ho|avevamo|avevo|è|stato|stata|ultima|ultimo|volta|ieri|oggi|prima|settimana|mese|giorno|giorni|fa|scorsa|scorso|passate|passata|vecchie|precedenti|già|favore|mi|ci|dove|noi|io",
    weak: "problema|problemi|errore|errori|bug|cosa|codice|tema|progetto|file",
  },
  nl: {
    session: "sessie|sessies|gesprek|gesprekken|chat|chats", which: "welke|welk", find: "zoek|vind|doorzoek|toon|laat", where: "waar|wanneer|hoe|in welk project", last: true, never: "hoe lang|hoeveel|hoe vaak",
    we: "hebben we|heb ik|hadden we|had ik|we|ik|werd|is|zijn",
    deeds: "gerepareerd|gefixt|opgelost|verholpen|veranderd|gewijzigd|aangepast|toegevoegd|geschreven|hernoemd|verwijderd|weggehaald|verplaatst|gerefactord|herschreven|geïmplementeerd|gebouwd|gemaakt|aangemaakt|gedaan|besproken|overlegd|besloten|gebruikt|bijgewerkt|vervangen|ingesteld|geconfigureerd|geïnstalleerd|getest|geprobeerd|kapotgemaakt|gedebugd|gezien|genoemd|uitgerold|gedeployed|gemigreerd|omgezet|gesplitst|samengevoegd|gemerged|teruggedraaid|gewerkt|aangeraakt|opgeruimd|gevonden|onderzocht|bekeken|gehad|verbeterd|vergroot|verkleind",
    small: "de|het|een|onze|ons|mijn|die|dat|deze|dit|in|op|aan|voor|met|van|naar|om|en|of|er|ze|hem|laatste|laatst|keer|gisteren|vandaag|onlangs|eerder|vorige|week|maand|dag|dagen|weken|geleden|ooit|al|eens|alsjeblieft|mij|me|uit|bij|waar|waarin|toen|we|ik|hebben|heb|hadden|had|oude|nog|precies|is|zijn|werd|wat",
    weak: "probleem|problemen|fout|fouten|bug|bugs|ding|code|onderwerp|project|bestand|bestanden",
  },
  pl: {
    session: "sesja|sesji|sesję|sesje|sesjach|rozmowie|rozmowa|rozmowach|rozmowę|czacie|czatach", which: "której|która|którą|jakiej|który", find: "znajdź|szukaj|poszukaj|wyszukaj|przeszukaj|pokaż",
    where: "gdzie|kiedy|jak|w którym projekcie|w jakim projekcie", never: "jak długo|jak często|jak dużo",
    deeds: "napraw|popraw|rozwiąza|zmieni|zmienia|doda|dodawa|napisa|pisa|przemianowa|usun|usuwa|skasowa|przenie|przenosi|zrefaktoryzowa|refaktoryzowa|zaimplementowa|implementowa|zbudowa|budowa|stworzy|utworzy|tworzy|zrobi|robi|omawia|omówi|rozmawia|zdecydowa|użyt|używ|używa|zaktualizowa|aktualizowa|zastąpi|ustawi|ustawia|skonfigurowa|konfigurowa|zainstalowa|instalowa|testowa|przetestowa|próbowa|zepsu|debugowa|widzie|wspomnie|wdroży|wdraża|zmigrowa|przekonwertowa|podzieli|połączy|scali|cofn|pracowa|ruszy|rusza|sprząta|posprząta|znale|zbada|bada|patrzy|mie|ulepszy|powiększy|zmniejszy",
    ends: "(?:i?l|li|ly|l)(?:smy|i?smy|em|am|i|y|a|o)?|ione|iono|iony|iona|ane|ano|any|ana|te|to|ty|ta",
    small: "w|we|na|do|z|ze|o|od|po|przy|dla|i|a|lub|albo|ten|ta|to|te|tę|tego|tej|tym|tamten|nasz|nasza|nasze|naszą|naszej|mój|moja|moje|moją|mojej|moich|naszych|my|ja|się|go|ją|je|ostatnio|ostatni|ostatnia|raz|razem|wczoraj|dzisiaj|dziś|wcześniej|przedtem|temu|tydzień|tygodniu|tygodnia|miesiąc|miesiącu|dzień|dni|już|kiedyś|proszę|mi|nam|gdzie|kiedy|poprzednich|dawnych|starych|zeszłym|właśnie|było|był|była",
    weak: "problem|problemu|problemem|błąd|błędu|błędem|bug|buga|bugiem|rzecz|kod|kodu|temat|projekt|projektu|plik|pliku",
  },
  "pt-BR": {
    session: "sessão|sessões|conversa|conversas|chat|chats", which: "qual|quais|que", find: "procura|procure|busca|busque|acha|ache|encontra|encontre|mostra|mostre", where: "onde|quando|como|em qual projeto|em que projeto",
    deeds: "consertamos|consertei|consertou|consertado|corrigimos|corrigi|corrigiu|corrigido|arrumamos|arrumei|arrumou|arrumado|resolvemos|resolvi|resolveu|resolvido|mudamos|mudei|mudou|mudado|alteramos|alterei|alterou|alterado|trocamos|troquei|trocou|adicionamos|adicionei|adicionou|adicionado|escrevemos|escrevi|escreveu|escrito|renomeamos|renomeei|renomeou|tiramos|tirei|tirou|removemos|removi|removeu|removido|apagamos|apaguei|apagou|excluímos|movemos|movi|moveu|refatoramos|refatorei|refatorou|implementamos|implementei|implementou|implementado|construímos|construí|criamos|criei|criou|criado|fizemos|fiz|fez|feito|falamos|falei|falou|conversamos|discutimos|decidimos|decidi|decidiu|usamos|usei|usou|usado|atualizamos|atualizei|atualizou|substituímos|configuramos|configurei|configurou|instalamos|instalei|instalou|testamos|testei|testou|tentamos|tentei|quebramos|quebrei|quebrou|depuramos|vimos|vi|visto|mencionamos|publicamos|migramos|migrei|migrou|convertemos|dividimos|juntamos|revertemos|trabalhamos|trabalhei|trabalhou|mexemos|mexi|mexeu|limpamos|limpei|achamos|achei|achou|encontramos|encontrei|investigamos|olhamos|olhei|tivemos|tive|teve|melhoramos|melhorei|melhorou|aumentamos|ajustamos|ajustei|ajustou|colocamos|coloquei|colocou",
    small: "o|a|os|as|um|uma|uns|umas|nosso|nossa|nossos|nossas|meu|minha|meus|minhas|aquele|aquela|aquilo|esse|essa|isso|este|esta|isto|de|do|da|dos|das|em|no|na|nos|nas|ao|à|aos|às|com|para|pra|pro|por|e|ou|que|se|gente|nós|eu|tinha|tínhamos|foi|última|último|vez|ontem|hoje|antes|semana|mês|dia|dias|atrás|passada|passado|passadas|antigas|anteriores|já|favor|me|sobre|onde|mesmo|lá",
    weak: "problema|problemas|erro|erros|bug|bugs|coisa|código|assunto|projeto|arquivo|arquivos",
  },
  ru: {
    session: "сессия|сессии|сессию|сессиях|сессиям|сеанс|сеансе|сеансах|сеансы|разговоре|разговорах|разговор|чате|чатах", which: "какой|какая|какую|каком|каких|какие", find: "найди|найти|ищи|поищи|покажи|искать",
    where: "где|когда|как|в каком проекте", never: "как долго|как часто|как много", we: "мы|я|был|была|было|были",
    deeds: "исправ|чин|почин|реш|поменя|измен|меня|добав|напис|писа|переименова|удал|убра|убира|перене|перемести|рефактор|отрефактор|реализова|построи|собра|созда|сдела|дела|обсужда|обсуди|говори|реша|использова|обнов|замен|настро|настраива|установ|тестирова|протестирова|пробова|попробова|слома|отлажива|отлади|виде|упомина|деплои|задеплои|мигрирова|конверт|раздел|объедин|слива|слил|откати|откатыва|работа|трога|тронул|почисти|чисти|нашл|наше|искал|исследова|смотре|улучши|увеличи|уменьши",
    ends: "\\p{L}{0,3}(?:л|ла|ло|ли|ен|на|но|ны|ан|ана|ано|аны|ено|ены|ена)",
    small: "в|во|на|с|со|к|ко|о|об|от|до|по|при|для|из|и|а|или|это|этот|эта|эту|этой|тот|та|то|ту|наш|наша|нашу|нашей|наше|мой|моя|мою|моей|моих|наших|мы|я|его|её|их|последний|последнем|раз|вчера|сегодня|раньше|ранее|недавно|назад|неделю|неделе|месяц|месяце|день|дня|дней|уже|пожалуйста|мне|нам|где|когда|прошлых|старых|прошлой|прошлом|именно|был|была|было|были|там|про|все|всех",
    weak: "проблема|проблему|проблемы|ошибка|ошибку|ошибки|ошибкой|баг|бага|багом|штука|код|коде|тема|проект|проекта|файл|файла|файлы",
  },
  uk: {
    session: "сесія|сесії|сесію|сесіях|сеанс|сеансі|сеансах|розмові|розмова|розмовах|чаті|чатах", which: "якій|яка|яку|якому|яких", find: "знайди|знайти|шукай|пошукай|покажи|шукати",
    where: "де|коли|як|у якому проєкті|в якому проєкті|в якому проекті|у якому проекті", never: "як довго|як часто|як багато", we: "ми|я|був|була|було|були",
    deeds: "виправ|лагоди|полагоди|ремонтува|виріши|розв'яза|зміни|змінюва|міня|поміня|дода|додава|написа|писа|перейменува|видали|видаля|прибра|перенес|перемісти|рефактори|відрефактори|реалізува|побудува|створи|створюва|зроби|роби|обговори|обговорюва|говори|використа|використовува|онови|оновлюва|заміни|налаштува|встанови|тестува|протестува|пробува|спробува|злама|налагоди|бачи|згадува|деплої|задеплої|мігрува|розділи|об'єдна|злива|злил|відкоти|працюва|чіпа|почисти|чисти|знайшл|знайш|шука|досліди|досліджува|диви|покращи|збільши|зменши",
    ends: "[аеиіоуюяєї]{0,2}(?:л|ла|ло|ли|в|вся|лися|лись|но|на|ні|нии|то|та|ті|тии)",
    small: "в|у|на|з|із|зі|до|о|об|від|по|при|для|і|й|та|а|або|це|цей|ця|цю|цій|той|те|ту|наш|наша|нашу|нашій|наше|мій|моя|мою|моїй|моїх|наших|ми|я|його|її|їх|останній|останньому|раз|разу|вчора|сьогодні|раніше|нещодавно|тому|тиждень|тижні|місяць|місяці|день|дня|днів|вже|ласка|будь|мені|нам|де|коли|минулих|старих|попередніх|минулого|саме|був|була|було|були|там|про|всі|всіх",
    weak: "проблема|проблему|проблеми|помилка|помилку|помилки|баг|бага|код|коді|тема|проєкт|проект|проєкту|файл|файлу|файли",
  },
  id: {
    session: "sesi|sesi-sesi|percakapan|obrolan|chat", which: "mana|yang mana|apa", find: "cari|carikan|temukan|telusuri|tampilkan|tunjukkan",
    where: "di mana|dimana|kapan|bagaimana|gimana|proyek mana|di proyek mana", we: "kita|kami|saya|aku|pernah|sudah",
    deeds: "memperbaiki|perbaiki|benerin|membetulkan|betulkan|menyelesaikan|selesaikan|memecahkan|mengubah|ubah|ganti|mengganti|menambahkan|menambah|tambahkan|tambah|menulis|tulis|menghapus|hapus|memindahkan|pindahkan|refactor|merefaktor|mengimplementasikan|membangun|bangun|membuat|buat|bikin|membahas|bahas|membicarakan|bicarakan|memutuskan|putuskan|memakai|pakai|menggunakan|gunakan|memperbarui|perbarui|update|mengatur|atur|memasang|pasang|menginstal|instal|menguji|uji|mencoba|coba|merusak|rusak|melihat|lihat|menyebut|sebut|men-deploy|deploy|memigrasikan|migrasi|memisahkan|menggabungkan|gabungkan|membatalkan|mengerjakan|kerjakan|menyentuh|membersihkan|menemukan|menyelidiki|memeriksa|periksa|memperbesar|memperkecil|meningkatkan|melakukan|lakukan|diperbaiki|diubah|diganti|ditambahkan|dihapus|dibuat|dibahas",
    small: "di|ke|dari|untuk|dengan|dan|atau|yang|itu|ini|nya|kita|kami|saya|aku|pada|dalam|waktu|lalu|kemarin|hari|minggu|bulan|terakhir|kali|sebelumnya|dulu|tadi|sudah|pernah|tolong|lama|lampau|lah|sih|ya|kah|mana|soal|tentang|semua",
    weak: "masalah|masalahnya|error|bug|bugnya|hal|kode|kodenya|kesalahan|proyek|file|berkas",
  },
  vi: {
    session: "phiên|phiên làm việc|cuộc trò chuyện|cuộc hội thoại|đoạn chat", which: "nào", find: "tìm|tìm kiếm|tìm giúp|kiếm|cho xem", where: "ở đâu|chỗ nào|khi nào|lúc nào|hồi nào|thế nào|dự án nào",
    we: "chúng ta|chúng mình|chúng tôi|bọn mình|mình|tôi|ta|đã|được",
    deeds: "sửa|chữa|khắc phục|giải quyết|xử lý|thay đổi|đổi tên|đổi|thay|thêm|viết|xóa|xoá|bỏ|gỡ|chuyển|di chuyển|tái cấu trúc|refactor|triển khai|xây dựng|tạo|làm|bàn|thảo luận|nói|quyết định|dùng|sử dụng|cập nhật|thay thế|thiết lập|cấu hình|cài đặt|cài|kiểm tra|thử|làm hỏng|gỡ lỗi|thấy|nhắc|nhắc đến|deploy|di trú|tách|gộp|hoàn tác|tìm thấy|xem|phóng to|thu nhỏ|cải thiện|chỉnh|chỉnh sửa",
    small: "cái|các|những|một|của|trong|ở|tại|vào|cho|với|và|hoặc|hay|mà|là|này|đó|kia|ấy|lần|trước|sau|cuối|hôm|qua|nay|tuần|tháng|ngày|rồi|từng|đã|được|bị|chưa|nhỉ|vậy|thế|nhé|giúp|hãy|xin|cũ|chúng|ta|tôi|mình|bọn|nào|đâu|về|hết|tất|cả",
    weak: "lỗi|vấn|đề|bug|việc|mã|chuyện|dự|án|tệp|file",
  },
  ja: {
    session: "セッション|会話|チャット|やり取り|やりとり", which: "どの|どれ|どちらの", find: "検索して|検索|探して|探す|見つけて|さがして|調べて", where: "どこで|どこに|どこ|いつ|どうやって|どのプロジェクトで", last: true,
    deeds: "直したっけ|直しましたか|直しました|直した|修正したっけ|修正しましたか|修正しました|修正した|解決したっけ|解決しましたか|解決しました|解決した|変更したっけ|変更しましたか|変更しました|変更した|変えたっけ|変えましたか|変えました|変えた|追加したっけ|追加しましたか|追加しました|追加した|書いたっけ|書きましたか|書きました|書いた|消したっけ|消しました|消した|削除したっけ|削除しました|削除した|移動しました|移動した|作ったっけ|作りましたか|作りました|作った|作成しました|作成した|実装したっけ|実装しました|実装した|話したっけ|話しましたか|話しました|話した|相談した|決めたっけ|決めました|決めた|使ったっけ|使いました|使った|更新しました|更新した|設定したっけ|設定しました|設定した|インストールした|テストした|試したっけ|試しました|試した|壊した|見たっけ|見ました|見た|やったっけ|やりました|やった|対応したっけ|対応しました|対応した|触ったっけ|触った|調べた|リファクタリングした|デプロイした|大きくした|小さくした|しましたか|しました|したっけ|した",
    small: "過去の|以前の|前の|昔の|この前の|この前|先週の|先週|昨日の|昨日|今日|私たち|我々|僕たち|わたしたち|私|僕|俺|あの|その|この|について|に関する|から|まで|より|ください|下さい|んだっけ|だっけ|ましたか|ですか|でしたか|かな|けど|ね|の|を|が|に|で|は|と|も|へ|や|か",
    weak: "問題|エラー|バグ|こと|件|コード|ファイル|プロジェクト|不具合",
  },
  ko: {
    session: "세션~|대화~|채팅~", which: "어느|어떤|무슨", find: "찾아줘|찾아 줘|찾아|찾아봐|검색해줘|검색해 줘|검색해|검색|보여줘|보여 줘", where: "어디서|어디에서|어디에|어디|언제|어떻게|어느 프로젝트에서", last: true,
    deeds: "고쳤~|고친|수정했~|수정한|해결했~|해결한|바꿨~|바꾼|변경했~|변경한|추가했~|추가한|썼~|쓴|작성했~|작성한|지웠~|지운|삭제했~|삭제한|옮겼~|옮긴|만들었~|만든|구현했~|구현한|이야기했~|얘기했~|논의했~|정했~|결정했~|사용했~|사용한|업데이트했~|업데이트한|교체했~|설정했~|설정한|설치했~|테스트했~|시도했~|해봤~|망가뜨렸~|봤~|본|배포했~|배포한|합쳤~|나눴~|되돌렸~|작업했~|작업한|건드렸~|정리했~|찾았~|조사했~|리팩터링했~|리팩토링했~|키웠~|줄였~|개선했~|했~|한",
    small: "우리|우리가|내가|제가|나|저|그|이|저번|지난|지난번|지난번에|예전|이전|과거|옛날|어제|오늘|지난주|지난주에|지난달|때|좀|거|것|그거|그걸|이거|관련|관련된|에|에서|를|을|혹시|다시",
    weak: "문제|문제를|에러|에러를|오류|오류를|버그|버그를|코드|코드를|파일|파일을|프로젝트|부분|부분을",
  },
  "zh-Hans": {
    session: "会话里|会话中|会话|对话里|对话中|对话|聊天记录|聊天里|聊天", which: "哪一个|哪一次|哪次|哪个|哪些|哪", find: "搜索一下|搜索|搜一下|搜|查找|找一下|找出|找|查一下", where: "在哪里|在哪儿|哪里|哪儿|在哪|什么时候|何时|怎么|如何|哪个项目里|哪个项目", last: false,
    deeds: "修复了|修复过|修复的|修好了|修好的|修好|修过|修的|修了|解决了|解决过|解决的|改过|改了|改的|更改了|修改了|修改过|修改的|添加了|添加的|加了|加的|加上|写了|写的|写过|删除了|删除的|删了|删的|移动了|重构了|重构的|实现了|实现的|创建了|创建的|做了|做的|做过|讨论过|讨论了|讨论的|聊过|聊的|说过|决定了|决定的|用过|用了|用的|更新了|更新的|替换了|设置了|设置的|配置了|配置的|安装了|安装的|测试了|测试过|试过|调试过|看过|见过|提到过|部署了|部署的|迁移了|拆分了|合并了|回滚了|处理了|处理过|处理的|碰过|清理了|放大了|缩小了|优化了|优化的",
    never: "怎么样",
    small: "我们|咱们|我|你|他们|是|在|于|里面|里|中|的时候|的|地|得|了|过|把|被|将|从|到|给|和|与|或者|或|这个|那个|这|那|上一次|上次|上周|上个月|昨天|今天|前天|之前|以前|以往|过去|历史|旧|曾经|已经|请|帮我|一下|来着|呢|吗|吧|啊|呀|关于|有关|所有|第一次|最后一次|最近|最后",
    weak: "问题|错误|报错|缺陷|代码|事情|东西|项目|文件|部分",
  },
  "zh-Hant": {
    session: "工作階段裡|工作階段中|工作階段|會話裡|會話中|會話|對話裡|對話中|對話|聊天記錄|聊天裡|聊天", which: "哪一個|哪一次|哪次|哪個|哪些|哪", find: "搜尋一下|搜尋|搜一下|搜|查找|尋找|找一下|找出|找|查一下", where: "在哪裡|在哪兒|哪裡|哪兒|在哪|什麼時候|何時|怎麼|如何|哪個專案裡|哪個專案", last: false,
    deeds: "修復了|修復過|修復的|修好了|修好的|修好|修過|修的|修了|修正了|修正的|解決了|解決過|解決的|改過|改了|改的|更改了|修改了|修改過|修改的|變更了|新增了|新增的|加入了|加了|加的|加上|寫了|寫的|寫過|刪除了|刪除的|刪了|刪的|移動了|重構了|重構的|實作了|實作的|實現了|建立了|建立的|做了|做的|做過|討論過|討論了|討論的|聊過|聊的|說過|決定了|決定的|用過|用了|用的|更新了|更新的|替換了|設定了|設定的|安裝了|安裝的|測試了|測試過|試過|除錯過|看過|見過|提到過|部署了|部署的|遷移了|拆分了|合併了|還原了|處理了|處理過|處理的|碰過|清理了|放大了|縮小了|優化了|優化的",
    never: "怎麼樣",
    small: "我們|咱們|我|你|他們|是|在|於|裡面|裡|中|的時候|的|地|得|了|過|把|被|將|從|到|給|和|與|或者|或|這個|那個|這|那|上一次|上次|上週|上個月|昨天|今天|前天|之前|以前|以往|過去|歷史|舊|曾經|已經|請|幫我|一下|來著|呢|嗎|吧|啊|呀|關於|有關|所有|第一次|最後一次|最近|最後",
    weak: "問題|錯誤|報錯|缺陷|程式碼|事情|東西|專案|檔案|部分",
  },
};
