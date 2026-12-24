// The page "AI": the user's own ChatGPT account (src-tauri/src/chatgpt.rs). Signing in happens at OpenAI, in the
// browser; this page learns only whether there is an account, and whose it is.

import type { ChatGptAccount } from "../core/bridge";
import { withLogo } from "../ui/app-mark";
import { h } from "../ui/dom";
import { api, errText } from "./api";
import { t } from "./i18n";
import { rerender, rerenderSoon } from "./nav";
import { same } from "./store";
import { button, notice, stateRow } from "./ui";

/** Null until Rust has said how things stand. */
let account: ChatGptAccount | null = null;
/** What the last sign-in said. */
let problem = "";

export async function loadChatgpt(): Promise<void> {
  const was = account;
  account = (await api.chatgptAccount()) ?? { on: false, email: "", signing: false };
  if (account.on) problem = "";
  if (!same(was, account)) rerenderSoon("yapayzeka");
}

function signIn(another: boolean): void {
  problem = "";
  if (account) account = { ...account, signing: true };
  rerender("yapayzeka");
  // That it worked is told to every page (`chatgpt-changed`).
  void api.chatgptSignIn(another).catch((err) => {
    problem = errText(err).trim();
    return loadChatgpt().then(() => rerender("yapayzeka"));
  });
}

/** The user would rather have somebody else. */
export function leaveSigningIn(): void {
  if (account?.signing) void api.chatgptCancel();
}

/** Its account: to sign in to, or whose it is. */
export function chatgptRows(): HTMLElement[] {
  if (!account) return [];
  const { on, email, signing } = account;
  if (signing) return [stateRow(t("gpt.waits"), button(t("common.cancel"), { kind: "ghost", fk: "gpt-cancel", onClick: () => void api.chatgptCancel() }))];
  if (on) {
    const usage = button(t("gpt.manage"), { kind: "ghost", icon: "external", fk: "gpt-usage", onClick: () => void api.chatgptUsage() });
    const out = button(t("gpt.out"), { kind: "subtle", fk: "gpt-out", onClick: () => void api.chatgptSignOut() });
    return [stateRow(email, usage, out)];
  }
  const into = withLogo(button(t("gpt.continue"), { kind: "primary", fk: "gpt-in", onClick: () => signIn(false) }));
  return [
    // Whose it was the last time, and the way to another one.
    email
      ? stateRow(email, into, button(t("gpt.another"), { kind: "subtle", fk: "gpt-another", onClick: () => signIn(true) }))
      : h("div", { class: "btn-row mind-into" }, into),
    ...(problem ? [notice("error", problem)] : []),
  ];
}
