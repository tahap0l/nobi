// Ajanlar › Limitler ve bakiyeler: who is asked what is left of a plan, or on an account (src-tauri/src/plans.rs). Each
// is off until it is switched on here, and its line then says what it said last.

import { IS_A_PURSE, PLAN_SOURCES, type PlanReading, type PlanSource } from "../core/plans";
import { sorryOf } from "../core/bridge";
import { h } from "../ui/dom";
import { PLAN_TITLES, moneyText, windowText } from "../ui/limit-text";
import { api } from "./api";
import { t } from "./i18n";
import { rerender } from "./nav";
import { flush, settings, update } from "./store";
import { button, field, fold, notice, row, textInput, toggle } from "./ui";

let said: Partial<Record<PlanSource, PlanReading>> = {};
/** Who is being asked just now. */
const asked = new Set<PlanSource>();
/** The one whose key is being typed: a key for its balance alone. */
let typing: { who: PlanSource; key: string; problem: string } | null = null;

const draw = () => rerender("ajanlar");

const nameOf = (who: PlanSource): string => (who === "kimi" ? t("agents.kimi") : who === "grok" ? t("agents.grok") : PLAN_TITLES[who]);

function hintOf(who: PlanSource): string | null {
  const last = said[who];
  if (!settings().limitsFrom.includes(who) || !last) return null;
  if (last.trouble) return t(last.trouble === "notHere" ? "agents.pill.nowhere" : `plans.${last.trouble}`);
  return [...last.windows.map(({ key, used }) => windowText(key, used)), ...last.money.map(moneyText)].join(" · ");
}

async function look(who: PlanSource, ask: () => Promise<PlanReading | null>): Promise<PlanReading | null> {
  asked.add(who);
  draw();
  try {
    const now = await ask();
    if (now) said = { ...said, [who]: now };
    return now;
  } finally {
    asked.delete(who);
    draw();
  }
}

async function switched(who: PlanSource, on: boolean): Promise<void> {
  typing = null;
  if (on && IS_A_PURSE.has(who)) {
    typing = { who, key: "", problem: "" };
    draw();
    return document.querySelector<HTMLElement>('[data-fk="plan-key"]')?.focus();
  }
  update((s) => (s.limitsFrom = on ? [...s.limitsFrom, who] : s.limitsFrom.filter((one) => one !== who)));
  draw();
  await flush();
  if (on) return void (await look(who, () => api.planLook(who)));
  delete said[who];
  await api.planForget(who);
}

async function save(): Promise<void> {
  const mine = typing;
  if (!mine?.key.trim()) return;
  mine.problem = "";
  try {
    const now = await look(mine.who, () => api.planKeySave(mine.who, mine.key));
    if (now?.trouble === "wrongKey") mine.problem = t("plans.wrongKey");
    else {
      typing = null;
      update((s) => (s.limitsFrom = [...s.limitsFrom, mine.who]));
    }
  } catch (err) {
    mine.problem = sorryOf(err).text;
  }
  draw();
}

function keyRow(mine: NonNullable<typeof typing>): HTMLElement[] {
  const key = textInput({
    value: mine.key, type: "password", mono: true, label: t("mind.key"), fk: "plan-key",
    onInput: (v) => (mine.key = v), onEnter: () => void save(),
  });
  key.autocomplete = "new-password";
  const keep = button(t("mind.save"), { kind: "primary", fk: "plan-save", busy: asked.has(mine.who), onClick: () => void save() });
  const back = button(t("common.cancel"), { kind: "subtle", fk: "plan-back", onClick: () => { typing = null; draw(); } });
  return [
    field(t("mind.key"), h("span", { class: "field-row" }, key, keep, back), null, "plan-key"),
    ...(mine.problem ? [notice("error", mine.problem)] : []),
  ];
}

export function plansFold(): HTMLElement {
  const on = settings().limitsFrom;
  return fold(
    "plans",
    t("plans.title"),
    PLAN_SOURCES.filter((who) => on.includes(who)).map(nameOf).join(", "),
    ...PLAN_SOURCES.flatMap((who) => [
      row(nameOf(who), asked.has(who) ? t("plans.asks") : hintOf(who),
        toggle(on.includes(who) || typing?.who === who, (v) => void switched(who, v), { label: nameOf(who), fk: `plan:${who}`, disabled: asked.has(who) })),
      ...(typing?.who === who ? keyRow(typing) : []),
    ]),
  );
}

/** The page is shown: what each said last, without asking anybody. */
export async function plansShown(): Promise<void> {
  const was = JSON.stringify(said);
  said = Object.fromEntries(((await api.plans()) ?? []).map((one) => [one.who, one]));
  if (JSON.stringify(said) !== was) draw();
}

/** What was being typed goes with the page. True: there was something. */
export function forgetPlans(): boolean {
  const had = !!typing;
  typing = null;
  return had;
}
