// Small shared caches for data several tabs show, and the labels for values that
// come from Rust (outcome, who decided, policy, decision).

import type { AgentHookStatus, AgentProvider, CategoryInfo, Evaluation, HotkeyStatus, OutOfReach } from "../core/bridge";
import { ALL_EVENTS, type Hotkeys } from "../core/settings-model";
import { AGENT_PROVIDERS, needsAttention } from "./agent-state";
import { api, type HealthReport, type HookStatus, type RuleSuggestion } from "./api";
import { claudeWorks, wholeWay, type Checks } from "./health";
import { t, type MsgKey } from "./i18n";
import { app } from "./nav";
import { settings } from "./store";

export const cache: {
  hookStatus: HookStatus | null;
  hookStatusLoaded: boolean;
  /** The connections of all but Claude Code as last read; absent until read, null when the read failed. */
  agentStatus: Partial<Record<AgentProvider, AgentHookStatus | null>>;
  /** No agent can reach Nobi, however well they are connected; null: they can. */
  outOfReach: OutOfReach | null;
  /** What became of the shortcuts, as last told; null: not known yet. */
  shortcuts: HotkeyStatus[] | null;
  categories: CategoryInfo[] | null;
  /** Rules the history suggests, as last read. */
  suggestions: RuleSuggestion[];
} = { hookStatus: null, hookStatusLoaded: false, agentStatus: {}, outOfReach: null, shortcuts: null, categories: null, suggestions: [] };

/** The shortcut for `action`; "" when there is none, or its press wouldn't reach Nobi: another program has it. */
export function shortcut(action: keyof Hotkeys): string {
  const status = cache.shortcuts?.find((it) => it.action === action);
  return status && !status.heard ? "" : settings().hotkeys[action].trim();
}

/** That no agent can reach Nobi, and why, in Rust's words. */
export function outOfReach(): string | null {
  const it = cache.outOfReach;
  return it && `${it.says} ${it.why}`;
}

export async function loadSuggestions(): Promise<void> {
  cache.suggestions = (await api.ruleSuggestions()) ?? [];
}

export async function loadHookStatus(): Promise<HookStatus | null> {
  cache.hookStatus = await api.hooksStatus();
  cache.hookStatusLoaded = true;
  return cache.hookStatus;
}

/** Claude Code aside: the agents Nobi knows, then the tools the user has added. */
export const everyAgent = (): AgentProvider[] => [...AGENT_PROVIDERS, ...settings().otherAgents.map(({ name }) => `other:${name}` as const)];

export async function loadAgentStatuses(): Promise<void> {
  await Promise.all(
    everyAgent().map(async (provider) => {
      cache.agentStatus[provider] = await api.agentHooksStatus(provider);
    }),
  );
}

/** This agent's connection needs the user (agent-state.ts). */
export function agentNeedsAttention(provider: AgentProvider): boolean {
  return needsAttention(cache.agentStatus[provider], app.agentsLost.includes(provider));
}

/** The events chosen for Claude Code aren't the ones in its settings.json. A status line Nobi can't share is no such event. */
export function claudeDiffers(): boolean {
  const hs = cache.hookStatus;
  if (!hs?.installed) return false;
  const { hookEvents } = settings();
  return ALL_EVENTS.some((e) => !(hs.foreignStatusLine && e === "StatusLine") && hs.events.includes(e) !== hookEvents.includes(e));
}

// ── Whether it works ──────────────────────────────────────────────────────────

type Who = AgentProvider | "claude";

/** What the last try of an agent's whole way came to, of which connection, and when. */
const tried = new Map<Who, { of: string; passed: boolean; at: number }>();
/** So long a try stands before the first page looks again. */
const GOOD_FOR = 60_000;

/** What a try is of: another one has to be tried again. */
function connection(who: Who): string {
  const s = who === "claude" ? cache.hookStatus : cache.agentStatus[who];
  return JSON.stringify([s?.installed, s?.stale, s?.hookReady, s?.events, who === "claude" && settings().hookEvents, !!cache.outOfReach]);
}

/** A check came to this; null: to nothing, and that is no pass. */
export function checked(who: Who, report: HealthReport | null): void {
  const passed = !!report && (who === "claude" ? claudeWorks(report, settings().hookEvents) : wholeWay(report));
  tried.set(who, { of: connection(who), passed, at: Date.now() });
}

export function checks(): Checks {
  return Object.fromEntries([...tried].filter(([who, it]) => it.of === connection(who)).map(([who, it]) => [who, it.passed]));
}

