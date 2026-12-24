// The page "AI": who answers when an AI is asked, whoever asks (src-tauri/src/mind.rs); what that one needs first, an
// account, a key, an address or a program; and with which model and how much thought. A key typed here goes to Rust
// once and into the system's credential store; no page gets it back.

import { sorryOf, type Mind, type ModelChoice } from "../core/bridge";
import { MIND_THOUGHTS } from "../core/settings-model";
import { h } from "../ui/dom";
import { firstOf, whoRow, type Who } from "../ui/who";
import { api } from "./api";
import { chatgptRows, leaveSigningIn, loadChatgpt } from "./chatgpt";
import { t } from "./i18n";
import { icon } from "./icons";
import { rerender, rerenderSoon } from "./nav";
import { flush, same, settings, update } from "./store";
import { button, notice, row, segmented, select, stateNotice, stateRow, textInput } from "./ui";

const WITH_A_KEY: readonly Who[] = ["openai", "anthropic", "gemini", "openrouter", "own"];
/** They take their models by how much thought is wanted. */
const OWN_MODELS: readonly Who[] = ["claude", "codex"];
/** In the list of models: none of them, the user types one. */
const OTHER = "\n";
/** Ollama may have been started meanwhile. It takes so long at most. */
const LOOK_AGAIN_MS = 2_000;
const STARTS_MS = 12_000;

/** What is known of the one on show. */
interface Known {
  who: Who;
  /** Whether there is a key for it; null: not known yet. */
  key: boolean | null;
  models: ModelChoice | null;
  /** Why the last thing asked of it didn't work, in Rust's words. */
  problem: string;
  /** Another key or address is being typed, and what has been typed so far. */
  changes: boolean;
  typed: { key: string; address: string };
  /** The model is typed, not picked. */
  names: boolean;
  /** When it was told to start; 0: it wasn't. */
  starts: number;
}

const nothing = (who: Who): Known => ({
  who, key: null, models: null, problem: "", changes: false, typed: { key: "", address: settings().mindAddress }, names: false, starts: 0,
});

/** How things stand: who answers now, and those who could at once. Null: not known yet. */
let stands: { answers: Mind | null; ready: readonly Mind[] } | null = null;
/** Pressed, but it needs something first: it answers once it has that. */
let picked: Mind | null = null;
/** Somebody was led here to see to this one (`meetMind`), whoever answers. */
let met: Mind | null = null;
/** Those in the row from the start: they keep their places while the others stand there, too. */
let first: readonly Who[] = [];
let all = false;
let known: Known | null = null;
/** Somebody looks at the page. */
let seen = false;
let again = 0;

/** The one on show. Before anybody is chosen that is ChatGPT, which most people have. */
function shown(): Who {
  const { mind } = settings();
  return met ?? picked ?? stands?.answers ?? (mind === "auto" ? "chatgpt" : mind);
}

const isReady = (who: Who) => !!stands?.ready.includes(who as Mind);

/** Looks up how things stand, and what the one on show needs. */
async function loadMind(): Promise<void> {
  window.clearTimeout(again);
  const [now, ready] = await Promise.all([api.mindWho(), api.mindReady(), loadChatgpt()]);
  const was = stands;
  stands = { answers: now?.agreed ? now.who : null, ready: (ready ?? []).map(({ who }) => who) };
  // It has what it needed when it was pressed.
  if (picked && isReady(picked)) return choose(picked);
  const who = shown();
  const here = known?.who === who ? known : (known = nothing(who));
  if (!same(was, stands)) rerenderSoon("yapayzeka");
  if (!isReady(who)) return;
  const before = structuredClone(here);
  try {
    if (WITH_A_KEY.includes(who)) here.key = await api.keyThere(who as Mind);
    here.models = await api.mindModels(who as Mind);
    here.problem = "";
  } catch (err) {
    here.problem = sorryOf(err).text;
  }
  if (here !== known) return;
  if (here.starts && Date.now() - here.starts > STARTS_MS) here.starts = 0;
  if (!same(before, here)) rerenderSoon("yapayzeka");
  if (seen && who === "ollama" && here.problem) again = window.setTimeout(() => void loadMind(), LOOK_AGAIN_MS);
}

