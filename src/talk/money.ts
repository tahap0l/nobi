// "100 $ in ₺" in the bubble. Enter fetches the rates of the day (core/rates.ts); for a few hours after
// that the answer stands there as it is typed.

import { bareMoney, moneyText, type Trade } from "../core/money";
import { exchanged, TodaysRates } from "../core/rates";
import { parseDay } from "../core/agenda";
import type { Worked } from "../core/sum";
import { dateFormat, getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { copyButton, say } from "./does";

/** What it comes to, or what is asked as long as nobody knows. */
export function tradeText(worked: Worked): string {
  const rates = TodaysRates.now();
  const got = worked.trade && rates && exchanged(worked.trade, rates);
  return got ? moneyText(got.n, worked.trade!.to, getLang()) : worked.text;
}

export async function tradeView(trade: Trade): Promise<HTMLElement> {
  const rates = await TodaysRates.want();
  if (!rates) return say(k("k.rate.failed"), "answer failed");
  const got = exchanged(trade, rates);
  if (!got) return say(k("k.rate.none"));
  const lang = getLang();
  const day = dateFormat({ day: "numeric", month: "long" }, lang).format(parseDay(got.day));
  return h("div", { class: "turn-body" },
    say(moneyText(got.n, trade.to, lang), "answer big"),
    say(`${moneyText(trade.n, trade.from, lang)} · ${k("k.rate.of", { day })}`, "note"),
    h("div", { class: "acts" }, copyButton(bareMoney(got.n, trade.to, lang))));
}
