// Pieces of the island for what a session did: the list of changed files with
// their diffs, and context and plan-limit meters. The question form
// (AskUserQuestion) is in questions.ts, the plan (ExitPlanMode) in plan.ts.
//
// Every string here comes from Claude, a file or a tool: text nodes only, never
// innerHTML.

import { IslandBridge } from "../core/bridge";
import { farOf } from "../core/far";
import type { ReviewNote } from "../core/review";
import type { Edit, FileChange } from "../core/state";
import { colon } from "../i18n/core";
import { t } from "../i18n/island";
import { lastPathComponent } from "../island/hooks";
import { h, icon } from "./dom";
import { revealed } from "./island-reveal";
import { hm } from "./limit-text";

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

const OUT = "M8 16L17 7M9.5 7H17v7.5";

/** The session's changed files; a click on one opens or closes its diff. */
export function changeList(changes: FileChange[], open: Set<string>, toggle: (file: string) => void): HTMLElement {
  const list = h("div", { class: "changes" });
  for (const c of changes) {
    const row = h(
      "button",
      { class: `change-row${open.has(c.file) ? " open" : ""}`, type: "button", title: c.file },
      h("span", { class: "change-file", text: lastPathComponent(c.file) }),
      c.gone ? h("span", { class: "change-new", text: t("ch.gone") }) : c.created ? h("span", { class: "change-new", text: t("ch.new") }) : null,
      h("span", { class: "grow" }),
      c.added ? h("span", { class: "change-add", text: `+${c.added}` }) : null,
      c.removed ? h("span", { class: "change-del", text: `−${c.removed}` }) : null,
    );
    row.addEventListener("click", () => toggle(c.file));
    // Open the file itself in the editor: a separate button, not part of the row. One on another machine no editor here has.
    const open_ = farOf(c.file) ? null : h(
      "button",
      { class: "change-open", type: "button", title: t("ch.openFile"), "aria-label": t("ch.openFile") + colon() + lastPathComponent(c.file) },
      icon(OUT, 13),
    );
    open_?.addEventListener("click", (ev) => {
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
