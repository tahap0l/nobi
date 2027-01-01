// "Scheduled", in the launcher: all that starts later and again (planned-rows.ts), folded away like the other parts below the
// box, and a few things to begin with. Each of those is a text for the box and a time beside it, for its user to change.

import { MOST_PLANNED, Plans, type Planned, type Starts } from "../core/planned";
import { State } from "../core/state";
import { p } from "../i18n/planned";
import { h, icon } from "./dom";
import { buildPlannedRows } from "./planned-rows";

const LIST_ICON = "M5 5h14v15H5zM5 9.5h14M9 3v4M15 3v4M8.5 14h3";
const PLUS_ICON = "M12 5v14M5 12h14";

/** A Monday: a rhythm of weeks needs a day it began on. */
const SINCE = "2026-01-05";
const on = (days: number[], time: string): Starts => ({ on: "again", time, rule: { every: "week", on: days, since: SINCE } });
/** What a few people let an agent do again and again. None of it sends anything or changes what others see. */
const BEGINNINGS = [
  { id: "ci", when: on([1, 2, 3, 4, 5], "09:00") },
  { id: "deps", when: on([1], "10:00") },
  { id: "log", when: on([5], "17:00") },
  { id: "issues", when: on([1], "09:00") },
] as const;

export interface PlannedFold {
  el: HTMLElement;
  sync(on: boolean): void;
}

export interface FoldHost {
  changed(): void;
  back(): void;
  change(one: Planned): void;
  /** This text stands in the box, to start then. */
  begin(text: string, when: Starts, name: string): void;
  showSession(id: string): void;
}

export function buildPlannedFold(host: FoldHost): PlannedFold {
  let open = false;
  const fold = h("button", { class: "asst-chip", type: "button", "aria-expanded": "false" }, h("span"));
  const rows = buildPlannedRows({ changePlanned: host.change, showSession: host.showSession }, true);
  const beginnings = h("div", { class: "asst-choices plan-begin" }, ...BEGINNINGS.map(({ id, when }) =>
    h("button", { type: "button", class: "asst-chip asst-with", title: p(`t.${id}.text`), onclick: () => host.begin(p(`t.${id}.text`), when, p(`t.${id}`)) }, icon(PLUS_ICON, 11), h("span", { text: p(`t.${id}`) }))));
  const sheet = h("div", { class: "plan-sheet", hidden: true }, rows.el, beginnings);
  const el = h("div", { class: "notes", hidden: true }, h("div", { class: "asst-row" }, icon(LIST_ICON, 14), h("div", { class: "asst-choices" }, fold)), sheet);
  const sync = (is: boolean) => {
    const n = Plans.all().length;
    const asks = Plans.all().some((one) => one.asks);
    el.hidden = !is;
    const text = n ? `${p("title")} · ${n}` : p("title");
    if (fold.textContent !== text) fold.replaceChildren(h("span", { text }));
    fold.classList.toggle("on", open);
    fold.classList.toggle("asks", asks && !open);
    fold.setAttribute("aria-expanded", String(open));
    sheet.hidden = !open;
    beginnings.hidden = Plans.all().filter((one) => one.when.on === "again").length >= MOST_PLANNED;
    if (open) rows.sync();
  };
  fold.addEventListener("click", () => {
    open = !open;
    sync(!el.hidden);
    host.changed();
    State.notify();
    if (!open) host.back();
  });
  return { el, sync };
}
