// A draft for an agent, made better before it is sent, by whoever answers everywhere (mind.ts). Nothing is sent to
// the agent itself: the user copies the result.

import { sorryOf, type Answerer } from "../../core/bridge";
import { h } from "../../ui/dom";
import { api } from "../api";
import { t, type MsgKey } from "../i18n";
import { go, rerender, rerenderSoon, type Tab } from "../nav";
import { same } from "../store";
import { button, card, field, notice, select } from "../ui";

type Agent = "general" | "claude" | "codex" | "cursor" | "chatgpt" | "gemini" | "other";

/**
 * A status line. Our own wording is a key (it follows a language switch); text
 * Rust wrote is kept as is and dropped when the language changes.
 */
interface Feedback {
  kind: "error" | "ok";
  text: () => string;
  rust?: boolean;
  /** The page where the user chooses who answers helps. */
  toMind?: boolean;
}

let draftText = "";
let revisedText = "";
let selectedAgent: Agent = "general";
let busy = false;
/** Who will do it; null: nobody. */
let mind: Answerer | null = null;
/** Under "Improve message": the rewrite itself. */
let rewriteFeedback: Feedback | null = null;
/** Next to "Copy text". */
let copyFeedback: Feedback | null = null;
/** Bring the new result into view once it is drawn. */
let revealResult = false;
let resultPanel: HTMLElement | null = null;
let rewritePanel: HTMLElement | null = null;
let copyPanel: HTMLElement | null = null;

function own(kind: Feedback["kind"], key: MsgKey): Feedback {
  return { kind, text: () => t(key) };
}

function fromError(err: unknown): Feedback {
  const { text, help } = sorryOf(err);
  return text ? { kind: "error", text: () => text, rust: true, toMind: !!help } : own("error", "prompts.errFailed");
}

function clearResult() {
  revisedText = "";
  rewriteFeedback = null;
  copyFeedback = null;
  if (resultPanel) resultPanel.hidden = true;
  rewritePanel?.replaceChildren();
  copyPanel?.replaceChildren();
}

async function whoWillDoIt(): Promise<void> {
  const was = mind;
  mind = await api.mindWho();
  if (!same(was, mind)) rerenderSoon("prompts");
}

const toMind = (fk: string) => button(t("prompts.change"), { kind: "ghost", small: true, fk, onClick: () => go("yapayzeka") });

function textarea(value: string, label: string, placeholder: string, fk: string, onInput: (value: string) => void) {
  const el = h("textarea", {
    class: "input prompt-textarea",
    rows: 8,
    maxlength: 30_000,
    spellcheck: "true",
    placeholder,
    "aria-label": label,
    "data-fk": fk,
  });
  el.value = value;
  el.addEventListener("input", () => onInput(el.value));
  return el;
}

function feedbackView(f: Feedback | null): HTMLElement | null {
  return f ? notice(f.kind, h("span", { class: "verbatim", text: f.text() }), f.toMind ? toMind("prompt-help") : null) : null;
}

function render(): HTMLElement {
  const agent = select<Agent>(
    [
      ["general", t("prompts.agent.general")],
      ["claude", t("prompts.agent.claude")],
      ["codex", t("prompts.agent.codex")],
      ["cursor", t("prompts.agent.cursor")],
      ["chatgpt", t("prompts.agent.chatgpt")],
      ["gemini", t("prompts.agent.gemini")],
      ["other", t("prompts.agent.other")],
    ],
    selectedAgent,
    (value) => {
      selectedAgent = value;
      clearResult();
      rerender("prompts");
    },
    { label: t("prompts.agent"), fk: "prompt-agent" },
  );
  agent.disabled = busy;

  let reviewButton: HTMLButtonElement | null = null;
  const source = textarea(draftText, t("prompts.draft"), t("prompts.placeholder"), "prompt-draft", (value) => {
    draftText = value;
    clearResult();
    if (reviewButton) reviewButton.disabled = !busy && !draftText.trim();
  });
  source.maxLength = 30_000;
  source.disabled = busy;

  const output = textarea(revisedText, t("prompts.result"), t("prompts.emptyResult"), "prompt-revised", (value) => {
    revisedText = value;
  });
  output.readOnly = busy;
  rewritePanel = h("div", { class: "prompt-feedback", "aria-live": "polite" }, feedbackView(rewriteFeedback));
  copyPanel = h("span", { class: "copy-feedback", "aria-live": "polite" });
  if (copyFeedback) copyPanel.append(copyFeedback.text());
  const copyButton = button(t("prompts.copy"), {
    icon: "copy",
    small: true,
    disabled: busy || !revisedText.trim(),
    fk: "prompt-copy",
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(revisedText);
        copyFeedback = own("ok", "prompts.copied");
      } catch {
        copyFeedback = own("error", "prompts.copyFailed");
      }
      copyPanel?.classList.toggle("bad", copyFeedback.kind === "error");
      copyPanel?.replaceChildren(copyFeedback.text());
    },
  });
  const outputCard = card(
    {
      title: t("prompts.result"),
      icon: "check",
      actions: [copyPanel, copyButton],
      cls: `prompt-result-card${busy ? " is-busy" : ""}`,
    },
    busy
      ? h(
          "div",
          { class: "prompt-skeleton", "aria-hidden": "true" },
          h("span"),
          h("span"),
          h("span"),
        )
      : output,
  );
  resultPanel = outputCard;
  outputCard.hidden = !revisedText && !busy;

  reviewButton = button(t(busy ? "prompts.busy" : "prompts.review"), {
    kind: "primary",
    icon: busy ? undefined : "sparkle",
    // Busy, it keeps the keyboard (a disabled button would drop it to the page).
    busy,
    disabled: !busy && !draftText.trim(),
    fk: "prompt-review",
    onClick: async () => {
      if (!draftText.trim()) {
        rewriteFeedback = own("error", "prompts.errEmpty");
        rerender("prompts");
        return;
      }
      busy = true;
      clearResult();
      rerender("prompts");
      try {
        revisedText = await api.rewritePrompt(draftText, selectedAgent);
        rewriteFeedback = null;
        revealResult = true;
      } catch (err) {
        rewriteFeedback = fromError(err);
      } finally {
        busy = false;
        rerender("prompts");
      }
    },
  });
  if (busy) {
    // Working, not disabled: a spinner in a button at full strength.
    reviewButton.classList.add("is-busy");
    reviewButton.setAttribute("aria-busy", "true");
    reviewButton.prepend(h("span", { class: "spinner sm" }));
  }

  const body = h(
    "div",
    { class: "prompt-studio" },
    card(
      {},
      field(t("prompts.agent"), agent),
      h("div", { class: "prompt-by" }, mind?.agreed ? t("prompts.by", { who: mind.name }) : t("prompts.byNobody"), toMind("prompt-who")),
    ),
    card(
      { title: t("prompts.draft"), desc: t("prompts.draftHint"), icon: "edit" },
      source,
      h("div", { class: "prompt-actions" }, reviewButton),
      rewritePanel,
    ),
    outputCard,
  );
  if (revealResult && revisedText) {
    revealResult = false;
    window.setTimeout(() => resultPanel?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 0);
  }
  return body;
}

export const promptsTab: Tab = {
  id: "prompts",
  title: () => t("prompts.title"),
  subtitle: () => t("prompts.subtitle"),
  icon: "prompts",
  render,
  onShow: () => void whoWillDoIt(),
  // Our messages follow the language; whatever Rust or whoever answers wrote does not, so it goes.
  onLang: () => {
    if (rewriteFeedback?.rust) rewriteFeedback = null;
  },
};
