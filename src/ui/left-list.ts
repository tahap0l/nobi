// "Still running" on a session's page: what its agent left behind, each with the way to its page and an end to it.

import type { Left } from "../core/bridge";
import { hasPage, sameLeft } from "../core/left";
import { t } from "../i18n/island";
import { h, icon } from "./dom";
import { revealed } from "./island-reveal";

export interface LeftActions {
  /** Opens a port of it in the browser. */
  openPort(sessionId: string, left: Left, port: number): void;
  /** Has it end; resolves once that is done, or nothing more is to be expected. */
  stopLeft(sessionId: string, left: Left): Promise<void>;
}

const OPEN = "M8 16L17 7M9.5 7H17v7.5";
const STOP = "M6 6h12v12H6z";
/** How long the question on a button stands. */
const SURE_MS = 3_000;
/** More ports than this are a number. */
const PORTS = 2;

interface Row {
  el: HTMLElement;
  left: Left;
  paint(left: Left): void;
  tick(now: number): void;
}

/** `ago`: how long something has been going on, in the page's words. */
export function buildLeftList(actions: LeftActions, ago: (ms: number) => string): { el: HTMLElement; sync(id: string, all: Left[]): void; tick(now: number): void } {
  const list = h("div", { class: "left-rows" });
  const el = h("div", { class: "detail-left", hidden: true }, h("div", { class: "detail-sub", text: t("left.title") }), list);
  let session = "";
  let rows: Row[] = [];

  const make = (first: Left): Row => {
    let left = first;
    const what = h("span", { class: "left-what" });
    const ports = h("span", { class: "left-ports" });
    const age = h("span", { class: "left-age" });
    const said = h("span");
    const stop = h("button", { class: "btn btn-small left-stop", type: "button" }, icon(STOP, 10), said);
    let sureUntil = 0;
    let going = false;
    const paintStop = () => {
      const sure = !going && performance.now() < sureUntil;
      stop.hidden = !left.stop;
      stop.disabled = going;
      stop.classList.toggle("btn-stop", sure);
      said.textContent = t(going ? "stop.going" : sure ? "left.sure" : "stop.one");
      stop.setAttribute("aria-label", `${said.textContent} ${left.command}`);
    };
    stop.addEventListener("click", () => {
      if (performance.now() >= sureUntil) {
        sureUntil = performance.now() + SURE_MS;
        window.setTimeout(paintStop, SURE_MS + 20);
        return paintStop();
      }
      sureUntil = 0;
      going = true;
      paintStop();
      void actions.stopLeft(session, left).finally(() => {
        going = false;
        paintStop();
      });
    });
    const row: Row = {
      el: h("div", { class: "left-row" }, h("span", { class: "left-lives", "aria-hidden": "true" }), what, ports, h("span", { class: "grow" }), age, stop),
      left,
      paint(next) {
        if (what.textContent !== next.command) {
          what.replaceChildren(revealed(next.command));
          what.title = next.command;
        }
        if (next.ports.join() !== left.ports.join() || !ports.childElementCount) {
          const shown = next.ports.slice(0, PORTS).map((port, i) => {
            const text = i ? `:${port}` : `localhost:${port}`;
            if (!hasPage(port) || !next.id) return h("span", { class: "left-port", text });
            return h(
              "button",
              { class: "left-port", type: "button", title: t("left.open", { place: `localhost:${port}` }), onclick: () => actions.openPort(session, left, port) },
              text, icon(OPEN, 11),
            );
          });
          const more = next.ports.length - shown.length;
          ports.replaceChildren(...shown, ...(more > 0 ? [h("span", { class: "left-more", text: `+${more}`, title: next.ports.slice(PORTS).join(", ") })] : []));
        }
        row.left = left = next;
        paintStop();
        row.tick(Date.now());
      },
      tick(now) {
        const text = left.since ? ago(now - left.since) : "";
        if (age.textContent !== text) age.textContent = text;
      },
    };
    row.paint(first);
    return row;
  };

  return {
    el,
    // In place: a hand may be on one of them, or a question on its button.
    sync(id, all) {
      if (id !== session) rows = [];
      session = id;
      rows = all.map((left) => {
        const known = rows.find((row) => sameLeft(row.left, left));
        if (!known) return make(left);
        known.paint(left);
        return known;
      });
      el.hidden = !rows.length;
      const now = rows.map((row) => row.el);
      if (now.length !== list.childElementCount || now.some((one, i) => list.children[i] !== one)) list.replaceChildren(...now);
    },
    tick(now) {
      for (const row of rows) row.tick(now);
    },
  };
}
