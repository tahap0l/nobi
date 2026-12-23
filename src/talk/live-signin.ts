// "Continue with ChatGPT", where a talk had nobody to go to: Rust has Codex do it in the browser (live/signin.rs).
// Once it is done the talk begins by itself.

import { Bridge, IS_TAURI, onEvent } from "../core/bridge";
import { endOf, type End, type LiveSigning } from "../core/live";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { button, say } from "./does";

/** What the one that goes on shows of how far it is. */
let show = (_: LiveSigning) => {};
/** To be called once. */
export const followSigningIn = () => onEvent<LiveSigning>("live-signing", (now) => show(now));

/** The button, how far it is, or why it didn't work. `why`: what there is to say first. `done`: the user is signed in. */
export function signInView(why: End, anew: boolean, done: () => void): HTMLElement {
  const view = h("div", { class: "answers live-why" });
  const offer = (text: string, code = "") => {
    show = () => {};
    view.replaceChildren(say(text, "answer failed"), h("div", { class: "acts" },
      button(k("k.gpt.continue"), go, true),
      button(k("k.who.key"), () => void Bridge.openSettingsWindow("yapayzeka"))),
      ...(code ? [h("code", { text: code })] : []));
  };
  const go = async () => {
    const words = say(k("k.live.starts"));
    const stop = button(k("k.cancel"), () => void Bridge.liveSignInStop());
    view.replaceChildren(words, h("div", { class: "acts" }, stop));
    show = ({ state }) => { if (state) words.textContent = k(state === "browser" ? "k.gpt.waits" : "k.live.starts"); };
    try {
      await (IS_TAURI ? Bridge.liveSignIn(anew) : new Promise((later) => window.setTimeout(later, 2_500)));
    } catch (err) {
      const code = String(err instanceof Error ? err.message : err);
      const end = endOf(code, "codex");
      return offer(end ? k(`k.live.why.${end}`) : k("k.gpt.off"), end ? code : "");
    }
    show = () => {};
    view.remove();
    done();
  };
  offer(k(`k.live.why.${why}`));
  return view;
}
