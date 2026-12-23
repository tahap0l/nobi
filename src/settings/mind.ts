// Who answers when an AI is asked, whoever asks (src-tauri/src/mind.rs), and what that one needs of the user: a key,
// an address, a model. A key typed here goes to Rust once and into the system's credential store; no page gets it back.

import { sorryOf, type Mind, type ModelChoice } from "../core/bridge";
import { MINDS, type Settings } from "../core/settings-model";
import { h } from "../ui/dom";
import { api } from "./api";
import { t } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { flush, settings, update } from "./store";
import { button, inlineConfirm, notice, row, select, textInput } from "./ui";

type Choice = Settings["mind"];

/** Names that are the same in every language. */
const NAMES: Partial<Record<Choice, string>> = {
  chatgpt: "ChatGPT", claude: "Claude Code", codex: "Codex", openai: "OpenAI", anthropic: "Anthropic",
  gemini: "Google Gemini", openrouter: "OpenRouter", ollama: "Ollama",
};
const WITH_A_KEY: readonly Choice[] = ["openai", "anthropic", "gemini", "openrouter", "own"];
/** In the list of models: none of them, the user types one. */
const OTHER = "\n";

/** What is known of the one on show. */
interface Known {
  who: Choice;
  /** There is a key for it. */
  key: boolean;
  models: ModelChoice | null;
  /** Why the last thing asked of it didn't work, in Rust's words. */
  problem: string;
  /** The model is typed, not picked. */
  typing: boolean;
}

const nothing = (who: Choice): Known => ({ who, key: false, models: null, problem: "", typing: false });
/** Picked, but without a key yet: it answers once it has one. */
let picked: Mind | null = null;
let known = nothing("auto");

const isMind = (who: Choice): who is Mind => who !== "auto" && who !== "off";

/** Looks up what the one on show needs. */
export async function loadMind(): Promise<void> {
  const who = picked ?? settings().mind;
  if (known.who !== who) known = nothing(who);
  const here = known;
  // ChatGPT's account and its models are seen to in a card of their own (chatgpt.ts).
  if (!isMind(who) || who === "chatgpt") return;
  try {
    if (WITH_A_KEY.includes(who)) here.key = await api.keyThere(who);
    if (!WITH_A_KEY.includes(who) || here.key || (who === "own" && settings().mindAddress)) here.models = await api.mindModels(who);
    here.problem = "";
  } catch (err) {
    here.problem = sorryOf(err).text;
  }
  if (here === known) rerenderSoon("yapayzeka");
}

async function pick(who: Choice): Promise<void> {
  picked = null;
  known = nothing(who);
  if (!isMind(who)) update((s) => (s.mind = who));
  else if (WITH_A_KEY.includes(who) && !settings().mindTold.includes(who) && !(await api.keyThere(who).catch(() => false))) picked = who;
  else {
    // What was changed here a moment ago goes first, or it would put the choice back.
    await flush();
    await api.mindChoose(who);
  }
  rerender("yapayzeka");
  await loadMind();
}

export function modelRow(who: Mind, choice: ModelChoice | null, typing: boolean, other: () => void): HTMLElement {
  const chosen = settings().mindModels[who] ?? "";
  const all = choice?.models ?? [];
  const keep = (id: string) => update((s) => (s.mindModels = { ...s.mindModels, [who]: id }));
  if (typing || (choice && !all.length)) {
    const input = textInput({ value: chosen, mono: true, label: t("mind.model"), fk: "mind-model", onChange: (id) => keep(id.trim()) });
    return row(t("mind.model"), null, input);
  }
  const first = all.find(({ id }) => id === choice?.first)?.name ?? "";
  const options = [["", first ? t("mind.model.autoIs", { model: first }) : t("mind.model.auto")] as const, ...all.map(({ id, name }) => [id, name] as const)];
  if (chosen && !all.some(({ id }) => id === chosen)) options.push([chosen, chosen]);
  options.push([OTHER, t("mind.model.other")]);
  return row(t("mind.model"), null,
    select(options, chosen, (id) => (id === OTHER ? other() : keep(id)), { label: t("mind.model"), fk: "mind-model", cls: "select-weather" }));
}

function keyRows(who: Mind, about: Known): HTMLElement[] {
  const address = who === "own"
    ? textInput({ value: settings().mindAddress, mono: true, placeholder: "localhost:1234/v1", label: t("mind.address"), fk: "mind-address", onEnter: () => save.click() })
    : null;
  const key = textInput({ value: "", type: "password", mono: true, placeholder: about.key ? t("mind.keyThere") : "", label: t("mind.key"), fk: "mind-key", onEnter: () => save.click() });
  key.autocomplete = "new-password";
  const problem = h("div", { class: "key-feedback", "aria-live": "polite" }, about.problem ? notice("error", about.problem) : null);
  const save = button(t("mind.save"), {
    kind: "primary",
    fk: "mind-save",
    onClick: async () => {
      const missing = address ? !address.value.trim() && address : !key.value.trim() && key;
      if (missing) return missing.focus();
      save.disabled = true;
      problem.replaceChildren();
      try {
        await flush();
        const models = await api.keySave(who, key.value, address?.value ?? "");
        picked = null;
        known = { ...nothing(who), key: about.key || !!key.value.trim(), models };
        rerender("yapayzeka");
      } catch (err) {
        // What was typed stays: a slip can be corrected.
        problem.replaceChildren(notice("error", sorryOf(err).text));
        save.disabled = false;
      }
    },
  });
  const forget = about.key || settings().mindTold.includes(who)
    ? inlineConfirm({
        label: t("mind.forget"),
        kind: "subtle",
        fk: "mind-forget",
        question: t("mind.forgetQ"),
        confirmLabel: t("mind.forget"),
        onConfirm: async () => {
          known = nothing(who);
          await flush();
          await api.keyForget(who).catch((err) => (known.problem = sorryOf(err).text));
          rerender("yapayzeka");
        },
      })
    : null;
  return [
    ...(address ? [row(t("mind.address"), null, address)] : []),
    row(t("mind.key"), null, h("div", { class: "prompt-key-controls" }, key, save)),
    problem,
    ...(forget ? [h("div", { class: "btn-row" }, forget)] : []),
  ];
}

/** Who answers, and under that what the one chosen needs. */
export function mindRows(): HTMLElement[] {
  const who = picked ?? settings().mind;
  const about = known.who === who ? known : nothing(who);
  const choice = select<Choice>(
    MINDS.map((id) => [id, NAMES[id] ?? t(`mind.${id as "auto" | "own" | "off"}`)] as const),
    who,
    (v) => void pick(v),
    { label: t("asst.mind"), fk: "mind", cls: "select-weather" },
  );
  const hasModels = isMind(who) && (who === "ollama" || (WITH_A_KEY.includes(who) && !picked));
  return [
    row(t("asst.mind"), null, choice),
    ...(isMind(who) && WITH_A_KEY.includes(who) ? keyRows(who, about) : about.problem ? [notice("error", about.problem)] : []),
    ...(hasModels ? [modelRow(who, about.models, about.typing, () => { about.typing = true; rerender("yapayzeka"); })] : []),
  ];
}
