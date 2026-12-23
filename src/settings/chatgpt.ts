// Asistan › ChatGPT: the user's own account (src-tauri/src/chatgpt.rs). Signing in happens at OpenAI, in the
// browser; this page learns only whether there is an account, and whose it is.

import type { ChatGptAccount } from "../core/bridge";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { same, settings, update } from "./store";
import { button, card, inlineConfirm, notice, pill, row, select } from "./ui";

/** Null until Rust has said how things stand. */
let account: ChatGptAccount | null = null;
/** What the last sign-in said. */
let problem = "";
/** The models the account may choose from; null: not asked for yet. */
let models: { slug: string; name: string }[] | null = null;

export async function loadChatgpt(): Promise<void> {
  const was = account;
  account = (await api.chatgptAccount()) ?? { on: false, email: "", signing: false };
  if (account.on && !was?.on) {
    problem = "";
    void api.chatgptModels().then((all) => { models = all; rerenderSoon("asistan"); }, () => (models = []));
  }
  if (!account.on) models = null;
  if (!same(was, account)) rerenderSoon("asistan");
}

function signIn(another: boolean): void {
  problem = "";
  if (account) account = { ...account, signing: true };
  rerender("asistan");
  void api.chatgptSignIn(another).then(
    () => loadChatgpt(),
    (err) => {
      problem = errText(err).trim();
      return loadChatgpt().then(() => rerender("asistan"));
    },
  );
}

function outView({ email }: ChatGptAccount): HTMLElement[] {
  return [
    h("div", { class: "btn-row" },
      button(t("gpt.continue"), { kind: "primary", fk: "gpt-in", onClick: () => signIn(false) }),
      email ? button(t("gpt.another"), { kind: "ghost", fk: "gpt-another", onClick: () => signIn(true) }) : null),
    ...(email ? [h("div", { class: "row-hint", text: t("gpt.was", { email }) })] : []),
  ];
}

function signingView(): HTMLElement[] {
  return [
    notice("info", t("gpt.waits")),
    h("div", { class: "btn-row" }, button(t("common.cancel"), { kind: "ghost", fk: "gpt-cancel", onClick: () => void api.chatgptCancel() })),
  ];
}

function onView({ email }: ChatGptAccount): HTMLElement[] {
  const s = settings();
  const all = [["", t("gpt.model.auto")] as const, ...(models ?? []).map(({ slug, name }) => [slug, name] as const)];
  // One that was chosen and is no longer offered: said, and the first of the list answers.
  if (s.chatgptModel && !all.some(([slug]) => slug === s.chatgptModel)) all.push([s.chatgptModel, s.chatgptModel]);
  return [
    h("div", { class: "phone-who" }, pill("ok", t("gpt.on")), email),
    row(t("gpt.model"), t("gpt.modelHint"),
      select(all, s.chatgptModel, (v) => update((x) => (x.chatgptModel = v)), { label: t("gpt.model"), fk: "chatgptModel", cls: "select-weather" })),
    row(t("gpt.usage"), t("gpt.usageHint"),
      button(t("gpt.manage"), { kind: "ghost", fk: "gpt-usage", onClick: () => void api.chatgptUsage() })),
    h("div", { class: "btn-row" },
      inlineConfirm({
        label: t("gpt.out"),
        kind: "subtle",
        fk: "gpt-out",
        question: t("gpt.outQ"),
        confirmLabel: t("gpt.outYes"),
        onConfirm: () => void api.chatgptSignOut().then(() => loadChatgpt()),
      })),
  ];
}

export function chatgptCard(): HTMLElement {
  return card(
    { title: t("gpt.title"), icon: "assistant", desc: t("gpt.desc"), cls: "card-phone" },
    ...(!account ? [notice("info", t("common.loading"))] : account.signing ? signingView() : account.on ? onView(account) : outView(account)),
    problem ? notice("error", problem) : null,
  );
}
