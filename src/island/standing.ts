// The sessions that were there before the island: shown as it starts, not only once
// each of them does something (src-tauri/src/standing.rs).
//
// Claude Code says itself which of its sessions run. Of the other agents the island
// keeps which ones it knew, and shows those again whose process still runs. What
// they did since nobody knows: they stand there as idle until they are heard of.

import { IslandBridge, type StandingSession } from "../core/bridge";
import type { TreeName } from "../core/launcher";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { sessionFor } from "./hooks";

const KEY = "nobi.sessions";
/** As many as anybody has at once. */
const MOST = 24;
/** They are kept this long after the last change, all in one go. */
const KEEP_AFTER_MS = 4_000;

interface Kept {
  id: string;
  cwd: string;
  title: string;
  agent: string;
  terminal: string;
  branch: string;
  tree?: TreeName | null;
  parents: number[];
  pid: number;
  at: number;
}

/** Those worth keeping: Claude Code's say themselves that they are there, where it is new enough. */
function kept(s: Session): Kept | null {
  if (!s.agentPid || s.watched) return null;
  const { id, cwd, title, agent, terminal, branch, tree, parents, agentPid, lastEventAt } = s;
  return { id, cwd, title, agent, terminal, branch, tree, parents, pid: agentPid, at: lastEventAt };
}

let due: number | null = null;
let last = "";

function keep() {
  due = null;
  const list = State.sessions.map(kept).filter((k) => k !== null).sort((a, b) => b.at - a.at).slice(0, MOST);
  const text = JSON.stringify(list);
  if (text === last) return;
  last = text;
  try {
    localStorage.setItem(KEY, text);
  } catch {
    /* off or full: the next start waits for their events */
  }
}

function knownBefore(): Kept[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(isKept).slice(0, MOST) : [];
  } catch {
    return [];
  }
}

export function isKept(k: unknown): k is Kept {
  const o = (k ?? {}) as Record<string, unknown>;
  const texts = [o.id, o.cwd, o.title, o.agent, o.terminal, o.branch].every((v) => typeof v === "string");
  const tree = o.tree as TreeName | null | undefined;
  const named = !tree || (typeof tree.of === "string" && typeof tree.name === "string");
  const numbers = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v > 0;
  return texts && named && o.id !== "" && numbers(o.pid) && numbers(o.at) && Array.isArray(o.parents) && o.parents.every(numbers);
}

const STATES = { busy: "working", waiting: "elsewhere", idle: "idle" } as const;

/** Puts a session of Claude Code's on the list as its own file has it. */
export function showStanding(p: StandingSession): void {
  if (State.session(p.session_id)) return;
  const at = Math.min(p.since ?? Date.now(), Date.now());
  // As quiet as one that would have been taken off the list by now.
  if (Date.now() - at > State.settings.staleMinutes * 60_000 && p.status === "idle") return;
  const s = sessionFor(p);
  State.step(s, t("step.standing"));
  s.over = p.status === "idle";
  State.setState(s, STATES[p.status]);
  s.watched = true;
  s.lastEventAt = s.stateSince = at;
}

export function showKept(k: Kept): void {
  if (State.session(k.id) || Date.now() - k.at > State.settings.staleMinutes * 60_000) return;
  const s = sessionFor({ session_id: k.id, cwd: k.cwd, nobi_title: k.title, agent_name: k.agent || undefined, nobi_branch: k.branch, nobi_tree: k.tree ?? undefined });
  State.step(s, t("step.standing"));
  Object.assign(s, { parents: k.parents, agentPid: k.pid, terminal: k.terminal, lastEventAt: k.at, stateSince: k.at });
}

/** Once, as the island starts. From then on it keeps which ones there are. */
export async function restoreSessions(): Promise<void> {
  const before = knownBefore();
  const standing = await IslandBridge.sessionsStanding(before.map(({ id, pid, at }) => ({ id, pid, at })));
  for (const p of standing?.sessions ?? []) showStanding(p);
  const alive = new Set(standing?.alive);
  for (const k of before) if (alive.has(k.id)) showKept(k);
  State.notify();
  State.subscribe(() => void (due ??= window.setTimeout(keep, KEEP_AFTER_MS)));
}