// Back from the browser or a terminal, where somebody saw to what was missing.
window.addEventListener("focus", () => {
  if (picked || known?.problem) mindChanged();
});

export function showMind(): void {
  seen = true;
  void loadMind();
}

/** Who answers, or an account, was changed elsewhere. */
export function mindChanged(): void {
  if (seen) void loadMind();
}

/** The window is hidden. */
export function restMind(): void {
  seen = false;
  window.clearTimeout(again);
}

/** Another page is open. The next time, whoever answers then is on show. */
export function leaveMind(): void {
  restMind();
  [picked, met, all, known] = [null, null, false, null];
}

/** Puts one on show without choosing it: what it needs is seen to here. */
export function meetMind(who: Mind): void {
  met = who;
  rerender("yapayzeka");
}

async function press(who: Who): Promise<void> {
  met = null;
  if (who !== "chatgpt") leaveSigningIn();
  if (isReady(who)) return choose(who as Mind);
  picked = null;
  if (who === "off") {
    update((s) => (s.mind = "off"));
    if (stands) stands = { ...stands, answers: null };
  } else picked = who;
  known = nothing(who);
  rerender("yapayzeka");
  await flush();
  await loadMind();
}

async function choose(who: Mind): Promise<void> {
  picked = null;
  if (stands) stands = { ...stands, answers: who };
  if (known?.who !== who) known = nothing(who);
  rerender("yapayzeka");
  // What was changed here a moment ago goes first, or it would put the choice back.
  await flush();
  await api.mindChoose(who);
  await loadMind();
}

// ── What it needs ────────────────────────────────────────────────────────────

/** Where people get what is missing: a key, or the program. */
const toGet = (who: Who) => void api.openLocation(`mind-${who}`);

function keyRows(who: Mind, about: Known): HTMLElement[] {
  const own = who === "own";
  const problem = h("div", { class: "key-feedback", "aria-live": "polite" }, about.problem ? notice("error", about.problem) : null);
  if (isReady(who) && about.key !== false && !about.changes) {
    const change = button(t("common.change"), { kind: "ghost", fk: "mind-change", onClick: () => { about.changes = true; rerender("yapayzeka"); } });
    const forget = button(t("mind.forget"), {
      kind: "subtle",
      fk: "mind-forget",
      onClick: async () => {
        [picked, known] = [who, { ...nothing(who), typed: { key: "", address: "" } }];
        await flush();
        await api.keyForget(who).catch((err) => known && (known.problem = sorryOf(err).text));
        await loadMind();
        rerender("yapayzeka");
      },
    });
    return [stateRow(own ? settings().mindAddress.replace(/^https?:\/\//, "") : t("mind.keyThere"), change, forget), problem];
  }
  const address = own
    ? textInput({ value: about.typed.address, mono: true, placeholder: "localhost:1234/v1", label: t("mind.address"), fk: "mind-address", onInput: (v) => (about.typed.address = v), onEnter: () => save.click() })
    : null;
  const key = textInput({ value: about.typed.key, type: "password", mono: true, placeholder: own ? t("mind.keyMaybe") : "", label: t("mind.key"), fk: "mind-key", onInput: (v) => (about.typed.key = v), onEnter: () => save.click() });
  key.autocomplete = "new-password";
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
        [picked, known] = [null, { ...nothing(who), key: !!key.value.trim() || about.key, models }];
        await loadMind();
        rerender("yapayzeka");
      } catch (err) {
        // What was typed stays: a slip can be corrected.
        problem.replaceChildren(notice("error", sorryOf(err).text));
        save.disabled = false;
      }
    },
  });
  const back = about.changes
    ? button(t("common.cancel"), { kind: "subtle", fk: "mind-back", onClick: () => { known = { ...nothing(who), key: about.key, models: about.models }; rerender("yapayzeka"); } })
    : null;
  const link = own || about.changes
    ? null
    : h("button", { type: "button", class: "link", "data-fk": "mind-get", onclick: () => toGet(who) }, t("mind.getKey"), icon("external", 13));
  return [
    ...(address ? [row(t("mind.address"), null, address)] : []),
    row(t("mind.key"), link, h("div", { class: "btn-row" }, key, save, back)),
    problem,
  ];
}

