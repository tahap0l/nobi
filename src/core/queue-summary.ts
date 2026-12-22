// What waits in the approval queue, said in one line: how many requests, and
// whether a HIGH or CRITICAL one is among them. Pure: it reads the list it is
// given (in arrival order) and never reorders the real queue.

export type QueueRiskLevel = "high" | "critical";

/** The part of a waiting request the summary reads. */
export interface QueueEntry {
  kind: string;
  requestId: string;
  risk?: { level?: unknown } | null;
}

export interface QueueSummary {
  /** Everything that waits: permission requests, questions and plans. */
  total: number;
  /** The highest level that needs attention among the permission requests; null below HIGH. */
  level: QueueRiskLevel | null;
  /** How many permission requests wait at `level`. */
  count: number;
  /**
   * The oldest request at `level`, when it is riskier than the open card: where
   * "go to the critical request" leads. Null when the open card is already at
   * that level, or nothing waits at HIGH or above.
   */
  jump: { requestId: string; level: QueueRiskLevel } | null;
}

const RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

/**
 * The level Rust gave a permission request, as a rank; -1 for a question or a
 * plan (their `risk` is a placeholder) and for a level this build does not know.
 */
function rank(e: QueueEntry | undefined): number {
  if (!e || e.kind !== "permission") return -1;
  const level = e.risk?.level;
  return typeof level === "string" && Object.prototype.hasOwnProperty.call(RANK, level) ? RANK[level] : -1;
}

/**
 * Sums the queue up. `arrivalOrder` is the waiting requests, oldest first;
 * `openId` is the request whose card is on screen (null when none is).
 */
export function queueSummary(arrivalOrder: readonly QueueEntry[], openId: string | null): QueueSummary {
  const total = arrivalOrder.length;
  let top = -1;
  for (const e of arrivalOrder) top = Math.max(top, rank(e));
  if (top < RANK.high) return { total, level: null, count: 0, jump: null };

  const level: QueueRiskLevel = top === RANK.critical ? "critical" : "high";
  const atTop = arrivalOrder.filter((e) => rank(e) === top);
  const open = openId == null ? undefined : arrivalOrder.find((e) => e.requestId === openId);
  const oldest = atTop[0];
  const jump = open && rank(open) < top && oldest.requestId !== open.requestId ? { requestId: oldest.requestId, level } : null;
  return { total, level, count: atTop.length, jump };
}
