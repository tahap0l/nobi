// What each agent lets Nobi do, for the table on the page "Agents". The installation guide (docs/install.md) says the
// same at more length, and tests/agents-can.test.mjs holds this to the guide and to the code (agents.json, launch/who.rs).

import type { KnownAgent } from "./bridge";

export interface Can {
  /** The version it was tried with; "docs": by its maker's documents, nobody has tried it here; null: not yet. */
  tried: string | "docs" | null;
  /** Where its permission requests are answered; "nothing": it asks about nothing by itself. */
  asks: "island" | "window" | "nothing";
  /** Whether it takes a message: while it works, only at a step's or its turn's end, or on the clipboard. */
  takes: "yes" | "end" | "paste";
  /** Stop: it is stopped, or told to and refused every further step until it does, or not at all. */
  stops: "yes" | "told" | "no";
  /** Nobi can start it on a task, in a worktree of its own as well. */
  starts: boolean;
}

const can = (tried: Can["tried"], asks: Can["asks"], takes: Can["takes"], stops: Can["stops"], starts: boolean): Can => ({ tried, asks, takes, stops, starts });

/** Agents whose commands nobody hears of before they run, so that a task's bound can only tell of them (agents.rs `is_never_asked`). */
export const NEVER_HELD: ReadonlySet<string> = new Set(["kiro", "devin", "auggie", "cline"]);

export const AGENTS_CAN: Readonly<Record<KnownAgent | "claude", Can>> = {
  claude: can("2.1.357", "island", "yes", "yes", true),
  codex: can("0.180.0", "island", "yes", "told", true),
  cursor: can(null, "island", "paste", "no", true),
  opencode: can("1.19.6", "island", "yes", "yes", true),
  copilot: can("1.0.129", "island", "yes", "told", true),
  gemini: can("0.74.1", "window", "yes", "yes", true),
  qwen: can("0.31.0", "island", "yes", "yes", true),
  kilo: can("7.11.3", "island", "yes", "yes", true),
  mimo: can("0.1.15", "island", "yes", "yes", false),
  pi: can("1.11.0", "nothing", "yes", "yes", true),
  codebuddy: can("2.191.9", "island", "yes", "yes", true),
  zcode: can("0.18.4", "island", "yes", "told", false),
  grok: can("1.0.116", "window", "yes", "yes", true),
  commandcode: can("1.100.3", "window", "yes", "yes", true),
  vibe: can("3.2.9", "window", "yes", "told", true),
  goose: can("1.64.0", "window", "end", "told", true),
  kimi: can("2.12.0", "window", "yes", "told", false),
  qoder: can("docs", "island", "yes", "told", false),
  devin: can("docs", "island", "yes", "told", false),
  kiro: can("docs", "island", "yes", "told", false),
  droid: can("docs", "window", "yes", "told", false),
  auggie: can("docs", "window", "end", "told", false),
  omp: can("19.9.1", "island", "yes", "yes", false),
  dsh: can("0.4.0", "island", "yes", "yes", false),
  hermes: can("0.19.0", "window", "yes", "told", false),
  cline: can("3.0.77", "window", "end", "yes", false),
  minimax: can("0.9.4", "window", "yes", "yes", false),
  deepagents: can("0.1.88", "island", "yes", "told", false),
  crush: can("docs", "window", "end", "yes", false),
  junie: can("docs", "window", "yes", "told", false),
  trae: can("docs", "window", "yes", "yes", false),
  amp: can("docs", "window", "yes", "yes", true),
  antigravity: can("docs", "window", "yes", "yes", false),
};
