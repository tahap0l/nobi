// What people ask the mascot about their computer itself: why it is slow, how much room there is on
// its disk, how long its battery lasts, which network it is in.
//
// A phrase counts when it is the whole line, but for what `beside` allows next to it: "why is my old
// laptop so slow", and not "why is my internet so slow". With "…" the rest stands in its middle. The
// other languages come with their translations; until then English is understood in every one.

import type { Lang } from "../i18n/core";

export const COMPUTER_ASKS = ["slow", "room", "battery", "network"] as const;
export type ComputerAsk = (typeof COMPUTER_ASKS)[number];

type ComputerWords = Record<ComputerAsk | "beside", string>;

export const COMPUTER_WORDS: Partial<Record<Lang, ComputerWords>> = {
  en: {
    slow: "why is … slow|why is … so slow|why is … very slow|why is … lagging|why is … freezing|why is … so laggy|why does … lag|why did … get so slow|my … is slow|my … is so slow|my … is very slow|my … is lagging|the … is slow|what slows … down|what slows down …|what is slowing … down|what is slowing down …|what's slowing … down|what's slowing down …|what makes … slow|what makes … so slow|what is using … memory|what's using … memory|what is using … cpu|what's using … cpu|what uses … memory|what uses … cpu|why is … fan so loud|why is … fan running",
    room: "how much space|how much room|how much free space|how much storage|how much disk space|disk space|free space|storage left|is … disk full|is … drive full|how full is … disk|how full is … drive|how many gb",
    battery: "how much battery|battery level|battery status|battery left|battery percentage|battery|how is … battery|how's … battery|how full is … battery|how much charge|how long will … battery last|how long does … battery last|what is … battery at|what's … battery at",
    network: "wifi name|wi-fi name|name of … wifi|name of … wi-fi|name of … network|which wifi|which wi-fi|what wifi|what wi-fi|which network|what network|network name|what is … wifi|what's … wifi|what is … wi-fi|what's … wi-fi|what is … wifi called|what's … wifi called|what is … wi-fi called|what's … wi-fi called|what is … network called|what's … network called|am i online|am i connected|am i on wifi|am i on wi-fi|is there internet|do i have internet|wifi|wi-fi|ssid",
    beside: "my|this|the|our|computer|laptop|pc|mac|macbook|machine|notebook|desktop|disk|drive|hard|ssd|old|it|everything|all|of|is|left|do|i|have|there|on|in|at|to|am|connected|still|free|remaining|today|now|right|again|suddenly|lately|really|percent",
  },
  tr: {
    slow: "neden yavaş|niye yavaş|niçin yavaş|neden bu kadar yavaş|niye bu kadar yavaş|neden çok yavaş|neden böyle yavaş|neden yavaşladı|niye yavaşladı|ne yavaşlatıyor|kim yavaşlatıyor|yavaşlatan ne|neden kasıyor|niye kasıyor|neden donuyor|niye donuyor|neden takılıyor|niye takılıyor|bilgisayarım yavaş|bilgisayar yavaş|bilgisayarım çok yavaş|bilgisayar çok yavaş|bilgisayarım yavaşladı|bilgisayar yavaşladı|bilgisayarım kasıyor|bilgisayar kasıyor|bilgisayarım donuyor|bilgisayar donuyor|laptop yavaş|laptop çok yavaş|laptop yavaşladı|belleği kim kullanıyor|belleği ne dolduruyor|işlemciyi ne yoruyor|işlemciyi kim kullanıyor|fan neden çalışıyor|fan niye çalışıyor|fan neden ses yapıyor|fan niye ses yapıyor",
    room: "ne kadar yer kaldı|ne kadar yer var|ne kadar yerim kaldı|ne kadar yerim var|ne kadar boş yer kaldı|ne kadar boş yer var|ne kadar boş yerim var|ne kadar boş alan var|ne kadar boş alan kaldı|ne kadar alan kaldı|kaç gb kaldı|kaç gb boş|kaç gb yer kaldı|kaç gb yer var|kaç gb yerim kaldı|boş yer var mı|yer kaldı mı|disk dolu mu|diskim dolu mu|disk doldu mu|diskim doldu mu|disk ne kadar dolu|diskim ne kadar dolu|disk durumu|boş disk alanı|disk alanı",
    battery: "pil ne kadar|pilim ne kadar|pil kaç|pilim kaç|pil yüzde kaç|pilim yüzde kaç|şarj ne kadar|şarjım ne kadar|şarj kaç|şarjım kaç|şarj yüzde kaç|şarjım yüzde kaç|ne kadar pil kaldı|ne kadar pilim kaldı|ne kadar şarj kaldı|ne kadar şarjım kaldı|pil durumu|şarj durumu|pil seviyesi|pil bitiyor mu|pilim bitiyor mu|pil ne zaman biter|pilim ne zaman biter|şarj ne zaman biter|şarjım ne zaman biter|pil var mı|pilim var mı|şarj var mı|şarjım var mı|pil kaldı mı|şarj kaldı mı|pili ne kadar|pili kaç|şarjı ne kadar|şarjı kaç|batarya ne kadar|bataryam ne kadar|batarya durumu|batarya|pilim|şarjım|pil",
    network: "wifi adım ne|wi-fi adım ne|wifi adı ne|wi-fi adı ne|wifi'nin adı ne|wi-fi'nin adı ne|wifinin adı ne|wifi ismi ne|wi-fi ismi ne|wifi ismim ne|wifi adı|wi-fi adı|hangi wifi|hangi wi-fi|hangi wifiye bağlıyım|hangi wifi'ye bağlıyım|hangi wi-fi'ye bağlıyım|hangi wifi'deyim|hangi wi-fi'deyim|hangi ağdayım|hangi ağa bağlıyım|hangi ağ|ağın adı ne|ağımın adı ne|ağ adı|internet var mı|internetim var mı|internete bağlı mıyım|internet bağlı mı|wifi bağlı mı|wi-fi bağlı mı|wifi|wi-fi",
    beside: "bilgisayar|laptop|dizüstü|pc|mac|makine|sistem|windows|disk|sürücü|depolama|hafıza|ssd|bu|şu|an|benim|çok|daha|bugün|şimdi|yine|birden|birdenbire|acaba|son|günlerde|böyle|kadar|kaldı|kalmış|gider|dayanır|toplam|hâlâ|evdeki|kablosuz",
  },
};
