// What is wrong with a session, on its page and in its row: it read text that gives it
// orders (trap.rs), its project has a program run by itself (selfstart.rs), or it goes
// around in circles (circles.ts). Each says what happened and what the user can do about
// it; none decides anything.

import { IslandBridge } from "../core/bridge";
import type { SelfStarts, Session } from "../core/state";
import { t } from "../i18n/island";
import { circleText } from "./circle-text";
import { h, icon } from "./dom";
import { revealed } from "./island-reveal";
import { SIGNS } from "./signs";
import { spanOf } from "./task-bounds";
import { agentName, canStopNow, canTell } from "./tell";

export interface AlertActions {
  /** The text is fine, whichever session read it. */
  fine(trapId: string): void;
  /** The user has seen that it goes in circles, or what starts by itself. */
  seen(sessionId: string, what: "circle" | "starts" | "late"): void;
}

const SHIELD = "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM12 8v4M12 16h.01";
const POWER = "M12 3v9M6.3 7.2a8 8 0 1 0 11.4 0";
const LOOP = "M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3";

/** The session's row says it in place of its last step; null when nothing is wrong. */
export function alertLine(s: Session): string | null {
  if (s.traps.length) return `⚠ ${t(s.traps[0].kind === "hidden" ? "trap.hidden" : "trap.orders")}`;
  if (s.starts) return `⚠ ${t(s.starts.new ? "start.new" : "start.title")}`;
  if (s.late) return `⏳ ${t("bd.late", { time: spanOf(s.late) })}`;
  return s.circle && `↻ ${circleText(s.circle)}`;
}

/** The file that says so, in the editor. */
function showFile({ root, starts }: SelfStarts) {
  const slash = root.includes("\\") ? "\\" : "/";
  return IslandBridge.openChangedFile(`${root}${slash}${starts[0].file.replaceAll("/", slash)}`);
}

/** The ones there is no room for: how many, and where they are written. */
const moreOf = (rest: SelfStarts["starts"]) =>
  `${t("start.more", { n: rest.length })} · ${[...new Set(rest.map((one) => one.file))].join(", ")}`;

/** Texts shown at once: the rest come up as these are called fine. */
const MOST = 2;

export function buildAlerts(actions: AlertActions): { el: HTMLElement; sync(s: Session): void } {
  const el = h("div", { class: "detail-alerts" });
  let drawn = "";

  const box = (path: string, title: string, body: (HTMLElement | null)[], ...buttons: HTMLElement[]) =>
    h(
      "div",
      { class: "detail-alert", role: "status" },
      h("span", { class: "alert-icon", "aria-hidden": "true" }, icon(path, 15)),
      h("div", { class: "alert-body" }, h("div", { class: "alert-title", text: title }), ...body),
      buttons.length > 1 ? h("div", { class: "alert-buttons" }, ...buttons) : buttons[0],
    );
  const button = (label: string, title: string, onclick: () => void) =>
    h("button", { class: "btn btn-small btn-ghost", type: "button", title, onclick }, label);

  return {
    el,
    sync(s) {
      // What can be done about it changes with the session's state.
      const next = JSON.stringify([s.id, s.traps, s.starts, s.circle, s.late, s.hears, canStopNow(s), canTell(s)]);
      if (next === drawn) return;
      drawn = next;
      const { traps, starts, circle } = s;
      const agent = agentName(s);
      el.replaceChildren(
        ...traps.slice(0, MOST).map((trap) =>
          box(
            SHIELD,
            t(trap.kind === "hidden" ? "trap.hidden" : "trap.orders"),
            [
              h("div", { class: "alert-where", text: trap.where, title: trap.where }),
              trap.excerpt ? h("div", { class: "alert-quote", text: trap.excerpt }) : null,
              h("div", { class: "alert-text", text: t(s.hears ? "trap.warned" : "trap.stricter", { agent }) }),
            ],
            button(t("trap.fine"), t("trap.fineTitle"), () => actions.fine(trap.id)),
          ),
        ),
        ...(starts
          ? [
              box(
                POWER,
                t(starts.new ? "start.new" : "start.title"),
                [
                  ...starts.starts.slice(0, MOST).flatMap((one) => [
                    h("div", { class: "alert-quote alert-code" }, revealed(one.what)),
                    h("div", { class: "alert-text", text: t(`start.${one.when}`, { file: one.file }) }),
                  ]),
                  starts.starts.length > MOST ? h("div", { class: "alert-text dim", text: moreOf(starts.starts.slice(MOST)) }) : null,
                ],
                button(t("start.show"), t("start.showTitle"), () => void showFile(starts)),
                button(t("circle.seen"), t("circle.seenTitle"), () => actions.seen(s.id, "starts")),
              ),
            ]
          : []),
        ...(s.late ? [box(SIGNS.late, t("bd.late", { time: spanOf(s.late) }), [], button(t("circle.seen"), t("circle.seenTitle"), () => actions.seen(s.id, "late")))] : []),
        ...(circle
          ? [
              box(
                LOOP,
                t("circle.title"),
                [
                  h("div", { class: "alert-text", text: circleText(circle) }),
                  canTell(s) ? h("div", { class: "alert-text dim", text: t(canStopNow(s) ? "circle.hintStop" : "circle.hint", { agent }) }) : null,
                ],
                button(t("circle.seen"), t("circle.seenTitle"), () => actions.seen(s.id, "circle")),
              ),
            ]
          : []),
      );
    },
  };
}
