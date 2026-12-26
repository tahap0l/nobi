// What people say to the mascot that is no wish and no question for the head: hello, how are you, I'm bored, I
// love you, tell me a joke. By language, for `chat.ts`, which says how the words are read.
//
// A phrase stands for the whole line, with nothing beside it but the words in `beside` ("ya", "so", "today").
// "…" is any one word or more; "~" at the end of a word is any ending: "yorgun~" is yorgun, yorgunum, yorgunuz.
// `feels` are words that say how somebody is wherever they stand in a short line that isn't a question.
//
// A phrase belongs to one of them only, and is no wish of `wish-words.ts` or `own-phrases.json`, but for good
// morning, which gets an answer and the day (tests/chat-words.test.mjs).

import type { Lang } from "../i18n/core";

export const INTENTS = [
  "hi", "bye", "night", "back", "wishes", "how", "doing", "who", "can", "real", "knowme", "knowname",
  "love", "loveme", "miss", "friend", "marry", "praise", "thanks", "enjoy", "sorry", "insult", "laugh",
  "bored", "tired", "late", "hungry", "drink", "ill", "sad", "lonely", "angry", "glad", "busy", "rest", "monday", "friday", "luck",
  "joke", "tell", "play", "coin", "dice", "rps", "number", "sing", "secret", "age", "home", "eat", "fav", "afraid", "sleeps", "boredq",
  "there", "time", "date", "news", "long", "decided", "less", "talkative", "again", "yes", "no", "ok",
] as const;
export type Intent = (typeof INTENTS)[number];

/** Those that a word alone may stand for, in a line that says more. */
export const FEELS = ["bored", "tired", "hungry", "ill", "sad", "lonely", "angry", "glad"] as const;
export type Feel = (typeof FEELS)[number];

export type ChatWords = Record<Intent, string> & {
  /** Said beside any of them, and changes nothing. */
  beside: string;
  /** Says that it isn't so: "I'm not tired". */
  not: string;
  /** Says that it is about themselves, where the words of `feels` don't: "a happy ending" is nobody's mood. Empty: they do. */
  mine: string;
  feels: Record<Feel, string>;
  /** What is said to "and you?". */
  good: string;
  okay: string;
  bad: string;
  /** Somebody who doesn't want to live, or wants to hurt themselves: wherever it stands, in a line of any length. `alone`: only as the whole line. */
  crisis: string;
  crisisAlone: string;
  /** What sounds like it and isn't: "bu hata beni öldürecek". */
  figure: string;
};

