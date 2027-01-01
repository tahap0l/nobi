// What people say to give the mascot a name of its own (called.ts), in the shape of `wish-words.ts`: "…" marks where the
// name goes. `drop`: the whole line takes it back. `not`: said of a name and none itself ("your name is funny"), beside
// what is no name at all (`noName` in me-words.ts).

import type { Lang } from "../i18n/core";

export interface CalledWords {
  give: string;
  drop: string;
  not: string;
}

export const CALLED_WORDS: Record<Lang, CalledWords> = {
  en: {
    give: "your name is …|your name is now …|your new name is …|your name will be …|your name shall be …|from now on your name is …|from now on you're …|from now on you are …|from now on i'll call you …|i'll call you …|i will call you …|i'm going to call you …|i'm calling you …|i call you …|let me call you …|let's call you …|can i call you …|may i call you …|i name you …|i'm naming you …",
    drop: "forget your name|drop your name|drop the name|lose the name|go back to nobi|be nobi again|you're nobi again|you are nobi again|your old name",
    not: "nice|cute|funny|stupid|weird|strange|cool|great|good|bad|ugly|pretty|beautiful|lovely|silly|boring|awesome|sweet|old|new|nothing|secret|love|taken|mine|better|worse|perfect|fine",
  },
  tr: {
    give: "senin adın … olsun|adın … olsun|ismin … olsun|senin ismin … olsun|bundan sonra adın … olsun|artık adın … olsun|senin adın artık …|adın artık …|ismin artık …|artık senin adın …|artık adın …|bundan sonra adın …|bundan böyle adın …|bundan sonra senin adın …|senin adın …|adını … koydum|adını … koyuyorum|adını … koyalım|adını … koyacağım|sana … adını verdim|sana … adını veriyorum|sana artık … diyeceğim|bundan sonra sana … diyeceğim|bundan böyle sana … diyeceğim|sana … diyeceğim|sana artık … diyorum|sana … diyorum|sana … diyeyim|sana … diyelim|sana … diyebilir miyim|sana … diyebilir miyiz",
    drop: "adını unut|ismini unut|eski adına dön|kendi adına dön|nobi'ye dön|tekrar nobi ol|yine nobi ol|adın kalksın",
    not: "güzel|hoş|komik|tatlı|garip|saçma|kötü|iyi|harika|süper|tuhaf|sevimli|aptal|salak|aptalca|eski|yeni|aynı|bence|hiç|mi|gibi|böyle|şöyle|öyle|diye|neydi|neyse|bu|o|teşekkür|dur|dert|ödev",
  },
  de: {
    give: "du heißt jetzt …|du heisst jetzt …|ab jetzt heißt du …|ab jetzt heisst du …|ab sofort heißt du …|von nun an heißt du …|du heißt ab jetzt …|du heißt …|du heisst …|du sollst … heißen|dein name ist jetzt …|dein name ist ab jetzt …|dein name ist …|dein neuer name ist …|ich nenne dich ab jetzt …|ich nenne dich jetzt …|ich nenne dich …|ich nenn dich …|ab jetzt nenne ich dich …|ich werde dich … nennen|ich taufe dich …|darf ich dich … nennen|kann ich dich … nennen",
    drop: "vergiss deinen namen|heiß wieder nobi|heiße wieder nobi|sei wieder nobi|dein alter name",
    not: "schön|süß|komisch|lustig|blöd|doof|toll|cool|gut|schlecht|hässlich|seltsam|nett|super|langweilig|perfekt|egal|neu|alt|schöner|besser",
  },
  es: {
    give: "te llamas …|ahora te llamas …|desde ahora te llamas …|a partir de ahora te llamas …|te llamarás …|te llamaré …|te voy a llamar …|te llamo …|voy a llamarte …|tu nombre es …|tu nombre ahora es …|tu nuevo nombre es …|tu nombre será …|te puedo llamar …|puedo llamarte …|te bautizo …",
    drop: "olvida tu nombre|vuelve a ser nobi|vuelve a llamarte nobi|sé nobi otra vez|tu nombre de antes",
    not: "bonito|lindo|feo|raro|gracioso|genial|tonto|guay|chulo|bueno|malo|precioso|horrible|perfecto|nuevo|viejo|mejor|peor",
  },
  fr: {
    give: "tu t'appelles …|maintenant tu t'appelles …|désormais tu t'appelles …|à partir de maintenant tu t'appelles …|tu t'appelles maintenant …|tu t'appelles désormais …|tu t'appelleras …|je t'appellerai …|je vais t'appeler …|je t'appelle …|ton nom est …|ton nom est maintenant …|ton nouveau nom est …|ton nom sera …|je te nomme …|je te baptise …|je peux t'appeler …|puis-je t'appeler …",
    drop: "oublie ton nom|redeviens nobi|reprends ton nom|ton ancien nom",
    not: "joli|jolie|moche|drôle|bizarre|génial|super|nul|cool|beau|mignon|bien|parfait|nouveau|vieux|ridicule|mieux",
  },
  it: {
    give: "ti chiami …|ora ti chiami …|adesso ti chiami …|da ora ti chiami …|da adesso ti chiami …|d'ora in poi ti chiami …|ti chiamerai …|ti chiamerò …|ti chiamo …|il tuo nome è …|il tuo nome ora è …|il tuo nuovo nome è …|il tuo nome sarà …|posso chiamarti …|ti battezzo …",
    drop: "dimentica il tuo nome|torna a essere nobi|torna nobi|il tuo vecchio nome",
    not: "bello|brutto|carino|strano|buffo|divertente|stupido|figo|bellissimo|orribile|perfetto|nuovo|vecchio|meglio|peggio",
  },
  "pt-BR": {
    give: "seu nome é …|o seu nome é …|teu nome é …|seu nome agora é …|o seu nome agora é …|seu novo nome é …|seu nome vai ser …|seu nome será …|você se chama …|agora você se chama …|a partir de agora você se chama …|vou te chamar de …|vou chamar você de …|eu vou te chamar de …|te chamo de …|posso te chamar de …|posso chamar você de …|eu te batizo de …",
    drop: "esquece seu nome|esqueça seu nome|esquece o seu nome|volta a ser nobi|volte a ser nobi|seu nome antigo",
    not: "bonito|lindo|feio|estranho|engraçado|legal|bobo|ótimo|bom|ruim|horrível|perfeito|novo|velho|melhor|pior|fofo",
  },
  nl: {
    give: "je heet …|jij heet …|je heet nu …|jij heet nu …|je heet voortaan …|vanaf nu heet je …|voortaan heet je …|je naam is …|jouw naam is …|je naam is nu …|jouw naam is nu …|je nieuwe naam is …|je naam wordt …|ik noem je …|ik noem je voortaan …|ik ga je … noemen|ik zal je … noemen|mag ik je … noemen|kan ik je … noemen|ik doop je …",
    drop: "vergeet je naam|word weer nobi|heet weer nobi|je oude naam",
    not: "mooi|leuk|lelijk|raar|grappig|stom|gaaf|cool|lief|schattig|slecht|perfect|nieuw|oud|beter",
  },
  pl: {
    give: "nazywasz się …|teraz nazywasz się …|od teraz nazywasz się …|masz na imię …|teraz masz na imię …|od teraz masz na imię …|będę mówić do ciebie …|będę na ciebie mówić …|będę cię nazywać …|będę cię nazywał …|będę cię nazywała …|twoje imię to …|twoje nowe imię to …|twoje imię to teraz …|nazwę cię …|nazywam cię …|mogę mówić do ciebie …",
    drop: "zapomnij swoje imię|bądź znowu nobi|wróć do nobi|twoje stare imię",
    not: "ładne|brzydkie|śmieszne|dziwne|głupie|fajne|super|świetne|dobre|złe|słodkie|piękne|nowe|stare|lepsze",
  },
  ru: {
    give: "тебя зовут …|теперь тебя зовут …|отныне тебя зовут …|тебя теперь зовут …|тебя будут звать …|твоё имя …|твоё имя теперь …|твоё новое имя …|теперь твоё имя …|я буду звать тебя …|буду звать тебя …|я буду называть тебя …|буду называть тебя …|я назову тебя …|назову тебя …|называю тебя …|можно звать тебя …|можно называть тебя …",
    drop: "забудь своё имя|снова будь nobi|будь снова nobi|стань снова nobi|твоё старое имя",
    not: "красивое|смешное|странное|глупое|классное|хорошее|плохое|милое|прикольное|дурацкое|новое|старое|лучше|супер|крутое",
  },
  uk: {
    give: "тебе звати …|тепер тебе звати …|відтепер тебе звати …|тебе тепер звати …|тебе зватимуть …|твоє ім'я …|твоє ім'я тепер …|твоє нове ім'я …|тепер твоє ім'я …|я буду звати тебе …|буду звати тебе …|я буду кликати тебе …|буду кликати тебе …|називатиму тебе …|я назву тебе …|назву тебе …|називаю тебе …|можна звати тебе …|можна кликати тебе …",
    drop: "забудь своє ім'я|будь знову nobi|стань знову nobi|твоє старе ім'я",
    not: "гарне|смішне|дивне|дурне|класне|добре|погане|миле|прикольне|нове|старе|краще|супер|круте",
  },
  vi: {
    give: "tên bạn là …|tên của bạn là …|tên mới của bạn là …|từ giờ tên bạn là …|từ nay tên bạn là …|bạn tên là …|bây giờ bạn tên là …|mình sẽ gọi bạn là …|tôi sẽ gọi bạn là …|mình gọi bạn là … nhé|mình gọi bạn là …|tôi gọi bạn là …|gọi bạn là … nhé|đặt tên cho bạn là …|mình đặt tên bạn là …",
    drop: "quên tên đó đi|quên tên đi|làm nobi lại đi|trở lại là nobi|tên cũ của bạn",
    not: "đẹp|hay|xấu|lạ|dở|dễ thương|vui|buồn cười|mới|cũ|tốt|kỳ|ngộ",
  },
  id: {
    give: "namamu …|namamu adalah …|namamu sekarang …|sekarang namamu …|mulai sekarang namamu …|nama barumu …|nama kamu …|nama kamu sekarang …|sekarang nama kamu …|aku panggil kamu …|aku akan panggil kamu …|aku mau panggil kamu …|saya panggil kamu …|kupanggil kamu …|kamu kupanggil …|boleh aku panggil kamu …|kuberi kamu nama …",
    drop: "lupakan namamu|jadi nobi lagi|kembali jadi nobi|nama lamamu",
    not: "bagus|jelek|lucu|aneh|keren|cantik|baru|lama|mantap|manis|imut|biasa",
  },
  ja: {
    give: "あなたの名前は…です|あなたの名前は…だよ|あなたの名前は…|君の名前は…です|君の名前は…だよ|君の名前は…|きみの名前は…だよ|きみの名前は…|これからは…って呼ぶね|これから…って呼ぶね|今日から…って呼ぶね|…って呼ぶね|…って呼ぶよ|…って呼んでいい|…と呼ぶね|…と呼ぶよ|…と呼びます|今日から君は…だよ|今日から君は…|名前は…にしよう|名前は…にする|…と名付ける|…って名前にする",
    drop: "名前を忘れて|その名前はやめて|Nobiに戻って|またNobiになって|元の名前に戻って",
    not: "かわいい|可愛い|変|面白い|おもしろい|かっこいい|素敵|ダサい|いい|よくない|新しい|古い|すてき",
  },
  ko: {
    give: "네 이름은 …이야|네 이름은 …야|네 이름은 이제 …이야|네 이름은 이제 …야|이제 네 이름은 …이야|이제 네 이름은 …야|앞으로 네 이름은 …이야|앞으로 네 이름은 …야|너의 이름은 …이야|너의 이름은 …야|널 …이라고 부를게|널 …라고 부를게|너를 …이라고 부를게|너를 …라고 부를게|이제 …이라고 부를게|이제 …라고 부를게|앞으로 …이라고 부를게|앞으로 …라고 부를게|…이라고 부를게|…라고 부를게|…이라고 불러도 돼|…라고 불러도 돼|네 이름은 …",
    drop: "이름 잊어|이름 잊어 줘|다시 nobi로 돌아가|다시 nobi 해|원래 이름으로 돌아가",
    not: "예쁘|이쁘|귀여|이상|웃기|멋|별로|좋|나쁘|새|촌스",
  },
  "zh-Hans": {
    give: "你的名字是…|你的名字叫…|你的新名字是…|你的新名字叫…|你以后叫…|以后你叫…|以后你就叫…|从现在起你叫…|从今天起你叫…|你就叫…吧|你就叫…|你叫…吧|你叫…|我以后叫你…|以后我叫你…|以后叫你…|我就叫你…|我叫你…吧|我叫你…|给你取名叫…|给你取名…|给你起名叫…|给你起名…|可以叫你…",
    drop: "忘掉你的名字|忘了你的名字|变回Nobi|变回Nobi吧|还是叫Nobi|用回原来的名字",
    not: "好听|难听|可爱|奇怪|好笑|有意思|真|太|挺|不错|新|旧|好|怪|土|酷",
  },
  "zh-Hant": {
    give: "你的名字是…|你的名字叫…|你的新名字是…|你的新名字叫…|你以後叫…|以後你叫…|以後你就叫…|從現在起你叫…|從今天起你叫…|你就叫…吧|你就叫…|你叫…吧|你叫…|我以後叫你…|以後我叫你…|以後叫你…|我就叫你…|我叫你…吧|我叫你…|幫你取名叫…|幫你取名…|給你取名叫…|給你取名…|可以叫你…",
    drop: "忘掉你的名字|忘了你的名字|變回Nobi|變回Nobi吧|還是叫Nobi|用回原來的名字",
    not: "好聽|難聽|可愛|奇怪|好笑|有意思|真|太|滿|不錯|新|舊|好|怪|土|酷",
  },
};
