// What the island says about a plan's limits: how much of a window is used, whose plan
// it is, and when the window starts anew.

import { stopSays } from "../core/plan-stop";
import type { PlanStop } from "../core/state";
import { PILL_FROM, nearestOf, tone, type LimitWindow, type PlanName, type Plans, type WindowKey } from "../core/limits";
import { PLAN_SOURCES, type Money, type PlanSource } from "../core/plans";
import { dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";

/** What each of them is called beside its limit; Claude's plan stands without a name. */
export const PLAN_TITLES: Record<Exclude<PlanName, "claude"> | PlanSource, string> = {
  codex: "Codex", kimi: "Kimi", grok: "Grok", openrouter: "OpenRouter", deepseek: "DeepSeek", moonshot: "Kimi API",
};
const SHORT = { fiveHour: "use.shortFive", day: "use.shortDay", sevenDay: "use.shortWeek", month: "use.shortMonth", budget: "use.shortBudget" } as const;
const CHIP = { fiveHour: "use.chipFive", day: "use.chipDay", sevenDay: "use.chipWeek", month: "use.chipMonth", budget: "use.chipBudget" } as const;

export function hm(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * When a plan window resets: the clock time today, "tomorrow 17:14", the
 * weekday within a week ("Tue 17:14"), else the date — a weekly window can be
 * days away.
 */
export function resetNote(ms: number, now = new Date()): string {
  const at = hm(ms);
  const d = new Date(ms);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(d) - midnight(now)) / 86_400_000);
  if (days <= 0) return t("use.resets", { at });
  if (days === 1) return t("use.resetsOn", { day: t("use.tomorrow"), at });
  const day = dateFormat(days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" }, getLang()).format(d);
  return t("use.resetsOn", { day, at });
}

/** The amounts that were told, by whose they are. */
export type Purses = Partial<Record<PlanSource, Money[]>>;

/** "5-hour limit 82%"; the others' plans by their names, Claude's without. */
export function limitText({ plan, key, window }: { plan: PlanName; key: WindowKey; window: LimitWindow }): string {
  const text = windowText(key, window.used);
  return plan === "claude" ? text : `${PLAN_TITLES[plan]} · ${text}`;
}

export const windowText = (key: WindowKey, used: number): string => t(SHORT[key], { pct: Math.round(used) });

/** "$4.20 left", or what was spent this month, in the currency its maker names. */
export function moneyText({ amount, currency, left }: Money): string {
  const sum = new Intl.NumberFormat(getLang(), { style: "currency", currency }).format(amount);
  return t(left ? "use.left" : "use.spent", { sum });
}

/**
 * One line on a window that is nearly used up, for the pill: which, how much, and when it begins anew. The number, the
 * day and the time, in every language: "Week 92% · Sun 06:11".
 */
export function limitLine({ plan, key, window }: { plan: PlanName; key: WindowKey; window: LimitWindow }, now = new Date()): string {
  const chip = t(CHIP[key], { pct: Math.round(window.used) });
  const [first] = chip;
  const line = first.toLocaleUpperCase(getLang()) + chip.slice(first.length);
  const at = window.resetsAt;
  const day = at && new Date(at).toDateString() !== now.toDateString() ? `${dateFormat({ weekday: "short" }, getLang()).format(at)} ` : "";
  return [plan === "claude" ? "" : PLAN_TITLES[plan], line, at ? day + hm(at) : ""].filter(Boolean).join(" · ");
}

/**
 * The header's short form: the running window nearest its cap, named — a week
 * at 92 % says more than a fresh 5-hour window at 10 %. Without any, the first
 * of the amounts the user wants to see.
 */
export function limitSummary(plans: Plans, now = Date.now(), money: Purses = {}): string {
  const near = nearestOf(plans, now);
  if (near) return limitText(near);
  const who = PLAN_SOURCES.find((one) => money[one]?.length);
  return who ? `${PLAN_TITLES[who]} · ${money[who]!.map(moneyText).join(" · ")}` : "";
}

/**
 * The compact island's chip: the window nearest its cap once it is
 * `PILL_FROM` % used, with when it resets on hover; `lines`: words that say it already. Null below that.
 */
export function limitChip(plans: Plans, now = Date.now()): { text: string; lines: string[]; title: string; tone: string } | null {
  const near = nearestOf(plans, now);
  if (!near || near.window.used < PILL_FROM) return null;
  const pct = Math.round(near.window.used);
  const reset = near.window.resetsAt ? resetNote(near.window.resetsAt) : "";
  const named = limitText(near);
  return {
    text: t(CHIP[near.key], { pct }),
    lines: [limitLine(near, new Date(now)), named],
    title: reset ? `${named} · ${reset}` : named,
    tone: tone(pct),
  };
}

/** What a plan's limit that has stopped a session means for it now. */
export function stopText(stop: PlanStop, now = Date.now()): string {
  switch (stopSays(stop, now)) {
    case "enter": return t("limit.enter");
    case "goesOn": return stop.at === null ? t("limit.goesOnSoon") : t("limit.goesOn", { at: hm(stop.at) });
    case "resets": return sentence(resetNote(stop.at!, new Date(now)));
    case "over": return t("limit.over");
    case "nothing": return "";
  }
}

/** A note that stands alone begins as a sentence does. */
const sentence = (text: string) => text.charAt(0).toLocaleUpperCase(getLang()) + text.slice(1);
