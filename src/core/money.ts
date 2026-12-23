// Money in a line typed to the mascot: "100 $ in ₺", "100 dolar kaç euro", "$240 + 18%". Here
// it is only found and read; what one currency is worth in another comes from Rust (rates.rs).

import type { Lang } from "../i18n/core";

/**
 * What people call the money they use most: its signs, its code, and the word for it in the
 * languages Nobi speaks. Other currencies go by their code. A "?" marks a word that also means
 * something else ("try", "won"): beside another currency it counts, alone it doesn't.
 */
const NAMES: Record<string, string> = {
  USD: "$ us$ usd dollar dolar dólar dollari доллар долар đô 달러 ドル 美元 美金",
  EUR: "€ eur euro avro евро євро 유로 ユーロ 欧元 歐元",
  GBP: "£ gbp sterling sterlin sterlina фунт 파운드 ポンド 英镑 英鎊 pound? pfund? libra? livre? funt? pond?",
  JPY: "¥ jpy yen йен 엔 円 日元 日圓",
  TRY: "₺ tl lira лира ліра リラ 리라 里拉 try?",
  RUB: "₽ руб rubel ruble rublo rouble 卢布 盧布 ルーブル 루블 rub?",
  UAH: "₴ uah грн гривн hryvnia grivna",
  PLN: "zł pln złot zloty злот",
  BRL: "r$ brl reais? real?",
  KRW: "₩ krw 원 韩元 韓元 ウォン вон won?",
  VND: "₫ vnd đồng",
  CNY: "cny rmb yuan 人民币 人民幣 人民元 위안 юань",
  TWD: "nt$ twd 台币 台幣 新台幣",
  IDR: "rp idr rupiah",
  INR: "₹ inr rupee rupi",
  CHF: "chf franken frank? franc?",
  CAD: "c$ ca$ cad?",
  AUD: "a$ au$ aud",
  SEK: "sek?", NOK: "nok?", DKK: "dkk", CZK: "czk", HUF: "huf", AED: "aed", SAR: "sar?", MXN: "mxn", AZN: "₼ azn manat", ILS: "₪ ils?", KZT: "₸ kzt",
};

/** The money of a country, for whoever names only one of the two. */
const OF_REGION: Record<string, string> = {
  US: "USD", GB: "GBP", JP: "JPY", TR: "TRY", RU: "RUB", UA: "UAH", PL: "PLN", BR: "BRL", KR: "KRW", VN: "VND", CN: "CNY", TW: "TWD",
  ID: "IDR", IN: "INR", CH: "CHF", CA: "CAD", AU: "AUD", SE: "SEK", NO: "NOK", DK: "DKK", CZ: "CZK", HU: "HUF", AE: "AED", SA: "SAR",
  MX: "MXN", AZ: "AZN", IL: "ILS", KZ: "KZT", NZ: "NZD", RO: "RON", HK: "HKD", SG: "SGD", ZA: "ZAR",
};
const EURO = "AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES";

/** So much of one currency, wanted in another. */
export interface Trade {
  n: number;
  from: string;
  to: string;
}

const LETTER = /[\p{L}\p{M}]/u;
/** Written without spaces between the words. */
const TOGETHER = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

/** "元" and "块" are whatever is paid with there. */
const LOCAL = "?";
/** Every name, the longest first, and whether it says so by itself. */
const ALL: { name: string; code: string; sure: boolean }[] = Object.entries({ ...NAMES, [LOCAL]: "元 块 塊" })
  .flatMap(([code, names]) => names.split(" ").map((name) => ({ name: name.replace("?", ""), code, sure: !name.endsWith("?") })))
  .sort((a, b) => b.name.length - a.name.length);

let codes: Set<string> | null = null;
/** Whether it is some currency's code, by what the engine knows. */
function isCode(word: string): boolean {
  if (!codes) {
    const known = (Intl as unknown as { supportedValuesOf?(what: "currency"): string[] }).supportedValuesOf;
    codes = new Set([...Object.keys(NAMES), ...(known ? known("currency") : [])]);
  }
  return codes.has(word);
}

/** A currency found in a line. */
interface Found {
  code: string;
  sure: boolean;
  from: number;
  to: number;
  /** A sign or a code, which may stand before its number: "$100", "USD 100". */
  sign: boolean;
}

/** The currencies in `line`, in their order. `line` keeps its capitals: a code is known by them. */
function find(line: string, home: string | null): Found[] {
  const local = home && ["CNY", "TWD", "HKD"].includes(home) ? home : "CNY";
  const low = line.toLowerCase();
  const out: Found[] = [];
  let at = 0;
  while (at < low.length) {
    const inWord = at > 0 && LETTER.test(low[at - 1]) && !TOGETHER.test(low[at - 1]);
    const hit = inWord ? undefined : ALL.find(({ name }) => {
      if (!low.startsWith(name, at)) return false;
      const next = low[at + name.length] ?? " ";
      if (!LETTER.test(name[name.length - 1]) || !LETTER.test(next) || TOGETHER.test(name)) return true;
      // "dolara", "долларов", "euros": a name of some length with another ending.
      return name.length >= 4 && /^[\p{L}\p{M}]{1,4}(?![\p{L}\p{M}])/u.test(low.slice(at + name.length));
    });
    if (hit) {
      const written = line.slice(at, at + hit.name.length);
      out.push({ code: hit.code === LOCAL ? local : hit.code, sure: hit.sure || written === hit.code, from: at, to: at + hit.name.length + ending(low, at, hit.name), sign: !LETTER.test(hit.name) || hit.name.length <= 3 });
      at = out[out.length - 1].to;
      continue;
    }
    const code = inWord ? null : /^[A-Za-z]{3}(?![\p{L}\p{M}])/u.exec(line.slice(at))?.[0];
    if (code && isCode(code.toUpperCase())) out.push({ code: code.toUpperCase(), sure: code === code.toUpperCase(), from: at, to: at + 3, sign: true });
    at += code ? 3 : 1;
  }
  return out;
}

