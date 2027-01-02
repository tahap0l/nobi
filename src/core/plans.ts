// What is left of a plan, or on an account, with those who are asked for it (src-tauri/src/plans.rs), each once the user
// has switched it on: Kimi Code and Grok Build through their own programs, the others with a key. Pure.

import { WINDOWS, type LimitWindow, type PlanLimits, type PlanName, type WindowKey } from "./limits";

/** Who can be asked: `Whose` in plans.rs, by the same words. */
export const PLAN_SOURCES = ["kimi", "grok", "openrouter", "deepseek", "moonshot"] as const;
export type PlanSource = (typeof PLAN_SOURCES)[number];

/** Why one said nothing. */
export const TROUBLES = ["signedOut", "noKey", "wrongKey", "notHere", "away", "nothing"] as const;
export type PlanTrouble = (typeof TROUBLES)[number];

/** An amount as its maker names it: what is left, or what was spent this month. */
export interface Money {
  amount: number;
  currency: string;
  left: boolean;
}

/** What one of them said last (`Reading` in plans.rs). */
export interface PlanReading {
  who: PlanSource;
  windows: { key: WindowKey; used: number; resetsAt: number | null }[];
  money: Money[];
  trouble: PlanTrouble | null;
}

/** An account whose balance is all there is to know of it, with a key of its own. */
export const IS_A_PURSE: ReadonlySet<PlanSource> = new Set(["deepseek", "moonshot"]);

/**
 * The plan as it was just read. Who is asked says all of it each time: nothing of the reading before stays, but where
 * nobody was there to say anything. null: nothing is known of it any more.
 */
export function asRead(r: PlanReading, before: PlanLimits | null, now: number): PlanLimits | null {
  if (r.trouble === "away") return before;
  const windows: [WindowKey, LimitWindow][] = r.windows
    .filter(({ key }) => WINDOWS.includes(key))
    .map(({ key, used, resetsAt }) => [key, { used, resetsAt, at: now }]);
  return windows.length ? { fiveHour: null, sevenDay: null, ...Object.fromEntries(windows), at: now } : null;
}

/** Its plan's name, for those who have one. */
export const planName = (who: PlanSource): PlanName | null => (who === "deepseek" || who === "moonshot" ? null : who);