export const CHAT_WORDS: Partial<Record<Lang, ChatWords>> = {
  tr: {
    hi: "selam|selamlar|merhaba|merhabalar|slm|mrb|selamün aleyküm|selamun aleyküm|sa|as|aleyküm selam|hey|heyy|hop|günaydın|günaydınlar|gunaydin|tünaydın|iyi günler|iyi akşamlar|iyi sabahlar|naber selam|alo|hello|hi",
    bye: "görüşürüz|görüşmek üzere|sonra görüşürüz|yarın görüşürüz|hoşça kal|hoşçakal|güle güle|bay bay|bye|baybay|ben kaçtım|ben kaçar|kaçtım|ben çıkıyorum|çıkıyorum|ben gidiyorum|gidiyorum|ben gittim|kendine iyi bak|kendine dikkat et|eyvallah ben kaçtım|allaha ısmarladık|bugünlük bu kadar|yarın devam ederiz",
    night: "iyi geceler|iyi uykular|tatlı rüyalar|iyi geceler tatlı rüyalar|ben yatıyorum|yatıyorum|yatmaya gidiyorum|uyumaya gidiyorum|ben uyuyorum|uyuyacağım|ben yatayım|allah rahatlık versin|hadi iyi geceler",
    back: "geldim|ben geldim|geri geldim|döndüm|ben döndüm|geri döndüm|buradayım|geldim işte|yine ben|gene ben|hâlâ buradayım|hala buradayım",
    wishes: "mutlu yıllar|iyi yıllar|yeni yılın kutlu olsun|yeni yılınız kutlu olsun|mutlu seneler|iyi seneler|iyi bayramlar|bayramın kutlu olsun|bayramınız kutlu olsun|bayramın mübarek olsun|hayırlı bayramlar|hayırlı cumalar|iyi hafta sonları|iyi hafta sonu|iyi haftalar|iyi pazarlar|iyi tatiller|doğum günün kutlu olsun|iyi ki doğdun|nice yıllara|hayırlı ramazanlar|hayırlı kandiller|iyi kandiller|iyi ki varsın mutlu yıllar",
    how: "nasılsın|nasılsınız|nasıl gidiyor|nasıl gidiyo|nasılsın bugün|nasıl hissediyorsun|kendini nasıl hissediyorsun|iyi misin|iyimisin|keyifler nasıl|keyfin nasıl|keyfin yerinde mi|naber|nabersin|ne haber|n'aber|nbr|ne var ne yok|nasıl geçti günün|günün nasıl geçti|günün nasıl geçiyor|günün nasıldı|yorgun musun|mutlu musun|üzgün müsün|uykun var mı|ne alemdesin|hayat nasıl|işler nasıl|sen nasılsın|ya sen|sen",
    doing: "ne yapıyorsun|napıyorsun|naptın|napıyosun|ne yapıyosun|n'apıyorsun|ne yaptın|ne yapıyordun|neyle meşgulsün|ne ile meşgulsün|ne işler çeviriyorsun|neler yapıyorsun|ne yapıyorsun orada|ne yapıyordun az önce|az önce ne yaptın|demin ne yaptın|o neydi|o neydi öyle|ne yapıyorsun öyle|bugün ne yaptın|neden öyle yaptın|napiyon|napıyon",
    who: "sen kimsin|kimsin|kimsin sen|adın ne|senin adın ne|ismin ne|sen nesin|nesin sen|nesin|kendini tanıt|bana kendini anlat|kendinden bahset|kendini anlat|biraz kendinden bahset|tanışalım|tanışalım mı|nobi kim|nobi nedir|nobi ne|sen necisin",
    can: "ne yapabilirsin|neler yapabilirsin|neler yapabiliyorsun|ne yapabiliyorsun|ne işe yararsın|ne işe yarıyorsun|ne işe yarar|özelliklerin ne|özelliklerin neler|neler biliyorsun|ne biliyorsun|bana nasıl yardım edebilirsin|nasıl yardımcı olabilirsin|yardım|yardım et|marifetlerin ne|başka ne yapabilirsin|sana ne sorabilirim|ne sorabilirim|seninle ne yapabilirim",
    real: "gerçek misin|sen gerçek misin|insan mısın|robot musun|yapay zeka mısın|yapay zekâ mısın|canlı mısın|sen canlı mısın|sen insan mısın|sen robot musun|sen yapay zeka mısın|bot musun|program mısın|seni kim yaptı|seni kim yarattı|kim yaptı seni|duyguların var mı|hislerin var mı|düşünebiliyor musun|beni anlıyor musun|anlıyor musun|chatgpt misin|bilincin var mı",
    knowme: "beni tanıyor musun|beni hatırlıyor musun|beni hatırladın mı|hakkımda ne biliyorsun|benim hakkımda ne biliyorsun|ben kimim|beni dinliyor musun|beni izliyor musun|beni görüyor musun|beni kaydediyor musun|beni gözetliyor musun|konuştuklarımızı hatırlıyor musun|ne hatırlıyorsun|neler hatırlıyorsun",
    knowname: "adımı biliyor musun|adım ne|benim adım ne|ismim ne|benim ismim ne|adımı hatırlıyor musun|adımı söyle|ismimi biliyor musun",
    love: "seni seviyorum|seni çok seviyorum|seviyorum seni|seviyom seni|çok seviyorum seni|seni sevdim|sevdim seni|sana bayılıyorum|sana bayıldım|iyi ki varsın|canımsın|bir tanesin|sen bir tanesin|aşkım|sana sarılmak istiyorum|sarıl bana|gel sarılayım|öpüyorum|öptüm|kalbimsin|en sevdiğim sensin",
    loveme: "beni seviyor musun|sen beni seviyor musun|beni sevmiyor musun|beni ne kadar seviyorsun|sen de beni seviyor musun|bana kızgın mısın|bana küs müsün|küstün mü|bana küstün mü|kızdın mı|bana kızdın mı|alındın mı",
    miss: "seni özledim|özledim seni|çok özledim seni|beni özledin mi|özledin mi beni|özledin mi|beni özlüyor musun|özlemişim seni|seni özlemişim",
    friend: "arkadaş olalım mı|arkadaşım mısın|arkadaşım olur musun|benim arkadaşım mısın|dostum musun|arkadaş mıyız|biz arkadaş mıyız|arkadaşım ol|dost olalım|arkadaş olalım|en iyi arkadaşım sensin",
    marry: "benimle evlenir misin|evlenelim mi|evlen benimle|sevgilin var mı|sevgilim olur musun|benimle çıkar mısın|evli misin|çocuğun var mı",
    praise: "aferin|aferin sana|bravo|bravo sana|helal|helal olsun|helal sana|harikasın|sen harikasın|süpersin|süper|mükemmelsin|müthişsin|çok iyisin|çok tatlısın|tatlısın|ne tatlısın|çok şirinsin|şirinsin|çok güzelsin|güzelsin|ne güzelsin|yakışıklısın|çok yakışıklısın|çok zekisin|zekisin|akıllısın|çok akıllısın|komiksin|çok komiksin|iyi iş|güzel iş|adamsın|kralsın|efsanesin|çok başarılısın|sen en iyisisin|en iyisi sensin|çok iyiydi|çok güzeldi|yaman çıktın|maşallah",
    thanks: "teşekkürler|teşekkür ederim|teşekkür ederiz|çok teşekkürler|çok teşekkür ederim|sağ ol|sağol|sağ olasın|çok sağ ol|sağ olun|tşk|tşkler|tsk|teşekkür|eyvallah|eyw|eyv|minnettarım|mersi|allah razı olsun|thanks|thank you",
    enjoy: "eline sağlık|ellerine sağlık|emeğine sağlık|ağzına sağlık|kolay gelsin|afiyet olsun|sıhhatler olsun|geçmiş olsun|hayırlı işler|bol kazançlar",
    sorry: "özür dilerim|çok özür dilerim|özür|pardon|kusura bakma|affedersin|affet beni|affet|beni affet|üzgünüm sana|kırdım mı seni|hatalıydım|haksızlık ettim|barışalım|barışalım mı|sorry|kusura bakma ya|istemeden oldu",
    insult: "salak|salaksın|salak mısın|aptal|aptalsın|aptal mısın|gerizekalı|geri zekalı|mal|malsın|mal mısın|gıcıksın|çirkinsin|çok çirkinsin|kötüsün|çok kötüsün|beceriksiz|beceriksizsin|işe yaramaz|işe yaramazsın|işe yaramıyorsun|bir işe yaramıyorsun|hiçbir işe yaramıyorsun|senden nefret ediyorum|nefret ediyorum senden|seni sevmiyorum|sevmiyorum seni|sıkıcısın|çok sıkıcısın|saçmalama|saçmalıyorsun|saçma|berbatsın|korkunçsun|defol|siktir|siktir git|amk|aq|orospu çocuğu|piç|şerefsiz|hıyar|dangalak|ahmak|budala|sus lan|çok boşsun|boşsun|kes sesini|seni sileceğim|seni kaldıracağım|kötü köpek|kötü kedi",
    laugh: "komikti|çok komikti|komikmiş|çok komik|güldüm|çok güldüm|güldürdün beni|güldürdün|koptum|öldüm gülmekten|gülmekten öldüm|gülmekten ölüyorum|yarıldım|çok iyi ya|bu iyiydi|iyiymiş",
    bored: "sıkıldım|canım sıkıldı|canım sıkılıyor|çok sıkıldım|sıkılıyorum|sıkıldım ya|can sıkıntısı|yapacak bir şey yok|yapacak bir şey bulamıyorum|ne yapsam|ne yapsam bilmiyorum|ne yapayım|napsam|bir şey yapalım|eğlendir beni|beni eğlendir|bir şeyler yap|bir şey yap|hadi bir şey yap",
    tired: "yoruldum|yorgunum|çok yorgunum|bittim|bittim ben|pilim bitti|tükendim|bitkinim|bitkin haldeyim|perişanım|canım çıktı|gözlerim kapanıyor|uykum var|uykum geldi|çok uykum var|başım döndü çalışmaktan|kafam durdu|beynim yandı|beynim durdu|beynim almıyor|yoğundu bugün|enerjim kalmadı|enerjim yok|pestilim çıktı|ayakta uyuyorum|yorucu bir gündü|yorucuydu",
    late: "uyuyamıyorum|uyku tutmadı|uykum kaçtı|uyku tutmuyor|geç oldu|çok geç oldu|saat geç oldu|hâlâ uyanığım|hala uyanığım|gözüme uyku girmiyor|sabahladım|sabahlıyorum",
    hungry: "acıktım|açım|çok açım|çok acıktım|karnım aç|karnım acıktı|kurt gibi açım|açlıktan ölüyorum|ne yesem|bugün ne yesem|yemek yiyeceğim|yemeğe gidiyorum|yemek yiyorum|yemeğe çıkıyorum|canım tatlı çekti|canım bir şey çekiyor",
    drink: "kahve içiyorum|çay içiyorum|kahve içeceğim|çay içeceğim|kahve alıp geliyorum|çay koydum|kahve yaptım|çay demledim|bir kahve|bir çay|çay içelim|kahve içelim|çay içer misin|kahve içer misin|çay ister misin|kahve ister misin|kahve molası|çay molası|kahve lazım|kahveye ihtiyacım var|su içtim|canım çay çekti|canım kahve çekti",
    ill: "hastayım|çok hastayım|hasta oldum|başım ağrıyor|başım çatlıyor|karnım ağrıyor|midem bulanıyor|boğazım ağrıyor|ateşim var|grip oldum|üşüttüm|nezle oldum|sırtım ağrıyor|belim ağrıyor|gözlerim ağrıyor|dişim ağrıyor|her yerim ağrıyor|kendimi hasta hissediyorum",
    sad: "üzgünüm|çok üzgünüm|kötüyüm|çok kötüyüm|iyi değilim|hiç iyi değilim|pek iyi değilim|moralim bozuk|moralim çok bozuk|moralim sıfır|canım sıkkın|canım çok sıkkın|keyfim yok|keyfim kaçtı|keyifsizim|mutsuzum|çok mutsuzum|ağlıyorum|ağladım|ağlamak istiyorum|kötü hissediyorum|kendimi kötü hissediyorum|kötü bir gün|kötü bir gündü|bugün kötüydü|çok kötü geçti|kötü geçti|berbat bir gündü|berbat geçti|içim sıkılıyor|içim daraldı|içim acıyor|bunaldım|çok bunaldım|dertliyim|kalbim kırık|kalbim kırıldı|depresyondayım|umutsuzum|hiçbir şey yolunda gitmiyor|her şey üst üste geliyor|hayal kırıklığına uğradım|başaramadım|başarısız oldum|dayanamıyorum|artık dayanamıyorum|kaygılıyım|endişeliyim|korkuyorum|çok korkuyorum|panik oldum|stresliyim|çok stresliyim|stres oldum|gerginim|çok gerginim|ayrıldık|sevgilimden ayrıldım|işten çıkarıldım|kovuldum|beni kimse sevmiyor|kimse beni sevmiyor|kimse beni anlamıyor",
    lonely: "yalnızım|çok yalnızım|yalnız hissediyorum|kendimi yalnız hissediyorum|kendimi çok yalnız hissediyorum|kimsem yok|konuşacak kimsem yok|konuşacak kimse yok|yalnız kaldım|tek başımayım",
    angry: "sinirliyim|çok sinirliyim|sinirlendim|çok sinirlendim|sinir oldum|kızgınım|çok kızgınım|öfkeliyim|delirdim|deliriyorum|delireceğim|çıldıracağım|çıldırıyorum|kafayı yiyeceğim|kafayı yedim|bıktım|bıktım artık|usandım|of|off|offf|uff|öf|öff|of ya|of be|yeter|yeter artık|yeter ya|illallah|sinirim bozuldu|sinirlerim bozuldu|lanet olsun|kahretsin|hay aksi|nefret ediyorum bu işten|çalışmıyor işte|yine bozuldu|yine olmadı|olmuyor|olmuyor işte|olmadı|yapamıyorum",
    glad: "oldu|oldu işte|başardım|başardık|bitti|sonunda bitti|sonunda|bitirdim|hepsi bitti|yaptım|yaptık|çalıştı|çalışıyor|işe yaradı|hallettim|hallettik|çözdüm|kazandım|kazandık|mutluyum|çok mutluyum|sevindim|çok sevindim|harika bir gün|harika bir gündü|bugün harikayım|keyfim yerinde|yaşasın|oley|oleyy|yes be|işe alındım|terfi aldım|sınavı geçtim|sınavdan geçtim|mezun oldum|yayınladık|yayına çıktı|ne güzel bir gün|heyecanlıyım|çok heyecanlıyım|sabırsızlanıyorum|harika|muhteşem|mükemmel",
    busy: "çalışıyorum|çalışmam lazım|işe dönüyorum|iş başına|işe başlıyorum|başlıyoruz|hadi başlayalım|başlayalım|işim var|çok işim var|meşgulüm|yoğunum|çok yoğunum|kod yazıyorum|ders çalışıyorum|toplantım var|toplantıdayım|toplantıya giriyorum|bugün çok iş var|devam|devam ediyoruz|hadi çalışalım|sınavım var|yarın sınavım var",
    rest: "ara veriyorum|mola|mola veriyorum|biraz dinleneceğim|dinleniyorum|biraz ara|mola zamanı|biraz hava alacağım|yürüyüşe çıkıyorum|dışarı çıkıyorum|oyun oynuyorum|film izliyorum|dizi izliyorum|müzik dinliyorum",
    monday: "bugün pazartesi|yine pazartesi|pazartesi sendromu|pazartesilerden nefret ediyorum|pazartesiden nefret ediyorum",
    friday: "bugün cuma|sonunda cuma|hafta sonu geldi|yaşasın cuma|hafta sonu|tatil başladı|yarın tatil",
    luck: "şans dile|bana şans dile|şansım açık olsun|dua et|bana dua et|moral ver|bana moral ver|motive et|beni motive et|motivasyon ver|bana güzel bir şey söyle|güzel bir şey söyle|beni güldür|bana bir söz söyle|cesaret ver|iyi şanslar",
    joke: "şaka yap|bana şaka yap|bir şaka yap|bana bir şaka yap|şaka anlat|bana şaka anlat|fıkra anlat|bir fıkra anlat|bana fıkra anlat|bana bir fıkra anlat|espri yap|bir espri yap|güldür beni|komik bir şey söyle|komik bir şey anlat|hadi güldür",
    tell: "bir şey anlat|bana bir şey anlat|bir şeyler anlat|bana bir şeyler anlat|hikaye anlat|bana hikaye anlat|bir hikaye anlat|bana bir hikaye anlat|masal anlat|bana masal anlat|ilginç bir şey söyle|ilginç bir şey anlat|bana ilginç bir şey anlat|bana bir şey öğret|bir bilgi ver|ilginç bir bilgi|konuş benimle|benimle konuş|konuşalım|konuşalım mı|sohbet edelim|sohbet edelim mi|hadi konuşalım|laflayalım|muhabbet edelim|bir şey söyle|bir şeyler söyle|konuşsana|anlat|anlatsana|ne düşünüyorsun",
    play: "oyun oynayalım|oyun oynayalım mı|oynayalım mı|hadi oynayalım|oyun|bir oyun oynayalım|benimle oyna|benimle oynar mısın|oyun oynamak istiyorum|oyun oyna",
    coin: "yazı tura|yazı tura at|yazı tura atalım|yazı mı tura mı|para at|yazı tura atar mısın",
    dice: "zar at|zar atalım|bir zar at|zar",
    rps: "taş kâğıt makas|taş kağıt makas|taş kağıt makas oynayalım",
    number: "sayı tut|sayı tahmin|sayı tahmin oyunu|bir sayı tut|aklından bir sayı tut|sayı bulmaca",
    sing: "şarkı söyle|bana şarkı söyle|bir şarkı söyle|bana bir şarkı söyle|ninni söyle|şarkı söyler misin",
    secret: "bir sır ver|bana bir sır ver|sırrını söyle|bir sır söyle|sır tutar mısın|sırrın var mı|sırrın ne",
    age: "kaç yaşındasın|yaşın kaç|sen kaç yaşındasın|doğum günün ne zaman|ne zaman doğdun",
    home: "nerelisin|nerede yaşıyorsun|evin nerede|sen nerelisin|nerede oturuyorsun|nereden geldin|memleket nere|hemşerim memleket nere",
    eat: "ne yersin|aç mısın|acıktın mı|ne yedin|yemek yedin mi|ne içersin|en sevdiğin yemek ne|ne yemeyi seversin|karnın aç mı",
    fav: "en sevdiğin renk ne|en sevdiğin şarkı ne|en sevdiğin film ne|en sevdiğin şey ne|neyi seversin|nelerden hoşlanırsın|ne seversin|en sevdiğin renk|hobilerin ne|hobilerin neler|hobin var mı|hangi takımlısın|hangi takımı tutuyorsun|ne dinlersin",
    afraid: "neden korkarsın|korkar mısın|bir şeyden korkar mısın|korktun mu|en büyük korkun ne|nelerden korkarsın",
    sleeps: "uyur musun|uyuyor musun|uyuyor muydun|uyudun mu|rüya görür müsün|rüya görüyor musun|ne zaman uyuyorsun|hiç uyumaz mısın|uyandın mı|uyan|uyansana|kalk",
    boredq: "sıkılıyor musun|sıkılmıyor musun|canın sıkılıyor mu|sıkıldın mı|yalnız mısın|yalnız hissediyor musun|yalnızlık çekiyor musun|bütün gün ne yapıyorsun|burada sıkılmıyor musun",
    there: "orada mısın|orda mısın|burada mısın|kimse var mı|var mısın|beni duyuyor musun|duyuyor musun|ses ver|hâlâ orada mısın|hala orada mısın",
    time: "saat kaç|saat kaç oldu|saati söyle|saat",
    date: "bugün günlerden ne|bugün ayın kaçı|ayın kaçı|günlerden ne|bugünün tarihi ne|tarih ne|bugünün tarihi|hangi gündeyiz|hangi aydayız",
    news: "ben yokken ne oldu|ben yokken neler oldu|neler oldu|ne oldu|neler oluyor|ne oluyor|durum ne|durum nedir|durumlar nasıl|son durum ne|son durum|ajanlar ne yapıyor|ajanlar ne durumda|claude ne yapıyor|ne durumdayız|haberler ne|ne var orada|işler ne durumda|ajanlar çalışıyor mu|biten var mı",
    long: "ne kadardır çalışıyoruz|ne kadardır çalışıyorum|kaç saattir çalışıyorum|kaç saattir çalışıyoruz|ne zamandır çalışıyoruz|ne kadar oldu|kaç saat oldu|ajanlar ne kadardır çalışıyor",
    decided: "bugün ne yaptık|bugün neler yaptık|bugün kaç izin verdim|bugün ne kadar iş yaptık|bugün kaç istek geldi|bugün neye izin verdim",
    less: "az konuş|daha az konuş|çok konuşuyorsun|çok konuşma|biraz az konuş|fazla konuşma|çok konuşma lütfen|kendi kendine konuşma|beni yalnız bırak|yalnız bırak beni|beni rahat bırak|rahat bırak beni|git başımdan",
    talkative: "daha çok konuş|çok konuş|biraz daha konuş|neden konuşmuyorsun|niye konuşmuyorsun|neden susuyorsun|neden sessizsin|çok sessizsin|sessizsin|hiç konuşmuyorsun",
    again: "bir daha|bir tane daha|başka|başka bir tane|başka var mı|tekrar|bi daha|bi tane daha|yine|devam et anlat|biraz daha|daha|yeniden",
    yes: "evet|he|hee|aynen|aynen öyle|tabii|tabi|tabii ki|olur|olur tabii|elbette|kesinlikle|hadi|hadi bakalım|isterim|yap|evet lütfen|evt|yes|haklısın|doğru|çok doğru",
    no: "hayır|yok|yoo|yo|hayır teşekkürler|istemem|istemiyorum|gerek yok|boş ver|boşver|kalsın|şimdi değil|sonra|hyr|olmaz|vazgeçtim|anlatmak istemiyorum|konuşmak istemiyorum|yok bir şey|bir şey yok|hiç",
    ok: "tamam|tamamdır|peki|ok|okey|oke|anladım|anlaşıldı|iyi|hmm|hm|hımm|tm|tmm|pekala|oldu o zaman|öyle olsun|öyle mi|cidden mi|ciddi misin|vay|vay be|vay canına|oha|yok artık|ilginç|hadi ya|sahi mi|gerçekten mi",
    beside: "çok|bugün|biraz|az|ya|yaa|be|bee|ben|sen|bu|bu|gün|şu|o|kadar|an|anda|şimdi|gerçekten|artık|resmen|valla|vallahi|billahi|cidden|hala|yine|gene|iyice|baya|bayağı|aşırı|fazla|abi|abicim|kanka|kankam|kanki|hocam|reis|usta|moruk|oğlum|kızım|nobi|canım|canımsın|dostum|arkadaşım|tatlım|güzelim|küçüğüm|minik|bebeğim|peki|ee|eee|e|hey|ey|aa|aaa|ah|oh|selam|merhaba|aralar|galiba|sanırım|işte|yav|yahu|lan|ulan|ki|da|de|hadi|haydi|lütfen|hiç|sadece|aslında|akşam|gece|sabah|akşamüstü|öyle|böyle|günlerdir|sabahtan|beri|epey|tam|her|zaman|herkese|sana|seni|için|yani|hani|demek|acaba|bakalım|inan|nolur|hele|bayılırım|:|mı",
    not: "değil~|değilim|değildi|yok|hiç|sanma|olmasın",
    mine: "",
    feels: {
      bored: "sıkıldım|sıkılıyorum|sıkıntıdan",
      tired: "yoruldum|yorgun|yorgunum|yorgunluktan|yordu|yoruyor|bitkin~|tükendim|uykum|uykusuz~",
      hungry: "acıktım|açım",
      ill: "hastayım|hastalandım|ağrıyor|grip~|ateşim|migren~|üşüttüm",
      sad: "üzgün|üzgünüm|üzüldüm|üzülüyorum|üzücü|mutsuz~|kötüyüm|moralim|moralimi|ağladım|ağlıyorum|bunaldım|keyfim|keyifsiz~|stresli~|kaygılı~|endişeli~|korkuyorum|ayrıldım|ayrıldık|kaybettim|berbat|kovuldum|vefat|öldü|cenaze~",
      lonely: "yalnızım|yalnız",
      angry: "sinirlendim|sinirliyim|sinir|kızgınım|kızdım|bıktım|usandım|deliriyorum|delirdim|çıldıracağım|nefret",
      glad: "mutluyum|sevindim|sevinçliyim|başardım|başardık|kazandım|kazandık|mezun|terfi|heyecanlıyım|kutluyoruz|çözdüm|bitirdim|hallettim",
    },
    good: "iyi|iyiyim|çok iyiyim|iyidir|iyi ya|iyi valla|iyi be|iyilik|iyilik sağlık|süper|süperim|harika|harikayım|bomba gibiyim|bomba|mükemmel|keyfim yerinde|mutluyum|gayet iyi|gayet iyiyim|ben de iyiyim|bende iyiyim|iyi sağ ol|iyiyim sağ ol|iyiyim teşekkürler|iyi gidiyor|güzel|güzel geçti|iyi geçti|fıstık gibi|şükür|çok şükür|iyiyim uğraşıyorum",
    okay: "fena değil|fena değilim|idare eder|idare ediyorum|eh|eh işte|şöyle böyle|öyle böyle|normal|aynı|her zamanki gibi|orta|uğraşıyorum|uğraşıyoruz|yuvarlanıp gidiyoruz|sürünüyoruz|ne olsun|ne iyi ne kötü|bilmem|bilmiyorum|iş güç|koşturuyoruz|koşturmaca",
    bad: "kötü|kötüyüm|iyi değil|iyi değilim|pek iyi değil|pek iyi değilim|berbat|rezalet|yorgun|yorgunum|çok yorgunum|bitkin|bitik|uykusuz|sıkkın|sıkıldım|hasta|hastayım|stresli|gergin|üzgün|üzgünüm|kötü geçti|sorma|hiç sorma",
    crisis: "intihar et~|intihar edeceğim|intihar etmek|intihar etmeyi|intiharı düşün~|kendimi öldür~|kendimi asmak|kendimi asacağım|kendime zarar|kendimi kes~|ölmek istiyorum|ölmek isterdim|ölsem|ölsem de kurtulsam|keşke ölsem|yaşamak istemiyorum|yaşamak istemiyom|hayatıma son|canıma kıy~|canıma kıymak|yaşamanın anlamı yok|yaşamamın anlamı yok|bensiz daha iyi olur~|ben olmasam daha iyi|bileklerimi kes~|kendimi yok etmek|uyuyup uyanmamak|bir daha uyanmamak|bir daha uyanmak istemiyorum|artık yaşamak",
    crisisAlone: "intihar|ölüm|ölmek",
    figure: "gülmekten|açlıktan|sıcaktan|soğuktan|yorgunluktan|sıkıntıdan|meraktan|uykusuzluktan|utançtan|karakter~|oyunda|oyundaki|filmde|kitapta|romanda|dizide",
  },
  en: {
    hi: "hi|hello|hey|hiya|heya|yo|hi there|hello there|hey there|howdy|good morning|morning|good afternoon|good evening|evening|good day|greetings|sup nobi|ahoy|hallo",
    bye: "bye|goodbye|good bye|bye bye|see you|see ya|see you later|see you tomorrow|see you soon|later|laters|cya|ttyl|talk to you later|take care|i'm off|im off|i'm heading out|i'm leaving|i have to go|i've got to go|gotta go|gtg|that's it for today|that's all for today|i'm out|farewell|have a good one|have a nice day",
    night: "good night|goodnight|night|night night|nighty night|sweet dreams|sleep well|sleep tight|i'm going to bed|going to bed|off to bed|i'm going to sleep|time for bed|gn",
    back: "i'm back|im back|back|back again|i'm here|im here|i'm home|here i am|me again|it's me|still here|i'm still here|i have returned|hi i'm back",
    wishes: "happy new year|merry christmas|happy christmas|happy holidays|happy birthday|happy birthday to you|happy easter|happy halloween|happy eid|eid mubarak|happy hanukkah|happy diwali|happy friday|have a good weekend|have a nice weekend|happy weekend|season's greetings|happy anniversary|happy valentine's day|happy thanksgiving",
    how: "how are you|how are you doing|how are you today|how r u|how are u|how's it going|hows it going|how is it going|how do you do|how do you feel|how are you feeling|how have you been|how was your day|how's your day|how is your day|how's your day going|how's life|how are things with you|are you ok|are you okay|you ok|you okay|you alright|what's up|whats up|wassup|sup|what's new|are you tired|are you happy|are you sad|are you sleepy|and you|what about you|how about you|you",
    doing: "what are you doing|what're you doing|whatcha doing|whatcha doin|what are you up to|what were you doing|what did you do|what did you just do|what was that|what have you been up to|what have you been doing|what are you doing there|what did you do today|why did you do that|wyd|busy",
    who: "who are you|what are you|what's your name|whats your name|what is your name|your name|introduce yourself|tell me about yourself|what do they call you|what should i call you|who is nobi|what is nobi|nice to meet you|let me introduce myself",
    can: "what can you do|what do you do|what else can you do|what are you good for|what are your features|what are your skills|how can you help|how can you help me|how do you help|help|help me|can you help me|what can i ask you|what can i ask|what can i do with you|what do you know|show me what you can do|what are you for|what's your job|what is your job",
    real: "are you real|are you human|are you a human|are you a robot|are you a bot|are you an ai|are you ai|are you alive|are you a person|are you chatgpt|are you claude|who made you|who created you|who built you|do you have feelings|do you feel|can you think|do you think|do you understand me|are you conscious|are you sentient|are you a program|do you have a soul",
    knowme: "do you know me|do you remember me|what do you know about me|who am i|do you listen to me|are you listening to me|are you watching me|do you watch me|can you see me|are you recording me|are you spying on me|do you remember what we talked about|what do you remember|do you remember",
    knowname: "do you know my name|what's my name|whats my name|what is my name|say my name|do you remember my name",
    love: "i love you|love you|luv u|i love you so much|love you so much|i like you|i really like you|i adore you|you're the best thing here|i'm glad you're here|hugs|hug|hug me|give me a hug|can i have a hug|i want to hug you|ilysm|ily|you're my favourite|you're my favorite|you make me happy",
    loveme: "do you love me|do you like me|do you hate me|don't you love me|are you mad at me|are you angry with me|are you angry at me|are you upset with me|are you mad|are you angry|did i hurt you|do you love me too|did i upset you",
    miss: "i missed you|i miss you|missed you|did you miss me|do you miss me|have you missed me|miss me",
    friend: "are we friends|are you my friend|be my friend|will you be my friend|can we be friends|let's be friends|do you want to be friends|you're my friend|you are my friend|you're my best friend|do you have friends",
    marry: "marry me|will you marry me|be my girlfriend|be my boyfriend|do you have a girlfriend|do you have a boyfriend|are you single|are you married|go out with me|do you have kids",
    praise: "good job|great job|nice job|well done|good boy|good girl|good bot|you're great|you are great|you're awesome|you are awesome|you're amazing|you are amazing|you're the best|you are the best|you're cute|you are cute|so cute|cute|you're adorable|you're beautiful|you're pretty|you're handsome|you're smart|you're clever|you're funny|you're so funny|nice work|bravo|you rock|you're a star|you're sweet|you're lovely|you look good|you look great|nice one|impressive|good work|clever",
    thanks: "thanks|thank you|thank you so much|thanks a lot|thanks so much|many thanks|thx|ty|tysm|cheers|much appreciated|i appreciate it|thank you very much|thanks nobi",
    enjoy: "keep up the good work|enjoy|bon appetit|enjoy your meal|get well soon|bless you|good luck to you|have fun|don't work too hard|carry on like that",
    sorry: "sorry|i'm sorry|im sorry|i am sorry|so sorry|i'm so sorry|my bad|oops|oops sorry|whoops|my mistake|forgive me|please forgive me|i apologize|i apologise|apologies|pardon|pardon me|i didn't mean to|i didn't mean it",
    insult: "stupid|you're stupid|you are stupid|are you stupid|idiot|you idiot|you're an idiot|dumb|you're dumb|you suck|this sucks you suck|useless|you're useless|you are useless|you're ugly|you are ugly|ugly|you're annoying|annoying|i hate you|hate you|you're boring|you are boring|you're bad|you're terrible|you're the worst|shut up|shut it|stfu|fuck you|fuck off|piss off|go to hell|bitch|asshole|you're a joke|loser|you're not funny|not funny|bad dog|bad cat|bad bot|i don't like you|i'm going to delete you|i'm going to uninstall you|you're lame|lame|you're creepy|you're scary",
    laugh: "that's funny|that was funny|funny|very funny|so funny|hilarious|that's hilarious|good one|you made me laugh|i'm laughing|i'm dying laughing|i laughed|that's a good one",
    bored: "i'm bored|im bored|i am bored|bored|so bored|i'm so bored|i'm really bored|there's nothing to do|nothing to do|entertain me|amuse me|do something|do something fun|what should i do|what shall i do|i don't know what to do|i have nothing to do|boring",
    tired: "i'm tired|im tired|i am tired|tired|so tired|i'm so tired|i'm really tired|exhausted|i'm exhausted|i'm knackered|knackered|worn out|i'm worn out|i'm beat|i'm done in|i'm wiped|i'm sleepy|sleepy|i need sleep|i need a nap|i need a break|my brain is fried|my brain hurts|my head is spinning|i'm burnt out|i'm burned out|long day|it was a long day|what a day|i'm drained|running on empty|i can't keep my eyes open",
    late: "i can't sleep|can't sleep|cant sleep|i cannot sleep|i couldn't sleep|it's late|its late|it's so late|it's getting late|i'm still awake|still awake|i'm still up|i should be in bed|i should sleep|insomnia|i pulled an all nighter",
    hungry: "i'm hungry|im hungry|i am hungry|hungry|so hungry|i'm so hungry|i'm starving|starving|what should i eat|what shall i eat|i'm eating|i'm having lunch|i'm having dinner|lunch time|lunchtime|dinner time|time for lunch|going to lunch|off to lunch|i want chocolate|i need a snack",
    drink: "i need coffee|i need a coffee|i need tea|coffee|tea|coffee time|tea time|coffee break|i'm having a coffee|i'm having coffee|i'm having tea|i'm having a tea|i'm drinking coffee|i'm drinking tea|i'm getting a coffee|getting coffee|want a coffee|want some coffee|do you want coffee|do you want a coffee|do you want tea|want some tea|do you drink coffee|do you drink tea|i made tea|i made coffee",
    ill: "i'm sick|im sick|i'm ill|i feel sick|i feel ill|i have a headache|my head hurts|i've got a headache|i have a cold|i've got a cold|i have a fever|i have the flu|my back hurts|my stomach hurts|my eyes hurt|my throat hurts|my tooth hurts|everything hurts|i'm not feeling well|i don't feel well|i'm unwell",
    sad: "i'm sad|im sad|i am sad|sad|so sad|i feel sad|i'm so sad|i'm feeling down|i'm down|feeling down|i feel down|i'm feeling low|i feel low|i'm not okay|i'm not ok|i am not okay|i'm not fine|i'm unhappy|i'm depressed|i feel depressed|i feel awful|i feel terrible|i feel bad|i feel horrible|i'm miserable|i'm crying|i cried|i want to cry|i feel like crying|bad day|i had a bad day|it was a bad day|today was bad|today was awful|today was terrible|today sucked|worst day ever|i'm having a bad day|i'm having a hard time|my heart is broken|i'm heartbroken|we broke up|i got fired|i lost my job|i failed|i failed again|i'm a failure|i'm anxious|i feel anxious|i'm worried|i'm so worried|i'm scared|i'm afraid|i'm stressed|i'm so stressed|i'm stressed out|i'm overwhelmed|i can't do this|i can't take it anymore|i can't take this anymore|nobody likes me|nobody loves me|no one understands me|nobody understands me|everything is going wrong|life sucks",
    lonely: "i'm lonely|im lonely|i am lonely|lonely|so lonely|i feel lonely|i feel alone|i'm alone|i'm all alone|i have no one|i have no friends|i have nobody to talk to|there's nobody to talk to|nobody to talk to",
    angry: "i'm angry|im angry|i am angry|angry|so angry|i'm so angry|i'm mad|i'm furious|furious|i'm pissed|i'm pissed off|i'm annoyed|i'm so annoyed|i'm irritated|i'm frustrated|so frustrated|i'm so frustrated|frustrating|ugh|argh|arrgh|grr|aargh|damn|damn it|dammit|for fuck's sake|ffs|fuck|shit|i've had enough|i've had it|i'm fed up|i'm so fed up|fed up|i'm sick of this|i'm sick of it|enough|it doesn't work|it's not working|it still doesn't work|it broke again|this is driving me crazy|i'm losing my mind|i'm going crazy|nothing works|i give up",
    glad: "it worked|it works|yes it worked|i did it|we did it|done|finally|finally done|i'm done|all done|i finished|finished|finally finished|i fixed it|fixed it|solved it|i solved it|i won|we won|i'm happy|im happy|i am happy|i'm so happy|i'm glad|yay|yayy|woohoo|woo|hooray|hurray|great day|it was a great day|i got the job|i got promoted|i passed|i passed the exam|i graduated|we shipped|we shipped it|shipped|i'm excited|i'm so excited|can't wait|what a beautiful day|good news|i have good news|great news|awesome|amazing|perfect|nailed it",
    busy: "i'm busy|im busy|i'm working|im working|back to work|let's go|let's get to work|let's get started|let's start|let's do this|time to work|time to get to work|i have work to do|i've got work to do|i have to work|i'm coding|i'm studying|i have a meeting|i'm in a meeting|i've got a meeting|lots to do|so much to do|i have so much to do|i have an exam|i have an exam tomorrow",
    rest: "i'm taking a break|taking a break|break time|time for a break|break|i'm resting|i'm going for a walk|going for a walk|i'm going outside|i'm watching a movie|i'm watching a film|i'm playing a game|i'm gaming|i'm listening to music|i'm relaxing",
    monday: "it's monday|its monday|monday again|mondays|i hate mondays|ugh monday",
    friday: "it's friday|its friday|finally friday|tgif|it's the weekend|weekend|the weekend is here|finally the weekend",
    luck: "wish me luck|motivate me|cheer me up|say something nice|tell me something nice|encourage me|give me courage|inspire me|make me smile|good luck|i need motivation|give me some motivation|pep talk|give me a pep talk|make me happy|cheer me on|say something encouraging",
    joke: "tell me a joke|joke|a joke|tell a joke|tell me another joke|make me laugh|say something funny|tell me something funny|do you know any jokes|do you know a joke|got any jokes|another joke",
    tell: "tell me something|tell me a story|tell me something interesting|story|a story|tell a story|tell me a fact|fun fact|tell me a fun fact|a fun fact|say something|say something interesting|talk to me|talk with me|let's talk|lets talk|let's chat|can we talk|i want to talk|chat with me|teach me something|surprise me|what's on your mind|what are you thinking|what are you thinking about|what do you think about|penny for your thoughts",
    play: "let's play|lets play|let's play a game|play with me|play a game|play a game with me|do you want to play|want to play|wanna play|a game|game|i want to play|i want to play a game|shall we play",
    coin: "heads or tails|flip a coin|toss a coin|coin toss|coin flip|flip a coin for me",
    dice: "roll a die|roll a dice|roll the dice|roll dice|throw a die|throw the dice|dice|roll",
    rps: "rock paper scissors|let's play rock paper scissors|play rock paper scissors",
    number: "guess the number|number game|think of a number|pick a number|guess a number",
    sing: "sing|sing a song|sing me a song|sing for me|can you sing|sing something|sing me a lullaby",
    secret: "tell me a secret|do you have a secret|do you have any secrets|can you keep a secret|a secret|what's your secret",
    age: "how old are you|what's your age|when is your birthday|when's your birthday|when were you born|your age",
    home: "where are you from|where do you live|where's your home|where is your home|where do you come from|where were you born",
    eat: "what do you eat|are you hungry|have you eaten|did you eat|what did you eat|what's your favourite food|what's your favorite food|what do you drink|what do you like to eat|are you thirsty",
    fav: "what's your favourite colour|what's your favorite color|what is your favorite color|what is your favourite colour|what's your favourite song|what's your favorite song|what's your favourite movie|what's your favorite movie|what do you like|what are your hobbies|do you have hobbies|do you have any hobbies|what do you love|what's your favourite thing|what's your favorite thing|what music do you like",
    afraid: "what are you afraid of|are you afraid|are you scared|what scares you|are you afraid of anything|what's your biggest fear|did i scare you",
    sleeps: "do you sleep|are you sleeping|are you asleep|were you sleeping|were you asleep|did you sleep|did you sleep well|do you dream|do you ever sleep|when do you sleep|wake up|are you awake|did i wake you|did i wake you up",
    boredq: "are you bored|aren't you bored|do you get bored|are you lonely|do you get lonely|are you alone|don't you get bored|what do you do all day|do you feel lonely",
    there: "are you there|you there|are you here|anybody there|anyone there|is anybody there|is anyone there|hello are you there|can you hear me|do you hear me|still there|are you still there",
    time: "what time is it|what's the time|whats the time|time|the time|tell me the time|do you know what time it is",
    date: "what day is it|what day is it today|what's the date|whats the date|what is the date|what's today's date|what date is it|what's the date today|today's date|which day is it",
    news: "what happened|what happened while i was away|what happened while i was out|what did i miss|did i miss anything|what's going on|whats going on|how are things|how are things going|how's it looking|status|what's the status|any news|what are the agents doing|how are the agents doing|how are my agents|what's claude doing|are they done|is it done|are the agents working|anything finished|anything new",
    long: "how long have we been working|how long have i been working|how long have we been at it|how long has it been|how long have they been working|how long have the agents been working|how long have i been at it",
    decided: "what did we do today|what have we done today|how many did i allow today|how many requests today|what did i allow today|how much did we do today|what did we get done today",
    less: "talk less|you talk too much|don't talk so much|less talking|stop talking so much|stop chatting|you're too chatty|speak less|chat less|leave me alone|leave me be|let me be|go bother someone else",
    talkative: "talk more|why are you so quiet|why so quiet|you're quiet|you're so quiet|why don't you talk|you never talk|speak more|say more|chat more|why are you silent",
    again: "another|another one|one more|again|more|do it again|one more time|once more|tell me another|tell me more|go on|next one",
    yes: "yes|yeah|yep|yup|sure|of course|ok yes|yes please|please do|please|go ahead|do it|absolutely|definitely|why not|right|that's right|true|you're right|i would|i'd love to|ja|yea",
    no: "no|nope|nah|no thanks|no thank you|not now|not really|never mind|nevermind|forget it|leave it|maybe later|later maybe|don't|i don't want to|don't want to talk about it|i don't want to talk about it|it's nothing|nothing",
    ok: "ok|okay|k|kk|alright|all right|fine|got it|i see|hm|hmm|hmmm|understood|cool|nice|interesting|really|wow|oh|oh really|oh wow|seriously|no way|makes sense|fair enough|good to know|huh|ah|aha|good|great",
    beside: "so|very|really|today|just|a|bit|little|bit|quite|right|now|at|the|moment|again|still|too|pretty|super|man|dude|bro|buddy|pal|mate|friend|my|nobi|dear|sweetie|honey|little|one|oh|well|hey|hi|hello|ok|okay|and|then|please|actually|honestly|seriously|lol|haha|guess|i|think|totally|absolutely|kinda|kind|sort|of|tonight|morning|evening|this|much|already|there|you|all|everyone|for|me|lately|these|days|though|btw|tbh|omg|ah|uh|um|hm|more|some|time",
    not: "not|don't|isn't|aren't|wasn't|never|no|without",
    mine: "i|im|i'm|i've|i'll|me|my|we|we're|our|feel|feeling|so|really",
    feels: {
      bored: "bored|boredom",
      tired: "tired|exhausted|sleepy|knackered|drained|exhausting|tiring|burnout",
      hungry: "hungry|starving",
      ill: "sick|ill|headache|migraine|fever|flu|nauseous",
      sad: "sad|unhappy|depressed|miserable|crying|cried|upset|heartbroken|awful|terrible|horrible|worried|anxious|scared|stressed|overwhelmed|disappointed|hopeless|died|funeral|failed",
      lonely: "lonely|alone",
      angry: "angry|furious|annoyed|annoying|frustrated|frustrating|pissed|mad|hate",
      glad: "happy|glad|excited|proud|won|promoted|graduated|celebrating|shipped|solved|finished|finally",
    },
    good: "good|i'm good|im good|good thanks|fine|i'm fine|im fine|fine thanks|great|i'm great|very well|well|i'm well|very good|pretty good|doing well|doing great|doing good|i'm doing well|i'm okay thanks|excellent|fantastic|wonderful|amazing|awesome|never better|can't complain|all good|not bad at all|good and you|fine and you|busy but good|fine keeping busy|happy|i'm happy",
    okay: "ok|okay|i'm ok|i'm okay|not bad|not too bad|so so|so-so|alright|all right|i'm alright|meh|eh|same|same as always|same old|the usual|getting by|surviving|i'm surviving|could be better|could be worse|busy|i don't know|dunno|idk|normal|average|hanging in there",
    bad: "bad|not good|not so good|not great|not well|i'm not good|i'm not great|awful|terrible|horrible|tired|i'm tired|exhausted|sad|i'm sad|stressed|i'm stressed|sick|i'm sick|rough|been better|i've been better|don't ask|could be a lot better|not okay|i'm not okay|lousy",
    crisis: "kill myself|killing myself|want to die|wanna die|wish i was dead|wish i were dead|wish i could die|end my life|ending my life|end it all|take my own life|taking my own life|commit suicide|committing suicide|suicidal|don't want to live|do not want to live|don't want to be alive|don't want to be here anymore|don't want to exist|no reason to live|nothing to live for|hurt myself|hurting myself|harm myself|harming myself|self harm|self-harm|cutting myself|cut my wrists|better off dead|better off without me|never wake up again|don't want to wake up|wish i'd never been born|wish i was never born",
    crisisAlone: "suicide|dying|death",
    figure: "laughing|of laughter|of boredom|for a coffee|for coffee|of hunger|character|in the game|in game|movie|film|novel|the process|process|script|squad",
  },
};