function needs(who: Who, about: Known): HTMLElement[] {
  if (who === "off") return [];
  if (who === "chatgpt") return [...chatgptRows(), ...(about.problem ? [notice("error", about.problem)] : [])];
  if (WITH_A_KEY.includes(who)) return keyRows(who as Mind, about);
  if (!isReady(who)) return [stateRow(t("mind.nowhere"), button(t("mind.install"), { kind: "ghost", icon: "external", fk: "mind-get", onClick: () => toGet(who) }))];
  if (!about.problem) return [];
  if (who !== "ollama") return [stateNotice("warn", about.problem)];
  const start = async () => {
    about.starts = Date.now();
    rerender("yapayzeka");
    if (!(await api.ollamaStart())) about.starts = 0;
    await loadMind();
  };
  return [stateRow(about.problem, button(t("mind.start"), { kind: "primary", fk: "mind-start", busy: !!about.starts, onClick: () => void start() }))];
}

// ── Which model, and how much thought ────────────────────────────────────────

function modelRow(who: Mind, { models, names }: Known): HTMLElement {
  const chosen = settings().mindModels[who] ?? "";
  const listed = models?.models ?? [];
  const keep = (id: string) => {
    update((s) => (s.mindModels = { ...s.mindModels, [who]: id }));
    rerender("yapayzeka");
  };
  if (names || (models && !listed.length)) {
    return row(t("mind.model"), null, textInput({ value: chosen, mono: true, label: t("mind.model"), fk: "mind-model", onChange: (id) => keep(id.trim()) }));
  }
  const best = listed.find(({ id }) => id === models?.first)?.name ?? "";
  const options = [["", best ? t("mind.model.autoIs", { model: best }) : t("mind.model.auto")] as const, ...listed.map(({ id, name }) => [id, name] as const)];
  if (chosen && !listed.some(({ id }) => id === chosen)) options.push([chosen, chosen]);
  // What isn't in ChatGPT's list the account hasn't got (mind.rs `let_go`); the others' lists are made short.
  if (who !== "chatgpt") options.push([OTHER, t("mind.model.other")]);
  const other = () => {
    if (known) known.names = true;
    rerender("yapayzeka");
  };
  return row(t("mind.model"), null,
    select(options, chosen, (id) => (id === OTHER ? other() : keep(id)), { label: t("mind.model"), fk: "mind-model", cls: "select-weather" }));
}

function choices(who: Who, about: Known): HTMLElement[] {
  if (!isReady(who) || (who === "ollama" && !about.models)) return [];
  const model = settings().mindModels[who] || about.models?.first;
  const thinks = about.models?.models.find(({ id }) => id === model)?.thinks !== false;
  return [
    ...(OWN_MODELS.includes(who) ? [] : [modelRow(who as Mind, about)]),
    ...(thinks
      ? [row(t("asst.thought"), null, segmented(
          MIND_THOUGHTS.map((id) => [id, t(`asst.thought.${id}`)] as const),
          settings().mindThought,
          (v) => update((x) => (x.mindThought = v)),
          { fk: "mindThought", label: t("asst.thought") },
        ))]
      : []),
  ];
}

/** Who answers, and under that what the one on show needs and leaves to choose. */
export function mindRows(): HTMLElement[] {
  if (!stands) return [];
  const who = shown();
  const about = known?.who === who ? known : nothing(who);
  if (!all) first = firstOf(stands.ready, who);
  return [
    whoRow({
      label: t("asst.mind"),
      words: { own: t("mind.own"), off: t("mind.off"), others: t("mind.others") },
      first,
      shown: who,
      answers: settings().mind === "off" && !stands.answers ? "off" : stands.answers,
      all,
      press: (one) => void press(one),
      others: () => { all = true; rerender("yapayzeka"); },
    }),
    ...needs(who, about),
    ...choices(who, about),
  ];
}
