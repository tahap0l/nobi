// What scripts and agents have said, as rows under the sessions: a question that was set aside, a line that fills up,
// and lines, each under its sender's name (core/said.ts). One line each; a press on one shows all it says.

import { rowsOf, type Said } from "../core/said";
import { State } from "../core/state";
import { fmtPercent } from "../i18n/core";
import { t } from "../i18n/island";
import { saidBy, SAYS, type AskedActions } from "./asked";
import { h, icon } from "./dom";
import { plainly, revealed } from "./island-reveal";

const AWAY = "M18 6 6 18M6 6l12 12";

interface Row {
  el: HTMLElement;
  sync(s: Said, now: number): void;
  fold(): void;
}

function ago(ms: number): string {
  const m = Math.floor(ms / 60_000);
  return m < 1 ? t("time.s", { n: Math.max(0, Math.round(ms / 1000)) }) : t("time.min", { n: m });
}

/** `turned`: it was unfolded, or folded again. */
function buildRow(s: Said, actions: AskedActions, turned: (row: Row, open: boolean) => void): Row {
  const side = h("span", { class: "said-side" });
  const mark = h("span", { class: "said-mark", "aria-hidden": "true" }, s.kind === "progress" ? null : icon(SAYS, 14));
  const whole = h("div", { class: "said-whole", hidden: true });
  const line = h(
    "button",
    { class: "said-line", type: "button", onclick: () => (s.kind === "ask" ? actions.turnTo(s.id) : show(!!whole.hidden)) },
    mark,
    h("span", { class: "said-from", text: saidBy(s), title: s.from }),
    h("span", { class: "said-text" }, plainly(s.title), s.body ? h("span", { class: "said-more", text: plainly(s.body.replace(/\s+/g, " ")) }) : null),
    side,
  );
  const show = (open: boolean) => {
    whole.hidden = !open;
    line.setAttribute("aria-expanded", String(open));
    if (open && !whole.childElementCount) {
      whole.append(h("div", {}, revealed(s.title, "prose")), ...(s.body ? [h("div", { class: "said-body" }, revealed(s.body, "prose"))] : []));
    }
    turned(row, open);
  };
  if (s.kind !== "ask") line.setAttribute("aria-expanded", "false");
  const el = h(
    "div",
    { class: "said-row", "data-kind": s.kind },
    line,
    s.kind === "ask"
      ? h("button", { class: "btn btn-small said-act", type: "button", text: t("ov.answer"), onclick: () => actions.turnTo(s.id) })
      : h("button", { class: "row-tool said-away", type: "button", title: t("said.away"), "aria-label": t("said.away"), onclick: () => actions.putAway(s.id) }, icon(AWAY, 13)),
    whole,
  );
  const row: Row = {
    el,
    sync(now, time) {
      const text = now.kind === "progress" ? fmtPercent(Math.floor(now.percent)) : ago(time - now.at);
      if (side.textContent !== text) side.textContent = text;
      if (now.kind === "progress") el.style.setProperty("--done", String(now.percent / 100));
    },
    fold: () => show(false),
  };
  return row;
}

/** The rows, and nothing at all while nobody has said anything. */
export function buildSaidRows(actions: AskedActions): { el: HTMLElement; sync(): void } {
  const el = h("div", { class: "said-rows", role: "group", "aria-label": t("said.rows"), hidden: true });
  const rows = new Map<number, Row>();
  // The one that is being read has more room, and lies in sight.
  let open: Row | null = null;
  const turned = (row: Row, isOpen: boolean) => {
    const before = open;
    open = isOpen ? row : before === row ? null : before;
    if (isOpen && before !== row) before?.fold();
    el.classList.toggle("reads", !!open);
    State.notify();
    const [top, end] = [row.el.offsetTop, row.el.offsetTop + row.el.offsetHeight];
    if (open === row) el.scrollTop = Math.min(top, Math.max(el.scrollTop, end - el.clientHeight));
  };
  return {
    el,
    sync() {
      const now = Date.now();
      const all = rowsOf(State.said);
      el.hidden = !all.length;
      el.classList.toggle("many", all.length > 4);
      for (const id of [...rows.keys()]) if (!all.some((s) => s.id === id)) rows.delete(id);
      const wanted = all.map((s) => {
        const row = rows.get(s.id) ?? buildRow(s, actions, turned);
        rows.set(s.id, row);
        row.sync(s, now);
        return row.el;
      });
      if (open && !wanted.includes(open.el)) {
        open = null;
        el.classList.remove("reads");
      }
      const there = [...el.children];
      if (there.length === wanted.length && there.every((node, i) => node === wanted[i])) return;
      const focused = el.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
      el.replaceChildren(...wanted);
      if (focused?.isConnected) focused.focus();
    },
  };
}
