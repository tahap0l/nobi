// Whether a Codex, Cursor, Gemini CLI or Qwen Code connection needs the user, for the sidebar badge
// and the notices. Kept apart from data.ts, which loads the api, so the
// front-end tests can import it.

import type { AgentHookStatus } from "../core/bridge";

/**
 * The move from Nöbetçi took this connection out (`lost`: Rust says so, see
 * `BootInfo.agentsLost`) and it is not back yet. A status that could not be
 * read, or an agent file that could not be, says nothing either way.
 */
export function lostInMove(status: AgentHookStatus | null | undefined, lost: boolean): boolean {
  return lost && !!status && !status.installed && !status.readError;
}

/**
 * A connection that is there but not working as written: its entries run an
 * older relay (Nöbetçi's, before 3.0) or miss events, or the relay they run is
 * missing; or one the move from Nöbetçi took out; or the agent's own file is
 * there but can't be read, so nobody can tell (the agent can't either). Not
 * connecting an agent at all is a choice, not a problem.
 */
export function needsAttention(status: AgentHookStatus | null | undefined, lost = false): boolean {
  if (lostInMove(status, lost)) return true;
  if (status?.readError) return true;
  return !!status && status.installed && (status.stale || !status.hookReady);
}
