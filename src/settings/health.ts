// Whether what is connected works, and when Settings may say that all is well. Kept apart from data.ts, which loads the
// api, so the front-end tests can import it.

import type { AgentProvider } from "../core/bridge";
import type { HealthReport } from "./api";

/** Which of the two events approvals depend on are switched off in the settings. */
export const approvalGaps = (events: readonly string[]) => ({ permission: !events.includes("PermissionRequest"), preTool: !events.includes("PreToolUse") });

/** The whole way from an agent to the island is open: its entries, the relay they run, and a ping through it. */
export const wholeWay = (r: HealthReport): boolean => r.roundtripMs != null && r.relayExists && r.installed && !r.stale && !r.eventsMissing.length && !r.error;

/** The same for Claude Code, whose requests are answered here: both ways they take, and the guard that tells a press from a feigned one. */
export function claudeWorks(r: HealthReport, events: readonly string[]): boolean {
  const gaps = approvalGaps(events);
  return wholeWay(r) && r.inputGuard && !gaps.permission && !gaps.preTool;
}

/** What the last try of the whole way came to, by agent; one whose connection has changed since hasn't got any. */
export type Checks = Partial<Record<AgentProvider | "claude", boolean>>;

/** How Nobi stands. `fine` says that somebody looked, and found nothing. */
export type Standing = "checking" | "wrong" | "nobody" | "fine";

/** `known`: every connection was read; `needs`: so many things want the user; `nobody`: no agent is connected; `wanted`: there should be one. */
export function standing({ known, needs, nobody, checks, wanted = true }: { known: boolean; needs: number; nobody: boolean; checks: Checks; wanted?: boolean }): Standing {
  const tried = Object.values(checks).filter((passed) => passed !== undefined);
  if (needs || tried.includes(false)) return "wrong";
  if (nobody) return wanted ? "nobody" : "fine";
  return known && tried.length ? "fine" : "checking";
}