/** The letters of a word behind the name it begins with. */
function ending(low: string, at: number, name: string): number {
  return !LETTER.test(name) || TOGETHER.test(name) ? 0 : (/^[\p{L}\p{M}]*/u.exec(low.slice(at + name.length))?.[0].length ?? 0);
}

/** `line` with its one currency taken out, for a sum: "$240 + 18%" is "240 + 18%" in dollars. Null when there is none, or more than one. */
export function inOneCurrency(line: string, home: string | null): { code: string; rest: string } | null {
  const found = find(line, home);
  const [first] = found;
  if (!first || found.some((f) => f.code !== first.code) || !found.some((f) => f.sure)) return null;
  let rest = line;
  for (const f of [...found].reverse()) rest = `${rest.slice(0, f.from)} ${rest.slice(f.to)}`;
  return { code: first.code, rest };
}

/**
 * "100 $ in ₺", "100 dollars in euro", "$100", "how much is 5 € in złoty": the one beside the
 * number is what there is, the other one what it is wanted in; without another one that is `home`.
 */
export function tradeIn(raw: string, home: string | null, number: (text: string) => number): Trade | null {
  const line = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (line.length > 80 || !/\d/.test(line)) return null;
  let found = find(line, home);
  // Beside a currency that is none but that, a word that may be one is one.
  const sure = found.filter((f) => f.sure);
  if (!sure.length) return null;
  const amounts = [...line.matchAll(/\d(?:[\d.,]|[ \u00a0\u202f'](?=\d{3}(?!\d)))*/g)];
  if (amounts.length !== 1) return null;
  const [amount] = amounts;
  const n = number(amount[0].replace(/[.,]$/, ""));
  const [begins, ends] = [amount.index, amount.index + amount[0].length];
  found = found.filter((f) => f.from >= ends || f.to <= begins);
  const before = found.filter((f) => f.to <= begins && !line.slice(f.to, begins).trim()).pop();
  const after = found.find((f) => f.from >= ends && !line.slice(ends, f.from).trim());
  const from = before?.sign ? before : after ?? before;
  if (!from || !(n > 0)) return null;
  const other = found.find((f) => f.code !== from.code);
  if (found.some((f) => f.code !== from.code && f.code !== other?.code)) return null;
  // What else stands there: a question has a few short words, a sentence has more, and "100 real users in the euro zone"
  // is one. A currency alone wants no word at all.
  let words = line;
  for (const f of [...found, { from: begins, to: ends }].sort((a, b) => b.from - a.from)) words = `${words.slice(0, f.from)} ${words.slice(f.to)}`;
  if (/[^\p{L}\p{M}\s?？=.,'’:¿!…]/u.test(words)) return null;
  const list = words.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (list.length > (!other ? 0 : from.sure ? 5 : 3) || list.some((word) => word.length > (TOGETHER.test(word) ? 8 : 14))) return null;
  const to = other?.code ?? (from.sure ? home : null);
  return to && to !== from.code ? { n, from: from.code, to } : null;
}

/** The money of the user's country, as the system's language names it ("de-CH"); null when it isn't known here. */
export function homeCurrency(lang: Lang, tag = typeof navigator === "undefined" ? lang : navigator.language): string | null {
  const region = (of: string) => {
    try {
      return new Intl.Locale(of).maximize().region ?? "";
    } catch {
      return "";
    }
  };
  // A system in English says little of where it stands: then the language Nobi speaks does.
  const at = (/^en(-US)?$/i.test(tag) ? "" : region(tag)) || region(lang);
  return OF_REGION[at] ?? (EURO.split(" ").includes(at) ? "EUR" : null);
}

/** "₺4.912,50", as the language writes money. */
export function moneyText(n: number, code: string, lang: Lang): string {
  const cents = n >= 0.01 || n === 0 ? {} : { maximumSignificantDigits: 2 };
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency: code, currencyDisplay: "narrowSymbol", ...cents }).format(n);
  } catch {
    return `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n)} ${code}`;
  }
}

/** The amount alone, to paste into a cell: "4912,50". */
export function bareMoney(n: number, code: string, lang: Lang): string {
  const parts = new Intl.NumberFormat(lang, { style: "currency", currency: code, useGrouping: false }).formatToParts(n);
  return parts.filter((p) => ["minusSign", "integer", "decimal", "fraction"].includes(p.type)).map((p) => p.value).join("");
}

/** The bare sign of a currency: "₺". */
export function moneySign(code: string, lang: Lang): string {
  try {
    const parts = new Intl.NumberFormat(lang, { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(1);
    return parts.find((p) => p.type === "currency")?.value ?? code;
  } catch {
    return code;
  }
}
