// Plan limits as the agents report them (Claude Code by its status line, Codex by
// what it writes down of each answer), and those that are asked for (plans.ts): which
// window has reset, which one a single line names, when one is worth a word, and what
// is kept for the next start. Pure: no DOM, no storage of its own.

/** A plan's window: percent used, when it resets and when it was read (ms). */
export interface LimitWindow {
  used: number;
  resetsAt: number | null;
  at: number;
  /** The session that said it. */
  by?: string;
}

export interface PlanLimits {
  fiveHour: LimitWindow | null;
  sevenDay: LimitWindow | null;
  day?: LimitWindow | null;
  month?: LimitWindow | null;
  /** What a key may spend in all: it never begins anew. */
  budget?: LimitWindow | null;
  /** When any of them was last reported (ms). */
  at: number;
}

/** The shortest first: of two that are as full, it stops work first. */
export const WINDOWS = ["fiveHour", "day", "sevenDay", "month", "budget"] as const;
export type WindowKey = (typeof WINDOWS)[number];

/** Whose plan: a claude.ai one, the one Codex runs on, and those that are asked what is left (plans.ts). */
export const PLAN_NAMES = ["claude", "codex", "kimi", "grok", "openrouter"] as const;
export type PlanName = (typeof PLAN_NAMES)[number];
export type Plans = Partial<Record<PlanName, PlanLimits | null>>;

/** The plan an agent's session uses up, by its name on the island ("" is Claude Code). */
export function planOf(agent: string): PlanName | null {
  const of: Partial<Record<string, PlanName>> = { "": "claude", Codex: "codex", Kimi: "kimi", Grok: "grok" };
  return of[agent] ?? null;
}

/** How long each window runs: a reading without a reset time is trusted this long. */
const SPAN: Record<WindowKey, number> = {
  fiveHour: 5 * 3_600_000, day: 86_400_000, sevenDay: 7 * 86_400_000, month: 30 * 86_400_000, budget: 30 * 86_400_000,
};

/** Two reports of one window name its end a few seconds apart. */
const SAME_RESET = 90_000;

/** From this much use on, the compact island names the window too. */
export const PILL_FROM = 80;

/**
 * The window as it stands at `now`: null once it has reset — its numbers belong
 * to the window before — or, with no reset time, once a whole window has passed
 * since it was read.
 */
export function current(limits: PlanLimits | null, key: WindowKey, now: number): LimitWindow | null {
  const w = limits?.[key] ?? null;
  if (!w) return null;
  return (w.resetsAt ?? w.at + SPAN[key]) > now ? w : null;
}

/**
 * The running window nearest its cap: the one a single line names. A tie goes
 * to the shorter window, the one that stops work first.
 */
export function nearest(limits: PlanLimits | null, now: number): { key: WindowKey; window: LimitWindow } | null {
  let first: { key: WindowKey; window: LimitWindow } | null = null;
  for (const key of WINDOWS) {
    const window = current(limits, key, now);
    if (window && (!first || window.used > first.window.used)) first = { key, window };
  }
  return first;
}

/** The same over every plan: the window that runs out first, and whose it is. */
export function nearestOf(plans: Plans, now: number): { plan: PlanName; key: WindowKey; window: LimitWindow } | null {
  let first: { plan: PlanName; key: WindowKey; window: LimitWindow } | null = null;
  for (const plan of PLAN_NAMES) {
    const near = nearest(plans[plan] ?? null, now);
    if (near && (!first || near.window.used > first.window.used)) first = { plan, ...near };
  }
  return first;
}

/** Use that is worth a word of its own, once per window. */
export const WORTH_A_WORD = [80, 95] as const;

/** The windows that `next` takes over one of those lines, `prev` being what was known before. */
export function crossed(prev: PlanLimits | null, next: PlanLimits | null, now: number): { key: WindowKey; window: LimitWindow }[] {
  return WINDOWS.flatMap((key) => {
    const window = current(next, key, now);
    if (!window) return [];
    const was = current(prev, key, now);
    // Another window than the one before starts at nothing.
    const same = was && (was.resetsAt == null || window.resetsAt == null || Math.abs(window.resetsAt - was.resetsAt) <= SAME_RESET);
    return WORTH_A_WORD.some((line) => window.used >= line && (same ? was.used : 0) < line) ? [{ key, window }] : [];
  });
}

