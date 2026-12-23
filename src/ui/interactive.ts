// Pieces of the island for what a session did: the list of changed files with
// their diffs, and context and plan-limit meters. The question form
// (AskUserQuestion) is in questions.ts, the plan (ExitPlanMode) in plan.ts.
//
// Every string here comes from Claude, a file or a tool: text nodes only, never
// innerHTML.

import { IslandBridge } from "../core/bridge";
import { PILL_FROM, current, nearest, tone, type PlanLimits, type WindowKey } from "../core/limits";
import type { ReviewNote } from "../core/review";
import type { Edit, FileChange, SessionUsage } from "../core/state";
import { dateFormat, fmtNum, fmtPercent, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { lastPathComponent } from "../island/hooks";
import { h, icon } from "./dom";
import { revealed } from "./island-reveal";

// ── Changed files ─────────────────────────────────────────────────────────────

/**
 * A diff as coloured lines, with what would hide or reorder something in them
 * marked: a direction override in a changed line is how code can read one way
 * and run another.
 */
export function diffView(c: Pick<FileChange, "diff" | "cut">): HTMLElement {
  const pre = h("pre", { class: "diff" });
  for (const line of c.diff.split("\n")) {
    const cls = line.startsWith("@@") ? "d-hunk" : line.startsWith("+") ? "d-add" : line.startsWith("-") ? "d-del" : "d-ctx";
    pre.append(h("span", { class: cls }, revealed(line || " ")), "\n");
  }
  if (c.cut) pre.append(h("span", { class: "d-cut", text: t("ch.cut") }));
  return pre;
}

/** The session's changed files; a click on one opens or closes its diff. */
export function changeList(changes: FileChange[], open: Set<string>, toggle: (file: string) => void): HTMLElement {
  const list = h("div", { class: "changes" });
  for (const c of changes) {
    const row = h(
      "button",
      { class: `change-row${open.has(c.file) ? " open" : ""}`, type: "button", title: c.file },
      h("span", { class: "change-file", text: lastPathComponent(c.file) }),
      c.created ? h("span", { class: "change-new", text: t("ch.new") }) : null,
      h("span", { class: "grow" }),
      h("span", { class: "change-add", text: `+${c.added}` }),
      h("span", { class: "change-del", text: `−${c.removed}` }),
    );
    row.addEventListener("click", () => toggle(c.file));
    // Open the file itself in the editor: a separate button, not part of the row.
    const open_ = h("button", {
      class: "change-open",
      type: "button",
      title: t("ch.openFile"),
      "aria-label": `${t("ch.openFile")}: ${lastPathComponent(c.file)}`,
      text: "↗",
    });
    open_.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void IslandBridge.openChangedFile(c.file);
    });
    list.append(h("div", { class: "change-line", "data-file": c.file }, row, open_));
    if (open.has(c.file)) list.append(...editsView(c));
  }
  return list;
}

/** Every edit of a file, the newest first; with more than one, each under its time and its own count. */
function editsView(c: FileChange): HTMLElement[] {
  const edits: Edit[] = [
    { t: c.t, diff: c.diff, cut: c.cut, added: c.last?.added ?? c.added, removed: c.last?.removed ?? c.removed, created: c.created },
    ...(c.earlier ?? []),
  ];
  if (edits.length === 1) return [diffView(c)];
  const out = edits.flatMap((e) => [
    h(
      "div",
      { class: "edit-head" },
      h("span", { class: "edit-time", text: hm(e.t) }),
      h("span", { class: "change-add", text: `+${e.added}` }),
      h("span", { class: "change-del", text: `−${e.removed}` }),
    ),
    diffView(e),
  ]);
  if (c.dropped) out.push(h("div", { class: "edit-head", text: t("ch.dropped", { n: c.dropped }) }));
  return out;
}

// ── Look at this first ────────────────────────────────────────────────────────

/** Names shown of what a note counts; the rest is in its tooltip. */
const NAMED = 2;

/** What a note says, in one line. */
export function reviewText({ kind, n, what }: ReviewNote): string {
  const some = what.slice(0, NAMED).join(", ") + (what.length > NAMED ? " …" : "");
  return t(`rv.${kind}`, { n, what: some });
}

