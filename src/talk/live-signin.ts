// "Continue with ChatGPT", where a talk had nobody to go to: Rust has Codex do it in the browser, and fetches one
// first where there is none (live/signin.rs). Once it is done the talk begins by itself.

import { Bridge } from "../core/bridge";
import { endOf, type End, type LiveSigning } from "../core/live";
import { signInName, signInSays, whyNoCall } from "../core/live-said";
import { k } from "../i18n/talk";
import { withLogo } from "../ui/app-mark";
import { h } from "../ui/dom";
import { button, say } from "./does";

export interface SignInHost {
  /** Something about the view changes. */
  draw(what: () => void): void;
  /** It has gone. `signed`: the user has pressed it, and is signed in. */
  gone(signed: boolean): void;
}

/** The one that is shown: there is never more than one. */
let shown: { news(now: LiveSigning): void; leave(): void } | null = null;
/** How far it is, as Rust tells it, whoever has begun it. */
export const signingNews = (now: LiveSigning) => shown?.news(now);

/** The button, how far it is, or why it didn't work. `end`: what there is to say first. */
export function signInView(end: End, host: SignInHost): HTMLElement {
  shown?.leave();
  let pressed = false;
  const view = h("div", { class: "answers live-why" });
  const words = say("");
  const got = h("span");
  const bar = h("div", { class: "live-get", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100 }, got);

  /** `size`: null while it isn't known yet, for a moment. */
  const offer = (text: string, code: string, size: number | null) => {
    const go = withLogo(button(signInName(size ?? 0), () => {
      pressed = true;
      void Bridge.liveSignIn(end === "signIn");
    }, true));
    go.disabled = size === null;
    view.replaceChildren(say(text, "answer failed"), h("div", { class: "acts" }, go,
      button(k("k.live.withKey"), () => void Bridge.openSettingsWindow("yapayzeka/mind-openai"))),
      ...(code ? [h("code", { text: code })] : []));
  };

  const draw = (now: LiveSigning) => {
    const { state, percent, why, size } = now;
    if (!state) return offer(why ? whyNoCall(why) : k(`k.live.why.${end}`), why && endOf(why, "codex") ? why : "", size);
    words.textContent = signInSays(now);
    bar.hidden = state !== "fetches";
    bar.setAttribute("aria-valuenow", String(percent));
    got.style.width = `${percent}%`;
    // The button stays the one it is: somebody may be about to press it.
    if (words.parentElement !== view) view.replaceChildren(words, bar, h("div", { class: "acts" }, button(k("k.cancel"), () => void Bridge.liveSignInStop())));
  };

  const leave = (signed = false) => {
    shown = null;
    view.remove();
    host.gone(signed);
  };
  shown = {
    news: (now) => (now.state === "in" ? leave(pressed) : host.draw(() => draw(now))),
    leave,
  };
  offer(k(`k.live.why.${end}`), "", null);
  // One may go on already: begun in Settings, or here before the bubble was closed.
  void Bridge.liveSigning().then((now) => signingNews(now ?? { state: "", percent: 0, why: "", size: 0 }));
  return view;
}
