// Whether a Codex or Cursor connection needs the user, for the sidebar badge.
// Kept apart from data.ts, which loads the api, so the front-end tests can import it.

import type { AgentHookStatus } from "../core/bridge";

/**
 * A connection that is there but not working as written: its entries run an
 * older relay (Nöbetçi's, before 3.0) or miss events, or the relay they run is
 * missing. Not connecting an agent at all is a choice, not a problem.
 */
export function needsAttention(status: AgentHookStatus | null | undefined): boolean {
  return !!status && status.installed && (status.stale || !status.hookReady);
}
