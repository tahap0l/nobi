// How far a session has come with what is limited, on one line of its page: how full its context is, with the way to
// empty it once that is worth a thought, the plan's two windows, and what the session has cost.

import type { CompactWay } from "../core/bridge";
import { current, tone, type PlanLimits, type WindowKey } from "../core/limits";
import type { SessionUsage } from "../core/state";
import { colon, fmtNum, fmtPercent } from "../i18n/core";
import { t } from "../i18n/island";
import { h } from "./dom";
import { resetNote } from "./limit-text";

/** From this much on there is something to gain by compacting, percent. */
export const COMPACT_FROM = 60;

const LABEL: Record<WindowKey, "use.fiveHour" | "use.sevenDay"> = { fiveHour: "use.fiveHour", sevenDay: "use.sevenDay" };

const part = (pct: number) => Math.max(0, Math.min(100, pct));

/** `way`: how the user can have it compacted now; null while a turn runs, or where that isn't known. */
export function gauges(usage: SessionUsage | null, limits: PlanLimits | null, way: CompactWay | null, compact: () => void, now = Date.now()): HTMLElement | null {
  const parts: HTMLElement[] = [];
  const used = usage?.context ?? null;
  const offers = way && used !== null && used >= COMPACT_FROM ? way : null;
  if (used !== null) {
    const fill = h("span", { class: `gauge-fill ${tone(part(used))}` });
    fill.style.width = `${part(used)}%`;
    const text = fmtPercent(part(used));
    parts.push(
      h(
        "div",
        { class: `gauge gauge-context ${tone(part(used))}`, title: usage!.model, role: "img", "aria-label": t("use.context") + colon() + text },
        h("span", { class: "gauge-label", text: t("use.context") }),
        h("span", { class: "gauge-bar" }, fill),
        h("span", { class: "gauge-pct", text }),
      ),
    );
    if (offers) {
      parts.push(h("button", {
        class: "btn btn-small gauge-compact", type: "button", "data-key": "compact", text: t(offers === "copies" ? "compact.copy" : "compact.do"),
        title: t(offers === "copies" ? "compact.copyTitle" : "compact.title"), onclick: compact,
      }));
    }
  }
  const quiet: HTMLElement[] = [];
  for (const key of ["fiveHour", "sevenDay"] as const) {
    const window = current(limits, key, now);
    if (!window) continue;
    const text = fmtPercent(part(window.used));
    const ring = h("span", { class: "gauge-ring", "aria-hidden": "true" });
    ring.style.setProperty("--used", (part(window.used) / 100).toFixed(3));
    quiet.push(h(
      "div",
      { class: `gauge gauge-plan ${tone(part(window.used))}`, title: window.resetsAt ? resetNote(window.resetsAt) : "" },
      ring, h("span", { class: "gauge-label", text: t(LABEL[key]) }), h("span", { class: "gauge-pct", text }),
    ));
  }
  if (!parts.length && !quiet.length) return null;
  // The button leaves the plan's windows no room beside the context.
  const rows = !!offers && quiet.length > 0;
  if (usage?.costUsd != null && usage.costUsd > 0) {
    const usd = fmtNum(usage.costUsd, 2);
    quiet.push(h("div", { class: "gauge gauge-cost", title: t("use.cost", { usd }), text: `$${usd}` }));
  }
  return h("div", { class: `gauges${rows ? " in-rows" : ""}` }, ...(parts.length ? [h("div", { class: "gauges-context" }, ...parts)] : []), ...(quiet.length ? [h("div", { class: "gauges-plan" }, ...quiet)] : []));
}
