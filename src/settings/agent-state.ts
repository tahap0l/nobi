// Whether a connection to an agent needs the user, for the sidebar badge
// and the notices. Kept apart from data.ts, which loads the api, so the
// front-end tests can import it.

import type { AgentHookStatus, AgentProvider, KnownAgent } from "../core/bridge";

export const AGENT_PROVIDERS: readonly KnownAgent[] = [
  "codex",
  "cursor",
  "gemini",
  "qwen",
  "copilot",
  "antigravity",
  "amp",
  "opencode",
  "kilo",
  "mimo",
  "pi",
  "omp",
  "dsh",
  "hermes",
  "cline",
  "grok",
  "codebuddy",
  "zcode",
  "kimi",
  "vibe",
  "commandcode",
  "goose",
  "minimax",
  "deepagents",
  "qoder",
  "kiro",
  "devin",
  "droid",
  "auggie",
  "crush",
  "junie",
  "trae",
];

/** The name of a tool the user has added; null for an agent Nobi knows. */
export const toolName = (provider: AgentProvider): string | null => (provider.startsWith("other:") ? provider.slice("other:".length) : null);

type Status = Pick<AgentHookStatus, "installed" | "stale" | "hookReady" | "readError" | "mentionsUs">;

/**
 * The move from 2.x took this connection out (`lost`: Rust says so, see
 * `BootInfo.agentsLost`) and it is not back yet. A status that could not be
 * read, or an agent file that could not be, says nothing either way.
 */
export function lostInMove(status: Status | null | undefined, lost: boolean): boolean {
  return lost && !!status && !status.installed && !status.readError;
}

/**
 * A connection that is there but not working as written: its entries run an
 * older relay (from before 3.0) or miss events, or the relay they run is
 * missing; or one the move from 2.x took out; or the agent's own file can't
 * be read and names Nobi, so nobody can tell (the agent can't either). Not
 * connecting an agent at all is a choice, not a problem, whatever its file is like.
 */
export function needsAttention(status: Status | null | undefined, lost = false): boolean {
  if (lostInMove(status, lost)) return true;
  if (status?.readError) return status.mentionsUs === true;
  return !!status && status.installed && (status.stale || !status.hookReady);
}