/**
 * Tries the way from one of the connected agents, unless that was just done. It is one for all of them: the relay, and
 * what listens for it here; whose entries are in order is read of each. True: it was tried.
 */
export function tryTheWay(): Promise<boolean> {
  return (trying ??= tryIt().finally(() => (trying = null)));
}

let trying: Promise<boolean> | null = null;

async function tryIt(): Promise<boolean> {
  const who: Who | undefined = cache.hookStatus?.installed ? "claude" : everyAgent().find((p) => cache.agentStatus[p]?.installed);
  const last = who && tried.get(who);
  if (!who || (last && last.of === connection(who) && Date.now() - last.at < GOOD_FOR)) return false;
  checked(who, await api.hooksHealth(who === "claude" ? undefined : who));
  return true;
}

/** Any connection does, Claude Code's among them: the mark in the sidebar. */
export function agentsNeedAttention(): boolean {
  const claude = cache.hookStatus;
  return !!cache.outOfReach || Object.values(checks()).includes(false) || needsAttention(claude && { mentionsUs: true, ...claude }, app.hooksLost) || claudeDiffers() || everyAgent().some(agentNeedsAttention);
}

/** All of them were looked at, and none is connected: Nobi has nobody to watch. */
export function watchesNobody(): boolean {
  if (!cache.hookStatusLoaded || !AGENT_PROVIDERS.every((p) => p in cache.agentStatus)) return false;
  return !cache.hookStatus?.installed && !everyAgent().some((p) => cache.agentStatus[p]?.installed);
}

/** Nobi is there for the user's agents, among others: then having none is worth a word. */
export const wantsAgents = () => settings().purpose !== "personal";

export async function loadCategories(): Promise<CategoryInfo[]> {
  if (!cache.categories) cache.categories = (await api.riskCategories()) ?? [];
  return cache.categories;
}

export function outcomeLabel(o: Evaluation["outcome"]): string {
  return t(`outcome.${o}`);
}

/**
 * Who decided (audit.rs `by`): user, hotkey, batch, phone, rule, trusted, session,
 * timeout, terminal, paused, busy, unseen, resolved — undelivered, an answer
 * given here that never reached Claude Code (the request had already ended) —
 * and, for a request handed back or left undecided, what took it over instead
 * of the terminal: Cursor's own prompt or the Claude app's dialog (pipe.rs
 * `host_of`) — or, for an agent Nobi only shows (`nobi-hook --agent <name>`),
 * the agent itself.
 */
export const BY_KEYS = [
  "user",
  "hotkey",
  "batch",
  "phone",
  "rule",
  "trusted",
  "session",
  "timeout",
  "terminal",
  "cursor",
  "app",
  "agent",
  "paused",
  "busy",
  "unseen",
  "resolved",
  "undelivered",
  "unattended",
  "quit",
  "auto",
  "bypass",
  "listed",
  "own",
] as const;

export function byLabel(by: string): string {
  return (BY_KEYS as readonly string[]).includes(by) ? t(`by.${by}` as MsgKey) : by;
}

/**
 * A finding's name in the UI language: by its category id through
 * `risk_categories` when the history recorded one, else the label as it was
 * recorded (in the language of that day). An id the engine no longer knows
 * keeps its recorded label too.
 */
export function findingLabel(category: string | undefined, recorded: string): string {
  if (!category) return recorded;
  return cache.categories?.find((c) => c.id === category)?.label ?? (recorded || category);
}

/**
 * Every finding of a history entry, named in the UI language where it can be,
 * each once (as audit.rs `findings_now` counts them). The ids are used only when
 * there is one per label, in the labels' order.
 */
export function findingLabels(e: { labels: string[]; categories?: string[] }): string[] {
  const ids = e.categories && e.categories.length === e.labels.length ? e.categories : null;
  const out: string[] = [];
  e.labels.forEach((recorded, i) => {
    const name = findingLabel(ids?.[i], recorded);
    if (!out.includes(name)) out.push(name);
  });
  return out;
}

export function policyLabel(p: string): string {
  return p === "trusted" || p === "normal" || p === "strict" ? t(`policy.${p}`) : p;
}

export function decisionLabel(d: string): string {
  return d === "allow" || d === "deny" || d === "none" || d === "ran" || d === "phone" ? t(`decision.${d}`) : d;
}

export function ceilingLabel(c: "none" | "low" | "medium"): string {
  return t(`ceiling.${c}`);
}
