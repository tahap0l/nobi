// What starts later, and again (src/core/planned.ts), as a card on the page Agents: who, where, when, how it ended the last
// time, and what can be done about it. Planned and changed it is in one place, the island's launcher, which comes up for that.

import { comesAgain, Plans, type Planned } from "../core/planned";
import { momentSaid, notPlanned, projectOf, sealSaid, standsSaid, startsSaid, titleOf } from "../core/planned-said";
import { p } from "../i18n/planned";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { rerenderSoon } from "./nav";
import { button, card, iconButton, inlineConfirm, toast } from "./ui";

/** The page is shown. From the first time on it hears of every change. */
export function plannedShown(): void {
  if (!hears) Plans.subscribe(() => rerenderSoon("ajanlar"));
  hears = true;
  Plans.load(() => api.planned());
}
let hears = false;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

function line(one: Planned, now: Date): HTMLElement {
  const { id, last, paused, wish } = one;
  const stands = standsSaid(one, false, now);
  const again = comesAgain(one);
  const facts = [one.agent, projectOf(one), again || (one.asks && one.asks.is !== "missed") ? startsSaid(one.when, now) : ""].filter(Boolean).join(" · ");
  const end = last ? [sealSaid(last.seal), momentSaid(last.at, now)].filter(Boolean).join(" · ") : "";
  const start = async () => {
    try {
      await api.plannedStart(id);
    } catch (err) {
      toast(notPlanned(err), "error");
    }
  };
  return h(
    "div",
    { class: "row planned-row", "data-is": stands.is },
    h(
      "div",
      { class: "row-text" },
      h("div", { class: "row-label" }, h("span", { class: "planned-title", text: oneLine(titleOf(one)) })),
      h("div", { class: "row-hint", text: facts }),
      one.name && wish.prompt ? h("div", { class: "row-hint planned-text", title: wish.prompt, text: oneLine(wish.prompt) }) : null,
      end ? h("div", { class: "row-hint planned-last" }, h("i", { class: "planned-seal", "data-seal": last!.seal }), h("b", { text: end }), one.says ? h("span", { title: one.says, text: oneLine(one.says) }) : null) : null,
    ),
    h("span", { class: "planned-stands", title: stands.says, text: stands.says }),
    h(
      "div",
      { class: "row-ctl" },
      h("div", { class: "btn-row" },
        iconButton("play", p("start"), () => void start(), { disabled: !!one.run || one.begins, fk: `planned:${id}:start` }),
        iconButton("edit", p("change"), () => void api.plannedShow(id), { fk: `planned:${id}:change` }),
        again ? iconButton(paused ? "reset" : "pause", p(paused ? "goOn" : "pause"), () => void api.plannedPause(id, !paused).then(Plans.heard), { fk: `planned:${id}:pause` }) : null,
        inlineConfirm({
          label: p("drop"), icon: "trash", small: true, question: p("sure"), confirmLabel: p("drop"), fk: `planned:${id}:drop`,
          onConfirm: async () => Plans.heard(await api.plannedDrop(id)),
        })),
    ),
  );
}

export function plannedCard(): HTMLElement {
  const now = new Date();
  const all = [...Plans.all()].sort((a, b) => Number(comesAgain(a)) - Number(comesAgain(b)) || (a.next ?? Infinity) - (b.next ?? Infinity) || a.id - b.id);
  return card(
    { title: t("planned.title"), fk: "planned", cls: "planned-card", actions: [button(p("add"), { kind: "ghost", small: true, icon: "plus", fk: "planned:new", onClick: () => void api.plannedShow(null) })] },
    ...all.map((one) => line(one, now)),
  );
}