/** Meter colours: green, then amber from 70 %, red from 90 %. */
export function tone(pct: number): "ok" | "warm" | "hot" {
  return pct >= 90 ? "hot" : pct >= 70 ? "warm" : "ok";
}

/**
 * Which of two readings of a window holds. Every session reports what *it* was told
 * with its last answer, and says it again whenever its status line is redrawn: one that
 * has been idle for an hour still says 41 % while the plan stands at 92.
 *
 * So a window that ends later is a newer one, and within a window use only grows: the
 * higher number holds, unless the session that said it says less now (a larger plan).
 */
function believed(known: LimitWindow | null, told: LimitWindow | null, now: number): LimitWindow | null {
  if (!told) return known;
  if (told.resetsAt != null && told.resetsAt <= now) return known;
  if (!known) return told;
  if (known.resetsAt == null || told.resetsAt == null) return told.resetsAt == null && known.resetsAt != null ? known : told;
  const later = told.resetsAt - known.resetsAt;
  if (Math.abs(later) > SAME_RESET) return later > 0 ? told : known;
  return told.used >= known.used || (told.by !== undefined && told.by === known.by) ? told : known;
}

/**
 * A new report. A window it doesn't carry keeps its last reading while that
 * still runs; a report with neither changes nothing (an API-key session has no
 * plan windows, and says nothing about the plan's).
 */
export function update(prev: PlanLimits | null, fiveHour: LimitWindow | null, sevenDay: LimitWindow | null, now: number): PlanLimits | null {
  if (!fiveHour && !sevenDay) return prev;
  return {
    fiveHour: believed(current(prev, "fiveHour", now), fiveHour, now),
    sevenDay: believed(current(prev, "sevenDay", now), sevenDay, now),
    at: now,
  };
}

/** The furthest a reset can sensibly be: past it, the time isn't one (milliseconds sent as seconds). */
const MAX_RESET_AHEAD = 400 * 86_400_000;

/**
 * One window of a status line event (`used` percent, `resets_at` in epoch
 * seconds). A percentage outside 0–200 is no reading; a reset time that can't
 * be one is dropped and the window holds for its length instead.
 */
export function fromEvent(w: { used?: unknown; resets_at?: unknown } | undefined, now: number, by?: string): LimitWindow | null {
  if (!w || !finite(w.used) || w.used < 0 || w.used > 200) return null;
  const reset = finite(w.resets_at) ? w.resets_at * 1000 : null;
  const resetsAt = reset != null && reset > now - 86_400_000 && reset < now + MAX_RESET_AHEAD ? reset : null;
  return { used: w.used, resetsAt, at: now, ...(by ? { by } : {}) };
}

/**
 * Limits kept from the last run (localStorage), if they still say something:
 * anything malformed is dropped, and so is a window that has reset since.
 */
export function restore(text: string | null, now: number): Plans {
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : null;
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object") return {};
  // Before 4.6 there was Claude's plan alone.
  const kept = raw as Record<string, unknown>;
  if ("fiveHour" in kept || "sevenDay" in kept) return { claude: restorePlan(kept, now) };
  return Object.fromEntries(PLAN_NAMES.filter((plan) => plan in kept).map((plan) => [plan, restorePlan(kept[plan], now)]));
}

function restorePlan(raw: unknown, now: number): PlanLimits | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const window = (v: unknown): LimitWindow | null => {
    if (!v || typeof v !== "object") return null;
    const { used, resetsAt, at } = v as Record<string, unknown>;
    if (!finite(used) || !finite(at) || used < 0 || used > 200) return null;
    // A reading from the future (a clock set back) counts from now.
    return { used, resetsAt: finite(resetsAt) && resetsAt < now + MAX_RESET_AHEAD ? resetsAt : null, at: Math.min(at, now) };
  };
  const read = Object.fromEntries(WINDOWS.map((key) => [key, window(r[key])])) as unknown as PlanLimits;
  const runs = WINDOWS.flatMap((key) => {
    const one = current(read, key, now);
    return one ? [[key, one] as const] : [];
  });
  return runs.length ? { fiveHour: null, sevenDay: null, ...Object.fromEntries(runs), at: Math.max(...runs.map(([, one]) => one.at)) } : null;
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
