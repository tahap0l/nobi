// The weekly recap: which week it covers, when it is due, and the shape Rust
// sends (`island_recap`, audit.rs `Recap`). Pure: no DOM, no storage of its own.

/** One day of the recap, as the history counts it. */
export interface RecapDay {
  /** YYYY-MM-DD, local. */
  date: string;
  allow: number;
  deny: number;
  none: number;
}

/** Last week's numbers from the history (audit.rs `Recap`). No command, path or message. */
export interface Recap {
  total: number;
  allowed: number;
  denied: number;
  unanswered: number;
  /** Decided without a person: rule, trusted project or session grant. */
  automatic: number;
  /** HIGH and CRITICAL requests. */
  serious: number;
  days: RecapDay[];
  topProject: [string, number] | null;
  topTool: [string, number] | null;
  /** Median time a person took to decide, ms. */
  medianMs: number;
}

/** From this hour on a Monday, the week before is due. */
export const RECAP_HOUR = 8;

/** Monday 0 … Sunday 6. */
function weekday(d: Date): number {
  return (d.getDay() + 6) % 7;
}

/**
 * The eight local midnights of the week before `now`'s: Monday 00:00 to the
 * next Monday 00:00, as this clock has them — a day with a clock change is 23
 * or 25 hours long, as Rust expects (audit.rs `local_midnights`).
 */
export function lastWeek(now: Date): number[] {
  const first = now.getDate() - weekday(now) - 7;
  return Array.from({ length: 8 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), first + i).getTime());
}

/** A week's name for "seen": its Monday's local date, YYYY-MM-DD. */
export function weekId(starts: number[]): string {
  const d = new Date(starts[0]);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * The week whose recap is due at `now`, or null: from Monday `RECAP_HOUR`:00
 * the week before is due until it has been seen, any day of the week.
 */
export function recapDue(now: Date, seen: string | null): string | null {
  if (weekday(now) === 0 && now.getHours() < RECAP_HOUR) return null;
  const week = weekId(lastWeek(now));
  return week === seen ? null : week;
}

/** The day with the most requests (the earliest on a tie), or null for a week without any. */
export function busiestDay(days: RecapDay[]): number | null {
  let best: number | null = null;
  let most = 0;
  days.forEach((d, i) => {
    const n = d.allow + d.deny + d.none;
    if (n > most) {
      most = n;
      best = i;
    }
  });
  return best;
}

/** What Rust sent, if it is a recap: anything else is none. */
export function asRecap(v: unknown): Recap | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const counts = ["total", "allowed", "denied", "unanswered", "automatic", "serious", "medianMs"];
  if (!counts.every((k) => typeof r[k] === "number" && Number.isFinite(r[k]) && (r[k] as number) >= 0)) return null;
  if (!Array.isArray(r.days) || r.days.length !== 7) return null;
  const top = (x: unknown): [string, number] | null =>
    Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "number" ? [x[0], x[1]] : null;
  const days: RecapDay[] = [];
  for (const d of r.days as unknown[]) {
    if (!d || typeof d !== "object") return null;
    const { date, allow, deny, none } = d as Record<string, unknown>;
    if (typeof date !== "string" || ![allow, deny, none].every((n) => typeof n === "number" && n >= 0)) return null;
    days.push({ date, allow: allow as number, deny: deny as number, none: none as number });
  }
  return {
    total: r.total as number,
    allowed: r.allowed as number,
    denied: r.denied as number,
    unanswered: r.unanswered as number,
    automatic: r.automatic as number,
    serious: r.serious as number,
    days,
    topProject: top(r.topProject),
    topTool: top(r.topTool),
    medianMs: r.medianMs as number,
  };
}
