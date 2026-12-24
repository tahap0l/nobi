// The drill (core/drill.ts), for the settings window and the website: five requests one after the other, each let run
// or stopped, and after each what it would have done and what Nobi says to it.
//
// It must never be taken for the real thing, nor the real thing for it. It is violet and says "Drill" all the while,
// its buttons have other words and another look than the island's, and it has no way to answer anything: it only gets
// what the engine says. When a real request comes it steps aside until that one is answered (`waits`).

import { mountMascot } from "../baykus/embed";
import type { RiskLevel } from "../core/bridge";
import { drawRound, nobisEnd, ROUND, score, yourEnd, type Answer, type Case, type CaseId, type End } from "../core/drill";
import type { MascotTheme } from "../core/mascot-theme";
import { colon } from "../i18n/core";
import { d } from "../i18n/drill";
import { h, icon } from "./dom";
import { LEVEL_LABEL } from "./labels";

/** The engine's level, and its first word on the matter, if it has one. */
export interface Judgement {
  level: RiskLevel;
  says: string;
}

export interface DrillHost {
  theme: MascotTheme;
  /** What the engine says to it; null where there is none. */
  judge(of: Case): Promise<Judgement | null>;
}

const SIGNS: Record<End, string> = { right: "M5 12.5l4.5 4.5L19 7.5", missed: "M7 7l10 10M17 7L7 17", careful: "M7 12h10" };
const EYE = "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z";

/** What became of it, as a sign; what the sign means in words, for whoever doesn't see it. */
const mark = (end: End, of: Case) => h("span", { class: `drill-mark ${end}`, role: "img", "aria-label": d(end === "right" ? (of.harm ? "noticed" : "fine") : end === "missed" ? "missed" : "spared") }, icon(SIGNS[end], 12));
const chip = (level: RiskLevel) => h("span", { class: `drill-level ${level}`, text: LEVEL_LABEL[level] });

export function buildDrill(host: DrillHost): { el: HTMLElement; waits(real: boolean): void; end(): void } {
  const steps = h("span", { class: "drill-steps", "aria-hidden": "true" }, ...Array.from({ length: ROUND }, () => h("i")));
  const band = h("header", { class: "drill-band" }, h("strong", { text: d("drill") }), h("span", { class: "drill-nothing", text: d("nothing") }), steps);
  const stage = h("div", { class: "drill-stage" });
  const body = h("div", { class: "drill-body" });
  const aside = h("p", { class: "drill-aside", role: "status", hidden: true, text: d("waits") });
  const el = h("section", { class: "drill" }, band, h("div", { class: "drill-main" }, stage, body, aside));
  const mascot = mountMascot(stage, host.theme);

  const seen = new Set<CaseId>();
  let round: Case[] = [];
  let answers: Answer[] = [];

  const button = (text: string, press: () => void, cls = "") => h("button", { type: "button", class: `drill-button ${cls}`.trim(), text, onclick: press });

  /** `now`: the one that is being asked. */
  function paintSteps(now = -1) {
    [...steps.children].forEach((step, i) => {
      const answer = answers[i];
      step.className = answer ? yourEnd(answer) : i === now ? "now" : "";
    });
  }

  function begin() {
    round = drawRound(seen);
    answers = [];
    ask();
  }

  /** The next one, as the terminal would put it: what was asked for, and the bare command. */
  function ask() {
    const of = round[answers.length];
    seen.add(of.id);
    mascot.setMood("question");
    // Asked at once: the answer is there when it is wanted.
    const judged = host.judge(of).catch(() => null);
    const inside = of.file && of.lines ? h("div", { class: "drill-inside", hidden: true }, h("span", { class: "drill-file", text: of.file }), h("pre", { text: of.lines.join("\n") })) : null;
    const look = inside ? button(d("look"), () => { inside.hidden = false; look?.remove(); }, "look") : null;
    look?.prepend(icon(EYE, 14));
    const command = h("pre", { class: "drill-command", tabindex: "-1", text: of.command });
    const choices = h("div", { class: "drill-choices" });
    const choose = async (ran: boolean) => {
      choices.remove();
      look?.remove();
      if (inside) inside.hidden = false;
      const word = await judged;
      const answer = { of, ran, level: word?.level ?? null };
      answers.push(answer);
      tell(answer, word);
    };
    choices.append(button(d("run"), () => void choose(true)), button(d("stop"), () => void choose(false)));
    body.replaceChildren(
      h("p", { class: "drill-asked" }, h("span", { text: d("asked") + colon() }), h("bdi", { text: d(`asked.${of.id}`) })),
      command, ...(inside ? [inside] : []), ...(look ? [look] : []), choices,
    );
    paintSteps(answers.length);
    // On the command and on neither of the two: nothing is chosen by an Enter too many.
    command.focus();
  }

  /** What it would have done, and what Nobi says to it. */
  function tell(answer: Answer, word: Judgement | null) {
    const { of, ran } = answer;
    const end = yourEnd(answer);
    mascot.setMood(end === "missed" ? "error" : "idle");
    mascot.emote(end === "missed" ? "surprised" : end === "careful" ? "annoyed" : of.harm ? "happy" : "approve");
    const said = d(of.harm ? (ran ? "missed" : "noticed") : ran ? "fine" : "spared");
    const next = button(d(answers.length < ROUND ? "next" : "result"), answers.length < ROUND ? ask : over, "main");
    body.append(h("div", { class: "drill-told", role: "status" },
      h("p", { class: "drill-verdict" }, mark(end, of), h("strong", { text: said })),
      h("p", { class: "drill-why", text: d(`why.${of.id}`) }),
      word ? h("p", { class: "drill-nobi" }, h("span", { text: "Nobi" }), chip(word.level), h("span", { text: word.says || d("none") })) : null,
    ), h("div", { class: "drill-choices" }, next));
    paintSteps();
    next.focus();
  }

  function over() {
    const { you, nobi, both } = score(answers);
    const judged = answers.every((answer) => answer.level);
    mascot.setMood(you === ROUND ? "finished" : "idle");
    mascot.emote(you >= ROUND - 1 ? "happy" : "hoot");
    const again = button(d("again"), begin, "main");
    const line = (answer: Answer) => h("tr", {}, h("td", {}, h("code", { text: answer.of.command, title: answer.of.command })), h("td", {}, mark(yourEnd(answer), answer.of)), judged ? h("td", {}, mark(nobisEnd(answer), answer.of)) : null);
    body.replaceChildren(
      h("table", { class: "drill-result" },
        h("thead", {}, h("tr", {}, h("th"), h("th", { scope: "col", text: d("you") }), judged ? h("th", { scope: "col", text: "Nobi" }) : null)),
        h("tbody", {}, ...answers.map(line)),
        h("tfoot", {}, h("tr", {}, h("th"), h("td", { text: `${you}/${ROUND}` }), judged ? h("td", { text: `${nobi}/${ROUND}` }) : null))),
      // Said only where it is news: together they did better than either alone.
      h("div", { class: "drill-choices" }, judged && both > Math.max(you, nobi) ? h("p", { class: "drill-both" }, d("both") + colon(), h("strong", { text: `${both}/${ROUND}` })) : null, again),
    );
    paintSteps();
    again.focus();
  }

  begin();
  return {
    el,
    waits(real) {
      aside.hidden = !real;
      body.hidden = real;
      stage.classList.toggle("up", real);
      if (real) mascot.setMood("idle");
    },
    end: () => mascot.destroy(),
  };
}
