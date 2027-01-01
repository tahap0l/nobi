// A plan's limit that has stopped a session: until when, and what happens then. Claude Code on a claude.ai plan waits
// for the reset and goes on by itself, three times at most; Nobi only says so, and sends nothing. Pure.

import { current, type PlanLimits } from "./limits";
import type { PlanStop } from "./state";

/** What the relay read of it in the session's transcript (`plan_limit` in hook/src/main.rs). */
export interface ToldLimit {
  /** Epoch seconds. */
  resets_at?: number | null;
  goes_on?: boolean;
}

/** Further away than any plan's window ends: it isn't a time. */
const FURTHEST_MS = 40 * 86_400_000;
/** Claude Code begins again up to a few minutes after the reset. Later than that it doesn't: nobody tells when its user has said no. */
const BEGINS_WITHIN_MS = 6 * 60_000;

/** When what is spent of the plan comes back; null: none of it is, or nobody knows. */
function spentUntil(plan: PlanLimits | null, now: number): number | null {
  const spent = [current(plan, "fiveHour", now), current(plan, "sevenDay", now)].filter((w) => w && w.used >= 100 && w.resetsAt);
  return Math.max(0, ...spent.map((w) => w!.resetsAt!)) || null;
}

/** The limit as it stops a session now. `plan`: what is known of the plan, for an agent that doesn't say when it ends. */
export function planStop(told: ToldLimit | undefined, plan: PlanLimits | null, now: number): PlanStop {
  const at = typeof told?.resets_at === "number" ? told.resets_at * 1000 : null;
  const fits = at !== null && at > now - BEGINS_WITHIN_MS && at < now + FURTHEST_MS;
  return { at: fits ? at : spentUntil(plan, now), goesOn: told?.goes_on === true, wantsEnter: false };
}

/** When there is all of it again: once what is spent comes back, or else with the next five hours. null: nobody knows. */
export const resetsNext = (plan: PlanLimits | null, now: number): number | null =>
  spentUntil(plan, now) ?? current(plan, "fiveHour", now)?.resetsAt ?? null;

/** What there is to say of it: that it goes on, that somebody has to press Enter there, or no more than the time. */
export function stopSays(stop: PlanStop, now: number): "enter" | "goesOn" | "resets" | "over" | "nothing" {
  if (stop.wantsEnter) return "enter";
  if (stop.at === null) return stop.goesOn ? "goesOn" : "nothing";
  if (stop.goesOn && now < stop.at + BEGINS_WITHIN_MS) return "goesOn";
  return now < stop.at ? "resets" : "over";
}

/** The prompt Claude Code goes on with, which nobody has typed. */
export const isGoingOn = (prompt: string): boolean => /^Your claude\.ai usage limit has reset\b/.test(prompt.trimStart());

/** The words of an agent that has no code for it (Codex). */
export const saysLimit = (why: string | null): boolean => /\bhit your usage limit\b/i.test(why ?? "");
