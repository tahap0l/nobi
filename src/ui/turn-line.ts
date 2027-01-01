// The last turn's summary as text (core/session-summary.ts): only counts and a
// duration, never a file name or a command, so it is safe in a notification.

import { asksYou } from "../core/attention";
import { stillRunning } from "../core/left";
import { stopSays } from "../core/plan-stop";
import type { TurnSummary } from "../core/session-summary";
import type { Session } from "../core/state";
import { t } from "../i18n/island";
import { hm } from "./limit-text";

function took(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return t("time.s", { n: Math.max(0, Math.round(ms / 1000)) });
  if (m < 60) return t("time.min", { n: m });
  return t("time.hmin", { h: Math.floor(m / 60), m: m % 60 });
}

export function turnParts(s: TurnSummary): string[] {
  return [
    s.files ? t("turn.files", { n: s.files }) : null,
    s.added || s.removed ? `+${s.added} \u2212${s.removed}` : null,
    s.deleted ? t("turn.deleted", { n: s.deleted }) : null,
    s.tools ? t("sd.tools", { n: s.tools }) : null,
    s.approved ? t("sd.allowed", { n: s.approved }) : null,
    s.denied ? t("sd.denied", { n: s.denied }) : null,
    s.automatic ? t("sd.auto", { n: s.automatic }) : null,
    s.unasked ? t("sd.unasked", { n: s.unasked }) : null,
    s.ms >= 1000 ? took(s.ms) : null,
  ].filter((x): x is string => !!x);
}

export const turnLine = (s: TurnSummary): string => turnParts(s).join(" · ");

/**
 * A session whose turn is over, in one line: it is done, and so many things it left running aren't; it asks something; a
 * plan's limit holds it, and until when; or it failed.
 */
export function overLine(s: Session, now = Date.now()): string {
  const { name, limit } = s;
  if (limit) {
    const says = stopSays(limit, now);
    if (says === "enter") return t("fl.limitEnter", { name });
    return says === "goesOn" && limit.at !== null ? t("fl.limitGoesOn", { name, at: hm(limit.at) }) : t("fl.rateLimit", { name });
  }
  if (s.state === "error" || s.state === "ratelimit") return t("fl.failed", { name });
  if (asksYou(s)) return t("toast.question", { name });
  const n = stillRunning(s);
  return n ? t("fl.finishedLeft", { name, n }) : t("fl.finished", { name });
}
