// What starts later, and again, as rows of one line each (core/planned.ts): on the island under the sessions, quietly, and all
// of them in the launcher. A press on one shows the whole of it and what can be done: start it now, change it, let one that
// comes again rest, take it off the list. One that couldn't start says why, and can be started there.

import { Bridge } from "../core/bridge";
import { comesAgain, Plans, type Planned } from "../core/planned";
import { momentSaid, notPlanned, projectOf, sealSaid, standsSaid, startsSaid, titleOf } from "../core/planned-said";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { p } from "../i18n/planned";
import { planWaits } from "../island/planned";
import { h, icon } from "./dom";
import { plainly, revealed } from "./island-reveal";
import { CLOCK_ICON } from "./when-row";

const AGAIN_ICON = "M4 11a8 8 0 0 1 13.7-4.6L20 8.5M20 4v4.5h-4.5M20 13a8 8 0 0 1-13.7 4.6L4 15.5M4 20v-4.5h4.5";
/** "Delete" is asked back for so long. */
const SURE_MS = 3_000;

export interface PlannedActions {
  /** The launcher comes up with it, to be changed there. */
  changePlanned(one: Planned): void;
  showSession(id: string): void;
}

interface Row {
  el: HTMLElement;
  sync(one: Planned, now: Date): void;
  fold(): void;
}

/** What one asks of its user comes first, then what is on its way, what waits for a session that works, and then the next. */
function byNeed(a: Planned, b: Planned): number {
  const rank = (one: Planned) => (one.asks ? 0 : one.begins || one.run ? 1 : one.paused ? 4 : one.next ? 3 : 2);
  return rank(a) - rank(b) || (a.next ?? 0) - (b.next ?? 0) || a.id - b.id;
}

/** Those a quiet row stands for: what starts once, and what has something to ask. What comes again is in the launcher. */
const quiet = (one: Planned): boolean => !comesAgain(one) || !!one.asks;

