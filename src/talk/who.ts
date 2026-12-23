// Who answers, asked once, with the first question that nobody here can answer. Pressing a name is the yes, and the
// choice: Rust keeps it, and sends nothing before (mind.rs `agreed`).

import { Bridge, IS_TAURI, type Answerer, type Mind } from "../core/bridge";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { button, say } from "./does";

/** Those one can choose from the first time. */
const NAMES: Partial<Record<Mind, string>> = { claude: "Claude Code", codex: "Codex" };

/** `ask`: somebody is chosen; `elsewhere`: the user wants to see to it in Settings. */
export function chooser({ who, name, choice }: Answerer, ask: () => void, elsewhere: () => void): HTMLElement {
  const all = choice.length ? choice : [who];
  const view = h("div", { class: "answers" });
  const take = async (one: Mind) => {
    if (one === "chatgpt") return signIn(view, ask);
    await Bridge.mindChoose(one);
    ask();
  };
  view.append(say(k("k.who.title")), h("div", { class: "acts" },
    ...all.map((one, i) => button(one === "chatgpt" ? k("k.gpt.continue") : NAMES[one] ?? name, () => take(one), i === 0)),
    button(k("k.who.key"), elsewhere)));
  return view;
}

/** The user is at OpenAI's page in the browser until `view` says otherwise. */
export function signIn(view: HTMLElement, done: () => void): void {
  let off = false;
  view.replaceChildren(
    say(k("k.gpt.waits")),
    h("div", { class: "acts" }, button(k("k.cancel"), () => {
      off = true;
      void Bridge.chatgptCancel();
      again(view, k("k.gpt.off"), done);
    })));
  if (!IS_TAURI) return void window.setTimeout(() => !off && done(), 1_500);
  Bridge.chatgptSignIn(false).then(
    () => !off && done(),
    (err) => {
      if (!off) again(view, String(err instanceof Error ? err.message : err) || k("k.gpt.off"), done);
    },
  );
}

function again(view: HTMLElement, why: string, done: () => void): void {
  view.replaceChildren(say(why, "answer dim"), h("div", { class: "acts" }, button(k("k.gpt.continue"), () => signIn(view, done), true)));
}