/** What deserves a look first among the changes; each line leads to its file's edits. */
export function reviewList(notes: ReviewNote[], show: (file: string) => void): HTMLElement {
  return h(
    "div",
    { class: "review" },
    h("div", { class: "detail-sub", text: t("rv.title") }),
    ...notes.map((note) => {
      const line = h("span", { class: "review-text" });
      line.append(revealed(reviewText(note)));
      return h(
        "button",
        { class: `review-row is-${note.kind}`, type: "button", title: [note.file, ...note.what].join("\n"), onclick: () => show(note.file) },
        icon(FLAG, 13),
        line,
        h("span", { class: "review-file", text: lastPathComponent(note.file) }),
      );
    }),
  );
}

const FLAG = "M5 21V4M5 4h11l-2 4 2 4H5";

// ── Usage ─────────────────────────────────────────────────────────────────────

function hm(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * When a plan window resets: the clock time today, "tomorrow 17:14", the
 * weekday within a week ("Tue 17:14"), else the date — a weekly window can be
 * days away.
 */
function resetNote(ms: number, now = new Date()): string {
  const at = hm(ms);
  const d = new Date(ms);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(d) - midnight(now)) / 86_400_000);
  if (days <= 0) return t("use.resets", { at });
  if (days === 1) return t("use.resetsOn", { day: t("use.tomorrow"), at });
  const day = dateFormat(days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" }, getLang()).format(d);
  return t("use.resetsOn", { day, at });
}

function meter(label: string, pct: number, note: string): HTMLElement {
  const p = Math.max(0, Math.min(100, pct));
  const fill = h("span", { class: `meter-fill ${tone(p)}` });
  fill.style.width = `${p}%`;
  return h(
    "div",
    { class: "meter", title: note },
    h("span", { class: "meter-label", text: label }),
    h("span", { class: "meter-pct", text: fmtPercent(p) }),
    h("span", { class: "meter-bar" }, fill),
  );
}

const WINDOW_LABEL: Record<WindowKey, "use.fiveHour" | "use.sevenDay"> = { fiveHour: "use.fiveHour", sevenDay: "use.sevenDay" };

/**
 * Context use for a session and the plan's 5-hour and weekly windows. A window
 * that has reset since Claude Code last reported it is left out: its numbers
 * belong to the window before.
 */
export function usageView(usage: SessionUsage | null, limits: PlanLimits | null, now = Date.now()): HTMLElement | null {
  const rows: HTMLElement[] = [];
  if (usage?.context != null) rows.push(meter(t("use.context"), usage.context, usage.model));
  for (const key of ["fiveHour", "sevenDay"] as const) {
    const w = current(limits, key, now);
    if (w) rows.push(meter(t(WINDOW_LABEL[key]), w.used, w.resetsAt ? resetNote(w.resetsAt) : ""));
  }
  if (!rows.length) return null;
  if (usage?.costUsd != null && usage.costUsd > 0) {
    const usd = fmtNum(usage.costUsd, 2);
    rows.push(
      h(
        "div",
        { class: "meter", title: t("use.cost", { usd }) },
        h("span", { class: "meter-label", text: t("use.costLabel") }),
        h("span", { class: "meter-cost", text: `≈ $${usd}` }),
      ),
    );
  }
  return h("div", { class: "usage" }, ...rows);
}

/**
 * The header's short form: the running window nearest its cap, named — a week
 * at 92 % says more than a fresh 5-hour window at 10 %.
 */
export function limitSummary(limits: PlanLimits | null, now = Date.now()): string {
  const near = nearest(limits, now);
  if (!near) return "";
  const pct = Math.round(near.window.used);
  return t(near.key === "fiveHour" ? "use.shortFive" : "use.shortWeek", { pct });
}

/**
 * The compact island's chip: the window nearest its cap once it is
 * `PILL_FROM` % used, with when it resets on hover. Null below that.
 */
export function limitChip(limits: PlanLimits | null, now = Date.now()): { text: string; title: string; tone: string } | null {
  const near = nearest(limits, now);
  if (!near || near.window.used < PILL_FROM) return null;
  const pct = Math.round(near.window.used);
  const reset = near.window.resetsAt ? resetNote(near.window.resetsAt) : "";
  const named = t(near.key === "fiveHour" ? "use.shortFive" : "use.shortWeek", { pct });
  return {
    text: t(near.key === "fiveHour" ? "use.chipFive" : "use.chipWeek", { pct }),
    title: reset ? `${named} · ${reset}` : named,
    tone: tone(pct),
  };
}