function buildRow(id: number, actions: PlannedActions, turned: (row: Row, open: boolean) => void): Row {
  let now: Planned;
  let said = "";
  let sureUntil = 0;
  const mark = h("span", { class: "plan-mark", "aria-hidden": "true" });
  const title = h("span", { class: "plan-title" });
  const place = h("span", { class: "plan-place" });
  const side = h("span", { class: "plan-side" });
  const last = h("span", { class: "plan-last", hidden: true });
  const line = h("button", { type: "button", class: "plan-line", "aria-expanded": "false", onclick: () => show(!!whole.hidden) }, mark, h("span", { class: "plan-main" }, title, place), side, last);
  /** The one thing that settles what it asks: it starts after all, or its days go on. */
  const act = h("button", { type: "button", class: "btn btn-small plan-act", hidden: true, onclick: () => void (now.asks?.is === "failed" ? rest(false) : start()) });
  const why = h("div", { class: "plan-why", role: "status", hidden: true });
  const whole = h("div", { class: "plan-whole", hidden: true });
  const el = h("div", { class: "plan-row" }, line, act, why, whole);

  const start = async () => {
    try {
      await Bridge.plannedStart(id);
      say("");
    } catch (err) {
      say(notPlanned(err));
    }
  };
  const rest = (on: boolean) => Bridge.plannedPause(id, on).then(Plans.heard);
  const say = (text: string) => {
    why.textContent = text;
    why.hidden = !text;
    State.notify();
  };
  const show = (open: boolean) => {
    whole.hidden = !open;
    line.setAttribute("aria-expanded", String(open));
    el.classList.toggle("open", open);
    if (open) paintWhole();
    turned(row, open);
  };
  const button = (text: string, press: () => void, cls = "") => h("button", { type: "button", class: `btn btn-small btn-ghost ${cls}`, text, onclick: press });

  function paintWhole() {
    const { wish, files, awake, paused } = now;
    const facts = [
      now.asks ? `${now.agent} · ${projectOf(now)}` : "",
      comesAgain(now) || (now.asks && now.asks.is !== "missed") ? startsSaid(now.when) : "",
      wish.tree ? t("as.newTree") : "", ...files, awake ? p("awake") : "",
    ].filter(Boolean);
    const session = now.run?.session;
    const sure = performance.now() < sureUntil;
    const focused = [...whole.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
    whole.replaceChildren(
      h("div", { class: "plan-text" }, revealed(wish.prompt, "prose")),
      h("div", { class: "plan-facts", text: facts.join(" · "), hidden: !facts.length }),
      h("div", { class: "plan-acts" },
        now.run || now.begins
          ? session && State.session(session) ? button(t("ov.details"), () => actions.showSession(session)) : null
          // Where it asks, that stands on its line already.
          : now.asks && now.asks.is !== "failed" ? null : button(p("start"), () => void start()),
        button(p("change"), () => actions.changePlanned(now)),
        comesAgain(now) ? button(p(paused ? "goOn" : "pause"), () => void rest(!paused)) : null,
        button(p(sure ? "sure" : "drop"), () => {
          if (performance.now() < sureUntil) return void Bridge.plannedDrop(id).then(Plans.heard);
          sureUntil = performance.now() + SURE_MS;
          window.setTimeout(() => { if (!whole.hidden) paintWhole(); }, SURE_MS + 20);
          paintWhole();
        }, sure ? "danger" : "")),
    );
    if (focused >= 0) whole.querySelectorAll<HTMLButtonElement>("button")[focused]?.focus();
  }

  const row: Row = {
    el,
    sync(one, at) {
      now = one;
      const stands = standsSaid(one, planWaits(one), at);
      const seal = one.last?.seal ?? "";
      const end = one.last ? [sealSaid(seal), momentSaid(one.last.at, at)].filter(Boolean).join(" · ") : "";
      const key = JSON.stringify([one, stands, end]);
      if (key === said) return;
      said = key;
      el.dataset.is = stands.is;
      mark.replaceChildren(icon(comesAgain(one) ? AGAIN_ICON : CLOCK_ICON, 14));
      title.textContent = plainly(titleOf(one));
      place.textContent = `${one.agent} · ${projectOf(one)}`;
      // What it asks needs the room.
      place.hidden = !!one.asks;
      side.textContent = stands.says;
      side.title = stands.says;
      last.hidden = !end;
      last.replaceChildren(h("i", { class: "plan-seal", "data-seal": seal }), h("b", { text: end }), one.says ? h("span", { text: plainly(one.says) }) : "");
      act.hidden = stands.is !== "asks" || !!one.run;
      act.textContent = one.asks?.is === "failed" ? p("goOn") : t("as.start");
      if (!whole.hidden) paintWhole();
    },
    fold: () => show(false),
  };
  return row;
}

/** `all`: every one of them; else only what is worth a place under the sessions, one line until more are asked for. */
export function buildPlannedRows(actions: PlannedActions, all: boolean): { el: HTMLElement; sync(): void } {
  const list = h("div", { class: "plan-list" });
  const more = h("button", { type: "button", class: "plan-more", "aria-expanded": "false", hidden: true, onclick: () => {
    unfolded = !unfolded;
    sync();
    State.notify();
  } });
  const el = h("div", { class: `plan-rows${all ? "" : " quiet"}`, role: "group", "aria-label": p("title"), hidden: true }, list, more);
  const rows = new Map<number, Row>();
  let open: Row | null = null;
  let unfolded = false;
  const turned = (row: Row, isOpen: boolean) => {
    const before = open;
    open = isOpen ? row : before === row ? null : before;
    if (isOpen && before !== row) before?.fold();
    el.classList.toggle("reads", !!open);
    State.notify();
    if (open !== row) return;
    const [top, end] = [row.el.offsetTop, row.el.offsetTop + row.el.offsetHeight];
    list.scrollTop = Math.min(top, Math.max(list.scrollTop, end - list.clientHeight));
  };
  function sync() {
    const now = new Date();
    const wanted = Plans.all().filter((one) => all || quiet(one)).sort(byNeed);
    // One that asks is never behind the others, and no line says that there is one line more.
    const first = Math.max(wanted.length === 2 ? 2 : 1, wanted.filter((one) => one.asks).length);
    const shown = all || unfolded ? wanted : wanted.slice(0, first);
    for (const id of [...rows.keys()]) if (!shown.some((one) => one.id === id)) rows.delete(id);
    const els = shown.map((one) => {
      const row = rows.get(one.id) ?? buildRow(one.id, actions, turned);
      rows.set(one.id, row);
      row.sync(one, now);
      return row.el;
    });
    if (open && !els.includes(open.el)) {
      open = null;
      el.classList.remove("reads");
    }
    el.hidden = !els.length;
    const hidden = wanted.length - shown.length;
    more.hidden = all || wanted.length <= first;
    const word = hidden ? p("more", { n: hidden }) : "";
    if (more.textContent !== word) more.replaceChildren(word || icon("M6 15l6-6 6 6", 12));
    more.setAttribute("aria-expanded", String(unfolded));
    more.setAttribute("aria-label", word || p("title"));
    const there = [...list.children];
    if (there.length === els.length && there.every((node, i) => node === els[i])) return;
    const focused = list.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    list.replaceChildren(...els);
    if (focused?.isConnected) focused.focus();
  }
  return { el, sync };
}
